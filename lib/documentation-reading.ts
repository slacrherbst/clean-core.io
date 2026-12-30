/**
 * What the Documentation screen of 3.9.3 says beyond the process description (DESIGN.md §2.13): the rules with the
 * value each one holds, the questions in the words Design asks them in, the places nobody could read, and the lines a
 * step reaches. Put together from readings the product already has; nothing is stored and no model is called.
 *
 * Heavy (it reads the source): the product imports it on demand (`hooks/useDocumentationReading.ts`), the demo runs it
 * on the server.
 */
import { readSource } from './first-look';
import { explainBusinessRules } from './abap/business-rule-set-explain';
import type { BusinessRule } from './abap/business-rule-set';
import type { CustomerTexts } from './abap/customer-texts';
import { buildProcessFactsFor } from './abap/process-facts';
import { wordingEngine } from './abap/plain-language';
import { readStatements } from './abap/statement-reader';
import { readBlocks } from './abap/block-structure';
import { readCallGraphFrom } from './abap/call-graph';
import { plainWordingFor } from './business-card';
import { editorRules } from './rules-editor';
import { numberWords } from './analyze-business-view';
import { calmText, reasonParts } from './design-contract-words';
import { linesWithCalls, unreadOf, type DesignUnread, type Lines } from './design-reading';
import { ruleBoard } from './design-view';
import type { ProcessDocument } from './process-document';

export interface DocRuleRow {
  id: string;
  title: string;
  text: string;
  /** The value as it stands in the program, in words; null where the rule holds none. */
  value: string | null;
  /** The field it looks at, as the program writes it. */
  field: string | null;
  lines: Lines[];
}

export interface DocumentationReading {
  rules: Array<{ key: string; title: string; note: string; rows: DocRuleRow[] }>;
  /** The questions that stand first in Design, in the same words. */
  questions: Array<{ key: string; title: string; text: string; lines: Lines[] }>;
  /** Further questions Design asks. */
  questionsMore: number;
  unread: DesignUnread[];
  /** The lines each step reaches, with the routines it calls, by the step's id. */
  within: Record<string, Lines[]>;
}

const WORDS: Record<string, (v: string) => string> = {
  '>': (v) => `more than ${v}`,
  GT: (v) => `more than ${v}`,
  '>=': (v) => `${v} or more`,
  GE: (v) => `${v} or more`,
  '<': (v) => `less than ${v}`,
  LT: (v) => `less than ${v}`,
  '<=': (v) => `up to ${v}`,
  LE: (v) => `up to ${v}`,
  '<>': (v) => `anything but ${v}`,
  NE: (v) => `anything but ${v}`,
};
const shown = (v: string) => (/^-?\d+\.\d+$/.test(v) ? numberWords(Number(v)) : v.trim());

/** "more than 5", "01 or Z9", "empty": the values a rule compares with, never a guess about their unit. */
export function valueWords(rule: Pick<BusinessRule, 'parameters'>): string | null {
  // "and" and "or" as the condition says it; where it has both or neither, the values stand side by side without a claim.
  const conditions = ` ${[...new Set(rule.parameters.map((p) => p.conditionText ?? ''))].join(' ').toUpperCase()} `;
  const both = /\sAND\s/.test(conditions.replace(/\sBETWEEN\s+\S+\s+AND\s/g, ' '));
  const either = /\sOR\s/.test(conditions);
  const joint = both === either ? '; ' : both ? ' and ' : ' or ';
  const out: string[] = [];
  for (const p of rule.parameters) {
    const op = p.operator.trim().toUpperCase();
    const values = p.values.map(shown).filter(Boolean);
    const words = op === 'IS INITIAL' ? 'empty' : op === 'IS NOT INITIAL' ? 'filled' : values.length === 0 ? '' : op === 'BETWEEN' ? values.join(' to ') : (WORDS[op] ?? ((v: string) => v))(values.join(' or '));
    if (words && !out.includes(words)) out.push(words);
  }
  return out.length > 0 ? out.slice(0, 4).join(joint) : null;
}

export function readDocumentation({ source: raw, engineVersion, document, customerTexts = null }: { source: string; engineVersion: string | null; document: ProcessDocument; customerTexts?: CustomerTexts | null }): DocumentationReading {
  const source = raw.replace(/\r\n?/g, '\n');
  const read = readSource(source, engineVersion);
  const explanation = explainBusinessRules(source, read.ruleSet, buildProcessFactsFor(source, engineVersion), engineVersion, customerTexts);
  const worded = new Map(editorRules(read.ruleSet, plainWordingFor(source, read.skeleton, wordingEngine(engineVersion))).map((r) => [r.id, r]));
  const explained = new Map(explanation.rules.map((r) => [r.id, r]));
  const set = new Map(read.ruleSet.rules.map((r) => [r.id, r]));
  const rowOf = (id: string): DocRuleRow[] => {
    const e = explained.get(id);
    const rule = set.get(id);
    if (!e || !rule) return [];
    return [
      {
        id,
        title: calmText(e.headline ?? worded.get(id)?.title ?? rule.label),
        text: calmText(e.protects.text),
        value: valueWords(rule),
        field: rule.parameters.find((p) => p.subject)?.subject?.toUpperCase() ?? null,
        lines: (e.protects.anchors.length ? e.protects.anchors : e.where.anchors).map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd })),
      },
    ];
  };
  const board = ruleBoard(explanation, {});
  const statements = readStatements(source);
  const graph = readCallGraphFrom(statements, readBlocks(statements));
  return {
    rules: explanation.topics
      .map((t) => ({ key: t.topic, title: t.label.replace(/ — /g, ', '), note: calmText(t.lead), rows: t.ruleIds.flatMap(rowOf) }))
      .filter((g) => g.rows.length > 0),
    questions: board.numbered.map((q) => ({
      key: q.key,
      title: calmText(q.title.text),
      text: q.reason ? reasonParts(q.reason.text).short : calmText(q.ask),
      lines: q.title.anchors.slice(0, 2).map((a) => ({ lineStart: a.lineStart, lineEnd: a.lineEnd })),
    })),
    questionsMore: explanation.questions.length - board.numbered.length,
    unread: unreadOf(source, engineVersion),
    within: Object.fromEntries(document.overview.path.filter((e) => e.kind === 'step').map((s) => [s.id, linesWithCalls(graph, s.anchors)])),
  };
}
