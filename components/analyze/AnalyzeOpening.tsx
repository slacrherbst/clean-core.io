'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, LoaderCircle } from 'lucide-react';
import OpeningPicture from '@/components/analyze/OpeningPicture';
import FamilyChip from '@/components/family/FamilyChip';
import { UiButton } from '@/components/ui393';
import { signedSourceOf } from '@/lib/signed-source';
import { sourceFileName } from '@/lib/source-file-name';
import { firstFacts, readOpeningFacts, runFieldsOf } from '@/lib/analyze-opening-facts';
import type { OpeningScene } from '@/lib/analyze-opening-scene';
import {
  OPENING_PHASES,
  PHASE_LABELS,
  REDUCED_MOTION_AUTO_MS,
  PAGE_STEADY_MS,
  PAGE_WAIT_MS,
  READ_HOLD,
  REPLAY,
  SIGN_HOLD,
  countersAt,
  findingsBySeverity,
  phaseAnnouncement,
  phaseAt,
  phaseHeadline,
  readingPace,
  phaseProgress,
  pageComplete,
  pageWaitAnnouncement,
  pageWorkItems,
  signedAtWords,
  type OpeningCounters,
  type PageReadiness,
  type PageWorkItem,
  type OpeningFacts,
  type OpeningPhase,
} from '@/lib/analyze-opening';
import type { Project } from '@/lib/types';

/**
 * How the opening ended: "Open the analysis" once the page is complete, or by itself. There is no Skip and no Esc
 * (owner, 24.12.2026; ADR-149): the opening builds its arc and ends when the page is there.
 */
export type OpeningExit = 'open' | 'auto';

/** The progress rail's steps: the engine's four phases, then the page being put together when it has work. */
type RailStep = { key: string; label: string; fill: number; state: 'done' | 'now' | 'next' };

/** What is happening this moment, said above the rail (drawn, not spoken: the live line speaks). */
type NowDetail = { text: string; count?: string };

/** The words around the picture render this often; the picture itself on every frame. */
const WORDS_MS = 50;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const fmt = (n: number) => n.toLocaleString('en-US');

/**
 * The opening screen of Analyze (mockup `start-screen.html`, owner 30.12.2026; ADR-146). The reader sees what the
 * engine really did with this program: every line read, the lines flying into the steps of the process they belong to,
 * the rules counted where they stand, the run signed with the fingerprint of exactly this code. Then Analyze opens by
 * itself.
 *
 * **Only the signed run speaks.** Every figure, every step and every rule here is a fact of the run or of the source it
 * signed (`lib/analyze-opening-facts.ts`, `lib/analyze-opening-scene.ts`): no model text, no invented number, and a
 * fact the run lacks leaves its element out. The names are the engine's; plain names follow on the map.
 *
 * **It covers the loading, it does not add to it** (owner, 30.12.2026). The page behind loads from second 0; the replay
 * runs over that time and hands over in under a second. When the page is not complete by then the last step says so
 * and names the piece of work still running.
 *
 * **Staging, the third allowed one** (DESIGN.md §1.7, §5.4). **No Skip, no Esc** (ADR-149, the one exception to "Skip
 * always visible"): one progress rail runs through the four phases and the page being put together, and the line above
 * it says what is happening this moment. No time is promised; the one bound of `PAGE_WAIT_MS` still ends it. Under
 * reduced motion nothing moves: the finished picture stands with every figure and, once the page is complete, "Open the
 * analysis" focused; it opens after three seconds. One live line names each phase with its result.
 *
 * In the page's flow, never over it: Analyze is mounted underneath, so the start run it signs (ADR-072) goes on while
 * the opening plays.
 */
export default function AnalyzeOpening({
  project,
  fresh,
  onDone,
  readiness = null,
}: {
  /** The project as Analyze holds it — read again once the start's run is signed. */
  project: Project | null;
  /** Right after a start (`?first=1`): the sign phase waits for the run instead of replaying it. */
  fresh: boolean;
  onDone: (exit: OpeningExit) => void;
  /**
   * What the page behind still prepares (owner, 14.12.2026): after the replay the opening stays until the page is
   * complete — at most `PAGE_WAIT_MS` — and names each piece of work with its state, so the wait says why.
   */
  readiness?: PageReadiness | null;
}) {
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);
  const finished = useRef(false);
  const finish = (exit: OpeningExit) => {
    if (finished.current) return;
    finished.current = true;
    doneRef.current(exit);
  };

  const signed = useMemo(() => signedSourceOf(project), [project]);
  const source = signed?.source ?? (typeof project?.legacyCode === 'string' ? project.legacyCode : '');
  const fileName = signed?.fileName ?? sourceFileName(project) ?? 'source.abap';
  const processName = typeof project?.name === 'string' ? project.name : '';
  const isSigned = signed !== null;
  // A replay plays only a signed run; a start may play the source it is signing, and its last phase waits.
  const playable = isSigned || fresh;

  /* ---- the facts ---- */
  const [read, setRead] = useState<{ key: string; facts: OpeningFacts; scene: OpeningScene | null } | null>(null);
  // Not the file name: the start's run may name the file anew when it signs the same source.
  const factsKey = `${processName}\u0000${source}`;
  useEffect(() => {
    if (!source.trim() || !playable) return undefined;
    let cancelled = false;
    readOpeningFacts({ project, source, fileName, processName }).then(
      (got) => {
        if (!cancelled) setRead({ key: factsKey, ...got });
      },
      () => {
        // A source the reader cannot read: Analyze opens as it is and says so itself.
        if (!cancelled) finish('auto');
      },
    );
    return () => {
      cancelled = true;
    };
    // `project` is read for its engine stamp only; a new object with the same source is the same reading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [factsKey, playable]);
  const have = read && read.key === factsKey ? read : null;
  const ready = have !== null;
  const playing = playable && source.trim() !== '';
  const facts: OpeningFacts | null = useMemo(() => {
    if (!playing) return null;
    const run = isSigned ? runFieldsOf(project) : null;
    // The lines are known at once, so the reading starts at once; the process and the rules follow from the worker.
    const base = have?.facts ?? firstFacts(source, fileName, run?.lineCount ?? null);
    if (!run) return base;
    return {
      ...base,
      lines: run.lineCount ?? base.lines,
      findings: findingsBySeverity(run.evidenceReport),
      signedAt: signedAtWords(run.signedAt),
      fingerprint: run.fingerprint,
    };
  }, [playing, have, isSigned, project, source, fileName]);

  // Nothing to play: no source, or a stored project without a signed run. Analyze opens as it is.
  const haveProject = project !== null;
  useEffect(() => {
    // The project itself is still being read by the page: the answer comes once it is here.
    if (playing || !haveProject) return undefined;
    const timer = window.setTimeout(() => finish('auto'), 0);
    return () => window.clearTimeout(timer);
  }, [playing, haveProject]);

  /* ---- the page behind: complete, and complete for long enough ---- */
  const work = useMemo(() => pageWorkItems(readiness), [readiness]);
  const complete = pageComplete(readiness);
  // Complete for `PAGE_STEADY_MS` in this very state: a piece of work that starts in the gap moves the key and resets it.
  const readinessKey = complete ? JSON.stringify(readiness) : null;
  const [steadyFor, setSteadyFor] = useState<string | null>(null);
  useEffect(() => {
    if (readinessKey === null) return undefined;
    const timer = window.setTimeout(() => setSteadyFor(readinessKey), PAGE_STEADY_MS);
    return () => window.clearTimeout(timer);
  }, [readinessKey]);
  const steady = readinessKey !== null && steadyFor === readinessKey;
  const steadyRef = useRef(steady);
  useEffect(() => {
    steadyRef.current = steady;
  }, [steady]);

  /* ---- the clock ---- */
  const [reduced] = useState(prefersReducedMotion);
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const holdAt = !ready ? READ_HOLD : !isSigned ? SIGN_HOLD : null;
  const holdRef = useRef(holdAt);
  const readyRef = useRef(ready);
  useEffect(() => {
    holdRef.current = holdAt;
    readyRef.current = ready;
  }, [holdAt, ready]);
  useEffect(() => {
    if (!playing || reduced) return undefined;
    let last = performance.now();
    let raw = 0;
    let said = -1;
    let frame = 0;
    const tick = (now: number) => {
      // The beam reads slower while the engine is still at work, so it goes on moving and the places it stops at are
      // known before it has passed them. A long pause of the tab counts as a short one.
      raw += Math.min(400, Math.max(0, now - last)) * (readyRef.current ? 1 : readingPace(raw));
      last = now;
      // The process is not read yet, or the start's run not signed: the replay waits there and goes on from there.
      if (holdRef.current !== null) raw = Math.min(raw, holdRef.current);
      clock.current = Math.min(raw, REPLAY.end);
      if (raw >= REPLAY.auto) {
        // The replay is over. The page opens when it is complete; until then the last step says what is still coming.
        setT(REPLAY.auto);
        if (steadyRef.current) finish('auto');
        return;
      }
      const words = Math.floor(raw / WORDS_MS);
      if (words !== said) {
        said = words;
        setT(raw);
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, reduced]);
  // Reduced motion: no clock. The lines while they are read, the sign phase until the run is signed, then the end.
  const at = reduced ? (holdAt ?? REPLAY.end) : t;
  useEffect(() => {
    if (reduced) clock.current = at;
  }, [reduced, at]);
  const holding = ready && !isSigned && at >= SIGN_HOLD;
  // The whole wait is bounded once, from the moment the opening appears — whether or not the project, its facts or
  // the page behind are in yet; past it Analyze opens as it stands and says what is still coming.
  useEffect(() => {
    const timer = window.setTimeout(() => finish('auto'), PAGE_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, []);
  // The replay ended before the page was complete: it opens the moment the page is.
  const replayOver = !reduced && t >= REPLAY.auto;
  useEffect(() => {
    if (replayOver && steady) finish('auto');
  }, [replayOver, steady]);

  const shownT = Math.min(at, REPLAY.end);
  const phase: OpeningPhase = phaseAt(shownT);
  const isReady = phase === 'ready';
  // Reduced motion: the three seconds count from the ready frame, which needs the facts; before them the facts wait applies.
  useEffect(() => {
    if (!reduced || !isReady || !ready || !steady) return undefined;
    const timer = window.setTimeout(() => finish('auto'), REDUCED_MOTION_AUTO_MS);
    return () => window.clearTimeout(timer);
  }, [reduced, isReady, ready, steady]);

  /* ---- focus, the page behind ---- */
  // No Skip to focus any more: the title takes focus, so a screen reader starts at what the opening says.
  const titleRef = useRef<HTMLHeadingElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    if (!reduced || !isReady || !steady) return;
    // The button stands in the ready frame, which can mount a frame after `isReady` turns true (the facts read first):
    // focus it now if it is there, else on the next frames until it is.
    let frame = 0;
    let tries = 0;
    const focusOpen = () => {
      const open = slotRef.current?.querySelector<HTMLElement>('[data-analyze-opening-open]');
      if (open) {
        open.focus({ preventScroll: true });
        return;
      }
      if (tries++ < 30) frame = requestAnimationFrame(focusOpen);
    };
    focusOpen();
    return () => cancelAnimationFrame(frame);
  }, [reduced, isReady, steady, facts]);

  const counters = facts ? countersAt(facts, shownT, isSigned) : null;
  // The one live line: the phase once the facts are read, and the reading itself before (the skeleton below is silent).
  // While it waits for the page, the piece of work running now.
  const preparing = ready && (holding || isReady) && !steady && work.length > 0;
  const baseHead = facts ? phaseHeadline(facts, phase, isSigned) : { title: 'Reading every line', sub: '' };
  // The engine is done but the page is still being put together: the title does not yet say "ready".
  const head = isReady && preparing ? { title: 'Almost there', sub: 'The code is read and signed. A last piece of your page is still being finished.' } : baseHead;
  const live = preparing ? pageWaitAnnouncement(work) : facts ? phaseAnnouncement(facts, phase, isSigned) : 'Reading the signed run';
  const name = processName || facts?.program || fileName;
  const program = facts?.program ?? null;

  /* ---- the progress rail ---- */
  const workDone = work.filter((w) => w.state === 'done').length;
  // The page step fills with the work done, never backwards (a piece of work can join later) and never full before
  // the page is complete.
  const pageFraction = !isReady ? 0 : steady || work.length === 0 ? 1 : Math.min(0.94, Math.max(0.06, workDone / work.length));
  const [pagePeak, setPagePeak] = useState(0);
  // Adjusted while rendering (React's pattern for state derived from a changing value), not in an effect.
  const nextPeak = pageFraction === 0 ? 0 : Math.max(pagePeak, pageFraction);
  if (nextPeak !== pagePeak) setPagePeak(nextPeak);
  const withPage = work.length > 0;
  const phaseIndex = phase === 'ready' ? OPENING_PHASES.length : OPENING_PHASES.indexOf(phase);
  const steps: RailStep[] = OPENING_PHASES.map((p, i) => ({
    key: p,
    label: PHASE_LABELS[p],
    fill: i < phaseIndex ? 1 : i === phaseIndex ? phaseProgress(p, shownT) : 0,
    state: i < phaseIndex ? 'done' : i === phaseIndex ? 'now' : 'next',
  }));
  if (withPage) {
    const pageDone = isReady && steady;
    steps.push({ key: 'page', label: 'Put the page together', fill: pageDone ? 1 : Math.max(pagePeak, pageFraction), state: pageDone ? 'done' : isReady ? 'now' : 'next' });
  }
  const nowStep = Math.min(steps.length, steps.findIndex((s) => s.state === 'now') + 1 || steps.length);
  const detail: NowDetail | null = facts && counters ? nowDetailOf({ facts, counters, phase, isSigned, preparing, work, workDone, steady }) : null;

  const rule = phase === 'rules' && counters?.rulesShown ? (facts?.ruleChips[counters.rulesShown - 1] ?? null) : null;
  const place = phase === 'read' && facts ? (facts.places.filter((p) => p.line <= (counters?.lines ?? 0)).pop() ?? null) : null;
  const pictured = facts?.path.length ? `The ${fmt(facts.lines ?? 0)} lines of the program and the ${facts.path.length} first steps of its process` : 'The lines of the program';

  return (
    <section aria-labelledby="analyze-opening-title" data-analyze-opening={isReady ? 'ready' : phase} data-analyze-opening-motion={reduced ? 'reduced' : 'full'} className="u3 u3-opening">
      <p aria-live="polite" className="sr-only" data-analyze-opening-live="">
        {live}
      </p>
      <div className="u3-opening-top">
        <p>
          {name}
          {program && program !== name ? <code>{program}</code> : null}
        </p>
        <span className="u3-opening-from">
          <FamilyChip kind="engine" keep />
          <span>Fixed rules, the same result on every run</span>
        </span>
        {isSigned && (phase === 'sign' || isReady) ? (
          <span className="u3-opening-signed" data-analyze-opening-signed="">
            <Check size={16} aria-hidden={true} /> Signed{facts?.signedAt ? <span>, run of {facts.signedAt}</span> : null}
          </span>
        ) : null}
      </div>
      <div className="u3-opening-head">
        <h1 ref={titleRef} tabIndex={-1} id="analyze-opening-title" data-analyze-opening-title="">
          {/* The words come in anew; the heading itself stays, so the focus set on it is never lost. */}
          <span key={head.title}>{head.title}</span>
        </h1>
        <p key={head.sub}>{head.sub}</p>
      </div>
      {facts && counters ? (
        <>
          <div className="u3-opening-mid">
            <OpeningPicture source={source} scene={have?.scene ?? null} clock={clock} still={reduced} at={shownT} phase={phase} place={place} rule={rule} label={pictured} />
            <Counters facts={facts} counters={counters} phaseIndex={phaseIndex} known={ready} signed={isSigned} />
          </div>
          <PathList facts={facts} shown={counters.pathShown} />
          <div className="u3-opening-foot">
            <div className="u3-opening-slot" ref={slotRef}>
              {preparing ? (
                <PageWork items={work} done={workDone} />
              ) : isReady ? (
                steady ? (
                  <p className="u3-opening-go">
                    <UiButton variant="primary" iconEnd={<ArrowRight size={20} aria-hidden={true} />} onClick={() => finish('open')} data-analyze-opening-open="">
                      Open the analysis
                    </UiButton>
                    <span>Business, IT and Management each get their own view of it. {'Opens by itself in a moment.'}</span>
                  </p>
                ) : (
                  <p className="u3-opening-now">{'Opens by itself.'}</p>
                )
              ) : phase === 'sign' ? (
                <Seal hash={facts.fingerprint} signed={isSigned} share={phaseProgress('sign', shownT)} beat={Math.floor(shownT / WORDS_MS)} />
              ) : detail ? (
                <p className="u3-opening-now">
                  <span>{detail.text}</span>
                  {detail.count ? <small>{detail.count}</small> : null}
                </p>
              ) : null}
              <p className="sr-only" data-analyze-opening-detail="">
                {detail ? [detail.text, detail.count].filter(Boolean).join(', ') : ''}
              </p>
            </div>
            <Rail steps={steps} phase={phase} nowStep={nowStep} />
          </div>
        </>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------------------ parts */

/** The piece of work the page behind still does, named while the reader waits for it, and how many are ready. */
function PageWork({ items, done }: { items: readonly PageWorkItem[]; done: number }) {
  const now = items.find((w) => w.state === 'working');
  return (
    <p className="u3-opening-now" data-analyze-opening-preparing="">
      <LoaderCircle size={20} aria-hidden={true} className="u3-spin" />
      <span data-analyze-opening-work={now?.key ?? ''} data-state={now ? 'working' : 'done'}>
        <b>{now ? now.label : 'Putting the last pieces in place'}</b>
        {now ? `, ${now.why}` : null}
      </span>
      {now?.ai ? <FamilyChip kind="ai" /> : null}
      <small data-analyze-opening-work-count={done}>
        {done} of {items.length} ready
      </small>
    </p>
  );
}

/** The run's fingerprint, filling in digit by digit: only digits of the real one are shown, the rest are dots. */
function Seal({ hash, signed, share, beat }: { hash: string | null; signed: boolean; share: number; beat: number }) {
  if (!signed)
    return (
      <p className="u3-opening-now">
        <LoaderCircle size={20} aria-hidden={true} className="u3-spin" />
        <span>
          <b>Signing the run</b>, so every figure can be checked later
        </span>
      </p>
    );
  if (!hash)
    return (
      <p className="u3-opening-now">
        <Check size={20} aria-hidden={true} />
        <span>The run is signed</span>
      </p>
    );
  const shown = Math.floor(Math.min(1, share * 1.25) * 64);
  const digits = [...hash].map((c, i) => (i < shown ? c : (i + beat) % 3 ? '·' : '•')).join('');
  return (
    <p className="u3-opening-seal" data-full={shown >= 64 ? '' : undefined} data-analyze-opening-fingerprint={shown}>
      <svg viewBox="0 0 30 30" aria-hidden={true}>
        <circle cx="15" cy="15" r="13" pathLength={100} strokeDasharray={100} strokeDashoffset={100 - (shown / 64) * 100} />
        {shown >= 64 ? <path d="M9.500 15.500l4 4 7.500-8.500" /> : null}
      </svg>
      <b>Fingerprint</b>
      <span aria-hidden={true}>{digits.match(/.{8}/g)!.join(' ')}</span>
    </p>
  );
}

function Counters({ facts, counters, phaseIndex, known, signed }: { facts: OpeningFacts; counters: OpeningCounters; phaseIndex: number; known: boolean; signed: boolean }) {
  // A figure the run lacks leaves its tile out; one that is only not reached yet stands as a dash.
  const tiles = [
    { key: 'lines', label: 'lines read', value: counters.lines, from: 0, has: facts.lines !== null },
    { key: 'process', label: 'elements on the map', value: counters.elements, from: 1, has: !known || facts.elements !== null },
    { key: 'rules', label: 'rules in the code', value: counters.rules, from: 2, has: !known || facts.rules !== null },
    { key: 'findings', label: 'serious weak spots', value: counters.findings, from: 3, has: !signed || facts.findings !== null },
  ].filter((x) => x.has);
  return (
    <dl className="u3-opening-known" data-analyze-opening-counters="">
      {tiles.map((x) => {
        const on = phaseIndex >= x.from && x.value !== null;
        return (
          <div key={x.key} data-on={on ? '' : undefined} data-analyze-opening-counter={x.key} data-value={on ? (x.value ?? undefined) : undefined}>
            <dt>{x.label}</dt>
            <dd>{on ? fmt(x.value!) : <span aria-label="not yet">–</span>}</dd>
          </div>
        );
      })}
    </dl>
  );
}

/** The picture's steps in words, for a reader who does not see it. */
function PathList({ facts, shown }: { facts: OpeningFacts; shown: number }) {
  return (
    <ol className="sr-only" aria-label="The process, rebuilt from the code" data-analyze-opening-path={shown}>
      {facts.path.slice(0, shown).map((e) => (
        <li key={e.id} data-analyze-opening-element={e.shape}>
          {e.label}, line {e.lineStart}
        </li>
      ))}
    </ol>
  );
}

/** What is happening this moment, from the facts only. Never a time and never a model's text. */
function nowDetailOf({
  facts,
  counters,
  phase,
  isSigned,
  preparing,
  work,
  workDone,
  steady,
}: {
  facts: OpeningFacts;
  counters: OpeningCounters;
  phase: OpeningPhase;
  isSigned: boolean;
  preparing: boolean;
  work: readonly PageWorkItem[];
  workDone: number;
  steady: boolean;
}): NowDetail {
  if (phase === 'read')
    return { text: 'Reading the code', count: facts.lines !== null && counters.lines !== null ? `${fmt(counters.lines)} of ${fmt(facts.lines)} lines read` : undefined };
  if (phase === 'process') {
    const el = counters.pathShown > 0 ? facts.path[counters.pathShown - 1] : undefined;
    return { text: el ? `Placed on the map: ${el.label}` : 'Rebuilding the process', count: el ? `line ${el.lineStart}` : undefined };
  }
  if (phase === 'rules') {
    const r = counters.rulesShown > 0 ? facts.ruleChips[counters.rulesShown - 1] : undefined;
    return {
      text: r ? `Found a rule: ${r.label}` : 'Looking for the rules in the code',
      count: r ? `line ${r.line}` : undefined,
    };
  }
  if (phase === 'sign') return { text: isSigned ? 'Run signed' : 'Signing the run' };
  if (preparing) {
    const now = work.find((w) => w.state === 'working');
    return { text: now ? `${now.label}, ${now.why}` : 'Putting the last pieces in place', count: `${workDone} of ${work.length} ready` };
  }
  return { text: steady ? 'Everything is in place' : 'Putting the last pieces in place' };
}

/**
 * One rail through everything the opening waits for (owner, 24.12.2026): a segment per engine phase and one for the
 * page, each filling as its work goes (transform only).
 */
function Rail({ steps, phase, nowStep }: { steps: readonly RailStep[]; phase: OpeningPhase; nowStep: number }) {
  return (
    <div data-analyze-opening-progress="" data-analyze-opening-step={nowStep}>
      <ol aria-label="What the engine does" className="u3-opening-rail" data-analyze-opening-phases={phase}>
        {steps.map((s) => (
          <li key={s.key} data-analyze-opening-phase={s.state} data-analyze-opening-rail={s.key} aria-current={s.state === 'now' ? 'step' : undefined}>
            <i>
              <em style={{ transform: `scaleX(${s.fill})` }} />
            </i>
            <span>{s.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
