import { bare, several, some, vowelFirst } from './nouns';
import type { TalkingPoint } from './types';

/**
 * The last look at every sentence of a program, from 3.9.2 on. The points of all folders write "a <noun>" and
 * "each <noun>" and do not know the noun; here the sentence is set right for the nouns this program has used.
 */
const safe = (x: string): string => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const upper = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** "only when price list found and price above 0" → "only when a price list is found and the price is above 0". */
const asked = (part: string): string => part
  .replace(/\b(when|and|or) (?!an? |the |no )([a-z][\w/-]*(?: [\w/-]+){0,4}?) (found|not found)\b/g, (_, by: string, noun: string, found: string) => `${by} ${some(noun)} ${several(noun) ? 'are' : 'is'} ${found}`)
  .replace(/\b(when|and|or) (?!an? |the |no )([a-z][\w/-]*(?: [\w/-]+){0,4}?) (above|below|up to)\b/g, (_, by: string, noun: string, than: string) => `${by} the ${noun} ${several(noun) ? 'are' : 'is'} ${than}`);

/** Rules that hold for every sentence, whatever the noun. */
function general(text: string): string {
  return text
    .replace(/\bonly when [^.]*/g, asked)
    .replace(/\b([Aa])n? (?=([\w-]+))/g, (_, a: string, next: string) => (vowelFirst(next) ? `${a}n ` : `${a} `))
    // "first asks for above 30"
    .replace(/\basks for (above|below|from|up to) /g, 'asks for values $1 ')
    // "create the notification or save the notification"
    .replace(/\b(\w+) (the [\w -]+?) or (\w+) \2(?=[.,;]|$)/g, '$1 or $3 $2');
}

function withNoun(text: string, noun: string): string {
  const n = safe(noun);
  const are = several(noun) ? 'are' : 'is';
  let out = text
    // A sentence that starts with a bare "deadline below 3" or asks "when order type VPKL".
    .replace(new RegExp(`^${safe(upper(noun))} (?=(?:above|below|from|up to) )`), `${upper(some(noun))} `)
    .replace(new RegExp(`\\b([Ww])hen ${n} (?=(?:above|below|from|up to|[A-Z\\d“]))`, 'g'), `$1hen the ${noun} ${are} `);
  if (several(noun)) out = out.replace(new RegExp(`^(Should ${n} .*) in its own way\\b`), '$1 in their own way');
  if (!bare(noun)) return out;
  out = out.replace(new RegExp(`\\b([Aa])n? ${n}(?![\\w-])`, 'g'), (_, a: string) => (a === 'A' ? upper(noun) : noun))
    .replace(new RegExp(`\\beach ${n}(?![\\w-])`, 'g'), `the ${noun}`)
    .replace(new RegExp(`\\ball ${n} instead of none`, 'g'), `all ${noun} instead of ${several(noun) ? 'none' : 'nothing'}`);
  return several(noun) ? out : out.replace(new RegExp(`\\bthe ${n} that belong to\\b`, 'g'), `the ${noun} that belongs to`);
}

export function polished(points: readonly TalkingPoint[], nouns: ReadonlySet<string>): TalkingPoint[] {
  // The longest first: "purchase order item" before "purchase order".
  const known = [...nouns].sort((a, b) => b.length - a.length);
  const say = (text: string): string => general(known.filter((n) => text.toLowerCase().includes(n.toLowerCase())).reduce(withNoun, text));
  return points.map((x) => ({ ...x, title: say(x.title).replace(/\.$/, ''), detail: say(x.detail), question: say(x.question) }));
}
