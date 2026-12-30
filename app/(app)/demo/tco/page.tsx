import type { Metadata } from 'next';
import DemoEconomics from '@/components/economics/DemoEconomics';
import { buildDemoProject, demoSource } from '@/lib/demo-project';
import { missingFilesOf } from '@/lib/abap/missing-files';
import { DEMO_PROJECT_TITLE, DEMO_STRIP_NOTICE } from '@/lib/demo-marks';

/**
 * The demo's Economics (3.9.3): built on the server from the example file by the engine of this release, drawn by the
 * product's own view. A static segment, so it wins over `/demo/[stage]`. No route here can sign, charge, store or call
 * a model.
 */
export const revalidate = 300;

export const metadata: Metadata = {
  title: `${DEMO_PROJECT_TITLE} | Clean-Core.io`,
  description: DEMO_STRIP_NOTICE,
  robots: { index: false, follow: false },
};

export default function DemoEconomicsPage() {
  const demo = buildDemoProject();
  const source = demoSource();
  return (
    <DemoEconomics
      title={demo.title}
      programName={demo.title}
      rail={demo.rail}
      source={source}
      loc={demo.economics.loc}
      score={demo.economics.scoreBefore}
      route={demo.design.recommendedRoute ?? null}
      missingFiles={missingFilesOf(source)}
    />
  );
}
