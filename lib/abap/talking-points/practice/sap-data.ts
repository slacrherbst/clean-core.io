import { programOf, reads, writesOf, type Line, type Program } from '../effect/program';
import { word } from '../effect/words';
import type { TalkingPoint } from '../types';
import { around, condition, isLoop, literalOf, point, unitAround } from './base';
import { subjectOf } from '../effect/conditions';

type Options = { engineVersion: string | null };

const from = (s: Line): string[] => s.units.flatMap((x, i) => (x.up === 'FROM' || x.up === 'JOIN' ? [s.units[i + 1]?.up ?? ''] : []));
const selects = (p: Program): Line[] => p.lines.filter((s) => !s.dead && (s.kind === 'Select' || s.kind === 'SelectLoop'));
/** `field = value` pairs of the `WHERE` condition. */
const where = (p: Program, s: Line): Array<{ field: string; value: string | null }> => {
  const at = s.units.findIndex((x) => x.up === 'WHERE');
  return at < 0 ? [] : s.units.flatMap((x, i) => (i > at && x.kind === 'name' && /^(?:=|EQ)$/.test(s.units[i + 1]?.up ?? '') ? [{ field: x.up.split(/[~]/).pop() ?? '', value: literalOf(p, s.units[i + 2], s.index) }] : []));
};

const PLACE: Readonly<Record<string, string>> = { WERKS: 'plant', SWERK: 'plant', IWERK: 'plant', BUKRS: 'company code', VKORG: 'sales organization', EKORG: 'purchasing organization', EKGRP: 'purchasing group', LGORT: 'storage location', LGNUM: 'warehouse', KOKRS: 'controlling area', PERSA: 'personnel area', GSBER: 'business area', VTWEG: 'distribution channel', SPART: 'division', BRGRU: 'authorization group', KKBER: 'credit control area' };

/**
 * The permission check leaves out for which part of the company.
 *
 * Proof: `AUTHORITY-CHECK` passes a field as `DUMMY` (not checked), or gives it only the first value of a selection the
 * user can fill with many.
 */
export function permissionForAPart(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'AuthorityCheck') continue;
    const u = s.units;
    for (let i = 0; i < u.length; i++) {
      if (u[i].up !== 'ID' || u[i + 1]?.kind !== 'text') continue;
      const place = PLACE[(u[i + 1].value ?? '').trim().toUpperCase()];
      if (!place) continue;
      if (u[i + 2]?.up === 'DUMMY') {
        return [point('permission-for-a-part', 3, s, [], `The permission check does not look at the ${place}`,
          `The program asks whether the user may do this at all, and expressly leaves out for which ${place}. Whoever has the right for one ${place} passes for all of them.`,
          `Should a user see or change only the data of the own ${place}?`)];
      }
      if (u[i + 2]?.up === 'FIELD' && /-LOW$/.test(u[i + 3]?.up ?? '')) {
        // Checked one by one inside a pass over the selection.
        if (around(p, s.index).some(isLoop)) continue;
        return [point('permission-for-a-part', 3, s, [], `Only the first ${place} is checked for permission`,
          `The user can enter several values or a range, but the permission check gets only the first one.`,
          `Should every ${place} of the selection be checked?`)];
      }
    }
  }
  return [];
}

/** Goods movement types whose reversal is the next number. */
const REVERSED = /^(?:101|201|221|231|241|251|261|281|291|301|309|311|331|333|335|341|343|351|501|511|521|531|541|543|551|553|555|561|601|641|643|701|703|707)$/;

/**
 * Movements that were taken back still count.
 *
 * Proof: a read of goods movements asks for one movement type, and the type of its reversal, always the next number,
 * stands nowhere in the program; or a sum of the order history takes only the debit side.
 */
export function reversalsLeftOut(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of selects(p)) {
    const t = from(s);
    const w = where(p, s);
    const type = w.find((x) => x.field === 'BWART' && REVERSED.test(x.value ?? ''));
    if (type && t.some((x) => /^(?:MSEG|EKBE|MATDOC)$/.test(x))) {
      const back = String(Number(type.value) + 1);
      if (p.lines.some((x) => x.units.some((y) => y.kind === 'text' && y.value === back)) || w.some((x) => x.field === 'SMBLN')) continue;
      return [point('reversals-left-out', 2, s, [], 'Goods movements that were cancelled or returned still count',
        `The program reads movement type ${type.value} only. The movement that takes it back (${back}) is not looked at, so a withdrawn or corrected posting stays in the result.`,
        'Should cancelled movements be taken out?')];
    }
    if (t.includes('EKBE') && w.some((x) => x.field === 'SHKZG' && x.value === 'S') && s.units.some((x) => x.up === 'SUM')) {
      return [point('reversals-left-out', 2, s, [], 'Goods that were sent back still count as received',
        'The program adds up only the receipts of the order. Returns and cancelled receipts stand on the other side and are not taken off.',
        'Should returned goods lower the received quantity here?')];
    }
  }
  return [];
}

/** The stock of a whole plant, whichever storage location holds it. */
export function stockOfAllLocations(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of selects(p)) {
    const t = from(s);
    if (!t.includes('MARD') || !s.units.some((x) => x.up === 'SUM') || s.units.some((x) => /(?:^|~|-)LGORT$/.test(x.up))) continue;
    return [point('stock-of-all-locations', 1, s, [], 'The stock of all storage locations counts together',
      'The program adds up the stock of the whole plant. It does not show in which storage location the goods are, or whether they are at hand where they are needed.',
      'Should blocked, outside or distant storage locations count?')];
  }
  return [];
}

/** Only normally posted documents are read: `BSTAT` empty. */
export function onlyNormalDocuments(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of selects(p)) {
    if (!from(s).includes('BKPF')) continue;
    const w = where(p, s);
    const normal = w.some((x) => x.field === 'BSTAT' && x.value !== null && x.value.trim() === '');
    if (!normal) continue;
    return [point('only-normal-documents', 1, s, [], 'Only normally posted documents are looked at',
      'Parked, held, noted and other special documents are left out, and the program does not say so.',
      'Does the reader of the result expect parked documents in it?')];
  }
  return [];
}

/**
 * Success is recognised by one message number.
 *
 * Proof: behind a screen entry (`CALL TRANSACTION`) the program looks for one message by its number in the list of
 * answers and treats every other end as a failure.
 */
export function successByOneMessage(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'ReadTable' || !s.units.some((x) => /^MSG(?:NR|NO)$/.test(x.up)) || !s.units.some((x) => x.up === 'MSGID')) continue;
    const call = [...p.lines.slice(Math.max(0, s.index - 6), s.index)].reverse().find((x) => x.kind === 'CallTransaction');
    const ask = p.lines[s.index + 1];
    const c = ask?.kind === 'If' ? condition(ask) : null;
    if (!call || !c || c.k !== 'test' || subjectOf(c.test) !== 'SY-SUBRC') continue;
    return [point('success-by-one-message', 2, s, [call, ask], 'Only one certain message counts as success',
      'After the entry the program looks for one message number. When SAP answers with another one, a case that did go through is treated as failed.',
      'Are there cases that were listed as failed although they had been done?')];
  }
  return [];
}

/** BAPIs that create one document from a list of items: all of it or nothing. */
const WHOLE: Readonly<Record<string, string>> = {
  BAPI_GOODSMVT_CREATE: 'goods movement', BAPI_ACC_DOCUMENT_POST: 'accounting document', BAPI_ACC_GL_POSTING_POST: 'accounting document', BAPI_PO_CREATE1: 'purchase order', BAPI_PO_CREATE: 'purchase order',
  BAPI_REQUISITION_CREATE: 'purchase requisition', BAPI_PR_CREATE: 'purchase requisition', BAPI_SALESORDER_CREATEFROMDAT2: 'sales order', BAPI_ENTRYSHEET_CREATE: 'service entry sheet',
};

/**
 * One wrong item stops all the items handled with it.
 *
 * Proof: the program collects items in a pass over the records and hands them over in one call behind that pass, or at
 * the end of a group; SAP creates the document as a whole or not at all.
 */
export function oneItemStopsAll(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const s of p.lines) {
    if (s.dead || s.kind !== 'CallFunction') continue;
    const what = WHOLE[(s.units[2]?.value ?? '').toUpperCase()];
    const at = s.units.findIndex((x) => x.up === 'TABLES');
    if (!what || at < 0) continue;
    const tables = s.units.filter((x, i) => i > at && x.kind === 'name' && s.units[i - 1]?.up === '=' && /ITEM|POS|LINE/.test(s.units[i - 2]?.up ?? '')).map((x) => x.up);
    const fill = p.lines.find((x) => {
      if (x.dead || x.kind !== 'Append') return false;
      const to = x.units.findIndex((y) => y.up === 'TO');
      const name = to > 0 ? x.units[to + 1]?.up : x.units[1]?.up;
      const loop = around(p, x.index).find(isLoop);
      if (!name || !tables.includes(name) || !loop) return false;
      // The call stands in the same pass: one document per record.
      return !(s.index > loop.first && s.index < loop.last) || around(p, s.index).some((b) => b.kind === 'at' && b.first > loop.first);
    });
    if (!fill) continue;
    const group = around(p, s.index).concat(p.lines.filter((x) => x.kind === 'Perform' && x.units[1]?.up === unitAround(p, s.index).name?.toUpperCase()).flatMap((x) => around(p, x.index))).find((b) => b.kind === 'at' && b.opener !== null);
    return [point('one-item-stops-all', 2, s, [fill, ...(group ? [p.lines[group.opener!]] : [])], `One wrong item stops the whole ${what}`,
      `The program collects the items and hands them over together. SAP creates the ${what} complete or not at all, so one item with an error holds back all the good ones.`,
      'Should the good items go through, and only the wrong one wait?')];
  }
  return [];
}

/**
 * What the last record left behind is used for all of them.
 *
 * Proof: the field belongs to the work area of a pass over records without an early exit; behind the pass a read or a
 * call takes it as its key, and nothing has filled it in between.
 */
export function lastRecordForAll(source: string, options: Options): TalkingPoint[] {
  const p = programOf(source, options.engineVersion);
  for (const b of p.tree.blocks) {
    if (b.kind !== 'loop' || b.opener === null || b.closer === null || p.lines[b.opener].dead) continue;
    const s = p.lines[b.opener];
    if (p.lines.slice(b.first, b.last).some((x) => ['Exit', 'Return', 'Stop'].includes(x.kind) && around(p, x.index).find(isLoop)?.id === b.id)) continue;
    const area = writesOf(s)[0]?.name;
    if (!area || area.startsWith('<')) continue;
    const unit = unitAround(p, s.index);
    for (const x of p.lines.slice(b.closer + 1, unit.last + 1)) {
      if (x.dead) continue;
      if (writesOf(x).some((w) => w.name === area) || (x.kind === 'Loop' && x.units[2]?.up === area)) break;
      if (around(p, x.index).find(isLoop) && !around(p, s.index).some((y) => y.id === around(p, x.index).find(isLoop)!.id)) break;
      if (!['Select', 'Perform', 'CallFunction'].includes(x.kind) || !reads(x, area)) continue;
      const field = x.units.find((y) => y.kind === 'name' && y.up.startsWith(`${area}-`) && !y.up.startsWith('SY-'));
      if (!field) continue;
      const said = word(p, field.up);
      if (!said) break;
      return [point('last-record-for-all', 2, x, [s], `The ${said} of the last record is used for all of them`,
        `The program goes through all records first. Behind that it takes the ${said} that the last one left behind, although the records can differ in it.`,
        `Can the ${said} differ within one group, and which one should count then?`)];
    }
  }
  return [];
}

