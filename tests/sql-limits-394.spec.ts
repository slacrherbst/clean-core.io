import { test, expect } from '@playwright/test';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';
import { buildProcessFacts } from '../lib/abap/process-facts';
import { sqlLimits } from '../lib/abap/sql-limits';
import { parsedSourceOf } from '../lib/abap/statement-reader';

/** Engine 6b (3.9.4): a limit in a HAVING and in a SQL CASE is a business rule. */

const program = (select: string) => `REPORT z_sql.
CONSTANTS gc_min TYPE p VALUE 10000.
PARAMETERS p_bukrs TYPE bukrs.
START-OF-SELECTION.
  ${select}
`;
const limits = (select: string) => sqlLimits(parsedSourceOf(program(select))).map((c) => ({
  at: c.origin, text: c.text, ...(c.arm ? { gives: `${c.arm.target} = ${c.arm.value}` } : {}),
  tests: c.tests.map((t) => `${t.subject} ${t.operator} ${t.values.map((v) => v.text).join(',')}`),
}));

test('a HAVING names its limits, whatever stands after it', () => {
  expect(limits('SELECT kunnr, SUM( dmbtr ) AS total FROM bsid GROUP BY kunnr HAVING SUM( dmbtr ) > @gc_min AND COUNT( * ) >= 3 ORDER BY kunnr INTO TABLE @DATA(lt_x).')).toEqual([
    { at: 'where', text: 'SUM( dmbtr ) > @gc_min AND COUNT( * ) >= 3', tests: ['dmbtr > gc_min', 'COUNT( * ) >= 3'] },
  ]);
  expect(limits('SELECT kunnr FROM bsid INTO TABLE lt_x GROUP BY kunnr HAVING NOT MAX( dmbtr ) < 500.')).toEqual([
    { at: 'where', text: 'NOT MAX( dmbtr ) < 500', tests: ['dmbtr >= 500'] },
  ]);
});

test('the fixed value may stand first', () => {
  expect(limits('SELECT kunnr FROM bsid INTO TABLE lt_x GROUP BY kunnr HAVING 10000 < SUM( dmbtr ) AND NOT 3 GE COUNT( * ).')).toEqual([
    { at: 'where', text: '10000 < SUM( dmbtr ) AND NOT 3 GE COUNT( * )', tests: ['dmbtr > 10000', 'COUNT( * ) > 3'] },
  ]);
  // A name alone behind the value may be a variable of the program.
  expect(limits('SELECT kunnr FROM bsid INTO TABLE lt_x GROUP BY kunnr HAVING 10000 < lv_limit.')).toEqual([]);
  expect(limits("SELECT CASE WHEN 20000 <= klimk THEN 'A' WHEN 1 = 1 THEN 'B' END AS class FROM knkk INTO TABLE @lt_x.")).toEqual([
    { at: 'expression', text: '20000 <= klimk', gives: "class = 'A'", tests: ['klimk >= 20000'] },
  ]);
});

test('the arms of a SQL CASE give a value by a limit or by a code', () => {
  expect(limits(`SELECT kunnr, CASE WHEN klimk >= 100000 THEN 'A' WHEN klimk >= 20000 AND ctlpc = '001' THEN 'B' ELSE 'C' END AS class,
         SUM( CASE ctlpc WHEN '002' THEN 1 ELSE 0 END ) AS low FROM knkk INTO TABLE @DATA(lt_x).`)).toEqual([
    { at: 'expression', text: 'klimk >= 100000', gives: "class = 'A'", tests: ['klimk >= 100000'] },
    { at: 'expression', text: "klimk >= 20000 AND ctlpc = '001'", gives: "class = 'B'", tests: ['klimk >= 20000', "ctlpc = '001'"] },
    { at: 'expression', text: "ctlpc = '002'", gives: 'low = 1', tests: ["ctlpc = '002'"] },
  ]);
});

test('no limit: a comparison with data, with nothing or with zero, and native SQL', () => {
  expect(limits("SELECT kunnr FROM bsid INTO TABLE @lt_x GROUP BY kunnr HAVING SUM( dmbtr ) <> 0 AND SUM( dmbtr ) > @lv_limit.")).toEqual([]);
  expect(limits("SELECT CASE WHEN klimk IS NULL THEN 0 WHEN sperr = '' THEN 1 WHEN a > b THEN 2 END AS x FROM knkk INTO TABLE @lt_x.")).toEqual([]);
  expect(limits("EXEC SQL.\n SELECT CASE WHEN a > 5 THEN 1 END FROM t\nENDEXEC.")).toEqual([]);
});

test('the rules say the total of a group, and an older engine keeps its register', () => {
  const source = program('SELECT kunnr, SUM( dmbtr ) AS total FROM bsid GROUP BY kunnr HAVING SUM( dmbtr ) > 10000 AND COUNT( * ) >= 3 INTO TABLE @DATA(lt_x).');
  const rules = deriveBusinessRules(source, '3.9.4');
  expect(rules.rules.map((r) => r.label)).toContain('SUM( dmbtr ) > 10000 AND COUNT( * ) >= 3');
  const said = JSON.stringify([...explainBusinessRules(source, rules, buildProcessFacts(source), '3.9.4', null).rules]);
  expect(said).toContain('The program reads only groups of records where the total amount in local currency is above 10,000 and the number of records is at or above 3; any other group is left out.');
  expect(deriveBusinessRules(source, '3.9.3').rules.map((r) => r.label).some((l) => l.includes('SUM('))).toBe(false);
});
