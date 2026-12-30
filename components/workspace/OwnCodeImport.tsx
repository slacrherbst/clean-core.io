'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { serverTimestamp, updateDoc } from 'firebase/firestore';
import { createWithinCeiling } from '@/lib/write-ceiling';
import {
  ClipboardPaste, Database, FileUp, FlaskConical, MonitorCheck, PencilLine, Play, ScanSearch, Tag, Trash2,
} from 'lucide-react';
import { getAuth, getDb, handleFirestoreError, OperationType } from '@/lib/firebase';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { describeRunCost } from '@/lib/run-cost';
import { runsAreSelfFunded } from '@/lib/run-quota-rule';
import { personalDataHintKey, scanForPersonalDataHints } from '@/lib/personal-data-hints';
import { isUnchangedShippedExample } from '@/lib/shipped-example-fingerprint';
import {
  OWN_CODE_MAX_SOURCE_BYTES,
  assembleOwnCode,
  assemblyReady,
  issueIsError,
  readSourceBytes,
  type OwnCodeFile,
  type OwnCodeRow,
} from '@/lib/own-code-import';
import { readUploadedFile } from '@/lib/own-code-zip';
import { mergeCustomerTexts, storeCustomerTexts } from '@/lib/customer-texts-client';
import { leaveOwnCodeHandoff } from '@/lib/own-code-handoff';
import { pastedFileName, takeHomeStart } from '@/lib/home-start-handoff';
import {
  wt,
  addNamesWho,
  addSummaryWho,
  ownCodeStartNext,
  ownCodeAttention,
  ownCodeChecked,
  ownCodeDropLimit,
  ownCodeFilesAdded,
  ownCodeIssueText,
  ownCodeRemove,
  ownCodeRowMeta,
  ownCodeTooLarge,
} from '@/lib/workspace-messages';
import { TrustFold, TrustPledge } from '@/components/TrustBeforeUpload';
import AutoStepsNotice from '@/components/AutoStepsNotice';
import { runModelCallNotice } from '@/lib/legal/run-notice';
import PersonalDataHints from '@/components/PersonalDataHints';
import TargetEditionChoice, { targetEditionTitle, type TargetEdition } from '@/components/TargetEditionChoice';
import { leaveStartRelease } from '@/lib/start-release-handoff';
import { autoStepsNoticeValues } from '@/lib/auto-steps-notice';
import StarterExamples, { exampleObject, type ExampleItem } from '@/components/StarterExamples';
import {
  Card, Closing, Counts, DropField, FieldError, Fold, FoldList, FootNotes, Hint, IconRows, Opening, Page, PageTop, PlainText, Section,
  Segmented, SourceList, SplitCard, Strip, SwitchLine, TextArea, TextField, UiButton, WordLink,
} from '@/components/ui393';
import { NAMING_ASKED_IN_THIS_BUILD, NAMING_PAUSED_REASON } from '@/lib/process-naming';

/**
 * "Add a program" (3.9.3): the program, the SAP system, what the start does, and one start button, on one page. A file,
 * pasted code and an example are three tabs of the first card; both addresses (`/admin/new-project` and
 * `/admin/new-project/upload`) show this page.
 *
 * **No project exists until "Start analysis".** The files are read, checked and counted in the browser
 * (`lib/own-code-import.ts`) and the project is written once, with its name and its source, when the reader starts.
 * Analyze then holds the run, exactly as for every other source.
 *
 * Everything the page says about cost comes from `lib/run-cost.ts`, about the model from `GET /api/model-stages`, about
 * trust from `lib/trust-claims.ts` (through `TrustBeforeUpload`), and every figure in "What will be read" from the
 * engine's own readers over the very text that will be stored.
 */

type From = 'file' | 'paste' | 'example';

let fileSeq = 0;

const INTRO_STORAGE_KEY = 'cc.newProject.introSeen';

function readIntroSeen(): boolean {
  try {
    return window.localStorage.getItem(INTRO_STORAGE_KEY) === 'yes';
  } catch {
    return false;
  }
}

function markIntroSeen(): void {
  try {
    window.localStorage.setItem(INTRO_STORAGE_KEY, 'yes');
  } catch {
    /* private window or blocked site data: the introduction opens again, which is fine */
  }
}

function readOne(file: File): Promise<OwnCodeFile> {
  return readUploadedFile(file, `f${++fileSeq}`);
}

/** One uploaded file with everything its check found. */
function fileRow(row: OwnCodeRow, onRemove: () => void) {
  const lines = row.sources.reduce((n, s) => n + s.lines, 0);
  const errors = row.issues.filter(issueIsError);
  const notes = row.issues.filter((i) => !issueIsError(i));
  return {
    key: row.id,
    ok: row.state !== 'error',
    name: row.name,
    text: (
      <>
        {row.used.length > 0 ? `${ownCodeRowMeta(row.sources.length, lines, row.zip)}. ` : null}
        {row.state === 'ok' || (errors.length === 0 && row.used.length > 0) ? `${ownCodeChecked(row.used.map((s) => s.object))} ` : null}
        {[...errors, ...notes].map((issue, i) => (
          <span key={`${issue.kind}-${i}`} data-own-code-issue={issue.kind}>
            {ownCodeIssueText(issue)}{' '}
          </span>
        ))}
      </>
    ),
    side: (
      <UiButton onClick={onRemove} label={ownCodeRemove(row.name)} data-own-code-remove={row.name}>
        {wt('add.remove')}
      </UiButton>
    ),
    data: { 'data-own-code-file': row.name, 'data-state': row.state },
  };
}

export default function OwnCodeImport({ intro }: {
  /** What clean core means and where the evidence comes from, for the last fold (`NewProjectIntro`). */
  intro?: React.ReactNode;
}) {
  const router = useRouter();
  const { profile, loading: profileLoading } = useUserProfile();
  const model = useModelAvailability();
  const [user, setUser] = useState<User | null>(null);
  /** `null` until the reader types; until then the name follows the program. */
  const [typedName, setTypedName] = useState<string | null>(null);
  const [files, setFiles] = useState<OwnCodeFile[]>([]);
  const [reading, setReading] = useState(0);
  const [from, setFrom] = useState<From>('file');
  /** The example the reader took, with its source; it is the program while the example tab is open. */
  const [taken, setTaken] = useState<{ item: ExampleItem; file: OwnCodeFile } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The edition the first run is assessed against — asked before the start. */
  const [edition, setEdition] = useState<TargetEdition>('private');
  /** The Private Edition release the first run reads; `''` reads SAP's latest list. */
  const [release, setRelease] = useState('');
  /** The project exists but its target was not saved — not "nothing created". */
  const [targetError, setTargetError] = useState<string | null>(null);
  const [personalDataAckFor, setPersonalDataAckFor] = useState('');
  const [namingSaving, setNamingSaving] = useState(false);
  const [namingError, setNamingError] = useState('');
  const [startTried, setStartTried] = useState(false);
  // The introduction stands open the first time and is one line after it was closed (DESIGN.md §6.1.1).
  const [introOpen, setIntroOpen] = useState(false);
  useEffect(() => setIntroOpen(!readIntroSeen()), []);
  const onIntroToggle = (open: boolean) => {
    if (!open && introOpen) markIntroSeen();
    setIntroOpen(open);
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState('');

  useEffect(() => onAuthStateChanged(getAuth(), setUser), []);

  const example = from === 'example' ? taken : null;
  const staged = useMemo(() => (from === 'example' ? (taken ? [taken.file] : []) : files), [from, taken, files]);
  const assembly = useMemo(() => assembleOwnCode(staged), [staged]);
  const ready = assemblyReady(assembly);

  // A name the reader has not typed follows the program; theirs wins once typed.
  const nameTouched = typedName !== null;
  const name = typedName ?? (example ? exampleObject(example.item) : assembly.main ? assembly.main.object : '');

  // An unchanged shipped starter example is the product's own text, not the
  // reader's, and skips the hint; one changed character and it is theirs
  // (roadmap 3.0.17 (4), lib/shipped-example-fingerprint.ts).
  const hints = useMemo(
    () => (ready && !isUnchangedShippedExample(assembly.source) ? scanForPersonalDataHints(assembly.source) : []),
    [ready, assembly.source],
  );
  const hintKey = personalDataHintKey(hints);
  const hintsAcknowledged = hintKey !== '' && personalDataAckFor === hintKey;
  const hintsPending = hints.length > 0 && !hintsAcknowledged;

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const chosen = Array.from(list);
    if (chosen.length === 0) return;
    setError(null);
    setReading((n) => n + 1);
    try {
      const read = await Promise.all(chosen.map(readOne));
      setFiles((prev) => [...prev, ...read]);
    } finally {
      setReading((n) => n - 1);
    }
  }, []);

  // What the home page handed over (H-O11): the file the reader dropped or
  // chose there is read here as if it had been dropped here; "Paste the code"
  // opens the paste tab. Taken once (`lib/home-start-handoff.ts`).
  useEffect(() => {
    const handoff = takeHomeStart();
    if (!handoff) {
      const wanted = window.location.hash.slice(1);
      if (wanted === 'paste' || wanted === 'example') setFrom(wanted);
      return;
    }
    if (handoff.target) {
      setEdition(handoff.target.edition);
      setRelease(handoff.target.release);
    }
    if (handoff.kind === 'files') void addFiles(handoff.files);
    else setFrom('paste');
  }, [addFiles]);

  // An example is read like a file, by the same reader and the same checks.
  const takeExample = useCallback((item: ExampleItem, code: string) => {
    const object = exampleObject(item);
    const bytes = new TextEncoder().encode(code);
    const { source, issues } = readSourceBytes(`${object}.abap`, bytes);
    setTypedName(null);
    setTaken({ item, file: { id: `e${++fileSeq}`, name: `${object}.abap`, bytes: bytes.length, zip: false, sources: source ? [source] : [], issues } });
  }, []);

  const addPasted = useCallback(() => {
    const text = pasted.trim();
    if (!text) return;
    void addFiles([new File([text], pastedFileName(text), { type: 'text/plain' })]);
    setPasted('');
  }, [pasted, addFiles]);

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const selfFunded = runsAreSelfFunded(profile);
  // The start signs the engine's reading (ADR-072) and, when the account's
  // analysis stage is on and a key is available, asks the model for the
  // narrative of that same run (owner decision 03.10.2026). What it costs is the
  // run's, said here before the click, with whether the model is called.
  // Legal review 06.11.2026 (item 3): the main switch "Automatic AI steps" off
  // means no narrative and no model call for that first run (`hooks/useStartRun.ts`).
  const startCallsModel = model.enabled('analyze') && model.autoModelSteps;
  // The notice at the button (legal review 06.11.2026, B5/N2): the consent text
  // `startRun.modelCall` with the provider of the key, or `noModelCall`.
  const startNotice = runModelCallNotice({ callsModel: startCallsModel, provider: model.provider, lang: 'en' });
  const cost = describeRunCost({
    profile,
    metered: true,
    callsModel: startCallsModel,
    provider: model.known ? model.provider : undefined,
    starterExample: example?.item.kind === 'example' ? example.item.example.name : undefined,
  });
  const trimmedName = name.trim();
  const nameMissing = trimmedName.length === 0;

  const start = useCallback(async () => {
    setStartTried(true);
    if (busy || !user || !ready || nameMissing || hintsPending || cost.blocked) return;
    setBusy(true);
    setError(null);
    try {
      const docRef = await createWithinCeiling(getDb(), 'projects', user.uid, {
        name: trimmedName.slice(0, 254),
        status: 'uploaded',
        legacyCode: assembly.source,
        userId: user.uid,
        createdAt: serverTimestamp(),
        ...(example ? { fromExample: true } : {}),
      });
      // The target the start's run is signed against. The create rule takes no
      // `s4Deployment`; the owner's update does (firestore.rules).
      try {
        await updateDoc(docRef, { s4Deployment: edition });
      } catch (err) {
        console.error('[OwnCodeImport] target system not saved', err);
        setTargetError('The project was created, but its target system could not be saved. Open it from My workspace and choose the target in Analyze.');
        setBusy(false);
        return;
      }
      // 3.1.0 (H5b): the customer's dictionary texts of an abapGit upload stay with the project — best effort: without
      // them the Business view reads as it does for a source without a package.
      const customerTexts = mergeCustomerTexts(staged.map((f) => f.customerTexts));
      if (customerTexts && !(await storeCustomerTexts(docRef.id, customerTexts))) {
        console.error('[OwnCodeImport] customer texts not stored');
      }
      leaveOwnCodeHandoff({
        projectId: docRef.id,
        personalDataKey: hintKey,
        ...(assembly.main?.file ? { fileName: assembly.main.file.split('/').pop() } : {}),
      });
      // Analyze in the Business view (plan AB-2, ADR-109): it signs the
      // engine's reading at once, so the map stands (ADR-072); today's Analyze
      // page (IT) takes the handoff above for a later run, so nothing is asked
      // twice.
      // The release is not a field the browser may write; the first run
      // carries it (`lib/start-release-handoff.ts`), as Change target does.
      leaveStartRelease(docRef.id, edition === 'private' ? release : '');
      // The project's entry since AB-2 (ADR-109): Analyze, Business view, which signs the engine's reading at once.
      router.push(`/project/${docRef.id}/analyze?first=1`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'projects');
      setError(err instanceof Error ? err.message : wt('ownCode.createFailed'));
      setBusy(false);
    }
  }, [busy, user, ready, nameMissing, hintsPending, cost.blocked, trimmedName, assembly.source, assembly.main, hintKey, router, edition, release, staged, example]);

  const toggleNaming = useCallback(
    async (next: boolean) => {
      setNamingError('');
      setNamingSaving(true);
      try {
        const current = getAuth().currentUser;
        if (!current) throw new Error(wt('ownCode.namesSaveFailed'));
        const res = await fetch('/api/model-stages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await current.getIdToken()}` },
          body: JSON.stringify({ stages: { naming: next } }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(body.error || wt('ownCode.namesSaveFailed'));
        await model.refresh();
      } catch (err) {
        setNamingError(err instanceof Error ? err.message : wt('ownCode.namesSaveFailed'));
      } finally {
        setNamingSaving(false);
      }
    },
    [model],
  );

  if (profileLoading) {
    return (
      <Page>
        <PlainText role="status">{wt('newProject.loading')}</PlainText>
      </Page>
    );
  }

  // Every signed-in account since roadmap 3.0.1 (ADR-061).
  if (!profile) {
    return (
      <Page>
        <PageTop title={wt('newProject.signInTitle')} sub={wt('newProject.signInBody')} />
      </Page>
    );
  }

  const counts = assembly.counts;
  const namingOn = model.known ? model.keyAvailable && model.stages.naming : true;
  const namingAvailable = !model.known || model.keyAvailable;
  const attentionRows = assembly.attention;
  const startDisabled = busy || !user || !ready || nameMissing || hintsPending || cost.blocked || reading > 0;
  const company = autoStepsNoticeValues(model.provider).model;
  const figure = (n: number | undefined) => (counts && n !== undefined ? n.toLocaleString('en') : '–');
  const names = counts ? [...new Set([...assembly.objects, ...counts.tablesRead, ...counts.tablesWritten])] : [];

  const closingTitle =
    attentionRows.length > 0
      ? ownCodeAttention(attentionRows.length)
      : assembly.tooLarge || assembly.blocked || cost.blocked
        ? wt('add.cannotStart')
        : !ready
          ? wt('add.toStart')
          : nameMissing
            ? wt('add.toName')
            : hintsPending
              ? wt('add.toRead')
              : wt('add.ready');

  return (
    <Page data-cc-own-code="" data-cc-new-project="">
      <Opening
        eyebrow={wt('add.eyebrow')}
        title={wt('add.title')}
        lead={wt('add.lead')}
        actions={
          <>
            <UiButton variant="primary" icon={<FileUp size={20} aria-hidden={true} />} jump="program">
              {wt('add.go')}
            </UiButton>
            <UiButton
              variant="secondary"
              jump="program"
              onClick={() => setFrom('example')}
            >
              {wt('add.example')}
            </UiButton>
          </>
        }
        factsTitle={wt('add.factsTitle')}
        facts={[
          { icon: <MonitorCheck size={20} aria-hidden={true} />, title: wt('add.fact.checked'), text: wt('add.fact.checkedText') },
          { icon: <Database size={20} aria-hidden={true} />, title: wt('add.fact.stored'), text: wt('add.fact.storedText') },
          { icon: <ScanSearch size={20} aria-hidden={true} />, title: wt('add.fact.read'), text: wt('add.fact.readText') },
          { icon: <Trash2 size={20} aria-hidden={true} />, title: wt('add.fact.deleted'), text: wt('add.fact.deletedText') },
        ]}
      />

      {/* C14 (3.0.21, A10): once per account, before the first own project:
          what runs by itself on opening it, with the switch to turn it off. */}
      <AutoStepsNotice model={model} />

      <Section id="program" title={wt('add.program')} sub={wt('add.programSub')}>
        <SplitCard
          side={
            <>
              <h3>{wt('add.read')}</h3>
              <Hint>{!counts ? wt('add.readEmpty') : example ? wt('add.readExample') : wt('add.readChecked')}</Hint>
              <Counts
                data-own-code-counts={counts ? '' : 'empty'}
                items={[
                  { label: wt('ownCode.figLines'), value: figure(counts?.lines), data: { 'data-own-code-figure': 'lines' } },
                  { label: wt('ownCode.figObjects'), value: figure(assembly.objects.length), data: { 'data-own-code-figure': 'objects' } },
                  { label: wt('ownCode.figRoutines'), value: figure(counts?.routines), data: { 'data-own-code-figure': 'routines' } },
                  { label: wt('ownCode.figTablesRead'), value: figure(counts?.tablesRead.length), data: { 'data-own-code-figure': 'tables-read' } },
                  { label: wt('ownCode.figTablesWritten'), value: figure(counts?.tablesWritten.length), data: { 'data-own-code-figure': 'tables-written' } },
                ]}
              />
              {counts && assembly.missing.length > 0 ? (
                <Hint>
                  <span data-own-code-missing="">
                    {wt('ownCode.notDeterminedLead')} <code>{assembly.missing.join(', ')}</code>
                  </span>
                </Hint>
              ) : null}
              {names.length > 0 ? (
                <Hint>
                  <details>
                    <summary>{wt('add.readNames')}</summary>
                    <code>{names.join(', ')}</code>
                  </details>
                </Hint>
              ) : null}
              <TextField
                label={wt('ownCode.name')}
                required
                hint={wt('ownCode.nameHelp')}
                error={(nameTouched || startTried) && nameMissing ? wt('ownCode.nameMissing') : undefined}
                value={name}
                maxLength={254}
                onChange={setTypedName}
                data-own-code-name=""
              />
            </>
          }
        >
          <Segmented<From>
            label={wt('add.from')}
            dataName="start-choice"
            value={from}
            onChange={setFrom}
            options={[
              { value: 'file', label: <><FileUp aria-hidden={true} />{wt('add.fromFile')}</> },
              { value: 'paste', label: <><ClipboardPaste aria-hidden={true} />{wt('add.fromPaste')}</> },
              { value: 'example', label: <><FlaskConical aria-hidden={true} />{wt('add.fromExample')}</> },
            ]}
          />
          {from === 'file' ? (
            <>
              <DropField
                data-own-code-drop=""
                title={wt('ownCode.drop')}
                text={ownCodeDropLimit(OWN_CODE_MAX_SOURCE_BYTES)}
                onFiles={(list) => void addFiles(list)}
                actions={
                  <UiButton variant="primary" onClick={() => inputRef.current?.click()} data-own-code-choose="">
                    {wt('ownCode.choose')}
                  </UiButton>
                }
              />
              <input
                ref={inputRef}
                type="file"
                multiple
                accept=".abap,.txt,.zip"
                aria-label={wt('ownCode.drop')}
                className="hidden"
                data-own-code-input=""
                onChange={(e) => {
                  if (e.target.files) void addFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </>
          ) : null}
          {from === 'paste' ? (
            <div data-own-code-paste="">
              <TextArea
                label={wt('ownCode.pasteLabel')}
                hint={wt('ownCode.pasteHelp')}
                value={pasted}
                onChange={setPasted}
                rows={10}
                mono
                spellCheck={false}
              />
              <Hint>
                <UiButton variant="secondary" onClick={addPasted} disabled={pasted.trim() === ''} data-own-code-paste-add="">
                  {wt('ownCode.pasteAdd')}
                </UiButton>
              </Hint>
            </div>
          ) : null}
          {from === 'example' ? (
            <div data-new-project-examples="">
              <Hint>{wt('add.examplesNote')}</Hint>
              {user ? (
                <StarterExamples userId={user.uid} account={profile} variant="take" taken={taken?.item.key ?? null} onTake={takeExample} />
              ) : null}
            </div>
          ) : null}
          {reading > 0 ? <PlainText role="status">{wt('ownCode.reading')}</PlainText> : null}
          {from !== 'example' && assembly.rows.length > 0 ? (
            <div aria-live="polite" data-own-code-count="">
              <SourceList label={ownCodeFilesAdded(assembly.rows.length)} items={assembly.rows.map((row) => fileRow(row, () => removeFile(row.id)))} />
            </div>
          ) : null}
        </SplitCard>

        {hints.length > 0 ? (
          <PersonalDataHints
            id="own-code-personal-data"
            hints={hints}
            acknowledged={hintsAcknowledged}
            onAcknowledge={(next) => setPersonalDataAckFor(next ? hintKey : '')}
          />
        ) : null}
      </Section>

      <Section id="target" title={wt('add.system')} sub={wt('add.systemSub')}>
        <Card pad>
          <TargetEditionChoice value={edition} onChange={setEdition} disabled={busy} release={release} onReleaseChange={setRelease} />
        </Card>
      </Section>

      <Section id="start-does" title={wt('add.does')} sub={wt('add.doesSub')}>
        <IconRows
          label={wt('add.does')}
          columns={[wt('add.col.what'), wt('add.col.who'), wt('add.col.counted')]}
          widths={[1.1, 1.2, 1.3]}
          rows={[
            {
              key: 'engine',
              icon: <ScanSearch size={20} aria-hidden={true} />,
              cells: [
                wt('add.engine'),
                wt('add.engineWho'),
                <span key="c" data-own-code-paid={selfFunded ? 'own-key' : 'free'}>
                  <span data-own-code-paid-statement="">{selfFunded ? wt('ownCode.payOwnKey') : cost.quota}</span>
                  {selfFunded ? '. ' : ' '}
                  <span data-own-code-same-source="">{wt('add.sameSource')}</span>
                </span>,
              ],
            },
            {
              key: 'narrative',
              icon: <PencilLine size={20} aria-hidden={true} />,
              cells: [wt('add.summary'), startCallsModel ? addSummaryWho(company) : wt(namingAvailable ? 'ownCode.narrativeOff' : 'ownCode.narrativeNoKey'), wt('add.notCounted')],
              none: !startCallsModel,
            },
            {
              key: 'naming',
              icon: <Tag size={20} aria-hidden={true} />,
              cells: [
                <React.Fragment key="w">
                  {wt('add.names')}
                  <SwitchLine
                    label={namingOn ? wt('add.on') : wt('add.off')}
                    name={wt('ownCode.namesSwitch')}
                    checked={namingOn}
                    disabled={!namingAvailable || namingSaving || !model.known}
                    onChange={(next) => void toggleNaming(next)}
                    data-own-code-naming=""
                  />
                  {namingError ? <FieldError>{namingError}</FieldError> : null}
                </React.Fragment>,
                // 3.0.21: while the business names are paused the switch keeps its setting and says so in one sentence.
                !NAMING_ASKED_IN_THIS_BUILD ? NAMING_PAUSED_REASON : !namingAvailable ? wt('ownCode.namesNoKey') : namingOn ? addNamesWho(company) : wt('add.namesOff'),
                wt('add.notCounted'),
              ],
              none: !NAMING_ASKED_IN_THIS_BUILD || !namingOn,
            },
          ]}
        />
        <FoldList>
          <Fold title={wt('add.ownKey')}>
            <p>
              {selfFunded ? wt('ownCode.payOwnKeyOn') : wt('ownCode.payOwnKeyOffBefore')}{' '}
              <WordLink href="/settings#own-key" data-own-code-settings="">
                {wt('ownCode.payOwnKeyOffLink')}
              </WordLink>
              .
            </p>
          </Fold>
          <TrustFold />
          {intro ? (
            <Fold title={wt('add.newToCleanCore')} open={introOpen} onToggle={onIntroToggle} data-new-project-intro={introOpen ? 'open' : 'folded'}>
              {intro}
            </Fold>
          ) : null}
        </FoldList>
      </Section>

      {error ? (
        <Strip tone="error" title={wt('ownCode.nothingCreated')} announce>
          {error}
        </Strip>
      ) : null}
      {targetError ? (
        <Strip tone="error" announce>
          {targetError}
        </Strip>
      ) : null}

      <Closing
        data-own-code-footer=""
        title={closingTitle}
        text={
          <>
            {attentionRows.length > 0 ? (
              <span data-own-code-attention="">{attentionRows.map((r) => r.name).join(', ')}. </span>
            ) : assembly.tooLarge ? (
              <span data-own-code-too-large="">{ownCodeTooLarge(assembly.bytes, OWN_CODE_MAX_SOURCE_BYTES)} </span>
            ) : assembly.blocked ? (
              `${wt('ownCode.blockedJoined')} `
            ) : hintsPending ? (
              `${wt('ownCode.personalDataPending')} `
            ) : ready ? (
              <span data-own-code-start-next="">{ownCodeStartNext(startCallsModel, targetEditionTitle(edition))} </span>
            ) : null}
            <TrustPledge />
          </>
        }
        note={
          /* The notice at the button (legal review 06.11.2026, item 3): what the first run sends, where, and what it uses. */
          <span data-own-code-cost="">
            <span id="own-code-start-notice" data-own-code-start-notice={startCallsModel ? 'model-call' : 'no-model-call'}>
              {startNotice}
            </span>{' '}
            {cost.quota}
          </span>
        }
        actions={
          <>
            <UiButton href="/dashboard" data-own-code-cancel="">
              {wt('ownCode.cancel')}
            </UiButton>
            <UiButton
              variant="primary"
              icon={<Play size={20} aria-hidden={true} />}
              busy={busy}
              disabled={startDisabled}
              onClick={() => void start()}
              describedBy="own-code-start-notice"
              data-own-code-start=""
            >
              {wt('ownCode.start')}
            </UiButton>
          </>
        }
      />
      <FootNotes
        items={[
          wt('add.foot'),
          <WordLink key="p" href="/datenschutz">{wt('ws.foot.privacy')}</WordLink>,
          <WordLink key="t" href="/terms">{wt('ws.foot.terms')}</WordLink>,
        ]}
      />
    </Page>
  );
}
