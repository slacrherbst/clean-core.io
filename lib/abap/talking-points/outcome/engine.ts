/**
 * The one door from the outcome detectors to `lib/engine4` (ADR-133): every other file of this folder imports from
 * here, so `tests/engine4-layer-guard.spec.ts` can name one file and exactly these modules.
 */
export type { Block, BlockNode, BlockTree } from '../../../engine4/blocks';
export { callGraph, type CallEdge, type CallGraph } from '../../../engine4/calls';
export { isCustomerName } from '../../../engine4/conventions';
export { effectSummary, type Effect } from '../../../engine4/effects';
export { references, type ReferenceTable } from '../../../engine4/references';
export { unitsOf, type StatementKind } from '../../../engine4/statement-kinds';
export type { Statement } from '../../../engine4/statements';
export { lookup, type SymbolEntry, type SymbolTable } from '../../../engine4/symbols';
export { CANDIDATES_READ } from '../../../engine4/values';
