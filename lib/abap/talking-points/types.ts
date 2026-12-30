/**
 * "Worth talking about": what a program does today that its department should hear about and may want differently.
 *
 * A talking point is a **reading of the code with its proof**, never a judgement: it says what happens, names the lines
 * that show it, and asks one question only the department can answer. A detector that cannot prove its point stays
 * silent. Engine 3.9.1 on; a view, never part of the signed audit pack.
 */
export interface TalkingPoint {
  /** Which detector read it: stable, kebab-case. */
  kind: string;
  /** What happens, in one sentence a reader without SAP or IT knowledge understands. No code, no field name. */
  title: string;
  /** One or two sentences: how the program comes to do that, with the program's own values. */
  detail: string;
  /** The question for the department, one sentence. */
  question: string;
  /** The line the reader opens first. */
  lineStart: number;
  lineEnd: number;
  /** Every line the statement rests on, `lineStart` included, ascending. */
  proof: number[];
  /** 3: money, goods, people or records are affected although nobody meant it so. 2: a result differs from what the screen or a name promises. 1: worth knowing. */
  weight: 1 | 2 | 3;
}

export type TalkingPointDetector = (source: string, options: { engineVersion: string | null }) => TalkingPoint[];
