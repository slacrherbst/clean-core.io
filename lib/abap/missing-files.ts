import { gapsOfRun } from './gaps-of-run';

/** The files a program loads that were not uploaded with it, and where it loads them: they are neither read nor counted. */
export function missingFilesOf(source: string | null | undefined, engineVersion?: string | null): { count: number; lines: number[] } {
  if (!source) return { count: 0, lines: [] };
  const report = engineVersion === undefined ? gapsOfRun(source) : gapsOfRun(source, engineVersion);
  const lines = report.unassessed.filter((u) => u.gap === 'include-not-read').map((u) => u.line);
  return { count: lines.length, lines };
}
