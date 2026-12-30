'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, onSnapshot, serverTimestamp, updateDoc } from 'firebase/firestore';
import { targetEditionOf } from '@/lib/target-edition';
import { createWithinCeiling } from '@/lib/write-ceiling';
import { getAuth, getDb, handleFirestoreError, OperationType } from '@/lib/firebase';
import { withStoredArtefactRows, withStoredArtefacts } from '@/lib/project-artefacts-client';
import { useUserProfile } from '@/hooks/useUserProfile';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { useWorkspaceRowFacts } from '@/hooks/useWorkspaceRowFacts';
import {
  deleteProjectSentence,
  homeLevelOption,
  homeRunWhat,
  homeScoreLabel,
  homeTruncated,
  rowFindingsLabel,
  rowLinesLabel,
  rowRulesLabel,
  wt,
} from '@/lib/workspace-messages';
import { describeRunCost, type RunCost } from '@/lib/run-cost';
import { COMMUNITY_QUOTA_FALLBACK, OWN_KEY_ACTION, OWN_KEY_HREF, quotaExhausted, quotaSpentSentence } from '@/lib/run-quota-rule';
import { saveAs } from '@/lib/fileSaver';
import { filterHomeRows, homeStatusOptions, toHomeRow, EMPTY_HOME_FILTER, FILTERS_FROM, FIRST_ROWS, type HomeFilter, type HomeRow } from '@/lib/home-rows';
import { ROW_LEVELS, rowHasLevel, type RowFacts, type RowLevels } from '@/lib/workspace-row-facts';
// The run itself (and the evidence engine and SAP catalog it imports) is
// fetched when Run is confirmed, not with the list.
import { AnalysisRunCancelled, runScope } from '@/lib/analysis-run-basics';
import type { AnalysisRunStage } from '@/lib/analysis-run';
import { ownRowsReader, runRowSteps } from '@/lib/workspace-row-flow';
import { sourceFileName } from '@/lib/source-file-name';
import { declaredTargetOf } from '@/lib/assessment-target';
import type { Project } from '@/lib/types';
import type { CloudReadinessGrade } from '@/lib/abap/abcd-classification';
import CcMessageBox from '@/components/cc/MessageBox';
import { CcRunCost } from '@/components/cc/RunIndicator';
import { SelectField, Strip, SwitchLine, UiButton } from '@/components/ui393';
import LevelCounts from './LevelCounts';
import OpenInvitations from './OpenInvitations';
import HomeFirstView from './HomeFirstView';
import WorkspaceTiles, { type ProgramQuery, type ProgramRun } from './WorkspaceTiles';
import WorkspaceSkeleton from './WorkspaceSkeleton';
import { attentionOf, programNextLink, scoreMatches, searchMatches, sortTiles, tileMatches, type ProgramTile } from '@/lib/workspace-tiles';
import { useStoredWorkspaceMode, rememberWorkspaceMode, type WorkspaceMode } from '@/lib/workspace-prefs';
import { aiAuthorshipFactsOf, withProjectExportAiGeneration } from '@/lib/ai-authorship';
import { isEngineDocumentation } from '@/lib/process-documentation';
import { APP_VERSION } from '@/lib/version';

/**
 * "My workspace" — the home page (`/dashboard`) of every account in good standing.
 *
 * A new account sees the first view with the start built in (AB-14a, `HomeFirstView`). A returning account sees its
 * programs (`WorkspaceTiles`, 3.9.3): this file loads the data and holds what can be done with it, that one draws it.
 *
 *   - **every project**, not the newest 25 (H-O9): the own rows come lean from `GET /api/workspace-rows`
 *     (`lib/home-rows.ts`), with no source code in them; search, counts, score and sort run over all of them, for the
 *     cards and the rows alike;
 *   - the rows carry three choices more: status, clean core level and the figures (levels, findings, rules). The figures
 *     are off on every visit and nothing is stored (owner decision 15.11.2026);
 *   - a run is started **only through the confirmation dialog** with its cost and model (today's sentence, H-O12), and
 *     the opening card then says where it is.
 *
 * Everything the old page did per project is still here (ADR-052): open, run, invite, duplicate, export, the
 * deliverables and delete.
 */

/** What the demo contributes to the page. Computed on the server, passed in. */
export interface WorkspaceDemoRow {
  lines: number;
  findings: number;
  /** The demo's levels, from the same engine pass as its IT view. */
  levels: RowLevels | null;
  /** Rules the engine derived from the demo source. None is confirmed — it is a demo. */
  rules: number;
}

type RunCell =
  | { phase: 'running'; stages: AnalysisRunStage[]; scope: string | null }
  | { phase: 'failed'; message: string }
  | undefined;

type ListedProject = Project & { id: string };
const number = (value: number) => new Intl.NumberFormat('en').format(value);

/** The page without a choice: every program, newest change first. */
const EVERY_PROGRAM: ProgramQuery = { count: 'all', search: '', score: 'any', sort: 'last-change' };

/** The shortest time between two reads of the own rows that coming back into view starts (`/api/workspace-rows`). */
const REVISIT_MS = 30_000;

/** The bearer header of the signed-in account, or none. */
async function bearer(u: User): Promise<Record<string, string>> {
  const token = await u.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

/** One own project, read whole through the rules — only when an action needs its source (run, duplicate, export). */
async function readOwnProject(id: string): Promise<ListedProject | null> {
  const snap = await getDoc(doc(getDb(), 'projects', id));
  return snap.exists() ? { ...(snap.data() as Project), id } : null;
}

/** Loaded when someone invites, not with the page (3.3.0, ADR-123 (5)). */
const InviteReaderDialog = dynamic(() => import('@/components/InviteReaderDialog'), { ssr: false });

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the server layout passes the demo; the page has no use for it since AB-14b
export default function WorkspaceListReport(_props: {
  /** Kept for the server layout that passes it; the demo is a door below the list since AB-14b, not a row. */
  demo: WorkspaceDemoRow;
}) {
  const { profile, loading: profileLoading } = useUserProfile();
  const modelAvailability = useModelAvailability();
  const [user, setUser] = useState<User | null>(null);
  // Rows carry the account that loaded them: after a sign-out, or a switch to
  // another account, the previous account's projects are not shown while the
  // new answer is on its way.
  const [loaded, setLoaded] = useState<{ uid: string; rows: HomeRow[]; truncated: boolean } | null>(null);
  const [sharedLoaded, setSharedLoaded] = useState<{ uid: string; rows: ListedProject[] } | null>(null);
  const projects = useMemo(
    () => (loaded && user && loaded.uid === user.uid ? loaded.rows : []),
    [loaded, user],
  );
  const shared = useMemo(
    () => (sharedLoaded && user && sharedLoaded.uid === user.uid ? sharedLoaded.rows : []),
    [sharedLoaded, user],
  );
  const [query, setQuery] = useState<ProgramQuery>(EVERY_PROGRAM);
  const [filter, setFilter] = useState<HomeFilter>(EMPTY_HOME_FILTER);
  const [showAll, setShowAll] = useState(false);
  // Off on every visit: the switch is not remembered in the browser (owner decision 15.11.2026, privacy policy 1.3).
  const [figures, setFigures] = useState(false);
  const [inviteCount, setInviteCount] = useState<number | null>(null);
  const [runs, setRuns] = useState<Record<string, RunCell>>({});
  const controllers = useRef<Record<string, AbortController>>({});
  const [confirming, setConfirming] = useState<{ row: HomeRow; callModel: boolean } | null>(null);
  const [inviting, setInviting] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /** The own list could not be read: the list page stands with a notice, never the first view. */
  const [ownFailedFor, setOwnFailedFor] = useState<string | null>(null);
  // ADR-123 (W9): tiles or list, remembered by this browser only (`lib/workspace-prefs.ts`). One view for everyone:
  // the lens "Read as Business · IT · Management" is gone (owner decision 27.11.2026).
  // Read hydration-safe (`useStoredWorkspaceMode`); a choice made here wins over what was stored.
  const storedMode = useStoredWorkspaceMode();
  const [chosenMode, setMode] = useState<WorkspaceMode | null>(null);
  const mode = chosenMode ?? storedMode;
  const chooseMode = useCallback((next: WorkspaceMode) => {
    setMode(next);
    rememberWorkspaceMode(next);
  }, []);

  useEffect(() => onAuthStateChanged(getAuth(), (u) => setUser(u)), []);

  // The own projects, every one of them, as lean rows from the server (H-O9).
  // Only the newest answer is shown: an older one arriving after a newer one
  // would put back rows the newer one had already corrected.
  // (`ownRowsReader`, `lib/workspace-row-flow.ts`: one reader for the page's life, so its sequence is shared.)
  const [readOwnRows] = useState(() => ownRowsReader({
    rows: (uid, rows, truncated) => {
      setOwnFailedFor(null);
      setLoaded({ uid, rows, truncated });
    },
    failed: (uid) => setOwnFailedFor(uid),
  }));
  const lastRead = useRef(0);
  const refresh = useCallback(async (u: User) => {
    lastRead.current = Date.now();
    await readOwnRows(u.uid, async () => fetch('/api/workspace-rows', { headers: await bearer(u), cache: 'no-store' }));
  }, [readOwnRows]);

  // Read on arrival, and again whenever the page comes back into view: a run,
  // a design or a delete made in another tab shows here without a reload.
  useEffect(() => {
    if (!user) return undefined;
    // A failure belongs to the read that had it: a new one (the same account
    // again, after another) waits for its own answer behind the loading gate
    // instead of passing it on an old error.
    setOwnFailedFor(null);
    void refresh(user);
    // At most once per `REVISIT_MS` by coming back into view: each read lists every project, and the route's hourly
    // budget is sized for that pace.
    const again = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRead.current >= REVISIT_MS) void refresh(user);
    };
    document.addEventListener('visibilitychange', again);
    return () => document.removeEventListener('visibilitychange', again);
  }, [user, refresh]);

  // Shared with me — the projects whose `readers` carry this account (roadmap
  // 5.4). The server names them (`/api/shared-projects`: a list query on
  // `readers` cannot be proven against the read rule), and each one is then
  // read here through the rules, document by document. A revocation ends the
  // listener with permission-denied and the row goes, at the rules.
  useEffect(() => {
    if (!user) return undefined;
    const uid = user.uid;
    let alive = true;
    const stops: Array<() => void> = [];
    const rows = new Map<string, ListedProject>();
    let sharedSeq = 0;
    const publish = () => {
      const mine = ++sharedSeq;
      // A row's phases are read from its artefacts (roadmap 3.0.14, item 9).
      void withStoredArtefactRows([...rows.values()]).then((full) => {
        if (alive && mine === sharedSeq) setSharedLoaded({ uid, rows: full });
      });
    };
    (async () => {
      try {
        const res = await fetch('/api/shared-projects', { headers: await bearer(user) });
        const body = (await res.json().catch(() => null)) as { ids?: unknown } | null;
        const ids = res.ok && Array.isArray(body?.ids) ? (body.ids as unknown[]).filter((i): i is string => typeof i === 'string') : [];
        if (!alive) return;
        if (ids.length === 0) publish();
        for (const id of ids) {
          stops.push(
            onSnapshot(
              doc(getDb(), 'projects', id),
              (snap) => {
                if (snap.exists()) rows.set(id, { ...(snap.data() as Project), id });
                else rows.delete(id);
                publish();
              },
              () => {
                rows.delete(id);
                publish();
              },
            ),
          );
        }
      } catch {
        // A failed read of the shared list must not take the own list with it.
        publish();
      }
    })();
    return () => {
      alive = false;
      for (const stop of stops) stop();
    };
  }, [user]);

  // Leaving the list ends the analyses it started: nothing is left to show
  // them, and a run nobody can cancel should not keep going.
  useEffect(() => {
    const running = controllers.current;
    return () => {
      for (const controller of Object.values(running)) controller.abort();
    };
  }, []);

  const sharedRows = useMemo(
    // A project the account owns and also reads is listed once, as its own.
    () => shared.filter((p) => !projects.some((own) => own.id === p.id)).map((p) => toHomeRow(p, 'shared')),
    [shared, projects],
  );

  const [facts, setWanted] = useFactsFor();
  const factsOf = useCallback((row: HomeRow): RowFacts | undefined => facts[row.id], [facts]);

  // One choice for cards and rows: the counts, the search, the score and the order. Status and level are the rows' own.
  const shownRows = useMemo(() => {
    const own = filterHomeRows(projects, mode === 'list' ? filter : EMPTY_HOME_FILTER, (row, level) => rowHasLevel(factsOf(row), level as CloudReadinessGrade));
    const kept = own.filter((r) => tileMatches(r.tile, query.count) && searchMatches(r.tile, query.search) && scoreMatches(r.tile, query.score));
    const at = new Map(sortTiles(kept.map((r) => r.tile), query.sort).map((tile, i) => [tile.id, i] as const));
    return [...kept].sort((a, b) => (at.get(a.id) ?? 0) - (at.get(b.id) ?? 0));
  }, [projects, mode, filter, query, factsOf]);
  const visibleRows = useMemo(() => (showAll ? shownRows : shownRows.slice(0, FIRST_ROWS)), [showAll, shownRows]);

  // Levels and rules are read per row only where they are asked for: the
  // figures of the rows on screen, or every analysed row while a level filter
  // needs them (a filter must never hide a project for being slow).
  useEffect(() => {
    // ADR-123 (5): the tiles read the lean rows and their summary only; the levels and rules are read per row in
    // list mode, as in 3.2.0 — the rows on screen with the figures on, or every analysed row while a level filter needs them.
    const candidates = projects.filter((r) => r.hasSource && r.hasRun);
    const onScreen = figures ? candidates.filter((r) => visibleRows.some((v) => v.id === r.id)) : [];
    const ids = mode !== 'list' ? [] : filter.level ? candidates : onScreen;
    const map = new Map<string, string>();
    for (const row of ids) map.set(row.id, row.factsKey);
    setWanted(map);
  }, [mode, projects, visibleRows, filter.level, figures, setWanted]);

  const change = useCallback((next: Partial<ProgramQuery>) => {
    setShowAll(false);
    setQuery((q) => ({ ...q, ...next }));
  }, []);
  const clear = useCallback(() => {
    setQuery(EVERY_PROGRAM);
    setFilter(EMPTY_HOME_FILTER);
  }, []);

  const costFor = useCallback(
    (callsModel: boolean): RunCost =>
      describeRunCost({ profile, metered: true, callsModel, provider: modelAvailability.known ? modelAvailability.provider : undefined }),
    [profile, modelAvailability.known, modelAvailability.provider],
  );

  const runnable = useCallback((row: HomeRow) => row.access === 'own' && row.hasSource, []);

  const start = useCallback(
    async (row: HomeRow, callModel: boolean) => {
      if (!runnable(row)) return;
      // Synchronous, before anything awaits: a second confirmation that lands
      // before the first `running` state has rendered must not start a second
      // pipeline for the same project.
      if (controllers.current[row.id]) return;
      const controller = new AbortController();
      controllers.current[row.id] = controller;
      /** Only the run that owns the row's controller may write the row. */
      const owns = () => controllers.current[row.id] === controller;
      setRuns((prev) => ({ ...prev, [row.id]: { phase: 'running', stages: [], scope: null } }));
      try {
        // The row carries no source (H-O9): the project is read whole now, through the rules. Cancelled, or the list
        // left, while it was read: nothing more is set up (`runRowSteps`, `lib/workspace-row-flow.ts`).
        const ran = await runRowSteps({
          read: () => readOwnProject(row.id),
          owns,
          signal: controller.signal,
          sourceOf: (project) => (typeof project.legacyCode === 'string' ? project.legacyCode : null),
          noSource: () => new Error(wt('homeList.runNoSource')),
          scope: (source) => {
            const scope = runScope(source);
            setRuns((prev) => {
              const cell = prev[row.id];
              return cell && cell.phase === 'running' ? { ...prev, [row.id]: { ...cell, scope } } : prev;
            });
          },
          stages: (stages: AnalysisRunStage[]) => {
            setRuns((prev) => {
              const cell = prev[row.id];
              if (!cell || cell.phase !== 'running') return prev;
              return { ...prev, [row.id]: { ...cell, stages } };
            });
          },
          run: async (project, source, onStages) => {
            const { runAnalysis } = await import('@/lib/analysis-run');
            await runAnalysis({
              projectId: row.id,
              legacyCode: source,
              fileName: sourceFileName(project) || 'main.abap',
              deployment: targetEditionOf(project.s4Deployment),
              // Roadmap 7.10 - the declaration the project's last run was made under.
              targetProfile: declaredTargetOf(project),
              callModel,
              signal: controller.signal,
              onStages,
            });
          },
        });
        if (ran === 'cancelled') return;
        if (owns()) setRuns((prev) => ({ ...prev, [row.id]: undefined }));
        if (user) void refresh(user);
      } catch (err) {
        if (!owns()) return;
        if (err instanceof AnalysisRunCancelled) {
          setRuns((prev) => ({ ...prev, [row.id]: undefined }));
          return;
        }
        setRuns((prev) => ({
          ...prev,
          [row.id]: { phase: 'failed', message: err instanceof Error ? err.message : String(err) },
        }));
      } finally {
        if (owns()) delete controllers.current[row.id];
      }
    },
    [runnable, user, refresh],
  );

  const cancel = useCallback((id: string) => {
    controllers.current[id]?.abort();
    delete controllers.current[id];
    setRuns((prev) => ({ ...prev, [id]: undefined }));
  }, []);

  /** The run dialog for a row whose next step is a run, when this account may start it here. */
  const runFor = useCallback(
    (row: HomeRow) =>
      programNextLink(row.tile).run && runnable(row) && !runs[row.id]
        ? () => setConfirming({ row, callModel: modelAvailability.enabled('analyze') })
        : undefined,
    [runnable, runs, modelAvailability],
  );

  // The owner's actions the old dashboard had per project (ADR-052).
  const duplicate = useCallback(
    async (row: HomeRow) => {
      if (!user) return;
      setActionError(null);
      try {
        const project = await readOwnProject(row.id);
        if (!project) throw new Error(wt('myWorkspace.duplicateFailed'));
        const copy = await createWithinCeiling(getDb(), 'projects', user.uid, {
          name: `${project.name} - Copy`,
          status: 'uploaded',
          legacyCode: project.legacyCode || '',
          userId: user.uid,
          createdAt: serverTimestamp(),
        });
        // The copy keeps the original's target system; the create rule takes
        // no `s4Deployment`, the owner's update does.
        if (project.s4Deployment === 'public' || project.s4Deployment === 'private') {
          try {
            await updateDoc(copy, { s4Deployment: project.s4Deployment });
          } catch (error) {
            // The copy exists (a browser may not delete a project): say exactly
            // that, not "could not be duplicated".
            setActionError(wt('myWorkspace.duplicateTargetFailed'));
            console.error('[WorkspaceListReport] target of the copy not saved', error);
          }
        }
        void refresh(user);
      } catch (error) {
        setActionError(wt('myWorkspace.duplicateFailed'));
        handleFirestoreError(error, OperationType.WRITE, 'projects');
      }
    },
    [user, refresh],
  );

  const exportJson = useCallback(async (row: HomeRow) => {
    setActionError(null);
    try {
      const stored = await readOwnProject(row.id);
      if (!stored) return;
      const project = await withStoredArtefacts(row.id, stored);
      const { id: _id, userId: _userId, ...data } = project as ListedProject & { userId?: string };
      void _id;
      void _userId;
      // Hotfix 3.0.22: the metadata field of every model-written source, as every other export carries it (AI Act Art. 50(2)).
      const marked = withProjectExportAiGeneration(data, aiAuthorshipFactsOf(project, { documentationFromEngine: isEngineDocumentation((project as { documentation?: unknown }).documentation) }), APP_VERSION);
      const blob = new Blob([JSON.stringify(marked, null, 2)], { type: 'application/json' });
      await saveAs(blob, `${project.name.replace(/\s+/g, '_')}_export.json`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!deleting) return;
    const target = deleting;
    setDeleting(null);
    setActionError(null);
    try {
      // Deleted on the server, so the immutable runs and every invitation under
      // the project go with it — Firestore does not cascade a client delete.
      const token = await getAuth().currentUser?.getIdToken();
      if (!token) throw new Error(wt('myWorkspace.deleteFailed'));
      const res = await fetch(`/api/projects/${encodeURIComponent(target.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      // 404 is what a repeated delete hears once the first one went through and
      // its answer was lost: the project is gone, as asked.
      if (!res.ok && res.status !== 404) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || wt('myWorkspace.deleteFailed'));
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : wt('myWorkspace.deleteFailed'));
    } finally {
      if (user) void refresh(user);
    }
  }, [deleting, user, refresh]);

  // The tiles of 3.3.0 come with the lean rows, computed on the server (`lib/home-rows.ts`).
  const tiles: ProgramTile[] = useMemo(() => projects.map((r) => r.tile), [projects]);
  // AB-14c: the Continue card's "In short", as the server stored it for each program's active run.
  const inShortById = useMemo(() => new Map(projects.map((r) => [r.id, r.inShort] as const)), [projects]);
  const inShortFor = useCallback((id: string) => inShortById.get(id) ?? null, [inShortById]);

  // ADR-123: the frame with the final sizes, never a line of text that the page then replaces.
  if (profileLoading || !user) return <WorkspaceSkeleton />;

  // AB-14a: an account with no project of its own and none shared with it
  // lands on the first view (home mockup v2.1, state 1) — the start built in,
  // not a list with only the demo in it. Decided only once the lists that
  // decide it have answered for this account (the shared one only when the own
  // one is empty); until then the page waits rather than show one and switch
  // to the other. A list that could not be read keeps the list page.
  const ownAnswered = !!user && loaded?.uid === user.uid;
  const sharedAnswered = !!user && sharedLoaded?.uid === user.uid;
  const ownFailed = !!user && ownFailedFor === user.uid;
  if (user && !ownFailed && (!ownAnswered || (projects.length === 0 && !sharedAnswered))) {
    return <WorkspaceSkeleton />;
  }
  // A listener that answered empty and then failed leaves its empty rows behind: that is no answer to decide on.
  if (user && !ownFailed && ownAnswered && sharedAnswered && projects.length === 0 && shared.length === 0) {
    return <HomeFirstView userId={user.uid} profile={profile ?? null} />;
  }

  const rowOf = (tile: ProgramTile) => projects.find((r) => r.id === tile.id);

  /** The figures of a row: findings, levels and rules, the score's own basis. */
  const factsLine = (tile: ProgramTile): React.ReactNode => {
    const row = rowOf(tile);
    if (!row) return null;
    const rowFacts = factsOf(row);
    const bits: React.ReactNode[] = [];
    if (row.lines !== null) bits.push(<span key="l">{rowLinesLabel(number(row.lines))}</span>);
    if (row.findings !== null) bits.push(<span key="f">{rowFindingsLabel(number(row.findings))}</span>);
    if (row.hasRun && rowFacts?.levels.state === 'ready') bits.push(<LevelCounts key="v" levels={rowFacts.levels.value} />);
    if (row.score !== null) bits.push(<span key="s">{homeScoreLabel(row.score)}</span>);
    if (row.hasRun && rowFacts?.rules.state === 'ready') {
      bits.push(<span key="r">{rowRulesLabel(rowFacts.rules.value.confirmed, rowFacts.rules.value.total)}</span>);
    }
    return (
      <span data-workspace-card-facts="" className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {bits.length === 0 ? wt('homeList.nothingMeasured') : bits}
      </span>
    );
  };

  const runOf = (id: string): ProgramRun | undefined => {
    const cell = runs[id];
    const row = projects.find((r) => r.id === id);
    if (!cell || !row) return undefined;
    if (cell.phase === 'running') return { phase: 'running', scope: cell.scope, stages: cell.stages, onCancel: () => cancel(id) };
    return {
      phase: 'failed',
      message: cell.message,
      onRetry: () => setConfirming({ row, callModel: modelAvailability.enabled('analyze') }),
      onWithoutModel: () => setConfirming({ row, callModel: false }),
    };
  };

  const actionsFor = (tile: ProgramTile) => {
    const row = tile.access === 'own' ? rowOf(tile) : undefined;
    return row
      ? {
          // Delete and Invite name the project, never the process (owner decision 14.11.2026).
          onInvite: () => setInviting({ id: tile.id, name: tile.projectName }),
          onDuplicate: () => void duplicate(row),
          onExport: () => void exportJson(row),
          onDelete: () => setDeleting({ id: tile.id, name: tile.projectName }),
        }
      : undefined;
  };

  const listControls = (
    <>
      <SwitchLine label={wt('homeList.figures')} checked={figures} onChange={setFigures} data-home-figures={figures ? 'on' : 'off'} />
      {projects.length >= FILTERS_FROM ? (
        <>
          <SelectField<string>
            label={wt('homeList.filterStatus')}
            value={filter.status || 'any'}
            onChange={(v) => {
              setShowAll(false);
              setFilter((f) => ({ ...f, status: v === 'any' ? '' : v }));
            }}
            options={[{ value: 'any', label: wt('homeList.anyStatus') }, ...homeStatusOptions(projects)]}
            data-home-filter="status"
          />
          <SelectField<string>
            label={wt('homeList.filterLevel')}
            value={filter.level || 'any'}
            onChange={(v) => setFilter((f) => ({ ...f, level: v === 'any' ? '' : v }))}
            options={[{ value: 'any', label: wt('homeList.anyLevel') }, ...ROW_LEVELS.map((level) => ({ value: level as string, label: homeLevelOption(level) }))]}
            data-home-filter="level"
          />
        </>
      ) : null}
    </>
  );

  const notices = (
    <>
      {quotaExhausted(profile) ? (
        // The free runs are spent: said where the account lands, with the way on to an own key (roadmap 3.0.21 (3)),
        // not only once a start has been refused.
        <Strip
          tone="warning"
          title={wt('myWorkspace.limitReached')}
          actions={
            <UiButton href={OWN_KEY_HREF} data-own-key-link="">
              {OWN_KEY_ACTION}
            </UiButton>
          }
          data-workspace-limit=""
        >
          {quotaSpentSentence(profile?.transformationsLimit ?? COMMUNITY_QUOTA_FALLBACK)}
        </Strip>
      ) : null}
      {actionError ? (
        <Strip tone="error" announce>
          {actionError}
        </Strip>
      ) : null}
    </>
  );

  return (
    <div data-cc-workspace="">
      <WorkspaceTiles
        profile={profile ?? null}
        tiles={tiles}
        shown={shownRows.map((r) => r.tile)}
        query={query}
        onQuery={change}
        onShowAll={clear}
        mode={mode}
        onMode={chooseMode}
        listControls={listControls}
        rowNote={figures ? factsLine : undefined}
        firstRows={FIRST_ROWS}
        rowsOpen={showAll}
        onRowsOpen={setShowAll}
        runOf={runOf}
        onRun={(tile) => {
          const row = rowOf(tile);
          return row ? runFor(row) : undefined;
        }}
        actionsFor={actionsFor}
        inShortFor={inShortFor}
        shared={sharedRows}
        invitations={<OpenInvitations emptyText={wt('homeList.noInvitations')} onCount={setInviteCount} />}
        openInvitations={inviteCount}
        unreadable={ownFailed}
        onReload={() => window.location.reload()}
        truncated={loaded?.truncated ? <p data-home-truncated="">{homeTruncated(projects.length)}</p> : null}
        notices={notices}
      />

      {confirming ? (
        <CcMessageBox
          open
          title={attentionOf(confirming.row.tile) === 'code-changed' ? wt('homeList.runAgainTitle') : wt('homeList.runTitle')}
          confirmLabel={wt('homeList.runConfirm')}
          onCancel={() => setConfirming(null)}
          onConfirm={() => {
            const { row, callModel } = confirming;
            setConfirming(null);
            void start(row, callModel);
          }}
        >
          <p className="m-0" data-home-run-dialog={confirming.row.id}>
            {homeRunWhat(confirming.row.name, confirming.row.lines === null ? null : number(confirming.row.lines))}
          </p>
          {/* Today's sentence on cost and model (H-O12: the new wording waits for legal review). */}
          <p className="mt-2 mb-0">
            <CcRunCost cost={costFor(confirming.callModel)} />
          </p>
        </CcMessageBox>
      ) : null}

      {inviting ? (
        <InviteReaderDialog projectId={inviting.id} projectName={inviting.name} onClose={() => setInviting(null)} />
      ) : null}

      <CcMessageBox
        open={deleting !== null}
        title={wt('myWorkspace.deleteTitle')}
        confirmLabel={wt('myWorkspace.deleteTitle')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      >
        <p className="m-0">{deleting ? deleteProjectSentence(deleting.name) : null}</p>
      </CcMessageBox>
    </div>
  );
}

/** The facts hook with its wanted set held as state, so the effect above can set it. */
function useFactsFor(): [Record<string, RowFacts>, (wanted: Map<string, string>) => void] {
  const [wanted, setWantedState] = useState<Map<string, string>>(() => new Map());
  const setWanted = useCallback((next: Map<string, string>) => {
    setWantedState((prev) => {
      if (prev.size === next.size && [...next].every(([k, v]) => prev.get(k) === v)) return prev;
      return next;
    });
  }, []);
  const facts = useWorkspaceRowFacts(wanted);
  return [facts, setWanted];
}
