import { isCustomerName } from '../../../engine4/conventions';
import { businessFunctionOf, businessTransactionOf } from '../../../business-language/activities';
import { newTrace, tableWords, type SourceWords } from '../../../business-language/context-words';
import { businessCallWord, plainContext } from '../../plain-language';
import { entryOf, isName } from './names';
import type { Program } from './program';

/**
 * What a program does to the world outside itself, one entry per statement, and the words for it. An act is read from
 * the statement and SAP's documented function of what it calls; a call nobody documented is no act.
 */
export type ActKind =
  | 'store' | 'post' | 'file' | 'deleteFile' | 'mail' | 'number' | 'folder' | 'workflow' | 'message' | 'job'
  | 'commit' | 'rollback' | 'lock' | 'unlock';

export interface Act {
  kind: ActKind;
  statement: number;
  /** What it does, starting with a bare verb: "store reminders", "send an e-mail". */
  phrase: string;
  /** The thing it is about, plural where it counts: "reminders", "its log". Null where nothing names it. */
  thing: string | null;
  /** The database table or the module, as the source writes it. */
  object: string | null;
  /** The record it writes is the program's own log or run register. */
  log: boolean;
  /** Taken back by a rollback. A file, a mail and a drawn number are not. */
  undone: boolean;
}

const LOG_NAME = /(?:^|_)(?:\w*LOG\w*|PROT\w*|HIST\w*|JOURN\w*|AUDIT\w*|TRACE|RUNS?|LAUF)(?:_|$)/;
const CHANGING = /^(?:Create|Post|Change|Save|Cancel|Release|Lock|Unlock|Delete|Confirm|Park|Pack|Take over|Mark|Withdraw|Enter|Debit|Add|Maintain|Store|Update|Set|Reverse|Block|Clear|Close|Open|Settle|Assign|Book|Transfer|Repost|Execute|Complete|Reset|Start)\b/;
const READING_BAPI = /^BAPI_TRANSACTION_|_(?:GET\w*|LIST\w*|READ\w*|EXISTENCECHECK|DISPLAY\w*|CHECK\w*|FIND|SEARCH\w*|SIMULATE\w*)$/;
const MAIL_MODULE = /^SO_(?:NEW_DOCUMENT_(?:ATT_)?SEND_API1|DOCUMENT_SEND_API1|OBJECT_SEND|NEW_DOCUMENT_SEND_API1)$/;
const WORKFLOW_MODULE = /^(?:SAP_WAPI_(?:START_WORKFLOW|CREATE_EVENT(?:_EXTENDED)?|CREATE_WORKITEM\w*)|SWE_EVENT_CREATE\w*|SWW_WI_START_SIMPLE)$/;

const lower = (x: string) => (/^[A-Z][A-Z0-9/]/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1));

/** "post accounting document" reads as a label; in a sentence it is "post the accounting document". */
const theThing = (x: string) => x.replace(/^((?:take over|[a-z]+) )(?!the |a |an |its )/, '$1the ');

export interface Words {
  /** A table's rows in the plural, or null. */
  table(name: string): string | null;
  isLog(name: string): boolean;
  /** What a module does, bare verb first, lower case; null when nothing documents it. */
  module(name: string): string | null;
  source: SourceWords | undefined;
}

export function wordsFor(source: string, engineVersion: string | null): Words {
  const ctx = plainContext(source, { engineVersion });
  const words = ctx.words;
  return {
    source: words,
    isLog: (name) => LOG_NAME.test(name.toUpperCase()),
    table: (name) => {
      const own = words ? { ...words, trace: newTrace() } : undefined;
      const said = tableWords(name, own);
      // A name that starts with a small word ("from dunnings") was read in part only.
      return said && !/unexplained|^(?:from|to|of|for|with|by|and|or)\b/i.test(said.plural) ? lower(said.plural) : null;
    },
    module: (name) => {
      const said = businessCallWord(name, 'function', { engineVersion });
      return said && CHANGING.test(said) ? theThing(lower(said)) : null;
    },
  };
}

/** The acts of the whole program, in source order. */
export function actsOf(p: Program, words: Words): Act[] {
  const out: Act[] = [];
  for (const s of p.list) {
    if (s.context !== 'abap' || p.dead(s.index)) continue;
    const i = s.index;
    const u = p.units[i];
    const put = (kind: ActKind, phrase: string, thing: string | null, object: string | null, undone: boolean, log = false) => {
      if (!out.some((a) => a.statement === i && a.kind === kind)) out.push({ kind, statement: i, phrase, thing, object, undone, log });
    };
    for (const e of p.effects(i)) {
      if (e.kind === 'dbWrite') {
        // `MODIFY t.` in the short form of a table of this program.
        const own = e.object ? entryOf(p.graph.symbols, e.object, i) : null;
        if (own && own.kind !== 'tables' && own.kind !== 'type') continue;
        const verb = s.kind === 'Delete' ? 'delete' : s.kind === 'Update' ? 'change' : 'store';
        const log = !!e.object && words.isLog(e.object);
        const thing = e.object ? words.table(e.object) : null;
        put('store', log ? 'write its log' : `${verb === 'store' && thing ? 'store entries for' : verb} ${thing ?? (e.object && !isCustomerName(e.object) ? 'data of the SAP standard' : 'its own records')}`, log ? 'the log' : thing, e.object, true, log);
      } else if (e.kind === 'commit' || e.kind === 'entityCommit') put('commit', 'save', null, null, false);
      else if (e.kind === 'rollback' || e.kind === 'entityRollback') put('rollback', 'take back', null, null, false);
      else if (e.kind === 'lock') put('lock', 'lock', null, e.object, false);
      else if (e.kind === 'unlock') put('unlock', 'unlock', null, e.object, false);
      else if (e.kind === 'batchInput' && s.kind === 'CallTransaction') {
        const said = e.object ? businessTransactionOf(e.object) : undefined;
        // A dialog without a list: the entry is made as if by hand, and is saved on its own.
        put('post', said && CHANGING.test(said) ? theThing(lower(said)) : 'make an entry in an SAP screen', null, e.object, false);
      }
    }
    if (s.kind === 'CallFunction') {
      const name = /^['`](.+)['`]$/.exec(u[2] ?? '')?.[1]?.toUpperCase();
      if (!name) continue;
      if (MAIL_MODULE.test(name)) put('mail', 'send an e-mail', 'the e-mail', name, false);
      else if (WORKFLOW_MODULE.test(name)) put('workflow', 'start an approval or work task', null, name, true);
      else if (name === 'NUMBER_GET_NEXT') put('number', 'use up a number', 'the number', name, false);
      else if (name === 'DB_COMMIT') put('commit', 'save', null, name, false);
      else if (name === 'BDC_INSERT') put('folder', 'put entries into a folder for later processing', null, name, true);
      else if (name === 'JOB_CLOSE') put('job', 'start a background job', null, name, false);
      else if (name === 'MASTER_IDOC_DISTRIBUTE') put('message', 'send a message to another system', null, name, true);
      else if (/_ENQUEUE$/.test(name)) put('lock', 'lock', null, name, false);
      else if (/_DEQUEUE$/.test(name)) put('unlock', 'unlock', null, name, false);
      else if (/^(?:ENQUEUE|DEQUEUE|CONVERSION|POPUP|F4|REUSE|BDC|JOB|BAL|DATE|GUI|SSF|BAPI_TRANSACTION|NUMBER|SAP_WAPI)_/.test(name)) continue;
      else {
        const documented = businessFunctionOf(name);
        const post = /^BAPI_/.test(name) ? !READING_BAPI.test(name) : !!documented && CHANGING.test(documented);
        if (post) { const said = words.module(name); put('post', said ?? 'carry out a step in SAP', null, name, true); }
      }
    } else if (s.kind === 'OpenDataset' && (u.includes('OUTPUT') || u.includes('APPENDING'))) put('file', 'write a file', 'the file', u[2] ?? null, false);
    else if (s.kind === 'DeleteDataset') put('deleteFile', 'delete a file', 'the file', u[2] ?? null, false);
    else if (s.kind === 'MethodCall' || s.kind === 'CallMethod' || s.kind === 'Assignment') {
      const k = u.findIndex((x) => /->SEND$/.test(x));
      if (k >= 0 && isName(u[k])) {
        const type = p.graph.symbols.byScope.get(p.graph.symbols.routineScope[i] ?? 'global')?.get(u[k].split('->')[0])?.type.name;
        if (type === 'CL_BCS' || p.references.references.some((r) => r.name === 'CL_BCS')) put('mail', 'send an e-mail', 'the e-mail', 'CL_BCS', true);
      }
    }
  }
  return out;
}

/** "a", "a and b", "a, b and c". */
export function listed(items: readonly string[]): string {
  const x = [...new Set(items)];
  return x.length < 2 ? x[0] ?? '' : `${x.slice(0, -1).join(', ')} and ${x[x.length - 1]}`;
}
