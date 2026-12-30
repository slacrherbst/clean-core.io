import { expect, test } from '@playwright/test';
import { readFileSync } from 'fs';
import { join } from 'path';
import { isKnownField, tableTerm, termFor } from '../lib/abap/business-glossary';
import { batchInputEffect } from '../lib/abap/evidence-model';
import { plainLabels } from '../lib/abap/plain-language';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { additionFor, textsOfArm, withAddition } from '../lib/abap/step-context';
import { glossaryGermanIn } from '../lib/business-language/glossary';
import { kindLabel } from '../lib/findings-view';
import { phraseOfText } from '../lib/business-language/resolver';

/** The step names of engine 3.9.2, each reading against 3.9.1, which keeps its own words. */
const NEW = '3.9.2';
const OLD = '3.9.1';

/** The names on the map at the line that holds `text`. */
function reader(source: string, engineVersion: string) {
  const skeleton = buildProcessSkeleton(source, { engineVersion });
  const labels = plainLabels(skeleton, source, { engineVersion });
  const lines = source.split('\n');
  return {
    at: (text: string) => {
      const line = lines.findIndex((l) => l.includes(text)) + 1;
      expect(line, text).toBeGreaterThan(0);
      return skeleton.nodes.filter((n) => n.anchor?.lineStart === line && n.kind !== 'start' && n.kind !== 'end').map((n) => labels.nodes.get(n.id));
    },
    commentAt: (text: string) => {
      const line = lines.findIndex((l) => l.includes(text)) + 1;
      return skeleton.nodes.filter((n) => n.anchor?.lineStart === line).map((n) => labels.comment?.(n.id)?.text);
    },
  };
}

const SETTERS = `REPORT zp.
PARAMETERS p_kunnr TYPE kunnr.
DATA: ls_kna1 TYPE kna1, ls_knb1 TYPE knb1.
START-OF-SELECTION.
  SELECT SINGLE * FROM kna1 INTO ls_kna1 WHERE kunnr = p_kunnr. IF sy-subrc <> 0. MESSAGE 'Customer unknown' TYPE 'E'. ENDIF.
  SELECT SINGLE * FROM knb1 INTO ls_knb1 WHERE kunnr = p_kunnr.
  IF p_kunnr = '1'.
    PERFORM fill_defaults.
  ENDIF.
  IF sy-subrc <> 0.
    WRITE 'x y'.
  ENDIF.
FORM fill_defaults.
  UPDATE vbak SET lifsk = '01' WHERE vbeln = '1'.
ENDFORM.
`;

test.describe('The statement a step stands for', () => {
  test('a stop on a shared line says its own message', () => {
    expect(reader(SETTERS, NEW).at("'Customer unknown'")).toContain('Stop: customer unknown');
    expect(reader(SETTERS, OLD).at("'Customer unknown'")).not.toContain('Stop: customer unknown');
  });

  test('the read before the question on the same line is what it asks about', () => {
    expect(reader(SETTERS, NEW).at("'Customer unknown'").join(' / ')).toMatch(/no customer found/i);
  });

  test('after a routine in a closed branch the question names no read', () => {
    const line = SETTERS.split('\n').findIndex((l) => l === '  IF sy-subrc <> 0.') + 1;
    const label = (source: string, v: string) => {
      const skeleton = buildProcessSkeleton(source, { engineVersion: v });
      const labels = plainLabels(skeleton, source, { engineVersion: v });
      return skeleton.nodes.filter((n) => n.kind === 'gateway' && n.anchor?.lineStart === line).map((n) => labels.nodes.get(n.id)).join();
    };
    expect(label(SETTERS, NEW)).toBe('Previous step failed?');
    expect(label(SETTERS, OLD)).not.toBe('Previous step failed?');
    // A branch that leaves cannot have set it for what follows: the read is still named.
    const leaves = SETTERS.replace('    PERFORM fill_defaults.\n', '    PERFORM fill_defaults. RETURN.\n');
    expect(label(leaves, NEW)).toMatch(/company code data/i);
  });
});

test.describe('What a decision is about', () => {
  const DECISIONS = `REPORT zp.
DATA: lv_days TYPE i, gv_grace TYPE i, ls_kna1 TYPE kna1, gv_reason TYPE string, lv_rest TYPE i, gt_x TYPE TABLE OF kna1.
PARAMETERS p_kunnr TYPE kunnr.
START-OF-SELECTION.
  IF lv_days LT 31.
    MESSAGE e006(zhr) WITH 'Sperrfrist Handel 31 Tage'.
  ENDIF.
  SELECT SINGLE * FROM kna1 INTO ls_kna1 WHERE kunnr = p_kunnr.
  IF ls_kna1-kukla = '01'.          " key account
    gv_grace = 30.
  ENDIF.
  IF lv_rest > 5.
    WRITE: / 'Bitte sofort anrufen'.
    gv_grace = 1.
  ENDIF.
`;

  test('the message of its branch says why it is asked', () => {
    expect(reader(DECISIONS, NEW).at('IF lv_days LT 31')).toEqual(['Days below 31 (waiting period trade 31 days)?']);
    expect(reader(DECISIONS, OLD).at('IF lv_days LT 31')).toEqual(['Days below 31?']);
  });

  test("the author's comment never enters the label; it stands beside it", () => {
    for (const version of [NEW, OLD]) expect(reader(DECISIONS, version).at("ls_kna1-kukla = '01'").join()).not.toMatch(/key account/i);
    expect(reader(DECISIONS, NEW).commentAt("ls_kna1-kukla = '01'")).toContain('key account');
    // 3.9.1 named a check nothing explains by its comment; from 3.9.2 the label says that nothing explains it.
    const unexplained = `REPORT zp.
DATA: gv_qx TYPE c.
START-OF-SELECTION.
* frozen zone of the plan
  IF gv_qx = 'X'.
    CLEAR gv_qx.
  ENDIF.
`;
    expect(reader(unexplained, OLD).at('IF gv_qx').join()).toMatch(/frozen zone/i);
    expect(reader(unexplained, NEW).at('IF gv_qx').join()).not.toMatch(/frozen zone/i);
    expect(reader(unexplained, NEW).commentAt('IF gv_qx')).toContain('frozen zone of the plan');
  });

  test('a text that is only listed is no reason', () => {
    expect(reader(DECISIONS, NEW).at('IF lv_rest > 5').join()).not.toContain('(');
  });

  test('only the arm itself is read, and only sentences', () => {
    const arm = (...texts: string[]) => textsOfArm(texts.map((text, i) => ({ line: i + 1, endLine: i + 1, text })), 0);
    expect(arm('IF a = b', "gv_reason = 'invoice not paid'", 'ENDIF', "gv_reason = 'too young'")).toEqual(['invoice not paid']);
    expect(arm('IF a = b', 'IF c = d', "gv_reason = 'invoice not paid'", 'ENDIF', 'ENDIF')).toEqual([]);
    expect(arm('IF a = b', "MESSAGE e398(00) WITH 'Land' gv_land 'steht unter Embargo'", 'ENDIF')).toEqual([]);
    expect(arm('IF a = b', "MESSAGE e398 WITH 'Business year' p_gjahr 'is not finished yet' space", 'ENDIF')).toEqual([]);
    expect(arm('IF a = b', "MESSAGE e398(00) WITH 'Kein Lieferant' '' '' ''", 'ENDIF')).toEqual(['Kein Lieferant']);
    expect(arm('IF a = b', "MESSAGE e398(00) WITH 'Datei nicht lesbar:' p_file", 'ENDIF')).toEqual(['Datei nicht lesbar:']);
    expect(arm('IF a = b', "gv_code = 'X1'", 'ELSE', "gv_reason = 'invoice not paid'")).toEqual([]);
  });

  test('an addition is short, new and complete', () => {
    expect(additionFor('Days below 31?', 'Waiting period 31 days', 40)).toBe('Waiting period 31 days');
    expect(additionFor('Invoice missing?', 'invoice missing', 40)).toBeNull();
    expect(additionFor('Days below 31?', 'waiting period for the', 40)).toBeNull();
    expect(additionFor('Authorized for sales area?', 'missing sales order authorization', 40)).toBeNull();
    expect(additionFor('Authorized?', 'missing sales order authorization', 40)).toBe('missing sales order authorization');
    expect(additionFor('Days below 31?', 'waiting period for the trade', 10)).toBeNull();
    expect(withAddition('Days below 31?', 'waiting period')).toBe('Days below 31 (waiting period)?');
    expect(withAddition('Save entry', 'reading')).toBe('Save entry (reading)');
  });
});

test.describe('Words', () => {
  const now = glossaryGermanIn(undefined, true);
  const before = glossaryGermanIn(undefined);

  test('German sentences are read clause by clause', () => {
    expect(phraseOfText('Differenz über Toleranz: bitte prüfen', now)).toBe('Difference over tolerance: please check');
    expect(phraseOfText('Monat liegt in der Zukunft', now)).toBe('Month is in the future');
    expect(phraseOfText('Job konnte nicht angelegt werden', now)).toBe('Job could not be created');
    expect(phraseOfText('Frist läuft noch', now)).toBe('Deadline is still running');
    expect(phraseOfText('Abrechnung läuft für', now)).toMatch(/is running$/);
    expect(phraseOfText('Bitte USt-IdNr. erfassen, Land:', now) ?? '').not.toBe('Please VAT number');
    expect(phraseOfText('Bitte sofort anrufen', now)).toMatch(/immediately/i);
    expect(phraseOfText('Monat liegt in der Zukunft', before)).not.toBe('Month is in the future');
  });

  test('a word it does not know leaves the text as the source writes it', () => {
    expect(phraseOfText('Quarzgnubbel liegt in der Zukunft', now) ?? '').not.toMatch(/in the future/);
  });

  test('a technical stem is no business term, a field of SAP stays one', () => {
    for (const stem of ['id', 'case', 'tab', 'func', 'form', 'where', 'prog']) {
      expect(isKnownField(`lv_${stem}`, true), stem).toBe(false);
      expect(isKnownField(`lv_${stem}`), stem).toBe(true);
    }
    expect(termFor('matnr', true).singular).toBe('material number');
  });

  test('the name of an object method is no term', () => {
    // The lists are read by the name in small letters, so `constructor` is the one a program can hit.
    expect(isKnownField('constructor', true)).toBe(false);
    expect(tableTerm('constructor', true)).toBeNull();
    expect(termFor('constructor', true)).toEqual({ singular: 'constructor', plural: 'constructor' });
    expect(tableTerm('kna1', true)).not.toBeNull();
  });
});

test.describe('Which document a table holds', () => {
  const read = (where: string) => `REPORT zp.
CONSTANTS gc_quot TYPE vbtyp VALUE 'B'.
DATA: gt_docs TYPE TABLE OF vbak, gs_docs TYPE vbak.
PARAMETERS p_vkorg TYPE vkorg.
START-OF-SELECTION.
  SELECT * FROM vbak INTO TABLE gt_docs WHERE ${where}.
  LOOP AT gt_docs INTO gs_docs.
    WRITE / gs_docs-vbeln.
  ENDLOOP.
`;
  const names = (where: string, version: string) => {
    const r = reader(read(where), version);
    return [...r.at('SELECT * FROM vbak'), ...r.at('LOOP AT gt_docs')].join(' / ');
  };

  test('the category the WHERE fixes says it: quotations, contracts', () => {
    expect(names('vbtyp = gc_quot AND vkorg = p_vkorg', NEW)).toMatch(/^Read quotations.* \/ For each quotation/);
    expect(names("vkorg = p_vkorg AND vbtyp = 'G'", NEW)).toMatch(/^Read contracts.* \/ For each contract/);
    expect(names('vbtyp = gc_quot AND vkorg = p_vkorg', OLD)).toMatch(/sales order/);
  });

  test('an order, several categories or none keep the word of the table', () => {
    for (const where of ["vbtyp = 'C'", "vbtyp = 'B' OR vbtyp = 'G'", 'vkorg = p_vkorg', 'vbtyp = p_vkorg']) {
      expect(names(where, NEW), where).toMatch(/^Read sales orders.* \/ For each sales order/);
    }
  });
});

test.describe('One run speaks one language', () => {
  test('the group of code SAP calls names every kind it holds, an IDoc function too', () => {
    expect(kindLabel('hook-implementation', 1)).toBe('Exit, BAdI, VOFM or IDoc implementation');
    expect(kindLabel('hook-implementation', 2)).toBe('Exit, BAdI, VOFM and IDoc implementations');
  });

  test('what a batch input changes is worded for the engine of the run', () => {
    const write = { table: 'EKET', components: ['EINDT', 'TITLE'] } as unknown as Parameters<typeof batchInputEffect>[0];
    expect(batchInputEffect(write)).toContain('list title');
    expect(batchInputEffect(write, true)).not.toContain('list title');
    expect(batchInputEffect(write, true)).toContain('(EKET-EINDT)');
  });

  test('every reader of the glossary passes the gate', () => {
    for (const file of ['abap/evidence-model', 'first-look-plain', 'process-document-build', 'process-fact-charts', 'process-walk-guide']) {
      const source = readFileSync(join(__dirname, '..', 'lib', `${file}.ts`), 'utf8');
      const calls = source.match(/\b(?:termFor|tableTerm|isKnownField|nounPhrase)\((?:[^()]|\([^()]*\))*\)/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
      for (const call of calls) expect(call, file).toMatch(/reads392\)$/);
    }
  });
});
