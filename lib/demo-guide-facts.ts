import { buildDemoProject } from '@/lib/demo-project';
import type { DemoGuideFacts } from '@/lib/demo-guide';

let read: DemoGuideFacts | null = null;

/** The two figures the guide says, from the example's own run; never typed. Server-only: it runs the engine once. */
export function demoGuideFacts(): DemoGuideFacts {
  if (!read) {
    const demo = buildDemoProject();
    read = { lines: demo.totalLines, score: demo.analyze.cleanCoreScore };
  }
  return read;
}
