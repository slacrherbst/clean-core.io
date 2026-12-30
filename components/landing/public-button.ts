/**
 * The button styles of `DESIGN.md` §1.5 for the public pages, as class strings.
 *
 * Since 3.9.3 (ADR-155) they have the shape of the tools (`UiButton`, `components/ui393`): 8 px corners, 44 px high,
 * 14 px / 700. Until then a public button was a 48 px pill, and the way from the landing page into the demo changed
 * the look of the same action. A plain module rather than an import from `Button.tsx`: that file is a client
 * module, and a server component reading a constant out of it would get a client
 * reference instead of a string.
 */
export type PublicButtonVariant = 'primary' | 'secondary' | 'ghost';

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-cc-row border font-bold leading-tight whitespace-nowrap transition-colors text-center';

const VARIANT: Record<PublicButtonVariant, string> = {
  primary: 'bg-cc-brand-strong border-cc-brand-strong text-cc-on-dark hover:bg-cc-brand-deep hover:border-cc-brand-deep',
  secondary: 'bg-cc-brand-surface border-cc-brand-strong text-cc-brand-strong hover:border-cc-brand-deep hover:text-cc-brand-deep',
  ghost: 'bg-cc-surface border-cc-field-border text-cc-ink hover:bg-cc-surface-muted',
};

const SIZE = {
  md: 'min-h-11 px-4 py-2 text-sm',
  sm: 'min-h-9 px-3 py-1 text-[13px]',
} as const;

export function publicButton(variant: PublicButtonVariant, size: keyof typeof SIZE = 'md'): string {
  return `${BASE} ${VARIANT[variant]} ${SIZE[size]} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cc-focus`;
}
