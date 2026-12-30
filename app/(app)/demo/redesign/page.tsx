import type { Metadata } from 'next';
import DemoDecide from '@/components/decide/DemoDecide';
import { demoDecideFacts } from '@/lib/demo-decide';
import { buildDemoWorkspace } from '@/lib/demo-workspace';
import { TARGET_EDITION_NAMES } from '@/lib/sap-naming';
import { DEMO_PROJECT_TITLE, DEMO_STRIP_NOTICE } from '@/lib/demo-marks';

/**
 * The demo's Decide page (ADR-143, ADR-145; was Re-design): where the demo's onward links from Analyze lead, as a
 * project's lead to `/project/[id]/redesign`. Built on the server from the example file by the engine of this release and identical for
 * every account, as `/demo/analyze` and `/demo/{stage}` are. A static segment, so it wins over `/demo/[stage]`. No
 * route here can sign, charge, store or call a model.
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: `${DEMO_PROJECT_TITLE} | Clean-Core.io`,
  description: DEMO_STRIP_NOTICE,
  robots: { index: false, follow: false },
};

export default function DemoDecidePage() {
  const data = buildDemoWorkspace();
  const { demo, source } = data;
  return (
    <DemoDecide
      title={demo.title}
      programName={demo.title}
      rail={demo.rail}
      source={source}
      loc={demo.economics.loc}
      score={demo.economics.scoreBefore}
      edition={TARGET_EDITION_NAMES[demo.deployment]}
      facts={demoDecideFacts(data)}
    />
  );
}
