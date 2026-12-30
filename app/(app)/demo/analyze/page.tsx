import type { Metadata } from 'next';
import DemoAnalyze from '@/components/demo/DemoAnalyze';
import { buildDemoAnalyze } from '@/lib/demo-analyze';
import { DEMO_PROJECT_TITLE, DEMO_STRIP_NOTICE } from '@/lib/demo-marks';

/**
 * The demo's Analyze, a project's three views on the example file: Business, IT and Management in one page, the view
 * in the address. Built on the server by the engine of this release and identical for everybody. A static segment, so
 * it wins over `/demo/[stage]`. No route here can sign, charge, store or call a model.
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: `${DEMO_PROJECT_TITLE} | Clean-Core.io`,
  description: DEMO_STRIP_NOTICE,
  robots: { index: false, follow: false },
};

export default function DemoAnalyzePage() {
  return <DemoAnalyze data={buildDemoAnalyze()} />;
}
