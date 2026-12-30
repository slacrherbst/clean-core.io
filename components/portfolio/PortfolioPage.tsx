'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { getAuth } from '@/lib/firebase';
import { Actions, Card, CardTitle, Columns, FieldGap, FormCard, Hint, LongList, Page, PageTop, PlainText, Section, SelectField, Strip, TextButton, TextField, Tick, UiButton } from '@/components/ui393';
import BatchRun from './BatchRun';
import PortfolioOverview from './PortfolioOverview';
import SharePanel from './SharePanel';
import type { PortfolioAccess } from '@/lib/portfolio/access';
import { portfolioApi, type BatchState, type OverviewState, type SelectionSummary } from '@/lib/portfolio/client';
import { wt } from '@/lib/workspace-messages';

/**
 * The portfolio — roadmap 3.0.21: batch run, aggregated view, exports and
 * sharing, on one Object Page.
 *
 * Open only to an account whose own model key is stored and tested; without
 * it the page says why and leads to Settings, and draws nothing else
 * (`GET /api/portfolio/access`; every route asks again for itself).
 */

const ALL = '__all__';

export default function PortfolioPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [access, setAccess] = useState<PortfolioAccess | null>(null);
  const [accessError, setAccessError] = useState('');
  const [current, setCurrent] = useState<BatchState | null>(null);
  const [scope, setScope] = useState<string>(ALL);
  const [selections, setSelections] = useState<SelectionSummary[]>([]);
  const [loaded, setLoaded] = useState<{ key: string; answer: OverviewState | null; error: string } | null>(null);
  const [allPrograms, setAllPrograms] = useState<{ projectId: string; name: string }[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [selectionName, setSelectionName] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [selectionBusy, setSelectionBusy] = useState(false);
  const [selectionUpdated, setSelectionUpdated] = useState(false);
  const [shareVersion, setShareVersion] = useState(0);

  useEffect(
    () =>
      onAuthStateChanged(getAuth(), (u) => {
        setUser(u);
        setAuthChecked(true);
      }),
    [],
  );

  useEffect(() => {
    if (!user) return;
    let live = true;
    (async () => {
      try {
        const a = await portfolioApi.access();
        if (!live) return;
        setAccess(a);
        if (!a.open) return;
        const [{ batches }, { selections: s }] = await Promise.all([portfolioApi.batches(), portfolioApi.selections()]);
        if (!live) return;
        setCurrent(batches.find((b) => !b.progress.finished && b.batch.status !== 'cancelled') ?? batches[0] ?? null);
        setSelections(s);
      } catch (err) {
        if (live) setAccessError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      live = false;
    };
  }, [user]);

  // What the overview card shows is the answer for the key it was asked for;
  // until that answer arrives, the card says it is reading.
  const requestKey = `${scope}|${reloadKey}`;
  const viewLoading = Boolean(access?.open) && loaded?.key !== requestKey;
  const overview = loaded?.key === requestKey ? loaded.answer : null;
  const viewError = loaded?.key === requestKey ? loaded.error : '';

  useEffect(() => {
    if (!access?.open) return;
    let live = true;
    const key = `${scope}|${reloadKey}`;
    (async () => {
      try {
        const answer = await portfolioApi.overview(scope === ALL ? undefined : scope);
        if (!live) return;
        setLoaded({ key, answer, error: '' });
        if (scope === ALL) setAllPrograms(answer.view.programs.map((p) => ({ projectId: p.projectId, name: p.name })));
      } catch (err) {
        if (live) setLoaded({ key, answer: null, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return () => {
      live = false;
    };
  }, [access, scope, reloadKey]);

  // Memoised: the batch card re-runs its step loop when this changes.
  const onBatchChange = useCallback((state: BatchState | null, finished: boolean) => {
    setCurrent(state);
    if (finished) setReloadKey((k) => k + 1);
  }, []);

  const scopeOptions = useMemo(
    () => [{ value: ALL, label: wt('portfolio.scopeAll') }, ...selections.map((s) => ({ value: s.id, label: s.name }))],
    [selections],
  );

  const saveSelection = async () => {
    setSelectionBusy(true);
    setSelectionError('');
    try {
      const { selection } = await portfolioApi.createSelection(selectionName.trim(), [...pick]);
      setSelections((prev) => [selection, ...prev]);
      setSelectionName('');
      setPick(new Set(selection.projectIds));
      setSelectionUpdated(false);
      setScope(selection.id);
    } catch (err) {
      setSelectionError(err instanceof Error ? err.message : String(err));
    } finally {
      setSelectionBusy(false);
    }
  };

  // Choosing a named selection ticks its projects, so the owner edits the
  // list in place; "all projects" starts from an empty pick again.
  const chooseScope = (next: string) => {
    setScope(next);
    setSelectionUpdated(false);
    setSelectionError('');
    setPick(new Set(next === ALL ? [] : selections.find((s) => s.id === next)?.projectIds ?? []));
  };

  const updateSelection = async () => {
    if (scope === ALL) return;
    setSelectionBusy(true);
    setSelectionError('');
    setSelectionUpdated(false);
    try {
      const { projectIds } = await portfolioApi.updateSelection(scope, [...pick]);
      setSelections((prev) => prev.map((s) => (s.id === scope ? { ...s, projectIds } : s)));
      setPick(new Set(projectIds));
      setSelectionUpdated(true);
      setReloadKey((k) => k + 1);
      setShareVersion((v) => v + 1);
    } catch (err) {
      setSelectionError(err instanceof Error ? err.message : String(err));
    } finally {
      setSelectionBusy(false);
    }
  };

  const programNames = useMemo(() => Object.fromEntries(allPrograms.map((p) => [p.projectId, p.name])), [allPrograms]);

  const deleteSelection = async () => {
    if (scope === ALL) return;
    setSelectionError('');
    try {
      await portfolioApi.deleteSelection(scope);
      setSelections((prev) => prev.filter((s) => s.id !== scope));
      chooseScope(ALL);
    } catch (err) {
      setSelectionError(err instanceof Error ? err.message : String(err));
    }
  };

  const batchProjects = useMemo(
    () => (current ? current.items.map((i) => i.projectId).filter((id): id is string => Boolean(id)) : []),
    [current],
  );

  const scopeName = scope === ALL ? wt('portfolio.scopeAll') : selections.find((s) => s.id === scope)?.name ?? '';

  return (
    <Page data-cc-portfolio="">
      <div className="print:hidden">
        <PageTop title={wt('portfolio.title')} sub={wt('portfolio.lead')} actions={<UiButton href="/dashboard">{wt('portfolio.backToWorkspace')}</UiButton>} />
      </div>

      {!authChecked || (user && !access && !accessError) ? <PlainText role="status">{wt('portfolio.loading')}</PlainText> : null}
      {accessError ? <Strip tone="error" announce>{accessError}</Strip> : null}

      {access && !access.open ? (
        <Strip
          data-portfolio-closed={access.reason}
          title={wt('portfolio.closedTitle')}
          actions={
            <UiButton href="/settings#own-key" variant="primary">
              {wt('portfolio.settingsLink')}
            </UiButton>
          }
        >
          {access.message}
        </Strip>
      ) : null}

      {access?.open ? (
        <>
          <div className="print:hidden">
            <BatchRun current={current} onChange={onBatchChange} />
          </div>

          <Section
            title={wt('portfolio.viewTitle')}
            sub={wt('portfolio.notSigned')}
            side={
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <SelectField<string> label={wt('portfolio.scope')} showLabel value={scope} options={scopeOptions} onChange={chooseScope} data-portfolio-scope="" />
                {scope !== ALL ? <TextButton onClick={() => void deleteSelection()}>{wt('portfolio.selectionDelete')}</TextButton> : null}
              </div>
            }
          >
            {viewLoading ? (
              <Card pad>
                <PlainText role="status">{wt('portfolio.viewLoading')}</PlainText>
              </Card>
            ) : viewError ? (
              <Strip tone="error" title={wt('portfolio.viewFailed')} announce>
                {viewError}
              </Strip>
            ) : overview && overview.view.coverage.projects === 0 ? (
              <Card pad tone="quiet">
                <PlainText>{wt('portfolio.viewEmpty')}</PlainText>
              </Card>
            ) : overview ? (
              <PortfolioOverview view={overview.view} openable={overview.openable} truncated={overview.truncated} title={scopeName} />
            ) : null}
          </Section>

          <div className="print:hidden">
            <Section title={wt('portfolio.selectionTitle')} sub={wt('portfolio.selectionLead')}>
              <Columns of={2}>
                <FormCard
                  title={wt('portfolio.selectionPick')}
                  data-portfolio-selection-editor=""
                  foot={
                    <>
                      <UiButton
                        variant="primary"
                        busy={selectionBusy}
                        disabled={selectionBusy || !selectionName.trim() || pick.size === 0}
                        onClick={() => void saveSelection()}
                        data-portfolio-selection-save=""
                      >
                        {wt('portfolio.selectionSave')}
                      </UiButton>
                      {scope !== ALL ? (
                        <UiButton busy={selectionBusy} disabled={selectionBusy || pick.size === 0} onClick={() => void updateSelection()} data-portfolio-selection-update="">
                          {wt('portfolio.selectionUpdate')}
                        </UiButton>
                      ) : null}
                    </>
                  }
                >
                  <TextField label={wt('portfolio.selectionName')} type="text" value={selectionName} maxLength={120} data-portfolio-selection-name="" onChange={setSelectionName} />
                  {batchProjects.length > 0 ? (
                    <Actions>
                      <UiButton onClick={() => setPick(new Set(batchProjects))} data-portfolio-from-batch="">
                        {wt('portfolio.selectionFromBatch')}
                      </UiButton>
                    </Actions>
                  ) : null}
                  <FieldGap>
                    <LongList label={wt('portfolio.selectionPick')}>
                      {allPrograms.map((p) => (
                        <Tick
                          key={p.projectId}
                          label={p.name}
                          checked={pick.has(p.projectId)}
                          onChange={(next) =>
                            setPick((prev) => {
                              const out = new Set(prev);
                              if (next) out.add(p.projectId);
                              else out.delete(p.projectId);
                              return out;
                            })
                          }
                        />
                      ))}
                    </LongList>
                  </FieldGap>
                  {selectionError ? <Strip tone="error" announce>{selectionError}</Strip> : null}
                  {selectionUpdated ? <Strip tone="success" announce>{wt('portfolio.selectionUpdated')}</Strip> : null}
                </FormCard>

                {scope !== ALL ? (
                  <SharePanel key={`${scope}|${shareVersion}`} selectionId={scope} names={programNames} />
                ) : (
                  <Card pad>
                    <CardTitle>{wt('portfolio.shareTitle')}</CardTitle>
                    <Hint>
                      <span data-portfolio-share-needs-selection="">{wt('portfolio.shareNeedsSelection')}</span>
                    </Hint>
                  </Card>
                )}
              </Columns>
            </Section>
          </div>
        </>
      ) : null}
    </Page>
  );
}
