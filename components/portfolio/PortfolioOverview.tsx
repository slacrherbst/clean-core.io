'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Actions, Card, CardTitle, ChipButton, Columns, Fold, GroupedTable, Hint, MeterList, Strip, WordLink, WordList } from '@/components/ui393';
import CcProvenanceChip from '@/components/cc/ProvenanceChip';
import { CcCleanCoreLevel } from '@/components/cc/Identifier';
import { saveAs } from '@/lib/fileSaver';
import { levelCountsOf, type PortfolioView, type ProgramRef } from '@/lib/portfolio/aggregate';
import { portfolioCsv, portfolioWorkbook } from '@/lib/portfolio/export';
import {
  wt,
  PORTFOLIO_EXPORT_NOTE,
  portfolioBucketLabel,
  portfolioCoverage,
  portfolioNotDeterminedLabel,
  portfolioObjectUses,
  portfolioObjectsAssigned,
  portfolioProgramCount,
  portfolioRecurringLine,
} from '@/lib/workspace-messages';
import { scoreBand } from '@/lib/clean-core-score';

/**
 * The aggregated view on screen — roadmap 3.0.21 (2) and (3).
 *
 * Read-only: every figure is a count with the programs behind it, and every
 * program opens its project where the reader may open it (`openable`). Not
 * determined has its own card and is never folded into a figure. No average,
 * no portfolio score (`lib/portfolio/aggregate.ts`).
 *
 * The print is one page for a steering meeting: the figures and the coverage,
 * without the program lists, the controls or the app's chrome
 * (`data-portfolio-print`, `print:` variants).
 */

/** Rows of a long list the one-page print keeps. */
const PRINT_ROWS = 6;

function ProgramLinks({ programs, openable }: { programs: ProgramRef[]; openable: ReadonlySet<string> }) {
  if (programs.length === 0) return null;
  return (
    <div className="print:hidden">
      <Fold title={wt('portfolio.showPrograms')} note={String(programs.length)}>
        <WordList
          data-portfolio-programs=""
          items={programs.map((p) => ({
            key: p.projectId,
            node: openable.has(p.projectId) ? <WordLink href={`/project/${p.projectId}`}>{p.name}</WordLink> : p.name,
          }))}
        />
      </Fold>
    </div>
  );
}

type Row = { figure: string; lead?: React.ReactNode; label: React.ReactNode; count: number; of: number; programs: ProgramRef[]; offPaper?: boolean };

/** One question of the view: what is counted, how it is read, and the counts with the programs behind each. */
function FigureCard({ title, meta, lead, rows, none, openable, ...data }: { title: string; meta?: React.ReactNode; lead: string; rows: readonly Row[]; none?: string; openable: ReadonlySet<string> } & { [data: `data-${string}`]: string | undefined }) {
  return (
    <Card pad>
      <CardTitle>{title}</CardTitle>
      <Hint>
        {meta}
        {meta ? ' · ' : null}
        {lead}
      </Hint>
      {rows.length === 0 && none ? (
        <Hint>{none}</Hint>
      ) : (
        <MeterList
          {...data}
          items={rows.map((r) => ({
            key: r.figure,
            lead: r.lead,
            label: r.label,
            count: r.count,
            of: r.of,
            offPaper: r.offPaper,
            data: { 'data-portfolio-figure': r.figure },
            more: <ProgramLinks programs={r.programs} openable={openable} />,
          }))}
        />
      )}
    </Card>
  );
}

export default function PortfolioOverview({
  view,
  openable,
  truncated,
  title,
}: {
  view: PortfolioView;
  openable: readonly string[];
  truncated: boolean;
  /** The name the exports and the print carry. */
  title: string;
}) {
  const canOpen = new Set(openable);
  const [exportError, setExportError] = useState('');
  const coverage = portfolioCoverage(view.coverage);
  const analysed = view.coverage.analysed;
  const fileBase = `portfolio-${title.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'overview'}`;

  const exportCsv = async () => {
    setExportError('');
    try {
      await saveAs(new Blob([portfolioCsv(view)], { type: 'text/csv;charset=utf-8' }), `${fileBase}.csv`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : String(err));
    }
  };
  const exportXlsx = async () => {
    setExportError('');
    try {
      const mod = await import('exceljs');
      const ExcelJS = ((mod as unknown as { default?: typeof mod }).default ?? mod) as unknown as Parameters<typeof portfolioWorkbook>[0];
      const buffer = await portfolioWorkbook(ExcelJS, view, title);
      await saveAs(
        new Blob([buffer as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
        `${fileBase}.xlsx`,
      );
    } catch (err) {
      setExportError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4" data-portfolio-overview="" data-portfolio-print="">
      <Card pad>
        <div className="hidden print:block">
          <CardTitle>
            {wt('portfolio.printHeading')} · {title}
          </CardTitle>
        </div>
        <CardTitle>
          <span data-portfolio-coverage="">{coverage}</span>
        </CardTitle>
        <Hint>
          <CcProvenanceChip value="reconstructed" /> <span data-portfolio-note="">{PORTFOLIO_EXPORT_NOTE}</span>
        </Hint>
        {truncated ? <Strip tone="warning">{wt('portfolio.viewTruncated')}</Strip> : null}
        <div className="mt-4 print:hidden" role="group" aria-label={wt('portfolio.exportTitle')}>
          <Actions>
            <ChipButton icon={<Download size={16} aria-hidden={true} />} onClick={() => void exportCsv()} data-portfolio-export="csv">
              {wt('portfolio.exportCsv')}
            </ChipButton>
            <ChipButton icon={<FileSpreadsheet size={16} aria-hidden={true} />} onClick={() => void exportXlsx()} data-portfolio-export="xlsx">
              {wt('portfolio.exportXlsx')}
            </ChipButton>
            <ChipButton icon={<Printer size={16} aria-hidden={true} />} onClick={() => window.print()} data-portfolio-export="print">
              {wt('portfolio.print')}
            </ChipButton>
          </Actions>
        </div>
        {exportError ? <Strip tone="error" announce>{exportError}</Strip> : null}
      </Card>

      <Columns of={2}>
        <FigureCard
          title={wt('portfolio.bandsTitle')}
          meta={portfolioProgramCount(analysed)}
          lead={wt('portfolio.bandsLead')}
          openable={canOpen}
          data-portfolio-bands=""
          rows={[...view.bands].reverse().map((b) => ({ figure: `band-${b.key}`, label: `${b.range} · ${b.label}`, count: b.programs.length, of: analysed, programs: b.programs }))}
        />
        <FigureCard
          title={wt('portfolio.levelsTitle')}
          meta={portfolioObjectUses(view.levelUses, analysed)}
          lead={wt('portfolio.levelsLead')}
          openable={canOpen}
          data-portfolio-levels=""
          rows={view.levels.map((l) => ({
            figure: `level-${l.grade}`,
            lead: <CcCleanCoreLevel value={l.grade} />,
            label: l.grade === 'Unknown' ? wt('portfolio.levelUnknown') : `${wt('portfolio.levelWord')} ${l.grade}`,
            count: l.uses,
            of: view.levelUses,
            programs: l.programs,
          }))}
        />
        <FigureCard
          title={wt('portfolio.bucketsTitle')}
          meta={portfolioObjectsAssigned(view.bucketObjects, analysed)}
          lead={wt('portfolio.bucketsLead')}
          openable={canOpen}
          data-portfolio-buckets=""
          rows={view.buckets.map((b) => ({ figure: `bucket-${b.bucket}`, label: portfolioBucketLabel(b.bucket), count: b.objects, of: view.bucketObjects, programs: b.programs }))}
        />
        <FigureCard
          title={wt('portfolio.notDeterminedTitle')}
          meta={<CcProvenanceChip value="not-determined" />}
          lead={wt('portfolio.notDeterminedLead')}
          none={wt('portfolio.nothingOpen')}
          openable={canOpen}
          data-portfolio-not-determined=""
          rows={view.notDetermined.map((f) => ({ figure: `nd-${f.key}`, label: portfolioNotDeterminedLabel(f.key), count: f.programs.length, of: view.coverage.projects, programs: f.programs }))}
        />
        <FigureCard
          title={wt('portfolio.recurringTitle')}
          meta={String(view.recurring.length)}
          lead={wt('portfolio.recurringLead')}
          none={wt('portfolio.noneRecur')}
          openable={canOpen}
          data-portfolio-recurring=""
          rows={view.recurring.map((r, i) => ({ figure: `object-${r.object}`, label: portfolioRecurringLine(r.object, r.use, r.programs.length), count: r.programs.length, of: analysed, programs: r.programs, offPaper: i >= PRINT_ROWS }))}
        />
        <FigureCard
          title={wt('portfolio.kindsTitle')}
          meta={String(view.kinds.length)}
          lead={wt('portfolio.kindsLead')}
          none={wt('portfolio.noKinds')}
          openable={canOpen}
          data-portfolio-kinds=""
          rows={view.kinds.slice(0, 20).map((k, i) => ({ figure: `kind-${k.kind}`, label: k.label, count: k.programs.length, of: analysed, programs: k.programs, offPaper: i >= PRINT_ROWS }))}
        />
      </Columns>

      <div className="print:hidden" data-portfolio-table="">
        <GroupedTable
          label={wt('portfolio.programsTitle')}
          columns={[wt('portfolio.colProgram'), wt('portfolio.colScore'), wt('portfolio.colBand'), wt('portfolio.colLevels'), wt('portfolio.colIncludes')]}
          widths={[1.6, 0.7, 1, 1.2, 1.4]}
          groups={[
            {
              key: 'programs',
              title: '',
              rows: view.programs.map((p) => {
                const levels = levelCountsOf(p);
                return {
                  key: p.projectId,
                  cells: [
                    canOpen.has(p.projectId) ? <WordLink key="n" href={`/project/${p.projectId}`} data-portfolio-row={p.projectId}>{p.name}</WordLink> : p.name,
                    typeof p.score === 'number' ? p.score : wt('portfolio.notAnalysed'),
                    typeof p.score === 'number' ? scoreBand(p.score).label : '',
                    p.analysed ? `${levels.A} · ${levels.B} · ${levels.C} · ${levels.D} · ${levels.Unknown}` : '',
                    p.includesNotRead.length ? <code key="i">{p.includesNotRead.join(', ')}</code> : '',
                  ],
                };
              }),
            },
          ]}
        />
      </div>
    </div>
  );
}
