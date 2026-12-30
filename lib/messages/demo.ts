/** Words the demo and a project's pages share. The demo's own marks are in `lib/demo-marks.ts`, its guide in `lib/demo-guide.ts`. */

/**
 * The catalogue a reader is told about: "2024.FPS02, SAP release list of
 * 2026-09-15 (25,467 entries)". The traceability string the engine records —
 * "2024.FPS02 + CR:latest@407843e4 (25467 entries, fetched 2026-09-15)" — is a
 * revision key with a hash in it; it stays in the run and in a tooltip, and the
 * screen says what it means. A string of another shape is shown as it is.
 */
export function catalogForReader(catalogVersion: string): string {
  const parts = /^(\S+) \+ CR:[^@\s]+@[0-9a-f]+ \((\d+) entries, fetched (\d{4}-\d{2}-\d{2})\)$/.exec(catalogVersion.trim());
  if (!parts) return catalogVersion;
  const [, base, entries, day] = parts;
  return `${base}, SAP release list of ${day} (${Number(entries).toLocaleString('en-US')} entries)`;
}
