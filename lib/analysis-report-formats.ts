/**
 * The formats of the analysis report v2 as the page offers them (owner, 13.12.2026, Q2): Word and PDF by default —
 * two files, no ZIP — and BPMN, the workbook, CSV, Markdown, Confluence and the signed audit pack as one-tap extras.
 * The download's words name what it saves. Pure.
 */
import { handoverFileCount, handoverZipped, savedFormats, type HandoverFormat } from '@/lib/analysis-handover-files';

export const REPORT_DEFAULT_FORMATS: ReadonlySet<HandoverFormat> = new Set<HandoverFormat>(['docx', 'pdf']);

const ORDER: readonly HandoverFormat[] = ['docx', 'pdf', 'bpmn', 'xlsx', 'csv', 'md', 'html', 'auditpack'];
export const FORMAT_WORD: Readonly<Record<HandoverFormat, string>> = { docx: 'Word', pdf: 'PDF', bpmn: 'BPMN', xlsx: 'workbook', csv: 'CSV', md: 'Markdown', html: 'Confluence', auditpack: 'audit pack' };

/** The PDF comes from the print dialog, so alone it is no download. "Download Word + PDF" for one or two formats, else the count of saved files ("as ZIP" from three saved formats on) and the PDF. */
export function downloadLabel(formats: ReadonlySet<HandoverFormat>): string {
  const chosen = ORDER.filter((f) => formats.has(f));
  if (!chosen.length) return 'Choose a format';
  if (chosen.length === 1 && chosen[0] === 'pdf') return 'Print or save as PDF';
  if (chosen.length <= 2) return `Download ${chosen.map((f) => FORMAT_WORD[f]).join(' + ')}`;
  // Counted is what the browser saves; the PDF comes from the print dialog and is named beside it.
  const n = handoverFileCount(new Set(savedFormats(formats)));
  return `Download ${n} ${n === 1 ? 'file' : 'files'}${handoverZipped(formats) ? ' as ZIP' : ''}${formats.has('pdf') ? ' + PDF' : ''}`;
}
