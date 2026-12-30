import { test, expect } from '@playwright/test';
import { buildAbapEvidence } from '../lib/abap/evidence-model';
import { buildProcessSkeleton } from '../lib/abap/process-skeleton';
import { buildBusinessStatements } from '../lib/abap/business-statement';
import { entityObjectWords, entityStatementOf, entityStepName } from '../lib/abap/entity-statements';
import { outboundUnitCalls } from '../lib/abap/background-units';
import { plainLabels } from '../lib/abap/plain-language';
import { readStatements } from '../lib/abap/statement-reader';
import { reachableWrites } from '../lib/abap/reachable-writes';
import { callsOfRun } from '../lib/abap/run-reading';
import { programSummaryFactsOf } from '../lib/program-summary-facts';

/** Engine 6b (3.9.4): the statements on RAP business objects and the background unit of bgRFC are the effects they are. */

const NEW = '3.9.4';
const OLD = '3.9.3';

const EML = `REPORT z_eml.
PARAMETERS p_vbeln TYPE vbeln.
START-OF-SELECTION.
  READ ENTITIES OF I_SalesOrderTP ENTITY SalesOrder ALL FIELDS WITH VALUE #( ( SalesOrder = p_vbeln ) ) RESULT DATA(lt_order).
  MODIFY ENTITIES OF I_SalesOrderTP ENTITY SalesOrder
    UPDATE FIELDS ( DeliveryBlockReason ) WITH VALUE #( ( SalesOrder = p_vbeln DeliveryBlockReason = 'CREATE FROM' ) )
    FAILED DATA(ls_failed).
  MODIFY ENTITY zr_other EXECUTE releaseBlock FROM lt_keys.
  COMMIT ENTITIES.
`;

const BGRFC = `REPORT z_bg.
DATA lo_dest TYPE REF TO if_bgrfc_destination_outbound.
DATA lo_unit TYPE REF TO if_trfc_unit_outbound.
START-OF-SELECTION.
  lo_dest = cl_bgrfc_destination_outbound=>create( 'WMS_SYS' ).
  lo_unit = lo_dest->create_trfc_unit( ).
  CALL FUNCTION 'Z_WMS_REPLENISH' IN BACKGROUND UNIT lo_unit EXPORTING iv_matnr = '1'.
  COMMIT WORK.
`;

const steps = (source: string, engineVersion: string) => {
  const map = buildProcessSkeleton(source, { engineVersion });
  const labels = plainLabels(map, source, { engineVersion });
  return map.nodes.filter((n) => n.kind === 'read' || n.kind === 'write').map((n) => labels.nodes.get(n.id));
};

test.describe('Business-object statements', () => {
  test('the object, what is done to it and the actions are read; a literal is no operation', () => {
    expect(entityStatementOf("MODIFY ENTITIES OF I_SalesOrderTP IN LOCAL MODE ENTITY SalesOrder UPDATE FIELDS ( a ) WITH VALUE #( ( a = 'DELETE FROM' ) )"))
      .toEqual({ op: 'modify', object: 'I_SalesOrderTP', operations: ['UPDATE'], actions: [], local: true });
    expect(entityStatementOf('MODIFY ENTITY IN LOCAL MODE zr_x CREATE FROM lt_new DELETE FROM lt_old EXECUTE approve FROM lt_k')).toMatchObject({ object: 'zr_x', operations: ['CREATE', 'DELETE', 'EXECUTE'], actions: ['approve'] });
    expect(entityStatementOf('MODIFY ENTITIES OPERATIONS lt_op FAILED ls_f')).toMatchObject({ op: 'modify', object: null });
    expect(entityStatementOf('READ ENTITY I_ProductTP_2 ALL FIELDS WITH lt_k RESULT lt_r')).toMatchObject({ op: 'read', object: 'I_ProductTP_2' });
    expect(entityStatementOf('MODIFY zentity FROM ls_row')).toBeNull();
  });

  test('an object is worded from its own name, or not at all', () => {
    expect(entityObjectWords('i_salesordertp')).toBe('sales order');
    expect(entityObjectWords('I_PurchaseOrderTP_2')).toBe('purchase order');
    expect(entityObjectWords('ZR_InvestRequestTP')).toBe('invest request');
    expect(entityObjectWords('zr_mytp')).toBeNull();
    expect(entityStepName({ op: 'modify', object: 'zr_mytp', operations: ['UPDATE'], actions: [] })).toBe('Update company-specific data');
  });

  test('the steps name the business object; an older engine keeps its map', () => {
    expect(steps(EML, NEW)).toEqual(['Read sales order', 'Update sales order', 'Release block']);
    const old = buildProcessSkeleton(EML, { engineVersion: OLD });
    expect(old.nodes.filter((n) => n.kind === 'write').map((n) => n.label)).toEqual(['ENTITIES', 'ENTITY']);
    expect(old.luw.events).toEqual([]);
  });

  test('COMMIT ENTITIES ends the unit of work', () => {
    expect(buildProcessSkeleton(EML, { engineVersion: NEW }).luw.events.map((e) => [e.kind, e.token, e.andWait])).toEqual([['commit', 'COMMIT ENTITIES', null]]);
  });

  test('the short form counts as a change', () => {
    const src = 'REPORT z_s.\nSTART-OF-SELECTION.\n  MODIFY ENTITY zr_other UPDATE FROM lt_x.\n  COMMIT ENTITIES.\n';
    const writes = (v: string) => reachableWrites({ source: src, statements: readStatements(src), graph: callsOfRun(src, v), engineVersion: v }).map((w) => `${w.kind} ${w.object}`);
    expect(writes(NEW)).toEqual(['entity-modify ZR_OTHER']);
    expect(writes(OLD)).toEqual([]);
    expect(programSummaryFactsOf(src, { engineVersion: NEW }).changes).toMatchObject({ state: 'changes', commits: 1 });
  });

  test('the line view says what is read and changed', () => {
    const text = buildBusinessStatements(EML, { engineVersion: NEW }).filter((b) => b.grain === 'statement').map((b) => b.text);
    expect(text).toContain('Data of the business object “sales order” is read.');
    expect(text).toContain('The business object “sales order” is changed: records are updated.');
    expect(text).toContain('COMMIT ENTITIES saves the changes made to business objects and ends the transaction.');
  });
});

test.describe('Background units of bgRFC', () => {
  const evidence = (source: string, v: string) => buildAbapEvidence(source, 'x.abap', 'private', undefined, v);

  test('the destination comes from the statement that creates the unit', () => {
    expect(outboundUnitCalls(readStatements(BGRFC))).toEqual([{ module: 'Z_WMS_REPLENISH', destination: 'WMS_SYS', lineStart: 7, lineEnd: 7 }]);
  });

  test('an inbound unit and one the source does not place stay in this system', () => {
    expect(outboundUnitCalls(readStatements(BGRFC.replace(/outbound/g, 'inbound')))).toEqual([]);
    expect(outboundUnitCalls(readStatements("REPORT z.\nCALL FUNCTION 'Z_X' IN BACKGROUND UNIT io_unit.\n"))).toEqual([]);
  });

  test('it is a call to another system and background work, as the older statement is', () => {
    const map = buildProcessSkeleton(BGRFC, { engineVersion: NEW });
    expect(map.laneEvidence.map((e) => `${e.kind} ${e.token}`)).toEqual(['system BACKGROUND UNIT', 'foreign-system WMS_SYS']);
    expect(map.nodes.find((n) => n.label === 'Z_WMS_REPLENISH')?.detail).toMatchObject({ destination: 'WMS_SYS', deferred: 'background-unit' });
    expect(evidence(BGRFC, NEW).findings.filter((f) => f.kind === 'rfc-call').map((f) => [f.objectName, f.lineStart])).toEqual([['Z_WMS_REPLENISH', 7]]);
    expect(evidence(BGRFC, OLD).findings.filter((f) => f.kind === 'rfc-call')).toEqual([]);
    expect(buildProcessSkeleton(BGRFC, { engineVersion: OLD }).laneEvidence).toEqual([]);
  });

  test('the finding names the statement and its own monitor', () => {
    const found = evidence(BGRFC, NEW).findings.find((f) => f.title === 'Background RFC (IN BACKGROUND UNIT)');
    expect(found?.technicalDetail).toContain('SBGRFCMON');
    expect(found?.technicalDetail).not.toContain('obsolete');
  });
});
