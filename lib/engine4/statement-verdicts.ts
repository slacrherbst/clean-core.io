/**
 * Engine 5 (release 3.9.0): what ABAP for Cloud Development says about every kind of statement.
 *
 * One table, one entry per statement kind (`KIND_VERDICTS`); the compiler refuses a kind without an entry, so a new
 * row of `statement-kinds.ts` cannot be classified and then pass in silence. An entry is one of five answers:
 *
 *   - `allowed`: ABAP for Cloud Development has the statement, nothing is said about it;
 *   - `replaced`: it does not have it, and something else does the job;
 *   - `blocks`: it does not have it, and there is no counterpart for what the statement does;
 *   - `risk`: a risk at run time, whatever the language version;
 *   - `check`: not certain enough for a verdict — ATC decides.
 *
 * What is said to the reader stands once per *subject* (`SUBJECTS`): `WRITE`, `ULINE` and `HIDE` are one subject,
 * because they are one piece of work. A kind whose forms differ (`EXPORT … TO MEMORY` and `… TO DATA BUFFER`)
 * answers through `forms`, first match wins. `reportedBy` names the finding kind an older detector reports the
 * statement with; it is not said a second time.
 *
 * The verdicts follow the ABAP language versions (ABAP for Cloud Development): no dynpros, selection screens, lists
 * or dialog messages, no SAP GUI, no application-server files, no ABAP or SAP memory, no subroutines, no generated
 * code, no native SQL. Where the rule is not certain the entry says `check`, never a verdict.
 *
 * Pure: imports only `./statement-kinds`. On the product path from engine 3.9.0 (`lib/abap/construct-findings.ts`).
 */
import type { StatementKind } from './statement-kinds';

export type CloudVerdict = 'allowed' | 'replaced' | 'blocks' | 'risk' | 'check';

export type ConstructSubject =
  | 'list' | 'selection-screen' | 'screen' | 'message' | 'transaction-navigation' | 'dialog-module'
  | 'abap-memory' | 'sap-memory' | 'shared-data' | 'transactional-rfc' | 'customer-exit' | 'external-perform' | 'commit-routine'
  | 'program-memory' | 'generated-code' | 'kernel-call' | 'ole' | 'logical-database' | 'hr-infotype'
  | 'procedural' | 'old-form' | 'atc-check' | 'breakpoint' | 'transaction-control';

export interface SubjectText {
  verdict: CloudVerdict;
  /** `statement`: a finding of kind `classic-statement`; `screen`: `dynpro`, the kind every classic screen has; `risk`: `runtime-risk`; `transaction`: `commit-work`; `note`: one quiet line. */
  say: 'statement' | 'screen' | 'risk' | 'transaction' | 'navigation' | 'note';
  severity: 'High' | 'Medium' | 'Low';
  /** The finding's title. The same in every routine, so a list shows one row with every line. */
  title: string;
  /** One plain sentence: why. */
  why: string;
  /** What takes its place. */
  by: string;
  /** Classes the sentence names as released; each is looked up in SAP's release file before it is said. */
  released?: readonly string[];
}

export const SUBJECTS: Readonly<Record<ConstructSubject, SubjectText>> = {
  list: {
    verdict: 'replaced', say: 'statement', severity: 'Low', title: 'Classic list output (WRITE)',
    why: 'ABAP for Cloud Development has no list processing: WRITE, its layout statements and the list events run in SAP GUI only.',
    by: 'Show the rows in a Fiori list report on a CDS view entity or a RAP service; write the outcome of a run without a user to an application log.',
    released: ['CL_BALI_LOG'],
  },
  'selection-screen': {
    verdict: 'replaced', say: 'statement', severity: 'Low', title: 'Selection screen (PARAMETERS, SELECT-OPTIONS)',
    why: 'ABAP for Cloud Development has no selection screens: they are screens of SAP GUI.',
    by: 'The selection becomes the filter bar of a Fiori app, the parameters of a RAP action, or the parameters of an application job.',
    released: ['IF_APJ_RT_EXEC_OBJECT'],
  },
  screen: {
    verdict: 'replaced', say: 'screen', severity: 'Low', title: 'Screen control (SET SCREEN, LEAVE SCREEN, GUI status)',
    why: 'ABAP for Cloud Development has no dynpros, so it has no statement that sets, leaves or changes a screen or its menu.',
    by: 'The screen flow is rebuilt as the pages and actions of a Fiori app on a RAP service.',
  },
  message: {
    verdict: 'replaced', say: 'statement', severity: 'Low', title: 'Message shown to the user (MESSAGE)',
    why: 'ABAP for Cloud Development has MESSAGE only where the text goes into a variable (MESSAGE … INTO): a message in a dialog is a SAP GUI function. The message type also steers the program: E and A stop it.',
    by: 'Return the message to the caller: the REPORTED structure of a RAP business object, an exception class with T100 texts, or an application log.',
  },
  'transaction-navigation': {
    verdict: 'replaced', say: 'navigation', severity: 'Medium', title: 'SAP GUI navigation to transaction',
    why: 'LEAVE TO TRANSACTION ends this program and opens the screens of another transaction; the rest of the program does not run, and data not yet committed is lost. ABAP for Cloud Development does not have the statement.',
    by: 'Navigate from the Fiori app to the app of the same business object (intent-based navigation).',
  },
  'dialog-module': {
    verdict: 'blocks', say: 'screen', severity: 'Medium', title: 'Dialog module (CALL DIALOG)',
    why: 'CALL DIALOG is obsolete and starts a set of classic screens; ABAP for Cloud Development does not have it.',
    by: 'Rebuild the dialog as a page of a Fiori app on a RAP service.',
  },
  'abap-memory': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'ABAP memory (EXPORT and IMPORT … MEMORY ID)',
    why: 'The data passes from program to program through the memory of the user\'s session, which no signature shows. ABAP for Cloud Development has neither this memory nor the calls it bridges.',
    by: 'Pass the data as parameters of a method, or keep it in a table of your own when it has to outlive the call.',
  },
  'sap-memory': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'SAP memory (SET and GET PARAMETER ID)',
    why: 'The value depends on what the user did before in any window of the session. ABAP for Cloud Development does not have SET PARAMETER and GET PARAMETER.',
    by: 'Pass the value as a parameter: of the method, or of the navigation to the next Fiori app.',
  },
  'shared-data': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Data cluster (EXPORT and IMPORT … DATABASE, SHARED MEMORY)',
    why: 'The data is stored as an unreadable cluster under a key: no other program can check, join or migrate it.',
    by: 'Store the data in a table of your own with typed columns. ABAP for Cloud Development keeps EXPORT and IMPORT for a data buffer and an internal table; whether it accepts another target is to be checked in ATC.',
  },
  'transactional-rfc': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Transactional RFC (IN BACKGROUND TASK)',
    why: 'The call runs only after a COMMIT WORK, in its own session, and an error stands in transaction SM58, not in this program. Transactional RFC is obsolete and ABAP for Cloud Development does not have it.',
    by: 'Work in this system moves to the background processing framework; a call to another system becomes an integration (a released API or an event).',
    released: ['CL_BGMC_PROCESS_FACTORY'],
  },
  'customer-exit': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Customer exit (CALL CUSTOMER-FUNCTION)',
    why: 'The statement calls a function exit of an SMOD enhancement. What runs is decided by the active CMOD project, which this source does not show. ABAP for Cloud Development does not have it.',
    by: 'Offer the extension through a BAdI of your own, or call the logic directly.',
  },
  'external-perform': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Subroutine of another program (PERFORM … IN PROGRAM)',
    why: 'The call reaches into the inside of another program, whose routines carry no contract and may change at any time. ABAP for Cloud Development has no subroutines.',
    by: 'Move the shared logic into a global class that both programs call.',
  },
  'commit-routine': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Subroutine run at the commit (PERFORM … ON COMMIT, ON ROLLBACK)',
    why: 'The routine does not run here but at the next COMMIT WORK or ROLLBACK WORK, wherever in the session that stands. ABAP for Cloud Development has no subroutines and no such registration.',
    by: 'Move the work into the save sequence of a RAP business object, or into a background process started with it.',
    released: ['CL_BGMC_PROCESS_FACTORY'],
  },
  'program-memory': {
    verdict: 'blocks', say: 'statement', severity: 'High', title: 'Access to the variables of another program (ASSIGN \'(PROGRAM)FIELD\')',
    why: 'The statement reaches into the memory of another program by its name and its field names. Nothing guarantees either, and ABAP for Cloud Development does not allow it.',
    by: 'Take the value from the interface of the exit or BAdI, or read it through a released API. There is no released counterpart for the access itself.',
  },
  'generated-code': {
    verdict: 'blocks', say: 'statement', severity: 'High', title: 'Program source handled at run time (GENERATE, INSERT or READ REPORT)',
    why: 'The program reads, writes or generates ABAP source while it runs. ABAP for Cloud Development does not have these statements.',
    by: 'Replace generated code by classes behind an interface, chosen at run time by configuration.',
  },
  'kernel-call': {
    verdict: 'blocks', say: 'statement', severity: 'High', title: 'Call of a system function (CALL \'…\')',
    why: 'The statement calls a function of the ABAP kernel, which SAP reserves for its own code. ABAP for Cloud Development does not have it.',
    by: 'Use a released class for the same purpose. Where SAP offers none, there is no counterpart.',
  },
  ole: {
    verdict: 'blocks', say: 'statement', severity: 'High', title: 'Office automation on the user\'s PC (OLE)',
    why: 'The program drives a Windows application on the user\'s PC through SAP GUI. It cannot run in the background or in a browser, and ABAP for Cloud Development does not have it.',
    by: 'Create the document on the server and offer it as a download, or use the spreadsheet export of a Fiori list report.',
    released: ['XCO_CP_XLSX'],
  },
  'logical-database': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'Logical database (NODES, GET, REJECT)',
    why: 'The reads run inside a logical database of SAP, not in this source. Logical databases are obsolete and ABAP for Cloud Development does not have them.',
    by: 'Read the data yourself with ABAP SQL from released CDS views, with the selection as the WHERE condition.',
  },
  'hr-infotype': {
    verdict: 'replaced', say: 'statement', severity: 'Medium', title: 'HR infotype processing (INFOTYPES, PROVIDE)',
    why: 'The statements work on infotype tables with header lines that a logical database fills. ABAP for Cloud Development does not have them.',
    by: 'Read the employee data through released CDS views and join the periods in ABAP SQL.',
  },
  procedural: {
    verdict: 'replaced', say: 'note', severity: 'Low', title: 'Program structure',
    why: 'The code is organised in an executable program, subroutines, function modules or dialog modules; ABAP for Cloud Development organises code in classes, so the logic moves into methods.',
    by: 'Move each routine into a method of a class.',
    released: ['IF_APJ_RT_EXEC_OBJECT'],
  },
  'old-form': {
    verdict: 'check', say: 'note', severity: 'Low', title: 'Obsolete statement forms',
    why: 'These statements are obsolete and have a modern form; they are rewritten one by one when the code moves. ATC names the ones the language version no longer accepts.',
    by: 'Rewrite each in its modern form.',
  },
  'atc-check': {
    verdict: 'check', say: 'note', severity: 'Low', title: 'To check in ATC',
    why: 'Whether ABAP for Cloud Development accepts the form or the object used here cannot be judged from the source: check it in ATC.',
    by: 'Run the ATC check for ABAP for Cloud Development.',
  },
  breakpoint: {
    verdict: 'risk', say: 'risk', severity: 'Low', title: 'Breakpoint left in the code (BREAK-POINT)',
    why: 'A dialog user lands in the debugger, and a background job writes an entry to the system log at this point.',
    by: 'Remove the statement, or use an activatable breakpoint (BREAK-POINT ID) that is off by default.',
  },
  'transaction-control': {
    verdict: 'replaced', say: 'transaction', severity: 'Medium', title: 'Explicit Transaction Control',
    why: 'The program decides itself when its changes are kept or taken back. In a RAP business object the framework does that, and the statement is forbidden there.',
    by: 'Remove it and leave the transaction boundary to the RAP save sequence.',
  },
};

/** What the table answers for one statement. */
export interface VerdictEntry {
  verdict: CloudVerdict;
  /** Present where something is said; absent for `allowed` and for `reportedBy`. */
  subject?: ConstructSubject;
  /** The finding kind an older detector reports the statement with. */
  reportedBy?: string;
  /** What to call the statement where its first words do not say what is meant. */
  word?: string;
}

export interface KindVerdict extends VerdictEntry {
  /** Forms that answer differently, first match wins; the entry itself is the answer for every other form. */
  forms?: ReadonlyArray<{ when: (units: readonly string[]) => boolean } & VerdictEntry>;
}

const OK: KindVerdict = { verdict: 'allowed' };
const of = (subject: ConstructSubject): KindVerdict => ({ verdict: SUBJECTS[subject].verdict, subject });
const by = (reportedBy: string, verdict: CloudVerdict = 'replaced'): KindVerdict => ({ verdict, reportedBy });
const forms = (rest: KindVerdict, ...list: NonNullable<KindVerdict['forms']>): KindVerdict => ({ ...rest, forms: list });
/** The words of a statement in sequence, in the statement's own words (a literal keeps its quotes, so it never matches). */
const has = (...words: string[]) => (u: readonly string[]) => u.some((_, i) => words.every((w, k) => u[i + k] === w));
const second = (test: RegExp) => (u: readonly string[]) => test.test(u[1] ?? '');
const either = (...tests: Array<(u: readonly string[]) => boolean>) => (u: readonly string[]) => tests.some((t) => t(u));

/** Additions of a read whose standing only ATC can say: a hint for one database, a second connection, another client. */
const READ = forms(OK,
  { when: has('%_HINTS'), ...of('atc-check'), word: 'database hint (%_HINTS)' },
  { when: has('CONNECTION'), ...of('atc-check'), word: 'second database connection (CONNECTION)' },
  { when: has('CLIENT', 'SPECIFIED'), ...of('atc-check'), word: 'CLIENT SPECIFIED' });

const LIST = of('list');
const SCREEN = of('screen');
const SELECTION = of('selection-screen');
const OLD = of('old-form');
const PROCEDURAL = of('procedural');
const CODE = of('generated-code');
const FILE = by('dataset-io');
const NATIVE = by('native-sql');
const ENHANCEMENT = by('enhancement');
const CLUSTER = forms(OK,
  { when: has('MEMORY', 'ID'), ...of('abap-memory') },
  { when: either(has('TO', 'MEMORY'), has('FROM', 'MEMORY')), ...of('abap-memory') },
  { when: either(has('DATABASE'), has('SHARED', 'MEMORY'), has('SHARED', 'BUFFER')), ...of('shared-data') });

/** One entry per statement kind. `Record` makes it complete: a kind without an entry does not compile. */
export const KIND_VERDICTS: Readonly<Record<StatementKind, KindVerdict>> = {
  // Programs, classes, procedures
  Report: PROCEDURAL, Program: PROCEDURAL, FunctionPool: OK, ClassPool: OK, InterfacePool: OK, TypePool: OLD, TypePools: OLD,
  IncludeType: OK, Include: OK, ClassDeferred: OK, ClassLoad: OLD, ClassLocalFriends: OK, ClassDefinition: OK,
  ClassImplementation: OK, EndClass: OK, InterfaceDeferred: OK, InterfaceLoad: OLD, Interface: OK, EndInterface: OK,
  PublicSection: OK, ProtectedSection: OK, PrivateSection: OK, Methods: OK, ClassMethods: OK, Events: OK, ClassEvents: OK,
  Interfaces: OK, Aliases: OK, ClassData: OK, MethodAmdp: of('atc-check'), Method: OK, EndMethod: OK, Form: PROCEDURAL, EndForm: OK,
  Function: OK, EndFunction: OK, Module: by('dynpro'), EndModule: OK, Define: OK, EndOfDefinition: OK,
  EnhancementPoint: ENHANCEMENT, EnhancementSection: ENHANCEMENT, EndEnhancementSection: OK, Enhancement: ENHANCEMENT, EndEnhancement: OK,
  TestSeam: OK, EndTestSeam: OK, TestInjection: OK, EndTestInjection: OK,
  // Events of a report
  Initialization: PROCEDURAL, StartOfSelection: PROCEDURAL, EndOfSelection: PROCEDURAL, LoadOfProgram: PROCEDURAL,
  TopOfPage: LIST, EndOfPage: LIST, AtSelectionScreen: SELECTION, AtLineSelection: LIST, AtUserCommand: LIST, AtPf: LIST,
  // Declarations
  Data: OK, Types: OK, Constants: OK, Statics: OK, Parameters: SELECTION, SelectOptions: SELECTION, SelectionScreen: SELECTION,
  Tables: OLD, Nodes: of('logical-database'), FieldSymbols: OK, Ranges: OLD, FieldGroups: OLD, Controls: SCREEN,
  Infotypes: of('hr-infotype'), Local: OLD,
  // Control
  If: OK, ElseIf: OK, Else: OK, EndIf: OK, Case: OK, When: OK, EndCase: OK,
  Loop: forms(OK, { when: (u) => u[1] === 'AT' && u[2] === 'SCREEN', ...SCREEN }), EndLoop: OK,
  Do: OK, EndDo: OK, While: OK, EndWhile: OK, Try: OK, CatchSystemExceptions: OLD, Catch: OK, Cleanup: OK, EndTry: OK, EndCatch: OK,
  AtGroup: OK, AtFieldGroup: OLD, EndAt: OK, OnChange: OLD, EndOn: OK, Provide: of('hr-infotype'), EndProvide: OK,
  // Reads: what a read touches is graded by its table (`standard-table-read`), how it runs by `runtime-risks.ts`.
  SelectLoop: READ, Select: READ, WithLoop: READ, With: READ, EndSelect: OK,
  Check: OK, Exit: OK, Continue: OK, Return: OK, Stop: PROCEDURAL, Reject: of('logical-database'), LeaveProgram: PROCEDURAL,
  LeaveToTransaction: of('transaction-navigation'), LeaveToScreen: SCREEN, LeaveToListProcessing: LIST, LeaveScreen: SCREEN,
  LeaveListProcessing: LIST, Leave: PROCEDURAL, RaiseException: OK, RaiseEvent: OK, RaiseEntityEvent: OK, RaiseShortdump: OK, Raise: OK,
  Resume: OK, Retry: OK, Assert: OK, BreakPoint: forms(of('breakpoint'), { when: second(/^ID$/), ...OK }), LogPoint: OK,
  // Calls
  Perform: forms(PROCEDURAL,
    { when: either(has('ON', 'COMMIT'), has('ON', 'ROLLBACK')), ...of('commit-routine'), word: 'PERFORM … ON COMMIT or ROLLBACK' },
    { when: either(has('IN', 'PROGRAM'), (u) => /^[\w/-]+$/.test(u[1] ?? '') && u[2] === '(' && u[4] === ')'), ...of('external-perform') }),
  CallFunction: forms(OK,
    { when: either(has('IN', 'BACKGROUND', 'TASK'), has('IN', 'BACKGROUND', 'UNIT')), ...of('transactional-rfc') },
    { when: has('IN', 'UPDATE', 'TASK'), ...by('update-task') },
    { when: has('STARTING', 'NEW', 'TASK'), ...by('parallel-processing') }),
  CallMethod: forms(OK, { when: second(/^OF$/), ...of('ole') }), CallTransaction: by('dynpro'), CallScreen: by('dynpro'),
  CallSelectionScreen: SELECTION, CallBadi: by('enhancement', 'check'), CallTransformation: of('atc-check'), CallDialog: of('dialog-module'),
  CallCustomerFunction: of('customer-exit'), CallDatabaseProcedure: of('atc-check'),
  // CALL SUBSCREEN stands in the flow logic of a screen; CALL 'NAME' calls the kernel.
  Call: forms(SCREEN, { when: second(/^['`]/), ...of('kernel-call') }),
  Submit: by('submit'), GetBadi: by('enhancement', 'check'), SetHandler: OK,
  CreateObject: forms(OK, { when: (u) => u.slice(2, 5).some((x) => /^['`]/.test(x)), ...of('ole') }), CreateData: OK,
  Message: forms(of('message'), { when: either(has('INTO'), has('RAISING')), ...OK }), AuthorityCheck: by('authority-check', 'allowed'),
  // Database, files, RAP
  Insert: OK, InsertReport: CODE, Update: OK, ModifyEntities: OK, Modify: forms(OK, { when: (u) => u[1] === 'SCREEN', ...SCREEN }, { when: either(has('LINE'), has('CURRENT', 'LINE')), ...LIST }),
  DeleteDataset: FILE, Delete: forms(OK, { when: second(/^(?:REPORT|TEXTPOOL|DYNPRO)$/), ...CODE }), ReadEntities: OK, CommitEntities: OK,
  RollbackEntities: OK, GetPermissions: OK, SetLocks: OK, CommitWork: by('commit-work'), RollbackWork: of('transaction-control'),
  OpenCursor: READ, Fetch: OK, CloseCursor: OK, ExecSql: NATIVE, EndExec: NATIVE, OpenDataset: FILE, CloseDataset: FILE, ReadDataset: FILE, Transfer: FILE,
  // Data and internal tables
  ReadTable: OK, ReadReport: CODE, ReadLine: LIST, Read: forms(OK, { when: second(/^TEXTPOOL$/), ...CODE }, { when: has('CURRENT', 'LINE'), ...LIST }),
  Append: OK, Collect: OK, Sort: OK, Clear: OK, Refresh: forms(OLD, { when: second(/^CONTROL$/), ...SCREEN }), Free: OK,
  Describe: forms(OK, { when: second(/^LIST$/), ...LIST }), MoveCorresponding: OK, Move: OLD,
  Assign: forms(OK, { when: (u) => u[1] === '(' && /^['`]\([\w/]+\)/.test(u[2] ?? ''), ...of('program-memory') }),
  Unassign: OK, Concatenate: OK, Split: OK, Condense: OK, Translate: OK, Replace: OK, Find: OK, Search: OLD, Shift: OK, Overlay: OK,
  Add: OLD, Subtract: OLD, Multiply: OLD, Divide: OLD, Compute: OLD, GetReference: OK, GetTime: OK, GetParameter: of('sap-memory'),
  GetBit: OK, GetCursor: SCREEN, GetLocale: of('atc-check'), GetPfStatus: SCREEN, GetRunTime: OK, GetDataset: FILE, GetProperty: of('ole'),
  GetNode: of('logical-database'), Get: of('atc-check'), SetParameter: of('sap-memory'), SetPfStatus: SCREEN, SetTitlebar: SCREEN,
  SetScreen: SCREEN, SetUpdateTask: of('transaction-control'),
  Set: forms(of('atc-check'),
    { when: second(/^(?:CURSOR|HOLD)$/), ...SCREEN },
    { when: second(/^(?:BLANK|LEFT|MARGIN|USER-COMMAND)$/), ...LIST },
    { when: second(/^PROPERTY$/), ...of('ole') },
    { when: second(/^(?:BIT|ASSOCIATION)$/), ...OK }),
  Import: CLUSTER, Export: CLUSTER, Wait: OK, Receive: by('parallel-processing'), Convert: OK, Pack: OLD, Unpack: OK,
  Generate: CODE, SyntaxCheck: CODE, EditorCall: CODE, Extract: OLD, Sum: OK,
  // Lists and the flow logic of screens
  Write: forms(LIST, { when: has('TO'), ...of('atc-check'), word: 'WRITE … TO' }), Uline: LIST, Skip: LIST, NewLine: LIST, NewPage: LIST, Format: LIST, Position: LIST,
  Reserve: LIST, Hide: LIST, Window: LIST, Scroll: LIST, SuppressDialog: SCREEN, Process: SCREEN, Chain: SCREEN, EndChain: SCREEN, Field: SCREEN,
  // No keyword of their own. An unknown statement and an unexpanded macro stay open: the coverage report says so.
  Assignment: OK, MethodCall: OK, MacroCall: OK, NativeSql: NATIVE, Unknown: { verdict: 'check' },
};

/** The table's answer for one statement: the first form that matches, else the kind's own entry. */
export function verdictOf(kind: StatementKind, units: readonly string[]): VerdictEntry {
  const entry = KIND_VERDICTS[kind];
  return entry.forms?.find((f) => f.when(units)) ?? entry;
}
