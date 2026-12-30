import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { ENGINE_READS_391_FROM } from '../lib/abap/engine-reads-391-gate';
import { buildRequirementSet } from '../lib/functional-requirements';
import { isListedGerman, translateGermanWords } from '../lib/abap/german-terms';
import { plainLabels } from '../lib/abap/plain-language';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { tellApart } from '../lib/abap/tell-apart';
import { glossaryGerman, glossaryGermanIn } from '../lib/business-language/glossary';
import { fullGlossary, glossaryEntryOf } from '../lib/business-language/glossary-full';
import { libraryFieldTerm, phraseOfText, wordsOfRoutine, wordsOfVariable } from '../lib/business-language/resolver';

/** The business glossary and the step names of engine 3.9.1, each reading against 3.9.0, which keeps its own words. */
const NEW = ENGINE_READS_391_FROM;
const OLD = '3.9.0';

const PROGRAM = `REPORT zp.
DATA: gs_banf TYPE eban, gt_banf TYPE TABLE OF eban, gs_lfa1 TYPE lfa1, g_file TYPE string, g_line TYPE string, g_grund TYPE string.
PARAMETERS p_werk TYPE werks_d.
START-OF-SELECTION.
  PERFORM banf_lesen.
  PERFORM einkaufswagen_anlegen.
  SELECT SINGLE * FROM lfa1 INTO gs_lfa1 WHERE lifnr = gs_banf-flief.
  UPDATE lfa1 SET zahls = 'A' WHERE lifnr = gs_lfa1-lifnr.
  OPEN DATASET g_file FOR INPUT IN TEXT MODE ENCODING DEFAULT.
  DO.
    READ DATASET g_file INTO g_line.
    IF sy-subrc <> 0. EXIT. ENDIF.
    PERFORM zeile_pruefen.
  ENDDO.
  IF gs_banf-menge > 100.
    PERFORM freigabe_holen.
  ELSE.
    PERFORM freigabe_holen.
  ENDIF.
  IF gs_banf-bednr IS INITIAL.
    MESSAGE 'Sperrfrist Handel 31 Tage' TYPE 'E'.
  ENDIF.
FORM banf_lesen.
  SELECT * FROM eban INTO TABLE gt_banf WHERE werks = p_werk.
ENDFORM.
FORM einkaufswagen_anlegen.
  CALL FUNCTION 'Z_CART_NEW'.
ENDFORM.
FORM zeile_pruefen.
  WRITE / g_line.
ENDFORM.
FORM freigabe_holen.
  WRITE / 'x'.
ENDFORM.
`;

/** The label of the step at the first line that holds `text`. */
function reader(source: string, engineVersion: string) {
  const skeleton = buildProcessSkeleton(source, { engineVersion });
  const labels = plainLabels(skeleton, source, { engineVersion });
  const lines = source.split('\n');
  const at = (line: number) => skeleton.nodes.filter((n) => n.anchor?.lineStart === line && n.kind !== 'start' && n.kind !== 'end').map((n) => labels.nodes.get(n.id));
  return {
    all: skeleton.nodes.map((n) => labels.nodes.get(n.id) ?? ''),
    of: (text: string, nth = 0) => at(lines.map((l, i) => (l.includes(text) ? i + 1 : 0)).filter(Boolean)[nth])[0],
  };
}

test.describe('step names', () => {
  const now = reader(PROGRAM, NEW);
  const before = reader(PROGRAM, OLD);

  test('speak the terms of the glossary', () => {
    expect(now.of('PERFORM banf_lesen')).toBe('Read purchase requisition (BANF lesen)');
    expect(now.of('PERFORM einkaufswagen_anlegen')).toBe('Create shopping cart (Einkaufswagen anlegen)');
    expect(before.of('PERFORM einkaufswagen_anlegen')).toBe('Run a step the code does not describe');
  });

  test('say what is changed and what a file is opened for', () => {
    expect(now.of('SET zahls')).toBe('Update supplier: payment block');
    expect(now.of('OPEN DATASET')).toBe('Open a file on the server to read it');
    expect(now.of('  DO.')).toBe('More lines in the file?');
    expect(before.of('SET zahls')).toBe('Update supplier');
    expect(before.of('  DO.')).toBe('Repeat?');
  });

  test('tell two steps of one name apart by what differs in the code, never by a number', () => {
    expect([now.of('PERFORM freigabe_holen', 0), now.of('PERFORM freigabe_holen', 1)]).toEqual(['Get release (quantity above 100)', 'Get release (quantity at most 100)']);
    expect(before.of('PERFORM freigabe_holen', 0)).toBe(before.of('PERFORM freigabe_holen', 1));
    for (const label of now.all) expect(label).not.toMatch(/\((?:#|no\. ?)?\d+\)|\bstep \d+$/i);
  });

  test('a German sentence nobody can read here is not passed off as English', () => {
    expect(now.of('Sperrfrist Handel')).toBe('Stop: no requirement tracking number');
    expect(before.of('Sperrfrist Handel')).toBe('Stop: sperrfrist Handel 31 Tage');
  });

  test('steps the code gives no difference for keep the shared name', () => {
    const steps = ['a', 'b'].map((id) => ({ id, name: 'Save changes', traits: ['order', null] }));
    expect(tellApart(steps, 28).size).toBe(0);
    const source = `REPORT z.\nSTART-OF-SELECTION.\n  PERFORM daten_sichern.\n  PERFORM daten_sichern.\n`;
    const twice = reader(source, NEW);
    expect(twice.of('PERFORM', 0)).toBe(twice.of('PERFORM', 1));
  });

  test('a step with a name of its own is left alone', () => {
    expect(tellApart([{ id: 'a', name: 'Save order', traits: ['x'] }, { id: 'b', name: 'Read order', traits: ['y'] }], 28).size).toBe(0);
  });
});

test.describe('simulated entry', () => {
  const source = `REPORT zb.
DATA: gt_bdc TYPE TABLE OF bdcdata, g_lif TYPE lifnr, g_n TYPE i.
START-OF-SELECTION.
  PERFORM dynpro USING 'X' 'SAPMF02K' '0106'.
  PERFORM dynpro USING ' ' 'RF02K-LIFNR' g_lif.
  PERFORM dynpro USING ' ' 'BDC_OKCODE' '/00'.
  CALL TRANSACTION 'FK02' USING gt_bdc MODE 'N'.
  PERFORM rechne USING 'X' g_n.
`;
  test('every line of one screen has one name, and another call keeps its own', () => {
    const now = reader(source, NEW);
    for (const nth of [0, 1, 2]) expect(now.of('PERFORM dynpro', nth)).toBe('Fill in the screen of the supplier');
    expect(now.of('PERFORM rechne')).toBe('Calculate (Rechne)');
    expect(reader(source, OLD).of('PERFORM dynpro')).toBe('Run a step the code does not describe');
  });
});

test('a message that goes on with a value does not end in the air', () => {
  expect(phraseOfText('Below minimum order value of', true)).toBe('Below minimum order value');
  expect(phraseOfText('Not more than', true)).toBeNull();
  expect(phraseOfText('Valid to', true)).toBe('Valid to');
  expect(phraseOfText('Below minimum order value of')).toBe('Below minimum order value of');
});

test.describe('the glossary', () => {
  test('leads from the words of the trade to one English term', () => {
    const said = (word: string) => glossaryEntryOf(word)?.term;
    expect(said('Einkaufswagen')).toBe('shopping cart');
    expect(said('BANF')).toBe('purchase requisition');
    expect(said('Bestellanforderung')).toBe('purchase requisition');
    expect(said('purchase request')).toBe('purchase requisition');
    expect(said('Wareneingang')).toBe('goods receipt');
    expect(glossaryEntryOf('BANF')?.tables).toContain('eban');
    expect(said('Quarkspeise')).toBeUndefined();
  });

  test('has one entry per term, and no German word leads to two terms unless it is marked', () => {
    const terms = fullGlossary().map((e) => e.term.toLowerCase());
    expect(terms.length).toBeGreaterThan(1500);
    expect(terms.filter((t, i) => terms.indexOf(t) !== i)).toEqual([]);
    const claims = new Map<string, Set<string>>();
    for (const e of fullGlossary()) for (const g of e.german) if (!e.ambiguous.includes(g)) claims.set(g.toLowerCase(), (claims.get(g.toLowerCase()) ?? new Set()).add(e.term));
    expect([...claims].filter(([, t]) => t.size > 1).map(([g, t]) => `${g}: ${[...t].join(', ')}`)).toEqual([]);
  });

  test('puts no German into the output', () => {
    expect(fullGlossary().filter((e) => /[äöüß]/i.test(`${e.term} ${e.plural}`)).map((e) => e.term)).toEqual([]);
    expect(fullGlossary().filter((e) => e.term !== e.term.trim() || /[|~;`]/.test(e.term)).map((e) => e.term)).toEqual([]);
  });

  test('says the same as the older lists where both know a word', () => {
    const wrong = fullGlossary().flatMap((e) => e.german.filter((g) => !e.ambiguous.includes(g) && /^[a-zäöüß]+$/i.test(g) && isListedGerman(g)).flatMap((g) => {
      const old = translateGermanWords([g], 'field', { reads310: true });
      const says = old && 'english' in old ? old.english.toLowerCase().replace(/s$/, '') : null;
      return says && ![e.term, e.plural, ...e.synonyms].map((x) => x.toLowerCase().replace(/s$/, '')).includes(says) ? [`${g}: ${says} / ${e.term}`] : [];
    }));
    expect(wrong).toEqual([]);
  });

  test('a word with a second meaning is read only in a program of its area', () => {
    expect(glossaryGerman('we')).toBeNull();
    expect(glossaryGermanIn('purchase-to-pay')('we')?.singular).toBe('goods receipt');
    expect(glossaryGermanIn('hire-to-retire')('we')).toBeNull();
    // A two-letter abbreviation in running text is no term, whatever the area.
    expect(phraseOfText('Heute gehen we', glossaryGermanIn('purchase-to-pay')) ?? '').not.toMatch(/goods receipt/i);
  });

  test('a general word is not read as the special term of one area', () => {
    expect(wordsOfVariable('gv_art', 'field', true) ?? '').not.toMatch(/inspection/i);
    expect(libraryFieldTerm('aktiv', true)?.singular).toBe('Active flag');
    expect(wordsOfRoutine('mappe_zu', true)).toMatch(/^Close /);
  });
});

test('no client component loads the part of the glossary only a reader needs', () => {
  const root = process.cwd();
  const files = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  const importers = ['app', 'components', 'hooks', 'lib'].flatMap(files).filter((f) => {
    const source = readFileSync(join(root, f), 'utf8');
    return /from '[^']*\/glossary-(?:full|names\.data)'/.test(source);
  });
  expect(importers).toEqual(['lib/business-language/glossary-full.ts']);
});

test.describe('what a step leaves out leaves no trace in its label', () => {
  const upload = (type: string, name: string) => `REPORT zp.
DATA ${name} TYPE TABLE OF ${type}.
PARAMETERS p_file TYPE string.
START-OF-SELECTION.
  CALL FUNCTION 'GUI_UPLOAD'
    EXPORTING filename = p_file
    TABLES data_tab = ${name}.
`;
  const read = (source: string) => {
    const map = buildProcessSkeleton(source, { engineVersion: NEW });
    const labels = plainLabels(map, source, { engineVersion: NEW });
    const node = map.nodes.find((n) => n.label === 'GUI_UPLOAD')!;
    return [labels.nodes.get(node.id), labels.detail?.(node.id)];
  };
  test('a type of the language is no unexplained name', () => {
    expect(read(upload('string', 'gt_lines'))).toEqual(["Read a file from the user's PC", '']);
  });
  test('neither is a table the label does not speak of', () => {
    expect(read(upload('zxkqv', 'gt_lines'))).toEqual(["Read a file from the user's PC", '']);
  });
  test('the bytes of a file are no storage bins, its lines no CSVs', () => {
    for (const name of ['lt_bin', 'gt_csv']) expect(read(upload('solix', name))[0], name).toBe("Read a file from the user's PC");
    expect(read(upload('ekko', 'gt_order'))[0]).not.toBe("Read a file from the user's PC");
  });
});

test('a list sent to the printer is printed, whatever it says', () => {
  const source = "REPORT zp.\nSTART-OF-SELECTION.\n  NEW-PAGE PRINT ON.\n  WRITE: / 'Open orders'.\n  NEW-PAGE PRINT OFF.\n";
  const labels = (engine: string) => [...plainLabels(buildProcessSkeleton(source, { engineVersion: engine }), source, { engineVersion: engine }).nodes.values()];
  expect(labels(NEW)).toContain('Print: open orders');
  expect(labels(OLD)).toContain('Print the list');
});

test('a step told apart keeps the shared name for a sentence that says itself where it stands', () => {
  const source = `REPORT zp.
DATA gs_eban TYPE eban.
PARAMETERS p_banfn TYPE eban-banfn.
START-OF-SELECTION.
  PERFORM check_authority.
  PERFORM read_requisition.
FORM check_authority.
  SELECT SINGLE * FROM eban INTO gs_eban WHERE banfn = p_banfn.
ENDFORM.
FORM read_requisition.
  SELECT SINGLE * FROM eban INTO gs_eban WHERE banfn = p_banfn.
ENDFORM.
`;
  const map = buildProcessSkeleton(source, { engineVersion: NEW });
  const labels = plainLabels(map, source, { engineVersion: NEW });
  // The two reads of the table; the calls that lead to them have names of their own.
  const reads = map.nodes.filter((n) => n.kind === 'read' && n.label === 'EBAN');
  expect(reads.map((n) => labels.nodes.get(n.id)).sort()).toEqual(['Read purchase requisition', 'Read purchase requisition (check authority)']);
  expect(reads.map((n) => labels.shared?.(n.id))).toEqual(['Read purchase requisition', 'Read purchase requisition']);
});

test('a requirement names the step without its addition and a tested return code by the step before it', () => {
  const source = readFileSync(join(__dirname, '..', 'public', 'starter-examples', 'Z_MM_PO_APPROVAL.abap'), 'utf8').replace(/\r\n/g, '\n');
  const statements = buildRequirementSet({ source, engineVersion: NEW }).requirements.map((r) => r.statement);
  expect(statements).toContain('The system shall handle the case where no department head found separately in “Find department head”.');
  expect(statements.filter((s) => /previous step/i.test(s))).toEqual([]);
  expect(statements.filter((s) => /“[^”]*\([^”]*\)[^”]*”/.test(s))).toEqual([]);
});
