import { businessObjectOf, type ProcessAreaId } from './objects';

/**
 * Which business process a program belongs to, by the SAP data it uses (engine 3.9.0, ADR-151). A reading, not a
 * claim: the caller says what it rests on. Provenance of the words: see `objects.ts`.
 */
export const PROCESS_AREA_NAMES: Readonly<Record<Exclude<ProcessAreaId, 'master-data' | 'cross'>, string>> = Object.freeze({
  'order-to-cash': 'sales and billing (order to cash)',
  'purchase-to-pay': 'purchasing and supplier invoices (purchase to pay)',
  'record-to-report': 'accounting and controlling (record to report)',
  'plan-to-produce': 'production (plan to produce)',
  'hire-to-retire': 'human resources (hire to retire)',
  warehouse: 'warehouse management',
  maintenance: 'plant maintenance',
  quality: 'quality management',
  project: 'project management',
  asset: 'fixed asset accounting',
  treasury: 'payments and treasury',
});

export interface ProcessArea {
  id: keyof typeof PROCESS_AREA_NAMES;
  name: string;
  /** The tables that decided it, those the program changes first. */
  tables: string[];
}

/**
 * The one area most of the program's SAP tables belong to, or null. Master data and cross-application tables and stock belong to
 * every process and decide nothing; a changed table counts three times a read one. An area is named only from three
 * tables or a changed one, and only when it holds more than half of the weight.
 */
export function processAreaOf(reads: readonly string[], writes: readonly string[]): ProcessArea | null {
  const weight = new Map<ProcessArea['id'], { sum: number; tables: string[] }>();
  let total = 0;
  const count = (name: string, by: number) => {
    const area = businessObjectOf(name)?.area;
    if (!area || area === 'master-data' || area === 'cross') return;
    total += by;
    const held = weight.get(area) ?? { sum: 0, tables: [] };
    held.sum += by;
    held.tables.push(name.toUpperCase());
    weight.set(area, held);
  };
  const written = new Set(writes.map((t) => t.toUpperCase()));
  written.forEach((t) => count(t, 3));
  new Set(reads.map((t) => t.toUpperCase())).forEach((t) => { if (!written.has(t)) count(t, 1); });
  const best = [...weight].sort((a, b) => b[1].sum - a[1].sum)[0];
  if (!best || best[1].sum < 3 || best[1].sum * 2 <= total) return null;
  return { id: best[0], name: PROCESS_AREA_NAMES[best[0]], tables: best[1].tables };
}
