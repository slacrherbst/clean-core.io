'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Actions, Card, CardTitle, DropField, FieldGap, Hint, LongList, PlainText, Section, SourceList, Strip, TextField, UiButton, WordLink } from '@/components/ui393';
import TargetEditionChoice, { type TargetEdition } from '@/components/TargetEditionChoice';
import { readUploadedFile } from '@/lib/own-code-zip';
import type { OwnCodeFile } from '@/lib/own-code-import';
import { splitIntoPrograms } from '@/lib/portfolio/batch-split';
import { portfolioApi, uploadChunks, type BatchState } from '@/lib/portfolio/client';
import { PORTFOLIO_BATCH_MAX_PROGRAMS, PORTFOLIO_DAILY_MAX_PROGRAMS } from '@/lib/portfolio/limits';
import {
  wt,
  ownCodeIssueText,
  portfolioLimitsLine,
  portfolioProgress,
  portfolioReadySummary,
} from '@/lib/workspace-messages';

/**
 * The batch run — roadmap 3.0.21 (1).
 *
 * Files are read and cut into programs in this browser by the single import's
 * own readers (`lib/portfolio/batch-split.ts`); nothing leaves it before
 * "Start the batch". Then the programs go up in parts, the server queues them,
 * and this card works the queue step by step while it is open, showing what is
 * done, running, failed and why. Closing the page pauses the batch; opening it
 * again goes on.
 */

let seq = 0;

const STATUS_WORD: Record<BatchState['items'][number]['status'], Parameters<typeof wt>[0]> = {
  queued: 'portfolio.statusQueued',
  running: 'portfolio.statusRunning',
  done: 'portfolio.statusDone',
  failed: 'portfolio.statusFailed',
};

export default function BatchRun({
  current,
  onChange,
}: {
  /** The account's open batch, or the last one; `null` when there is none. */
  current: BatchState | null;
  /** Called when a batch was created, moved on or ended, so the overview reloads. */
  onChange: (state: BatchState | null, finished: boolean) => void;
}) {
  const [files, setFiles] = useState<OwnCodeFile[]>([]);
  const [reading, setReading] = useState(0);
  const [name, setName] = useState('');
  const [edition, setEdition] = useState<TargetEdition>('private');
  const [release, setRelease] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState<BatchState | null>(current);
  const inputRef = useRef<HTMLInputElement>(null);
  const stepping = useRef(false);

  // The parent's batch replaces this card's copy when it changes (a reload,
  // another batch) — adjusted while rendering, not in an effect.
  const [shownCurrent, setShownCurrent] = useState<BatchState | null>(current);
  if (current !== shownCurrent) {
    setShownCurrent(current);
    setState(current);
  }

  const split = useMemo(() => splitIntoPrograms(files), [files]);
  const notReady = split.programs.filter((p) => !p.ready);
  // An upload that stopped half-way (the tab closed between two parts) has
  // nothing left to work: it is shown with its record's removal, not stepped.
  const incomplete = Boolean(
    state && !state.progress.finished && state.progress.queued === 0 && state.progress.running === 0 && state.items.length < state.batch.total,
  );
  const open = Boolean(state && !state.progress.finished && state.batch.status !== 'cancelled' && !incomplete);

  const addFiles = useCallback(async (list: FileList | File[]) => {
    const chosen = Array.from(list);
    if (chosen.length === 0) return;
    setReading((n) => n + 1);
    try {
      const read = await Promise.all(chosen.map((f) => readUploadedFile(f, `pf${++seq}`)));
      setFiles((prev) => [...prev, ...read]);
    } finally {
      setReading((n) => n - 1);
    }
  }, []);

  // Work the queue while the page is open: one step at a time, never two.
  useEffect(() => {
    if (!state || !open || stepping.current) return;
    let live = true;
    stepping.current = true;
    (async () => {
      try {
        const before = state.progress.done + state.progress.failed;
        const next = await portfolioApi.step(state.batch.id);
        // A step that moved nothing (its programs are held by another tab, or
        // wait to be picked up again) is followed by a pause, not a burst.
        if (next.progress.done + next.progress.failed === before) {
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
        if (!live) return;
        setState(next);
        onChange(next, next.progress.finished);
      } catch (err) {
        if (live) setError(err instanceof Error ? err.message : String(err));
      } finally {
        stepping.current = false;
      }
    })();
    return () => {
      live = false;
    };
  }, [state, open, onChange]);

  const start = useCallback(async () => {
    if (busy || split.ready.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const chunks = uploadChunks(split.ready);
      const created = await portfolioApi.createBatch(
        { name: name.trim(), edition, release: edition === 'private' ? release : '', total: split.ready.length },
        chunks[0],
      );
      for (const chunk of chunks.slice(1)) await portfolioApi.append(created.batchId, chunk);
      const step = await portfolioApi.step(created.batchId);
      setFiles([]);
      setName('');
      setState(step);
      onChange(step, step.progress.finished);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [busy, split.ready, name, edition, release, onChange]);

  const cancel = useCallback(async () => {
    if (!state) return;
    setError('');
    try {
      const next = await portfolioApi.cancel(state.batch.id);
      setState(next);
      onChange(next, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [state, onChange]);

  const remove = useCallback(async () => {
    if (!state) return;
    setError('');
    try {
      await portfolioApi.removeBatch(state.batch.id);
      setState(null);
      onChange(null, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [state, onChange]);

  return (
    <Section title={wt('portfolio.batchTitle')} sub={wt('portfolio.batchLead')} data-portfolio-batch="">
      {open ? null : (
        <>
          {/* The request of privacy policy section 2, before anything is chosen (legal review of 05.11.2026). */}
          <Strip tone="warning" title={wt('portfolio.cleanTitle')} data-portfolio-clean-notice="">
            {wt('portfolio.cleanLead')}
          </Strip>
          <Card pad>
            <DropField
              data-portfolio-drop=""
              title={wt('portfolio.drop')}
              text={<span data-portfolio-limits="">{portfolioLimitsLine(PORTFOLIO_BATCH_MAX_PROGRAMS, PORTFOLIO_DAILY_MAX_PROGRAMS)}</span>}
              onFiles={(list) => void addFiles(list)}
              actions={
                <UiButton onClick={() => inputRef.current?.click()} data-portfolio-choose="">
                  {wt('portfolio.choose')}
                </UiButton>
              }
            />
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".abap,.txt,.zip"
              aria-label={wt('portfolio.choose')}
              className="hidden"
              data-portfolio-input=""
              onChange={(e) => {
                if (e.target.files) void addFiles(e.target.files);
                e.target.value = '';
              }}
            />
            {reading > 0 ? <PlainText role="status">{wt('portfolio.reading')}</PlainText> : null}

            {split.programs.length > 0 || split.refused.length > 0 ? (
              <FieldGap>
                <CardTitle>
                  <span data-portfolio-split="">{portfolioReadySummary(split.ready.length, notReady.length, split.overLimit.length)}</span>
                </CardTitle>
                <LongList label={portfolioReadySummary(split.ready.length, notReady.length, split.overLimit.length)}>
                  <SourceList
                    items={[
                      ...split.programs.map((p) => ({
                        key: p.name,
                        ok: p.ready,
                        name: <code>{p.name}</code>,
                        text: [p.objects.join(', '), ...p.issues.map(ownCodeIssueText)].filter(Boolean).join(' · '),
                        data: { 'data-portfolio-program': p.name, 'data-ready': p.ready ? 'yes' : 'no' },
                      })),
                      ...split.refused.map((f) => ({
                        key: `refused-${f.name}`,
                        ok: false,
                        name: <code>{f.name}</code>,
                        text: f.issues.map(ownCodeIssueText).join(' · '),
                        data: { 'data-portfolio-refused': f.name },
                      })),
                    ]}
                  />
                </LongList>
                <FieldGap>
                  <TextField label={wt('portfolio.batchName')} hint={wt('portfolio.batchNameHelp')} type="text" value={name} maxLength={120} data-portfolio-batch-name="" onChange={setName} />
                </FieldGap>
                <FieldGap>
                  <TargetEditionChoice value={edition} onChange={setEdition} disabled={busy} release={release} onReleaseChange={setRelease} />
                </FieldGap>
                <Actions>
                  <UiButton variant="primary" busy={busy} disabled={busy || reading > 0 || split.ready.length === 0} onClick={() => void start()} data-portfolio-start="">
                    {busy ? wt('portfolio.starting') : wt('portfolio.start')}
                  </UiButton>
                  <UiButton onClick={() => setFiles([])} disabled={busy}>
                    {wt('portfolio.clear')}
                  </UiButton>
                </Actions>
              </FieldGap>
            ) : null}
          </Card>
        </>
      )}

      {error ? <Strip tone="error" announce>{error}</Strip> : null}

      {state ? (
        <Card pad data-portfolio-progress={state.batch.id}>
          <CardTitle>
            {wt('portfolio.progressTitle')} · {state.batch.name}
          </CardTitle>
          <PlainText role="status">
            <span data-portfolio-progress-line="">{portfolioProgress(state.progress)}</span>
          </PlainText>
          {incomplete ? <Strip tone="warning">{wt('portfolio.uploadIncomplete')}</Strip> : null}
          {open ? <Hint>{wt('portfolio.progressLead')}</Hint> : null}
          {open ? <Hint>{wt('portfolio.cancelConfirm')}</Hint> : null}
          <LongList label={wt('portfolio.progressTitle')}>
            <SourceList
              items={state.items.map((item) => ({
                key: item.id,
                ok: !item.reason,
                name: <code>{item.name}</code>,
                text: [wt(STATUS_WORD[item.status]), item.reason].filter(Boolean).join(' · '),
                side: item.projectId ? <WordLink href={`/project/${item.projectId}`}>{wt('portfolio.openProject')}</WordLink> : null,
                data: { 'data-portfolio-item': item.name, 'data-status': item.status },
              }))}
            />
          </LongList>
          <Actions>
            {open ? (
              <UiButton onClick={() => void cancel()} data-portfolio-cancel="">
                {wt('portfolio.cancel')}
              </UiButton>
            ) : (
              <UiButton onClick={() => void remove()} data-portfolio-remove="">
                {wt('portfolio.removeRecord')}
              </UiButton>
            )}
          </Actions>
        </Card>
      ) : (
        <Hint>{wt('portfolio.noBatch')}</Hint>
      )}
    </Section>
  );
}
