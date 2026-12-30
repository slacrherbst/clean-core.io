import { maskLiterals } from './statement-reader';

/**
 * The statements of the Entity Manipulation Language: `READ ENTITIES OF bo …`, `MODIFY ENTITIES OF bo …` and their short
 * form `READ|MODIFY ENTITY bo …` (engine 6b, 3.9.4). They read and change a RAP business object, never a table: the
 * object stands for its data, and what is changed is said by `CREATE`, `UPDATE`, `DELETE` and `EXECUTE`. Pure.
 */
export interface EntityStatement {
  op: 'read' | 'modify';
  /** The business object as the source writes it; null where a table of operations names it at run time. */
  object: string | null;
  /** What a change does, in source order, each once. */
  operations: Array<'CREATE' | 'UPDATE' | 'DELETE' | 'EXECUTE'>;
  /** The actions an `EXECUTE` runs, as written. */
  actions: string[];
  /** `IN LOCAL MODE`: the object's own implementation reads or changes it. */
  local: boolean;
}

const HEAD = /^(READ|MODIFY)\s+(?:AUGMENTING\s+)?(ENTITIES|ENTITY)\b/i;
const NAME = String.raw`[A-Za-z_/][\w/]*`;
const OPTIONS = String.raw`(?:(?:IN\s+LOCAL\s+MODE|PRIVILEGED)\s+)*`;

export function entityStatementOf(text: string): EntityStatement | null {
  const code = maskLiterals(text).trim();
  const head = HEAD.exec(code);
  if (!head) return null;
  let flat = code;
  // What stands in brackets are values and field lists, never an operation of the statement.
  for (let before = ''; before !== flat;) { before = flat; flat = flat.replace(/\([^()]*\)/g, ' '); }
  const after = flat.slice(head[0].length);
  const named = new RegExp(String.raw`^\s+${OPTIONS}${head[2].toUpperCase() === 'ENTITIES' ? String.raw`OF\s+` : ''}(${NAME})`, 'i').exec(after);
  const object = named && !/^OPERATIONS$/i.test(named[1]) ? named[1] : null;
  const operations: EntityStatement['operations'] = [];
  const actions: string[] = [];
  if (/^MODIFY$/i.test(head[1])) {
    for (const m of after.matchAll(/(?<![\w\-~>])(CREATE|UPDATE|DELETE)\s+(?=(?:FIELDS|SET|FROM|AUTO|BY)\b)|(?<![\w\-~>])(EXECUTE)\s+([\w/~]+)/gi)) {
      const op = (m[1] ?? m[2]).toUpperCase() as EntityStatement['operations'][number];
      if (!operations.includes(op)) operations.push(op);
      if (m[3] && !actions.includes(m[3])) actions.push(m[3]);
    }
  }
  return { op: /^READ$/i.test(head[1]) ? 'read' : 'modify', object, operations, actions, local: /\bIN\s+LOCAL\s+MODE\b/i.test(flat) };
}

/** `COMMIT ENTITIES` and `ROLLBACK ENTITIES`: they end the unit of work as COMMIT WORK and ROLLBACK WORK do, which they run themselves. */
export function entityTransactionOf(text: string): 'commit' | 'rollback' | null {
  const m = /^(COMMIT|ROLLBACK)\s+ENTITIES\b/i.exec(text.trim());
  return m ? (m[1].toUpperCase() === 'COMMIT' ? 'commit' : 'rollback') : null;
}

/** Released business objects of SAP a program names most, by their name without `I_`, `TP` and the version number. */
const SAP_OBJECTS: Readonly<Record<string, string>> = {
  salesorder: 'sales order', salesorderwithoutcharge: 'sales order without charge', salesquotation: 'sales quotation', salescontract: 'sales contract',
  salesinquiry: 'sales inquiry', customerreturn: 'customer return', creditmemorequest: 'credit memo request', debitmemorequest: 'debit memo request',
  salesschedulingagreement: 'sales scheduling agreement', outbounddelivery: 'outbound delivery', inbounddelivery: 'inbound delivery',
  billingdocument: 'billing document', billingdocumentrequest: 'billing document request', purchaseorder: 'purchase order',
  purchaserequisition: 'purchase requisition', purchasecontract: 'purchase contract', supplierquotation: 'supplier quotation', supplierinvoice: 'supplier invoice',
  requestforquotation: 'request for quotation', materialdocument: 'material document', reservationdocument: 'reservation', physinventorydocument: 'physical inventory document',
  product: 'product', batch: 'batch', billofmaterial: 'bill of material', productionorder: 'production order', processorder: 'process order',
  plannedorder: 'planned order', productionrouting: 'production routing', workcenter: 'work center', maintenanceorder: 'maintenance order',
  maintenancenotification: 'maintenance notification', maintenancerequest: 'maintenance request', serviceorder: 'service order', businesspartner: 'business partner',
  journalentry: 'journal entry', costcenter: 'cost center', profitcenter: 'profit center', internalorder: 'internal order', bank: 'bank',
  inspectionlot: 'inspection lot', defect: 'quality defect', handlingunit: 'handling unit', enterpriseproject: 'enterprise project', timesheetrecord: 'time sheet record',
};

/** An SAP name: `I_`, `R_`, `C_` in front. A customer's own object carries `Z`, `Y` or a namespace. */
const SAP_NAME = /^[IRCDA]_/i;

/**
 * The business object in the words of its own name: `I_SalesOrderTP` and `i_salesordertp` are the sales order,
 * `ZR_InvestRequestTP` the invest request. Null where the name is written without the capitals that part its words and
 * is none of SAP's well-known objects: what it holds is then not said.
 */
export function entityObjectWords(name: string): string | null {
  const bare = name.replace(/^\/\w+\//, '');
  const sap = SAP_NAME.test(name);
  const core = bare.replace(sap ? /^[A-Z]_/i : /^[ZY][A-Z]{0,2}_/i, '').replace(/_\d+$/, '').replace(/_?TP$/i, '');
  if (sap) {
    const known = SAP_OBJECTS[core.toLowerCase()];
    if (known) return known;
  }
  if (!/^[A-Z][a-z]/.test(core) || !/^[A-Za-z]+$/.test(core)) return null;
  const words = core.split(/(?=[A-Z][a-z])|(?<=[a-z])(?=[A-Z])/);
  // A part of one or two letters is an abbreviation its author never wrote out.
  return words.every((w) => w.length > 2 || /^(?:of|to|in|by|for)$/i.test(w)) ? words.map((w) => (/^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase())).join(' ') : null;
}

/** `releaseCreditBlock` → "release credit block"; an action written without capitals is not taken apart. */
export function actionWords(action: string): string | null {
  const bare = action.split('~').pop() ?? '';
  if (!/^[A-Za-z]+$/.test(bare) || !/[a-z][A-Z]/.test(bare)) return null;
  return bare.split(/(?<=[a-z])(?=[A-Z])/).join(' ').toLowerCase();
}

/** The step in the source's words: "MODIFY ENTITIES OF I_SalesOrderTP". */
export const entityStatementName = (op: 'read' | 'modify', object: string): string => `${op === 'read' ? 'READ' : 'MODIFY'} ENTITIES${object ? ` OF ${object}` : ''}`;

/** What the statement does, as one sentence for the line view. */
export function entityStatementSentence(entity: EntityStatement): string {
  const words = entity.object ? entityObjectWords(entity.object) : null;
  const what = !entity.object ? 'a business object named at run time' : words ? `the business object “${words}”` : SAP_NAME.test(entity.object) ? 'an SAP business object' : 'a company-specific business object';
  if (entity.op === 'read') return `Data of ${what} is read.`;
  const done = ([['CREATE', 'created'], ['UPDATE', 'updated'], ['DELETE', 'deleted']] as const).filter(([op]) => entity.operations.includes(op)).map(([, word]) => word);
  const said = entity.actions.flatMap((a) => actionWords(a) ?? []);
  const run = !entity.actions.length ? '' : said.length === entity.actions.length
    ? `the ${said.length === 1 ? 'action' : 'actions'} ${said.map((a) => `“${a}”`).join(', ')} ${said.length === 1 ? 'runs' : 'run'}`
    : entity.actions.length === 1 ? 'an action runs' : `${entity.actions.length} actions run`;
  const records = done.length ? `records are ${done.length > 1 ? `${done.slice(0, -1).join(', ')} and ${done[done.length - 1]}` : done[0]}` : '';
  return `${what[0].toUpperCase()}${what.slice(1)} is changed${records || run ? `: ${[records, run].filter(Boolean).join(', and ')}` : ''}.`;
}

/** The step in business words: "Read the sales order", "Create purchase order", "Release credit block: sales order". */
export function entityStepName(detail: { op: string; operations: readonly string[]; actions: readonly string[]; object: string | null }): string {
  const own = detail.object !== null && !SAP_NAME.test(detail.object);
  const said = detail.object ? entityObjectWords(detail.object) : null;
  const what = said ?? (detail.object === null ? 'data of a business object' : own ? 'company-specific data' : 'further SAP data');
  if (detail.op === 'read') return `Read ${what}`;
  if (detail.operations.length === 1 && detail.operations[0] === 'EXECUTE') {
    const action = detail.actions.length === 1 ? actionWords(detail.actions[0]) : null;
    if (action) return said ? `${action[0].toUpperCase()}${action.slice(1)}: ${said}` : `${action[0].toUpperCase()}${action.slice(1)}`;
    return `Run an action on ${said ? `the ${said}` : what}`;
  }
  const changes = detail.operations.filter((o) => o !== 'EXECUTE');
  const verb = detail.operations.length === 1 ? ({ CREATE: 'Create', UPDATE: 'Update', DELETE: 'Delete' } as Record<string, string>)[changes[0]] ?? 'Save' : 'Save';
  return `${verb} ${what}`;
}
