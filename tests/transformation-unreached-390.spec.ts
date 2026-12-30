import { test, expect } from '@playwright/test';
import { sliceFor } from '../lib/transformation/abap-slice';
import { prepareEngineLed } from '../lib/transformation/engine-led';
import { traceMarkdown, traceOf } from '../lib/transformation/trace';
import { readEngineFacts } from '../lib/transformation/unit-plan';

/** Release 3.9.0: code no run of the original reaches is not built — and is said, in TRACE.md and to the model. Server-free. */
const SWITCHED_OFF = `REPORT zgate.
CONSTANTS gc_live TYPE c LENGTH 1 VALUE space.
PARAMETERS p_kunnr TYPE c LENGTH 10.
DATA gt TYPE STANDARD TABLE OF kna1.
START-OF-SELECTION.
  PERFORM load.
FORM load.
  IF gc_live <> 'X'.
    MESSAGE 'Live reading is off' TYPE 'S'.
    RETURN.
  ENDIF.
  SELECT * FROM kna1 INTO TABLE gt WHERE kunnr = p_kunnr.
  UPDATE zlog SET cnt = 1 WHERE kunnr = p_kunnr.
ENDFORM.
`;

for (const track of ['rap', 'node'] as const) {
  test(`${track}: what stands behind a switch that is off is named in TRACE.md with its lines and statements`, () => {
    const p = prepareEngineLed({ source: SWITCHED_OFF, track, program: null, decisions: [], contextText: 'x' });
    if (!p.ok) throw new Error(p.reason);
    const md = traceMarkdown(traceOf(p.plan, p.scaffold, []));
    expect(md).toContain('no run of the original reaches');
    expect(md).toMatch(/L12–L13 is closed off by the condition in L8 \(GC_LIVE\): L12 SELECT \\\* FROM kna1 .*; L13 UPDATE zlog SET cnt = 1/);
    const unit = p.plan.units.find((u) => u.routine === 'LOAD') ?? p.plan.units[0];
    const slice = sliceFor(unit, p.plan, readEngineFacts(SWITCHED_OFF, '3.9.0')).text;
    expect(slice).toContain('0012 * [no run of the original comes here');
    expect(slice).not.toContain('UPDATE zlog');
    expect(slice).toContain("IF gc_live <> 'X'.");
  });
}
