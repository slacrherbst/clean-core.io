import { test, expect } from '@playwright/test';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { readReachability } from '../lib/abap/reachability';

/**
 * Release 3.9.1, from the full review of 3.9.0: the engine says what the program shows. Every reading is checked with
 * the case it changes, a case that has to stay, and engine 3.9.0, which keeps what it signed.
 */

const abap = (...lines: string[]) => lines.join('\n');

test.describe('a pool runs nothing by itself, so its routines are called from outside', () => {
  const routine = ['FORM foo.', '  UPDATE zt SET a = 1 WHERE b = 2.', 'ENDFORM.'];
  const method = [
    'CLASS zcl_a DEFINITION PUBLIC.', '  PUBLIC SECTION.', '    METHODS run.', 'ENDCLASS.',
    'CLASS zcl_a IMPLEMENTATION.', '  METHOD run.', '    UPDATE zt SET a = 1 WHERE b = 2.', '  ENDMETHOD.', 'ENDCLASS.',
  ];
  const pools: Array<[string, string[]]> = [
    ['FUNCTION-POOL zfg MESSAGE-ID zz.', routine], ['TYPE-POOL zpool.', routine], ['PROGRAM zpool.', routine], ['REPORT zpool.', routine],
    ['CLASS-POOL MESSAGE-ID zz.', method], ['INTERFACE-POOL.', method],
  ];
  for (const [header, body] of pools) {
    test(header, () => {
      const source = abap(header, ...body);
      expect(readReachability(source).routines).toEqual([]);
      expect(buildProcessSkeleton(source).entries).toHaveLength(1);
    });
  }

  test('a program that runs by itself and never performs the FORM still leaves it unreached', () => {
    const source = abap('REPORT z.', 'START-OF-SELECTION.', '  WRITE 1.', ...routine);
    expect(readReachability(source).routines.map((r) => r.name)).toEqual(['FOO']);
  });
});
