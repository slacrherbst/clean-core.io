'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect, useCallback, useRef, useMemo, type ReactNode } from 'react';
import { callGemini } from '@/lib/gemini';
import { loadSapNameLists } from '@/lib/sap-identifiers';
import type { Project } from '@/lib/types';
import { isAbapUnitRoute } from '@/lib/test-runnability';
import { useParams } from 'next/navigation';
import { readSpecSummary, specHandoverLine, specIsStale } from '@/lib/requirements-spec';
import { sha256Hex } from '@/lib/artefact-digest';
import { doc, updateDoc, collection, getDocs, getDocFromServer, query, where } from 'firebase/firestore';
import { getDb, getAuth } from '@/lib/firebase';
import { loadProjectAndHydrate } from '@/lib/project-loader';
import { enforceActiveRun } from '@/lib/run-guard';
import { PresentationViewer, PresentationData } from '@/components/PresentationViewer';
import { buildBoardDeck, type RunTrendPoint } from '@/lib/board-deck';
import { detectFindings } from '@/lib/abap/findings-detector';
import { buildClassModel } from '@/lib/abap/class-model-resolver';
import type { ClassModel } from '@/lib/abap/class-model';
import { ArrowRight, Download, FileText } from 'lucide-react';
import { formatAnalysisToMarkdown, formatDesignToMarkdown, formatDocumentationToMarkdown, formatBusinessDocsToMarkdown } from '@/lib/markdownFormatter';
import { isEngineDocumentation } from '@/lib/process-documentation';
import { bundleSource, type RejectedBundlePath } from '@/lib/generated-package';

import { useUserProfile } from '@/hooks/useUserProfile';
import { saveAs } from '@/lib/fileSaver';
import { generateAuditPack } from '@/lib/audit-pack';
import { APP_VERSION } from '@/lib/version';
import { aiAuthorshipFactsOf } from '@/lib/ai-authorship';
import { aiMarkingStatement, withAiMarking } from '@/lib/ai-marking';
import StageHeader from '@/components/StageHeader';
import StageFrame from '@/components/StageFrame';
import { workflowSteps, testEvidence, handoverBlockers, handoverNotice, PHASES, previousBasis, codeStaleWords, testsPreviousBasis, type PhaseKey } from '@/lib/workflow-steps';
import CcButton from '@/components/cc/Button';
import CcMessageStrip from '@/components/cc/MessageStrip';
import CcToast from '@/components/cc/Toast';
import { familyTitleOf } from '@/lib/family-title';
import CcSkeleton from '@/components/cc/Skeleton';
import StaleNotice from '@/components/StaleNotice';
import CcDateText from '@/components/cc/DateText';
import { catalogForReader } from '@/lib/messages/demo';
import {
  AUDIT_PACK_FILES,
  buildHandoverChain,
  confirmationsOf,
  handoverNextStep,
  handoverStillNeeded,
  handoverTimeline,
  packEvidenceChain,
  packChainRows,
  bundleContentsLine,
  signedOffTarget,
  signedSourceOf,
  type HandoverProject,
  type StillNeeded,
} from '@/lib/handover';
import { sourceFilesOf, uploadWords } from '@/lib/source-files';
import {
  decisionWords,
  deliveryFacets,
  handoverAnswer,
  linkInWords,
  proofRows,
  travelsOpen,
  type DeliveryFacts,
} from '@/lib/delivery-view';
import DeliveryView, { deliveryFacts, type FileExtra } from '@/components/delivery/DeliveryView';
import InviteButton from '@/components/delivery/InviteButton';
import { ActionNote, Actions, ChipButton, Definitions, Fold, WordLink, LineList, SourceDialog, UiButton } from '@/components/ui393';
import { deliveryFolders, deliveryOpening, firstPage, plainDash, type DeliveryStep, type StepKey } from '@/lib/delivery-screen';
import { buildTestingScreen } from '@/lib/testing-screen';
import { useProjectEvidence } from '@/hooks/useProjectEvidence';
import { REDESIGN_LABEL, REDESIGN_SEGMENT } from '@/lib/redesign';
import { formatTextDate } from '@/lib/format';
import { deliveryTestingTitle, lastRun, countsLine } from '@/components/testing/testing-summary';
import { outsideReading, outsideShortfall } from '@/lib/sap-test-results';
import { closureHandoverLine, failureSentence, testingClosureReading } from '@/lib/testing-closure';
import { isTargetArchitecture, recommendedArchitecture } from '@/lib/project-commands';
import { referencePatternsReadme } from '@/lib/sap-reference-architectures';
import { createDeliveryBundle, finishDeliveryPackage } from '@/lib/delivery-package';
import { blockerLine, deliveryZipName, incompleteGenerationOf } from '@/lib/generation-completeness';
import { readDesignAgainstPackage } from '@/lib/design-package-gap';
import { storedGenerationRecord } from '@/lib/transformation/generation-record';
import { ENGINE_CASES_FILE, engineCasesFile } from '@/lib/testing-engine-cases';
import { deriveEngineCasesOf, engineCaseProvenance } from '@/lib/engine-case-provenance';
import { engineVersionOfProject } from '@/lib/run-engine-version';
import { packedDecimalFields } from '@/lib/generated-code-lints';
import { developerGuidelinesMarkdown, type GuidelineFinding } from '@/lib/developer-guidelines';
import type { StandardAnswer } from '@/lib/abap/standard-answer';
import type { OptionCriterion } from '@/lib/decision-criteria';
import { deliveryFactsOf, ruleFactsFromSource, ruleFactsOf, ruleTestInputOf, scoreFactsOf, type ScoreEvidence } from '@/lib/delivery-facts';
import { readProcessStatesOutcome, type StatesReadRefusal } from '@/lib/process-states-client';
import { auditPackSealState, type AuditPackSealState } from '@/lib/audit-pack-seal';
import { abaplintConfigJson } from '@/lib/transformation/abaplint-config';
import { abapGitRepoSettingsXml, singleCallRapClassFiles } from '@/lib/transformation/abapgit-files';
import { placeModelTestClasses } from '@/lib/testing-abap-unit';
import StageFooter from '@/components/StageFooter';
import { deliverableClassXml } from '@/lib/transformation/abapgit-check';
import type { AbapEvidenceReport } from '@/lib/abap/evidence-model';
import { isKeyUserDecision, keyUserGateOpen, keyUserModeOf, keyUserStepsOf, KEY_USER_STEPS_PATH } from '@/lib/key-user-route';
import { keyUserStepsMarkdown } from '@/lib/key-user-steps';

/**
 * Why the business rules' states are not in the package — the codes the
 * process-states route answers with. `no-baseline` is not among them: it means
 * nobody has opened the process yet, so the rules are read from the source and
 * are all open (`ruleFactsFromSource`, CO review F16, 12.10.2026).
 */
const RULES_UNREAD: Partial<Record<StatesReadRefusal, string>> = {
  'no-source': 'the project holds no source.',
  'source-moved': 'the source changed since the signed run.',
  'source-too-large': 'the source is too large for the rule reader.',
};

/**
 * The findings behind the Clean Core Score, read the way Analyze reads them
 * (`GET /api/projects/{id}/evidence`), for the deduction table in
 * docs/decision.md. A failed read is said in the file, never filled in.
 */
async function readScoreEvidence(projectId: string): Promise<{ evidence: (ScoreEvidence & Pick<AbapEvidenceReport, 'keyUser'>) | null; unread: string | null }> {
  try {
    const token = await getAuth().currentUser?.getIdToken();
    if (!token) return { evidence: null, unread: 'the findings could not be read (not signed in)' };
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/evidence`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = (await res.json().catch(() => null)) as { evidence?: ScoreEvidence & Pick<AbapEvidenceReport, 'keyUser'>; error?: unknown } | null;
    if (!res.ok || !body?.evidence || !Array.isArray(body.evidence.findings)) {
      return { evidence: null, unread: typeof body?.error === 'string' && body.error ? body.error : 'the findings could not be read' };
    }
    return { evidence: body.evidence, unread: null };
  } catch {
    return { evidence: null, unread: 'the findings could not be read' };
  }
}

/**
 * The SAP standard functions known for this program (3.9.2) and what the code says for and against each option (3.9.4).
 * Not read: the package leaves the section out, and the weighing says that its reasons are not at hand.
 */
async function readStandardAnswer(projectId: string): Promise<{ standard: StandardAnswer | null; optionCriteria: OptionCriterion[] | null }> {
  const unread = { standard: null, optionCriteria: null };
  try {
    const token = await getAuth().currentUser?.getIdToken();
    if (!token) return unread;
    const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}/findings`, { headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json().catch(() => null)) as { standard?: StandardAnswer; optionCriteria?: OptionCriterion[] } | null;
    if (!res.ok || !body) return unread;
    return {
      standard: body.standard && Array.isArray(body.standard.matches) ? body.standard : null,
      optionCriteria: Array.isArray(body.optionCriteria) ? body.optionCriteria : null,
    };
  } catch {
    return unread;
  }
}

/** The documentation stage's name, as the stepper spells it (UX-169). */
const DOCUMENTATION_LABEL = PHASES.find((p) => p.key === 'documentation')?.label ?? 'Documentation';

/**
 * The bundle's documentation file, named after the stage that writes it. It was
 * `process-blueprint.md`, the name of a form the stage no longer produces
 * (UX-169); the Markdown inside is `formatDocumentationToMarkdown`'s, unchanged.
 */
const DOCUMENTATION_FILE = `process-${DOCUMENTATION_LABEL.toLowerCase()}.md`;

/**
 * The seal the audit-pack route just wrote, read back from the server. The route
 * records the seal only while the run it packed is still the active one, and
 * the IT view reads the marker with the same run binding
 * (`lib/it-sections.ts`). A failed read is its own state, never "the run moved";
 * the server's active run and the seal's time are checked in
 * `auditPackSealState`.
 */
async function readSeal(
  projectId: string,
  runId: string | null,
  downloadStartedAt: number,
  previousExportedAt: string | null,
): Promise<AuditPackSealState> {
  try {
    const snap = await getDocFromServer(doc(getDb(), 'projects', projectId));
    return auditPackSealState({ doc: snap.data() ?? null, readFailed: false, displayedRunId: runId, downloadStartedAt, previousExportedAt });
  } catch (err) {
    console.error('Reading the audit pack seal failed:', err);
    return auditPackSealState({ doc: null, readFailed: true, displayedRunId: runId, downloadStartedAt, previousExportedAt });
  }
}

export default function DeliveryPage() {
  const { projectId } = useParams();
  const { profile } = useUserProfile();
  const [project, setProject] = useState<Project | null>(null);
  const [runHistory, setRunHistory] = useState<RunTrendPoint[]>([]);
  // The route the project builds on — the decided target when one is on record (owner decision 13.12.2026).
  const isAbapCloud = isAbapUnitRoute(project);
  // A count of tests that were never generated is not an integrity statement.
  // The integrity report used to read `|| 10` and `|| 92`, and because
  // `length === 0` is falsy a run that produced nothing at all still showed
  // "10 Automated Tests" and "92% Estimated Coverage" under a green tick — on
  // the one screen a customer photographs for a steering pack.
  /**
   * How many of those tests actually returned a pass.
   *
   * This block used to say "Clean AUnit local test doubles verified" beside a
   * green tick whenever `testCaseCount > 0` — that is, whenever a test suite had
   * been *generated*. Nothing in that number says anything ran, and after the
   * runner changes it can also contain cases the runner skipped or never
   * mentioned. A delivery artefact is the last place a claim should outrun its
   * evidence, so the line is now driven by verdicts — counted by the same
   * contract the stepper, the rail and the dashboard read, so this page cannot
   * call something passed that the dashboard calls a draft.
   */
  const {
    total: testCaseCount,
    passed: testsPassed,
    failed: testsFailed,
    connectivity: testsConnectivity,
    withoutVerdict: testsWithoutVerdict,
  } = testEvidence(project);
  /** The run the Testing stage reports — a covering receipt, or none. */
  const recordedTestRun = lastRun(project, null);
  /** ADR-094 — testing closed by the owner without a passing run. */
  const testingClosure = testingClosureReading(project);
  /** ADR-075: a result from the reader's own SAP system, which the title above names. */
  const outsideTests = outsideReading(project as Parameters<typeof outsideReading>[0]);
  const phases = workflowSteps(project);
  const testingPhase = phases.find((p) => p.key === 'testing')!;
  // E01-F01-US02: nothing built for a previous source leaves through this page.
  // The audit-pack route enforces its own part server-side; the bundle is built
  // in the browser, so this is where it is stopped.
  const blockers = handoverBlockers(project);
  const handoverBlocked = blockers.length > 0;
  const codeStale = phases.find((p) => p.key === 'transformation')?.state === 'stale';
  // The analysis itself no longer describes the source on the project (the
  // source changed, or a signed input cannot be shown to match). The deck reads
  // its metrics from that analysis and its findings from the current source, so
  // on this state it would present two different sources as one briefing.
  const analysisStale = phases.find((p) => p.key === 'analyze')?.state === 'stale';
  const docsStale = phases.find((p) => p.key === 'documentation')?.state === 'stale';
  // What the delivery page can actually attest to, each read from an artefact
  // rather than assumed. Nothing here is a decision — the page reports what is
  // present and says plainly what is not.
  const hasGeneratedCode = typeof project?.generatedCode === 'string' && project.generatedCode.trim().length > 0;
  const hasDocumentation = typeof project?.documentation === 'string' && project.documentation.trim().length > 0;
  /** Roadmap 3.0.5 — the engine's document, or a blueprint a model wrote before it. */
  const documentationFromCode = isEngineDocumentation(project?.documentation);
  const [loading, setLoading] = useState(true);
  // The project read threw — permissions, network. Distinct from "no active
  // run", which redirects, so the page neither renders its deliverables over a
  // project it never loaded nor flashes an error before that redirect.
  const [loadFailed, setLoadFailed] = useState(false);
  const [documentation, setDocumentation] = useState('');
  // Entry names of the generated package that would not have stayed inside the
  // archive. Held rather than thrown away, because the reader is the one who has
  // to decide what to do about a generation run that produced them.
  const [rejectedPaths, setRejectedPaths] = useState<RejectedBundlePath[] | null>(null);
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [auditPackBusy, setAuditPackBusy] = useState(false);
  const [auditPackError, setAuditPackError] = useState<string | null>(null);
  // The pack left, but this download is not confirmed as its seal — the read
  // failed, the run moved, or the seal predates it (owner, 12.10.2026: say so,
  // do not leave "Never" standing without a reason).
  const [sealNotice, setSealNotice] = useState<AuditPackSealState | null>(null);
  // A side action that finished — one toast at a time (§2.6).
  const [toast, setToast] = useState<string | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  // A download also starts from the opening card, far above the place that answers it: an answer the reader has to see
  // opens that place. The view reads the hash (`DeliveryView`).
  const answerAt = auditPackError || sealNotice ? 'audit-pack' : bundleError || rejectedPaths ? 'package-message' : null;
  useEffect(() => {
    if (!answerAt) return;
    window.history.replaceState(window.history.state, '', `#${answerAt}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }, [answerAt]);
  const projectRef = useRef(project);

  useEffect(() => {
    projectRef.current = project;
  }, [project]);

  useEffect(() => {
    let isMounted = true;
    const fetchProject = async () => {
      try {
        const projectData = await loadProjectAndHydrate(projectId as string);
        if (!enforceActiveRun(projectData, projectId as string)) return;
        if (projectData && isMounted) {
          setProject(projectData);
          
          if (projectData.documentation) {
            setDocumentation(projectData.documentation);
          }
          
          // Deliberately NOT written here any more.
          //
          // Loading this page used to mark the project `completed` — no check on
          // generated code, tests, documentation or sign-off. Navigating straight
          // to /delivery after nothing but an analysis run was enough. "Completed"
          // then meant "somebody opened the last tab", which is not a fact worth
          // storing and is exactly the kind of claim this stage exists to make
          // carefully. Readiness is derived below from artefacts that exist.

          // Load the signed run history for the board-deck run-over-run trend.
          try {
            const uid = getAuth().currentUser?.uid;
            if (uid) {
              const snap = await getDocs(
                query(
                  collection(getDb(), 'projects', projectId as string, 'runs'),
                  where('userId', '==', uid),
                ),
              );
              const points: RunTrendPoint[] = snap.docs
                .map((d) => d.data() as Record<string, unknown>)
                .filter((r) => typeof r.runHash === 'string' && typeof r.createdAt === 'string')
                .map((r) => ({
                  createdAt: r.createdAt as string,
                  cleanCoreScore: typeof r.cleanCoreScore === 'number' ? r.cleanCoreScore : 0,
                  complexityScore: typeof r.complexityScore === 'number' ? r.complexityScore : 0,
                  criticalityScore: typeof r.criticalityScore === 'number' ? r.criticalityScore : 0,
                  findings: Array.isArray(r.worklist)
                    ? r.worklist.length
                    : Array.isArray(r.codeInventory)
                    ? r.codeInventory.length
                    : 0,
                  version: typeof r.analyzerVersion === 'string' ? r.analyzerVersion : undefined,
                }));
              if (isMounted) setRunHistory(points);
            }
          } catch (histErr) {
            console.error('Error loading run history:', histErr);
          }
        }
      } catch (err) {
        console.error("Error fetching project:", err);
        if (isMounted) setLoadFailed(true);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchProject();
    return () => { isMounted = false; };
  }, [projectId]);

  // A detector that threw used to hand the deck an empty list, and the deck
  // read an empty list as a clean bill (UX-002). The deck now reads it as "not
  // determined"; the page says why, so the reader knows which of the two it was.
  const detection = useMemo<{ findings: ReturnType<typeof detectFindings>; error: string | null }>(() => {
    if (!project || !project.legacyCode) return { findings: [], error: null };
    const abapSources = [{ file: 'main.abap', content: project.legacyCode }];
    try {
      const realModel = buildClassModel(abapSources);
      return { findings: detectFindings(realModel, abapSources), error: null };
    } catch (e) {
      console.error('Error detecting findings:', e);
      return { findings: [], error: e instanceof Error ? e.message : String(e) };
    }
  }, [project?.legacyCode]);
  const findings = detection.findings;
  /** The cases to try and the places nobody could read, as Testing shows them; the places as the signed run named them. */
  const evidence = useProjectEvidence(projectId as string, Boolean(project?.activeRunId), String(project?.activeRunId ?? ''));
  const screen = useMemo(
    () => buildTestingScreen(project?.legacyCode, engineVersionOfProject(project), evidence.state === 'ready' ? evidence.value.evidence.coverage : null),
    [project, evidence],
  );

  const deck = useMemo(() => {
    if (!project || analysisStale) return null;
    return buildBoardDeck({ project, findings, runHistory });
  }, [project, findings, runHistory, analysisStale]);

  /**
   * The source the active run signed — the BPMN export is offered only while the
   * source on the project still hashes to it (roadmap 2.6), as on the
   * Documentation stage.
   */
  const signedSource = useMemo(() => signedSourceOf(project as HandoverProject | null), [project]);
  /** The stored package against its generation record and the solution design (3.9.0) — what the ZIP will say too. */
  const packageRead = useMemo(() => {
    const none = { incomplete: null, designGap: null };
    if (!project?.generatedCode || isKeyUserDecision(project)) return none;
    const source = bundleSource(project.generatedCode);
    if (source.kind !== 'package') return none;
    return {
      incomplete: incompleteGenerationOf(storedGenerationRecord((project as HandoverProject).generationBinding), source.files),
      designGap: isAbapCloud ? readDesignAgainstPackage(project.solutionDesign, source.files, project.legacyCode, engineVersionOfProject(project)) : null,
    };
  }, [project, isAbapCloud]);
  const uploadedFiles = useMemo(() => (signedSource ? sourceFilesOf(signedSource.source) : null), [signedSource]);
  const specSummary = readSpecSummary((project as { requirementsSpec?: unknown } | null)?.requirementsSpec);
  const specStale = specIsStale(specSummary, signedSource ? sha256Hex(signedSource.source) : null);

  const downloadBpmn = async () => {
    if (!signedSource || handoverBlocked) return;
    // Loaded on the click: the ABAP reader is paid for only when the file is asked for.
    const { buildBpmnExportFromSource, bpmnFileName } = await import('@/lib/bpmn/export');
    const { xml } = buildBpmnExportFromSource(signedSource.source, {
      processName: project?.name || signedSource.fileName,
      sourceFileName: signedSource.fileName,
      // The engine of the project's run, as the map draws it; a run without a stamp reads as the oldest engine.
      exporterVersion: engineVersionOfProject(project),
    });
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    await saveAs(blob, bpmnFileName(`${project?.name || 'Project'}_Process`));
    setToast('Process downloaded as BPMN 2.0 XML');
  };

  const downloadZip = async () => {
    if (!project || handoverBlocked) return;
    setRejectedPaths(null);
    setBundleError(null);
    setBundleBusy(true);
    try {
      // Loaded on the click that builds the bundle, not with the stage
      // (~28 kB gzip of the stage's first JavaScript, docs/perf/REPORT.md).
      const { default: JSZip } = await import('jszip');
      // SAP's synced name lists, so the package's identifier marks read them too (3.0.12).
      await loadSapNameLists();
      const isAbapCloud = isAbapUnitRoute(project);

      // The entry names of a generated package come from the model, and the
      // archive is unpacked on the reader's machine. `bundleSource` decides
      // whether they may become files; a name that would not stay inside the
      // archive stops the download here, with the name on screen, rather than
      // being quietly rewritten into something that no longer matches the code.
      const source = bundleSource(project.generatedCode);
      if (source.kind === 'rejected') {
        setRejectedPaths(source.rejected);
        return;
      }
      const isModular = source.kind === 'package';

      // The files are collected first and written into the archive at the end:
      // README.md, STATUS.md, docs/decision.md, docs/rule-register.md and manifest.json are written
      // from the files that are actually there (owner, 11.10.2026; external
      // review F-04, F-05, F-08, F-09, F-10) — `lib/delivery-package.ts`.
      const bundle = createDeliveryBundle();
      if (source.kind === 'package') {
        source.files.forEach((file) => {
          // A class metadata file the model wrote without abapGit's structure
          // (the single-call RAP prompt asks for one) is written here by the
          // shared class builder instead; abapGit would refuse it as it came.
          const xml = isAbapCloud ? deliverableClassXml(file.path, file.content) : null;
          if (xml?.rebuilt) bundle.file(file.path, xml.content, 'engine');
          else bundle.file(file.path, file.content, 'generated');
        });
      }

      if (isAbapCloud) {
        // The abapGit repository configuration file. Two things about it are not
        // cosmetic. The name carries a leading dot — abapGit reads `.abapgit.xml`
        // and ignores `abapgit.xml`, so the old name made every download fail at
        // the moment of import. And the element set is the documented one
        // (https://docs.abapgit.org/user-guide/repo-settings/dot-abapgit.html):
        // MASTER_LANGUAGE, STARTING_FOLDER, FOLDER_LOGIC, IGNORE. `START_CLASS`
        // and `VERSION` are not fields of this file at all, and `START_CLASS` was
        // additionally hard-wired to ZCL_DEMO_RAP_TEST — a class out of a demo,
        // shipped inside every customer's package. It is gone rather than guessed.
        // One builder for this file and the RAP scaffold's (lib/transformation/abapgit-files.ts), so the two never differ.
        bundle.file(".abapgit.xml", abapGitRepoSettingsXml());

        if (!isModular && project.generatedCode) {
          // The metadata file in abapGit's serializer format (the <abapGit>
          // wrapper abapGit reads first), from the builder every class uses.
          for (const f of singleCallRapClassFiles('behavior', project.generatedCode)) bundle.file(f.path, f.content, f.origin);
        }
      }

      // The single-source layout: the module under src/, compiled to dist/.
      // package.json, tsconfig.json and the CI come from the templates in
      // `lib/delivery-package.ts` (`applyNodeTemplates`), so the build, the test
      // script and the CI agree with each other (b795a6e204b0).
      if (!isAbapCloud && !isModular && project.generatedCode) {
        bundle.file("src/app.ts", project.generatedCode, 'generated');
      }

      // Add Test Suite (if not already included inside modular files)
      if (project.testSuite?.code) {
        // 3.0.13 (6): in an engine-led package the model's local test classes go into the test include of the
        // class under test, so the source and the metadata name the same class — not into a global ZCL_DEMO_RAP_TEST
        // whose metadata names a class its source does not define.
        const placed = isAbapCloud && source.kind === 'package' ? placeModelTestClasses(source.files, project.testSuite.code) : null;
        // 3.0.17 (AI Act Art. 50(2)): the suite's writer is the Testing stage's model or the package's — named
        // as `tests`, so the marking reads it from the suite's own record (`lib/ai-authorship.ts`).
        if (placed) {
          bundle.file(placed.path, placed.content, 'generated', 'tests');
        } else if (isAbapCloud) {
          for (const f of singleCallRapClassFiles('test', project.testSuite.code)) bundle.file(f.path, f.content, f.origin, f.origin === 'generated' ? 'tests' : undefined);
        } else {
          const testPath = isModular ? "test.ts" : "src/test.ts";
          bundle.file(testPath, project.testSuite.code, 'generated', 'tests');
        }
      }

      // 3.0.12 — the boundary cases the engine derived from the original, as
      // data (input → expected outcome, traced), beside the suite that asserts them.
      // `testCases` is client-written: only the cases the engine reproduces from
      // the signed source ship, recomputed; the rest are named as unverified.
      const engineCasesJson = Array.isArray(project.testCases)
        ? (() => {
            const provenance = engineCaseProvenance(
              project.testCases as unknown as Array<Record<string, unknown>>,
              deriveEngineCasesOf(signedSourceOf(project as HandoverProject)?.source ?? null, engineVersionOfProject(project)),
            );
            return engineCasesFile(provenance.verified, provenance.unverified);
          })()
        : null;
      if (engineCasesJson) bundle.file(ENGINE_CASES_FILE, engineCasesJson, 'engine');

      // Documentation formatted into corporate markdown specifications
      const docs = bundle.folder("docs");
      // The model's raw line references are held against the engine's anchors of the source (3.0.12).
      if (project.analysis) docs.file("business-analysis.md", formatAnalysisToMarkdown(project.analysis, { code: project.legacyCode }));
      // 3.0.18 item 13 (QM-07, FI-F02): the design names the objects this package delivers, read from its files.
      if (project.solutionDesign) docs.file("solution-design.md", formatDesignToMarkdown(project.solutionDesign, { code: project.legacyCode, packageFiles: source.kind === 'package' ? source.files.map((f) => f.path) : null, engineVersion: engineVersionOfProject(project) }));
      if (project.documentation) docs.file(DOCUMENTATION_FILE, formatDocumentationToMarkdown(project.documentation, { code: project.legacyCode }));
      // 3.0.21 (T08): each element the SOP model wrote is marked where it stands, with the layer's recorded model.
      if (project.businessDocumentation) {
        const sop = aiAuthorshipFactsOf(project, { documentationFromEngine: isEngineDocumentation(project.documentation) }).sop;
        docs.file("business-documentation.md", formatBusinessDocsToMarkdown(project.businessDocumentation, project.documentation, { ai: sop }));
      }
      // developer-guidelines.md is written below, once the engine's findings are read (lib/developer-guidelines.ts).

      // The linter of the ABAP route. The Node route's CI comes from the templates.
      if (isAbapCloud) {
        // ABAP Cloud syntax and the object types the scaffold writes — the same rules the server ran on this
        // package (lib/transformation/abaplint-config.ts, roadmap 3.0.12).
        bundle.file("abaplint.json", abaplintConfigJson());
      }

      // "Reference patterns" (roadmap 3.0.9): the SAP reference pattern of the
      // signed-off target, else of the engine's recommendation — read from the
      // hand-curated mapping, never chosen by a model.
      const referenceTarget =
        project.approvedByArchitect === true && isTargetArchitecture(project.targetArchitecture)
          ? project.targetArchitecture
          : recommendedArchitecture(project);
      const referenceSection = referencePatternsReadme(referenceTarget, project.s4Deployment);

      // What STATUS.md and docs/decision.md say comes from records: the
      // confirmed business rules and the findings behind the score are read
      // from their routes now; a read that fails is said, never filled in.
      const [statesRead, evidenceRead, { standard, optionCriteria }] = await Promise.all([
        readProcessStatesOutcome(projectId as string),
        readScoreEvidence(projectId as string),
        readStandardAnswer(projectId as string),
      ]);
      // From the package and the engine's findings — the tables this program uses, the classes the
      // package carries — not a template naming BSEG and a demo class (SD review 3.0.12, CR-D7).
      docs.file("developer-guidelines.md", developerGuidelinesMarkdown({
        projectName: project.name,
        isAbapCloud,
        paths: bundle.entries.map((e) => e.path),
        findings: evidenceRead.evidence ? (evidenceRead.evidence.findings as readonly GuidelineFinding[]) : null,
        findingsUnread: evidenceRead.unread,
      }));
      const ruleTests = ruleTestInputOf(project as HandoverProject);
      const rules = statesRead.ok
        ? ruleFactsOf(statesRead.view, undefined, ruleTests, typeof project.legacyCode === 'string' ? project.legacyCode : null, engineVersionOfProject(project))
        : statesRead.code === 'no-baseline'
          ? ruleFactsFromSource(typeof project.legacyCode === 'string' ? project.legacyCode : '', ruleTests, engineVersionOfProject(project))
          : ruleFactsOf(null, RULES_UNREAD[statesRead.code] ?? 'the confirmed process states could not be read.', undefined, null, engineVersionOfProject(project));
      const facts = deliveryFactsOf(project as HandoverProject, {
        phases,
        rules,
        score: scoreFactsOf(project as HandoverProject, evidenceRead.evidence, evidenceRead.unread),
        generatedAt: new Date().toISOString(),
        appVersion: APP_VERSION,
        referenceSection,
        documentationFromEngine: isEngineDocumentation(project.documentation),
        // Roadmap 3.0.19 (owner decision 19.10.2026): the weighing in docs/decision.md gets a
        // key-user row — for a run whose engine reads key user only; unread, it says so.
        ...(keyUserGateOpen(project)
          ? { keyUser: evidenceRead.evidence?.keyUser ?? null }
          : {}),
        optionCriteria,
      });
      // Roadmap 3.0.19: the engine's key-user step list, from the same evidence read, as docs/key-user-steps.md.
      const keyUserList = keyUserStepsOf(evidenceRead.evidence, project);
      const keyUserMode = keyUserModeOf(project, keyUserList);
      // The card says the bundle holds the step list with its
      // acceptance checks. A key-user decision whose list cannot be built downloads nothing and says why,
      // rather than a ZIP with a placeholder where the step list was promised.
      if (isKeyUserDecision(project) && !(keyUserList && keyUserMode !== 'none')) {
        setBundleError(`The key-user step list could not be built: ${evidenceRead.unread ?? 'the signed run holds no key-user reading'}. Nothing was downloaded. Try again once the engine's evidence can be read.`);
        return;
      }
      const keyUser = keyUserList && keyUserMode !== 'none'
        ? {
            whole: keyUserMode === 'whole',
            markdown: keyUserStepsMarkdown(keyUserList, project.name),
            steps: keyUserList.effort.steps,
            checks: keyUserList.effort.checks,
            codeParts: keyUserList.codeParts.length,
          }
        : null;
      const finished = finishDeliveryPackage({
        entries: bundle.entries,
        facts: { ...facts, keyUser, standard },
        layout: isModular ? 'package' : 'flat',
        decimalFields: packedDecimalFields(typeof project.legacyCode === 'string' ? project.legacyCode : ''),
        ...(isAbapCloud ? { design: { text: project.solutionDesign, code: project.legacyCode } } : {}),
      });

      const zip = new JSZip();
      for (const f of finished.files) zip.file(f.path, f.content);
      const content = await zip.generateAsync({ type: "blob" });
      await saveAs(content, deliveryZipName(project.name, finished.incomplete));
      setToast('Delivery bundle downloaded');
    } catch (err) {
      console.error(err);
      // An error is a strip beside the button, with the way out next to it —
      // not a browser alert and not a toast that removes itself (§2.6, §2.8).
      setBundleError('Failed to generate ZIP package.');
    } finally {
      setBundleBusy(false);
    }
  };

  const downloadAuditPack = async () => {
    if (!project || handoverBlocked) return;
    setAuditPackError(null);
    setSealNotice(null);
    setAuditPackBusy(true);
    const downloadStartedAt = Date.now();
    const previousExportedAt = project.auditMetadata?.auditPackExportedAt ?? null;
    try {
      const idToken = await getAuth().currentUser?.getIdToken();
      if (!idToken) throw new Error('Not authenticated');
      const blob = await generateAuditPack(project, idToken);
      const fileName = (project.name || 'Project').replace(/\s+/g, '_');
      await saveAs(blob, `${fileName}_AuditPack.zip`);
      // The server writes the seal (`auditPackExportedAt`) while it builds the
      // pack; the page loaded the project once and kept saying "Never" and "not
      // sealed yet" until a manual reload (owner, 12.10.2026). Read back just
      // that marker — one document, no run re-hydration — so the chain, the
      // still-needed list and the next step move on at once.
      const seal = await readSeal(projectId as string, project.activeRunId ?? null, downloadStartedAt, previousExportedAt);
      if (seal.kind === 'sealed-now' || seal.kind === 'sealed-earlier') {
        const { auditPackExportedAt, auditPackExportedRunId } = seal;
        setProject((p) => (p ? { ...p, auditMetadata: { ...p.auditMetadata, auditPackExportedAt, auditPackExportedRunId } as Project['auditMetadata'] } : p));
      }
      setSealNotice(seal.kind === 'sealed-now' ? null : seal);
      setToast(seal.kind === 'sealed-now' ? 'Audit pack downloaded and sealed' : 'Audit pack downloaded');
    } catch (err: any) {
      console.error('Audit pack generation failed:', err);
      setAuditPackError(err?.message || 'Audit pack generation failed. Please try again.');
    } finally {
      setAuditPackBusy(false);
    }
  };

  if (loading || (!project && !loadFailed)) return (
    <StageFrame stage="delivery">
      <StageHeader stage="delivery" tools={{ steps: phases, current: 'delivery' }} project={project} />
      <CcSkeleton shape="cards" label="Finalizing delivery package..." count={4} />
    </StageFrame>
  );

  if (!project) return (
    <StageFrame stage="delivery">
      <StageHeader stage="delivery" tools={{ steps: phases, current: 'delivery' }} />
      <div data-delivery-load-failed>
        <CcMessageStrip
          state="error"
          headline="The project could not be loaded."
          announce
          actions={<CcButton onClick={() => window.location.reload()}>Try again</CcButton>}
        >
          Nothing on this page can be exported until it is.
        </CcMessageStrip>
      </div>
    </StageFrame>
  );

  // The handover, read off the same contract as the stepper (`lib/handover.ts`) and put in the page's words by
  // `lib/delivery-view.ts` (ADR-132). Nothing here decides what is signed; it describes what is on record.
  const hp = project as HandoverProject;
  const chain = buildHandoverChain(hp, phases);
  const target = signedOffTarget(hp);
  const confirmations = confirmationsOf(hp);
  const timeline = handoverTimeline(hp);
  const packChain = packEvidenceChain(hp);
  const exportedAt = project.auditMetadata?.auditPackExportedAt ?? null;
  const handoverState = { blockers, exportedAt: exportedAt ? String(exportedAt) : null };
  // The same seal the still-needed list reads, so the answer and the list tell one story (owner, 12.10.2026).
  const nextStep = handoverNextStep(hp, phases, blockers, chain, projectId as string, handoverState.exportedAt);
  const stillNeeded = handoverStillNeeded(hp, chain, handoverState);
  const keyUser = isKeyUserDecision(project);
  const hasTestSuite = typeof project.testSuite?.code === 'string' && project.testSuite.code.trim().length > 0;
  const parts = {
    code: hasGeneratedCode || keyUser,
    tests: hasTestSuite,
    documentation: hasDocumentation || Boolean(project.businessDocumentation),
    bpmn: Boolean(signedSource),
    spec: Boolean(specSummary),
    slides: Boolean(deck) && !analysisStale,
  };
  const program = familyTitleOf(project)?.title ?? project.name;
  const facts: DeliveryFacts = { program, blockers, exportedAt: handoverState.exportedAt, stillNeeded, chain, phases, parts };
  const answer = handoverAnswer(hp, facts);
  const facets = deliveryFacets(hp, facts);
  const travels = travelsOpen(hp, facts, packageRead);
  const proof = proofRows(hp, facts);
  const signedFiles = AUDIT_PACK_FILES.filter((f) => f.kind === 'signed').length;
  const attestedFiles = AUDIT_PACK_FILES.filter((f) => f.kind === 'attested').length;
  const fingerprint = project.auditMetadata?.inputFingerprint;
  const modelCard = project.auditMetadata?.modelCard;
  const catalog = typeof hp.sapApiCatalogVersion === 'string' && hp.sapApiCatalogVersion ? hp.sapApiCatalogVersion : null;
  const engineVersion = (typeof hp.analyzerVersion === 'string' && hp.analyzerVersion) || modelCard?.engineVersion || null;
  const hasRun = typeof project.activeRunId === 'string' && project.activeRunId.length > 0;
  const packAvailable = hasRun && Boolean(fingerprint) && !handoverBlocked;
  /** Something can go into the ZIP: code (or the key-user list), tests or documentation. */
  const somethingToPackage = parts.code || parts.tests || parts.documentation;
  /** The ZIP is the package only when nothing is missing; before that it is honestly a review version (L4). */
  const bundleLabel = answer.verdict === 'yes' ? 'Download the package' : 'Download the review version';

  /**
   * The Testing stage draws its "record the result" section only once
   * scenarios exist; before that the anchor names nothing and the link landed
   * at the top of a page with no such section. Without
   * scenarios the link leads to step 1, where they are written.
   */
  const hasScenarios = Array.isArray(project.testCases) && project.testCases.length > 0;
  const base = `/project/${projectId}`;
  const decideHref = `${base}/${REDESIGN_SEGMENT}`;
  /** Where each still-needed line is made, as a link a reader can follow. */
  const neededHref = (stage: StillNeeded['stage']) =>
    stage === 'management'
      ? decideHref
      : stage === 'delivery'
        ? '#audit-pack'
        : stage === 'testing' && isAbapCloud
          ? // ADR-075: on the ABAP Cloud route the result is recorded there.
            `${base}/testing#${hasScenarios ? 'testing-sap-result' : 'testing-write'}`
          : `${base}/${stage}`;
  // A line made on this page jumps to its section here (owner, 12.10.2026).
  const neededWhere = (stage: StillNeeded['stage']) =>
    stage === 'management' ? REDESIGN_LABEL : stage === 'delivery' ? 'On this page' : PHASES.find((p) => p.key === stage)?.label ?? stage;

  /** The state of the tools in their order (ADR-128), then the decision and the signed file. */
  const phaseStep = (key: PhaseKey): DeliveryStep => {
    const p = phases.find((x) => x.key === key)!;
    // The tests are a result only when something checked them, and not against stand-ins: a row of "Passed" strings, or
    // a run against mocks, leaves the question open.
    const done = key === 'testing' ? testingPhase.proven && !testingPhase.mock : p.done;
    return { key: key as StepKey, detail: p.state === 'stale' ? 'Out of date: made for a previous source.' : p.detail, done: done && p.state !== 'stale' };
  };
  const steps: DeliveryStep[] = [
    ...(['analyze', 'tco', 'design', 'transformation', 'documentation', 'testing'] as const).map(phaseStep),
    { key: 'decision', detail: decisionWords(hp), done: chain.find((l) => l.key === 'decision')?.provenance === 'confirmed' },
    handoverBlocked
      ? { key: 'audit-pack', detail: 'Blocked: something was made for another source', done: false, failed: true }
      : { key: 'audit-pack', detail: exportedAt ? `Sealed ${String(exportedAt).slice(0, 10)}` : 'Not sealed', done: Boolean(exportedAt) },
  ];
  const STEP_OF: Record<string, StepKey> = { source: 'analyze', run: 'analyze', tests: 'testing', economics: 'tco' };
  const placeOf = (step: StepKey) => {
    const stage: StillNeeded['stage'] = step === 'decision' ? 'management' : step === 'audit-pack' ? 'delivery' : step;
    return { label: neededWhere(stage), href: neededHref(stage) };
  };
  const page = firstPage({
    steps,
    needed: stillNeeded.map((n) => ({ key: n.key, text: n.text, step: STEP_OF[n.key] ?? (n.key as StepKey) })),
    travels,
    cases: screen.cases.length,
    unread: evidence.state === 'loading' ? [] : screen.notProven.find((g) => g.key === 'places')?.rows.map((r) => r.lines[0].lineStart) ?? [],
    keyUser,
    place: placeOf,
  });
  const decided = chain.find((l) => l.key === 'decision')?.provenance === 'confirmed';
  const folders = deliveryFolders({
    zip: somethingToPackage,
    code: keyUser ? 'key-user' : !hasGeneratedCode ? null : isAbapCloud ? 'abap' : 'node',
    codeStale,
    documentation: hasDocumentation,
    businessDocumentation: Boolean(project.businessDocumentation),
    documentationStale: docsStale,
    bpmn: parts.bpmn,
    spec: parts.spec && !specStale,
    analysis: Boolean(project.analysis),
    design: Boolean(project.solutionDesign),
    rules: screen.rules,
    costs: phases.find((p) => p.key === 'tco')?.state !== 'empty',
    decided,
    tests: hasTestSuite,
    engineCases: hasScenarios,
    testsWord: facets.find((f) => f.id === 'tests')!.value,
    slides: parts.slides,
    packWord: facets.find((f) => f.id === 'audit-pack')!.value,
    signed: hasRun && Boolean(fingerprint),
  });

  const downloadBusinessDocumentation = () => {
    if (handoverBlocked) return;
    // 3.0.21 (T08): the SOP model's elements marked where they stand, and the file's header comment.
    const sop = aiAuthorshipFactsOf(project, { documentationFromEngine: isEngineDocumentation(project.documentation) }).sop;
    const markdown = formatBusinessDocsToMarkdown(project.businessDocumentation || '', project.documentation, { ai: sop });
    const name = `${(project?.name || 'Project').replace(/\s+/g, '_')}_BusinessDocumentation.md`;
    saveAs(new Blob([sop ? withAiMarking(name, markdown, aiMarkingStatement(sop, APP_VERSION)) : markdown], { type: 'text/markdown;charset=utf-8' }), name);
  };
  const downloadDeveloperGuide = async () => {
    const evidenceRead = await readScoreEvidence(projectId as string);
    const guide = developerGuidelinesMarkdown({
      projectName: project.name,
      isAbapCloud,
      paths: null,
      findings: evidenceRead.evidence ? (evidenceRead.evidence.findings as readonly GuidelineFinding[]) : null,
      findingsUnread: evidenceRead.unread,
    });
    saveAs(new Blob([guide], { type: 'text/markdown;charset=utf-8' }), `${(project?.name || 'Project').replace(/\s+/g, '_')}_Developer_Guidelines.md`);
  };

  const present = (on: boolean) => (on ? 'true' : 'false');
  /** What the project knows about single files: their state in words, and the downloads and links they have of their own. */
  const fileExtras: Record<string, FileExtra> = {
    code: {
      data: { 'data-package-part': 'code', 'data-package-part-present': present(parts.code) },
      title: keyUser ? (
        // Roadmap 3.0.19: a key-user decision hands over the step list, not code.
        <span data-key-user-handover="">Key-user step list</span>
      ) : (
        <span data-stage-output={hasGeneratedCode ? 'generatedCode' : undefined}>
          {!hasGeneratedCode ? 'No transformed code generated' : isAbapCloud ? 'abapGit repository layout' : 'Transformed CAP structure'}
        </span>
      ),
      text: keyUser
        ? `No code: in the delivery bundle as ${KEY_USER_STEPS_PATH}, with its acceptance checks`
        : !hasGeneratedCode
          ? 'Run Transformation to produce the code this line reports on'
          : codeStale
            ? `${codeStaleWords(project)?.short ?? `Generated from ${previousBasis(project)}`}: regenerate in Transformation`
            : isAbapCloud
              ? 'ABAP Cloud packages generated, not compiled or tested. Every file a model touched says so in its header.'
              : 'TypeScript package generated, not compiled or tested',
      action: <ChipButton href={`${base}/transformation`}>Open Transformation</ChipButton>,
    },
    guide: {
      action: (
        <ChipButton icon={<Download size={16} aria-hidden={true} />} onClick={downloadDeveloperGuide}>
          Developer guide (.md)
        </ChipButton>
      ),
    },
    tests: {
      data: { 'data-package-part': 'tests', 'data-package-part-present': present(parts.tests) },
      title: (
        <span data-delivery-testing="" data-stage-output={testCaseCount > 0 ? 'testCases' : undefined}>
          {plainDash(deliveryTestingTitle(project, isAbapCloud))}
        </span>
      ),
      text:
        testCaseCount === 0
          ? 'No test suite generated, so there is nothing to verify.'
          : `${testCaseCount} scenario${testCaseCount === 1 ? '' : 's'} in the package. ${
              testingPhase.state === 'stale'
                ? `Written for ${testsPreviousBasis(project)}: regenerate in Testing`
                // ADR-094 — closed by the owner without a passing run: named, not a blocker, never a pass.
                : testingClosure.state === 'current'
                  ? closureHandoverLine(testingClosure.closure)
                  : recordedTestRun.kind === 'failed'
                    ? failureSentence(recordedTestRun.failure)
                    : outsideTests.state === 'current'
                      ? [
                          outsideShortfall(outsideTests.summary),
                          outsideTests.summary.kind === 'imported'
                            ? 'Not run here: the result was imported from your SAP system. It is on the project, not in the signed pack.'
                            : `Not run here: your statement that it ran in your SAP system (${[outsideTests.summary.system, outsideTests.summary.ranOn].filter(Boolean).join(', ')})`,
                        ].filter(Boolean).join(' ')
                      : recordedTestRun.kind === 'recorded'
                        ? recordedTestRun.counts.passed === testCaseCount
                          ? isAbapCloud ? 'ADT: every generated test returned a pass' : 'Every generated test returned a pass here, against SAP mocks, not in your SAP system'
                          : countsLine(recordedTestRun.counts)
                        : testsPassed > 0
                          ? `${testsPassed} marked as passed — no test run is on record behind these verdicts. Run the suite in Testing.`
                          : [
                              testsFailed > 0 ? `${testsFailed} marked as failed` : null,
                              testsConnectivity > 0 ? `${testsConnectivity} connectivity checks — not tests of the code` : null,
                              testsWithoutVerdict > 0 ? `${testsWithoutVerdict} without a result` : null,
                            ].filter(Boolean).join(' · ') || 'Not run yet'
            }`.replace(/\s+—\s+/g, ': '),
      action: <ChipButton href={`${base}/testing`}>Open Testing</ChipButton>,
    },
    documentation: {
      data: { 'data-package-part': 'documentation', 'data-package-part-present': present(parts.documentation) },
      title: (
        <span data-stage-output={hasDocumentation ? 'documentation' : undefined}>
          {!hasDocumentation ? 'No blueprint generated' : documentationFromCode ? 'Process documentation, read from the code' : 'Process blueprint, earlier form'}
        </span>
      ),
      text: !hasDocumentation
        ? 'Run Documentation to produce the documentation this line reports on'
        : docsStale
          ? `Written for ${previousBasis(project)}: regenerate in Documentation`
          : documentationFromCode
            ? 'Every statement with its lines'
            : 'Written by a language model from 1,000-character slices',
      action: <ChipButton href={`${base}/documentation`}>Open {DOCUMENTATION_LABEL}</ChipButton>,
    },
    business: {
      action: (
        // Blocked with the bundle that carries the same file: this documentation is not tracked by digest of its own.
        <UiButton icon={<Download size={16} aria-hidden={true} />} disabled={handoverBlocked} onClick={downloadBusinessDocumentation} data-stage-output="businessDocumentation">
          Business documentation (.md)
        </UiButton>
      ),
    },
    bpmn: {
      data: { 'data-package-part': 'bpmn', 'data-package-part-present': present(parts.bpmn) },
      title: 'Process as BPMN 2.0',
      text: signedSource
        ? 'The same steps and names as in Analyze, each with its lines. Opens in SAP Signavio, exchanged as a file. Downloaded on its own; not in the ZIP. Not signed.'
        : 'Not available: the source on this project no longer matches the one the signed run read, so the line anchors would point at other lines.',
      action: signedSource ? (
        <UiButton icon={<Download size={16} aria-hidden={true} />} onClick={downloadBpmn} disabled={handoverBlocked} data-handover-bpmn="">
          Download .bpmn
        </UiButton>
      ) : undefined,
    },
    // The requirements specification of the Design tool (ADR-078): never as proven, not in the signed pack.
    spec: {
      data: { 'data-package-part': 'spec', 'data-package-part-present': present(parts.spec) },
      title: 'Requirements specification',
      text: (
        <span data-delivery-spec="">
          {(specHandoverLine(specSummary, signedSource ? sha256Hex(signedSource.source) : null) ?? 'Not started: written in the requirements workspace of the Design tool.').replace(/\s+—\s+/g, ': ')} Not part of the
          signed audit pack, and not in the ZIP.
        </span>
      ),
      action: <ChipButton href={`/project/${encodeURIComponent(projectId as string)}/design/requirements`}>{specSummary ? 'Open the specification' : 'Start in Design'}</ChipButton>,
    },
    slides: {
      data: { 'data-package-part': 'slides', 'data-package-part-present': present(parts.slides) },
      title: 'Slides for a meeting',
      text: analysisStale ? (
        <span data-delivery-deck-blocked="">Not available: the analysis is from a previous source. Run it again in Analyze.</span>
      ) : deck ? (
        'Built from the signed run and the engine’s findings. Not signed, and not in the ZIP.'
      ) : (
        'No slides available.'
      ),
    },
  };

  /** Signed folder: its state, what it rests on, the download that seals it, and what the server answered. */
  const signedMore = (
    <>
      <p data-audit-pack-state={exportedAt ? 'sealed' : packAvailable ? 'not-sealed' : 'not-available'}>
        <b>{handoverBlocked ? 'Blocked' : !hasRun ? 'Not available: sealed only against a signed run' : exportedAt ? <>Sealed on <CcDateText value={exportedAt} format="iso" /></> : 'Not sealed yet'}</b>
      </p>
      <Actions>
        <UiButton
          variant={exportedAt ? 'ghost' : 'secondary'}
          disabled={handoverBlocked || !hasRun}
          busy={auditPackBusy}
          data-handover-audit-pack=""
          onClick={downloadAuditPack}
          icon={<Download size={20} aria-hidden={true} />}
        >
          {handoverBlocked ? 'Audit pack blocked' : exportedAt ? 'Download it again' : 'Download and seal'}
        </UiButton>
        <ActionNote data-audit-pack-use="">
          {/* Said by state, never as a promise about this download. */}
          {exportedAt
            ? 'The same signed record; a new download adds no new seal.'
            : 'The first download of this run seals it. No model is called.'}
        </ActionNote>
      </Actions>
      {auditPackError && (
        <CcMessageStrip state="error" headline="The audit pack could not be generated." announce actions={<CcButton onClick={downloadAuditPack}>Try again</CcButton>}>
          {auditPackError}
        </CcMessageStrip>
      )}
      {sealNotice?.kind === 'not-sealed' && (
        <div data-audit-pack-seal-missing="">
          <CcMessageStrip state="warning" headline="Downloaded, but not recorded as sealed." announce>
            The server records the seal only while the run the pack was made from is the active one, and it no longer is. Reload the page and download the pack again.
          </CcMessageStrip>
        </div>
      )}
      {sealNotice?.kind === 'unconfirmed' && (
        <div data-audit-pack-seal-unconfirmed="">
          <CcMessageStrip state="warning" headline="Downloaded, but the seal could not be confirmed just now." announce>
            The server could not be asked whether it recorded the seal. Reload the page to check.
          </CcMessageStrip>
        </div>
      )}
      {sealNotice?.kind === 'sealed-earlier' && (
        <div data-audit-pack-sealed-earlier="">
          <CcMessageStrip state="information" headline="Downloaded. This download did not add a new seal." announce>
            The pack for this run was sealed earlier, on <CcDateText value={sealNotice.auditPackExportedAt} format="iso" />.
          </CcMessageStrip>
        </div>
      )}
      <Definitions
        lined
        items={[
          {
            title: 'Input fingerprint',
            text: fingerprint ? (
              <span data-stage-output="auditMetadata">
                <code title={fingerprint.sha256}>SHA-256 {fingerprint.sha256.substring(0, 16)}…</code> {fingerprint.lineCount} lines · {fingerprint.objectType} · {fingerprint.fileName}
                {uploadedFiles?.length ? <span data-uploaded-files=""> {uploadWords(uploadedFiles).replace(/`/g, '')}</span> : null}
              </span>
            ) : (
              'Not recorded: run the analysis again'
            ),
          },
          { title: 'Signatures', text: 'HMAC-SHA256, and Ed25519 where the server holds a signing key; the manifest names the key' },
          { title: 'Files', text: `${AUDIT_PACK_FILES.length}: ${signedFiles} signed, ${attestedFiles} your statements sealed, 1 manifest` },
          // 3.0.23: the design target, not "Decision", which is the keep, rebuild or retire decision.
          { title: 'Design target', text: target ? `${target}, signed off${project.approvedBy ? ` by ${project.approvedBy}` : ''}, in the pack as your statement` : 'Awaiting sign-off' },
          {
            // Roadmap 1.2 — no default model id where the card names none.
            title: 'Model',
            text: modelCard?.model
              ? `${modelCard.model} · ${modelCard.byokUsed ? 'own key' : 'platform key'}`
              : modelCard?.modelParticipation === 'none'
                ? 'No model took part in the signed analysis'
                : modelCard?.modelParticipation === 'narrative'
                  ? 'Narrative origin not established'
                  : 'Not recorded',
          },
          { title: 'Last sealed', text: exportedAt ? <CcDateText value={exportedAt} format="iso" /> : 'Never' },
        ]}
      />
      <Fold title={`The ${AUDIT_PACK_FILES.length} files`}>
        <LineList
          data-pack-files=""
          items={AUDIT_PACK_FILES.map((f) => ({
            key: f.path,
            text: (
              <>
                <code>{f.path}</code>
                {f.what.replace(/\s+—\s+/g, ': ')} · {f.kind === 'signed' ? 'signed' : f.kind === 'attested' ? 'sealed, your word' : 'carries the signature'}
              </>
            ),
          }))}
        />
      </Fold>
    </>
  );

  const slidesMore =
    !analysisStale && deck ? (
      <>
        {detection.error && (
          <CcMessageStrip state="warning" headline="Findings could not be determined for this source">
            The slides show no verdict, not a clean one.
            <span className="block mt-1">
              Check the source in Analyze and run the analysis again; if it happens again, write to{' '}
              <WordLink href="mailto:info@clean-core.io">info@clean-core.io</WordLink> with the project name.
            </span>
            {/* The raw error is for whoever debugs it, not for the board (UX-090). */}
            <details className="mt-2">
              <summary className="cursor-pointer cc-text-meta">Technical details</summary>
              <span className="block mt-1 font-cc-mono cc-text-meta font-medium break-all">{detection.error}</span>
            </details>
          </CcMessageStrip>
        )}
        <div id="presentation-preview">
          <PresentationViewer data={deck} />
        </div>
      </>
    ) : null;

  const notices = (
    <>
      {bundleError && (
        <CcMessageStrip state="error" headline={bundleError} announce actions={<CcButton onClick={downloadZip}>Try again</CcButton>}>
          Nothing was downloaded.
        </CcMessageStrip>
      )}
      {rejectedPaths && (
        <div data-bundle-rejected="">
          <CcMessageStrip state="error" headline="Bundle refused" announce>
            <span className="block">
              The generated package names {rejectedPaths.length === 1 ? 'a file' : `${rejectedPaths.length} files`} that would be written outside the archive when it is unpacked. Nothing was
              downloaded. Run the transformation again and check the source it was generated from.
            </span>
            <span className="block mt-2">
              <WordLink href={`${base}/transformation`} data-bundle-rejected-link="">
                Open the Transformation stage
              </WordLink>
            </span>
            <ul className="list-disc pl-4 mt-2 space-y-1">
              {rejectedPaths.map((r) => (
                <li key={r.path}>
                  <code className="font-cc-mono break-all">{r.path}</code>: {r.reason}
                </li>
              ))}
            </ul>
          </CcMessageStrip>
        </div>
      )}
    </>
  );

  const importSteps: ReactNode[] = [
    'Check the package first, on the check page or offline. A changed file is no longer what was checked.',
    ...(packageRead.incomplete
      ? [
          <span key="blockers" data-import-blockers="">
            <b>Close the blockers.</b> {packageRead.incomplete.line}. {isAbapCloud ? 'Until then objects do not activate in the test client, or the run ends at these methods.' : 'Until then the build, the tests or the calls of these functions fail.'}
            <LineList
              items={[
                ...packageRead.incomplete.blockers.slice(0, 10).map((b) => ({ key: `${b.unitId ?? 'frame'}`, text: blockerLine(b) })),
                ...(packageRead.incomplete.blockers.length > 10 ? [{ key: 'more', text: `and ${packageRead.incomplete.blockers.length - 10} more, in the package’s README` }] : []),
              ]}
            />
          </span>,
        ]
      : []),
    ...(isAbapCloud
      ? [
          'Read the first page and the check report.',
          <React.Fragment key="abapgit">
            <b>Import with abapGit</b>: create an empty package in the development system, choose New offline repository and import the ZIP. The repository settings are in <code>.abapgit.xml</code>.
          </React.Fragment>,
          'Activate the code and correct what SAP reports. STATUS.md says what is written, what is only a frame and what is missing.',
          'Run ABAP Unit in your system and bring the result file back in Testing.',
        ]
      : [
          <React.Fragment key="build">
            Build it with <code>npm install</code> and <code>npm run build</code>, as the package’s own checks do.
          </React.Fragment>,
          <React.Fragment key="test">
            Run the tests with <code>npm test</code>.
          </React.Fragment>,
        ]),
    'Transport it through your own landscape and its approvals.',
  ];

  const happened = (
    <>
      {timeline.length === 0 ? (
        <p>No dated event is on record.</p>
      ) : (
        <Definitions
          items={timeline.map((e) => ({
            title: <CcDateText value={e.at} format="iso" />,
            text: (
              <>
                {e.sentence}
                {e.account ? ` (${e.account})` : ''}
              </>
            ),
          }))}
        />
      )}
      <p>
        <b>Who confirmed what</b>
      </p>
      <LineList
        data-confirmations=""
        items={
          confirmations.length === 0
            ? [{ key: 'none', text: 'Nobody has confirmed anything on this project yet.' }]
            : confirmations.map((c, i) => ({ key: `${c.what}-${i}`, text: <>{c.what}: {c.account}{c.at ? <> · <CcDateText value={c.at} format="iso" /></> : null}</> }))
        }
      />
      <p>A confirmation is the signed-in account’s self-declaration, not an organisational mandate.</p>
      <p>
        <b>What this rests on</b>
      </p>
      <div data-delivery-built-on="">
        <Definitions
          items={[
            { title: 'Signed analysis', text: hasRun ? <code>{String(project.activeRunId).slice(0, 12)}…</code> : 'None' },
            { title: 'Source', text: fingerprint ? `${fingerprint.fileName} · ${fingerprint.lineCount} lines` : 'Not recorded' },
            // The revision key carries a hash; the screen says what it means (machine-strings guard).
            { title: 'Engine', text: `${engineVersion ?? 'not recorded'}${catalog ? ` · catalog ${catalogForReader(catalog)}` : ''}` },
            { title: 'Model', text: modelCard?.model ? `${modelCard.model} · ${modelCard.byokUsed ? 'own key' : 'platform key'}` : modelCard?.modelParticipation === 'none' ? 'No model' : 'Not recorded' },
            { title: 'Target', text: target ? `${target}, your statement` : 'Not signed off' },
          ]}
        />
      </div>
    </>
  );

  /** One main action: the package while there is one to take; the seal when it is all that is missing; else the next tool. */
  const seeFirst = (
    <UiButton variant="secondary" jump="before-go-live" icon={<FileText size={20} aria-hidden={true} />}>
      {nextStep.kind === 'blocked' ? 'See what blocks it' : 'See the first page'}
    </UiButton>
  );
  const mainAction =
    nextStep.kind === 'blocked' ? null : nextStep.kind === 'seal' ? (
      <UiButton variant="primary" account onClick={downloadAuditPack} busy={auditPackBusy} data-handover-next-download="" icon={<Download size={20} aria-hidden={true} />}>
        Download and seal the audit pack
      </UiButton>
    ) : nextStep.kind === 'none' || somethingToPackage ? (
      <UiButton variant="primary" account onClick={downloadZip} busy={bundleBusy} data-handover-next-download={nextStep.kind === 'none' ? '' : undefined} icon={<Download size={20} aria-hidden={true} />}>
        {bundleLabel}
      </UiButton>
    ) : (
      <UiButton variant="primary" href={nextStep.href} iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
        {nextStep.action}
      </UiButton>
    );
  const words = (s: string) => s.replace(/\s+—\s+/g, ': ');

  return (
    <StageFrame stage="delivery">
      <StageHeader opening stage="delivery" tools={{ steps: phases, current: 'delivery' }} project={project} />

      <StaleNotice {...handoverNotice(project)} />

      <DeliveryView
        opening={{ ...deliveryOpening(answer, { any: somethingToPackage, code: hasGeneratedCode }), verdict: answer.verdict }}
        actions={
          <>
            {mainAction}
            {seeFirst}
          </>
        }
        next={{
          kind: nextStep.kind,
          note:
            nextStep.kind === 'none' ? (
              <>
                <b>Nothing blocks the handover.</b> {words(nextStep.reason)} One ZIP for whoever imports it; the signed file, for whoever checks it, is in the folder Signed analysis.
              </>
            ) : (
              <>
                <b>{words(nextStep.headline)}.</b> {words(nextStep.reason)}{' '}
                {nextStep.kind === 'open' && somethingToPackage ? <WordLink href={nextStep.href}>{nextStep.action}</WordLink> : null}
              </>
            ),
        }}
        facts={deliveryFacts({
          lines: fingerprint?.lineCount ?? null,
          analyzed: hasRun,
          code: keyUser ? 'key-user' : hasGeneratedCode ? 'draft' : null,
          decision: decided ? decisionWords(hp).replace(/^Confirmed\s*—\s*/, '').replace(/^./, (c) => c.toUpperCase()) : null,
          signed: hasRun && Boolean(fingerprint),
          sealedOn: exportedAt ? formatTextDate(exportedAt) : null,
        })}
        program={program}
        page={page}
        nothingOpen={stillNeeded.length === 0 ? 'Nothing blocks the handover.' : undefined}
        folders={folders}
        files={fileExtras}
        more={{ signed: signedMore, slides: slidesMore }}
        foot={
          <>
            {somethingToPackage ? (
              <UiButton variant="primary" onClick={downloadZip} disabled={handoverBlocked} busy={bundleBusy} data-handover-bundle="" icon={<Download size={20} aria-hidden={true} />}>
                {handoverBlocked ? 'Blocked: see the first page' : bundleLabel}
              </UiButton>
            ) : null}
            <ActionNote data-bundle-contents="">
              {!somethingToPackage
                ? 'Nothing to put in a ZIP yet: code, tests and documentation are made in Transformation, Documentation and Testing.'
                : keyUser
                  ? // Roadmap 3.0.19: no code on a key-user route — the step list is what the bundle carries.
                    `One ZIP: the key-user step list (${KEY_USER_STEPS_PATH}) with its acceptance checks and the documentation, with STATUS.md and a manifest. Built in your browser, no model call, not signed.`
                  : // Says what the ZIP holds now, not what a finished project's would (UX review 22.11.2026, Q6).
                    `${bundleContentsLine({ code: hasGeneratedCode, tests: hasTestSuite, documentation: Boolean(project.documentation) })} No model call.${answer.verdict === 'yes' ? '' : ' Until nothing blocks the handover, it is a review version.'}`}
            </ActionNote>
          </>
        }
        notices={bundleError || rejectedPaths ? notices : undefined}
        proof={proof}
        chain={{ links: chain.map((l) => ({ key: l.key, state: l.state, text: linkInWords(l) })), pack: packChainRows(hp, packChain) }}
        importLead={keyUser ? 'There is no code to import: a key user follows the step list in the system.' : 'For a developer, and only into a development system. The code is a draft. This page records none of these steps.'}
        importSteps={importSteps}
        happened={happened}
        happenedNote={timeline.length > 0 ? `${timeline.length} ${timeline.length === 1 ? 'event' : 'events'}` : 'no dated event'}
        closing={
          decided
            ? { title: 'Let others look at it', text: INVITE_WORDS, actions: <InviteButton projectId={projectId as string} project={project} primary /> }
            : {
                title: 'What is missing now is a decision',
                text: `Or let others look first. ${INVITE_WORDS}`,
                actions: (
                  <>
                    <InviteButton projectId={projectId as string} project={project} />
                    <UiButton variant="primary" href={decideHref} iconEnd={<ArrowRight size={20} aria-hidden={true} />}>
                      Go to {REDESIGN_LABEL}
                    </UiButton>
                  </>
                ),
              }
        }
      />
      <StageFooter />
      <SourceDialog source={project.legacyCode} fileName={fingerprint?.fileName} />

      <CcToast open={toast !== null} onDismiss={closeToast}>{toast}</CcToast>
    </StageFrame>
  );
}

const INVITE_WORDS = 'An invitation goes to one e-mail address, shows the project and its code, and can be withdrawn at any time.';
