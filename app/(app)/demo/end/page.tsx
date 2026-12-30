import type { Metadata } from 'next';
import DemoEnd from '@/components/demo/DemoEnd';
import { DEMO_PROJECT_TITLE } from '@/lib/demo-marks';

/** Where the guide through the demo ends (ADR-154): the way to a program of one's own. Static, nothing is asked here. */
export const metadata: Metadata = {
  title: `After the example | ${DEMO_PROJECT_TITLE} | Clean-Core.io`,
  description: 'Analyze your own Z program with a free account: what you get, what happens to your code, and the way back to the example.',
  robots: { index: false, follow: true },
};

export default function DemoEndPage() {
  return <DemoEnd />;
}
