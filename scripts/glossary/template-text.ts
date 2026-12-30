/** Rows as the text of a template literal: nothing in them ends the literal or is evaluated. */
export const templateText = (lines: readonly string[]): string => lines.join('\n').replace(/[\\`]|\$\{/g, '\\$&');
