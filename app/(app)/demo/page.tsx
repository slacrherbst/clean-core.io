import type { Metadata } from 'next';
import DemoAnalyze from '@/components/demo/DemoAnalyze';
import { buildDemoAnalyze } from '@/lib/demo-analyze';
import { withTwitterCard } from '@/lib/page-metadata';

/**
 * `/demo`: the front door of the demo (3.9.3, ADR-154). The product's own Analyze on the shipped example, with the
 * guide at its first step (`components/demo/DemoGuide.tsx`); `/demo?step=N` leads to any step. Built on the server from
 * the engine of this release and static between deploys. No account, no model, nothing stored, no request to anyone but
 * this site.
 */
export const revalidate = 300;

const TITLE = 'Clean-Core.io demo: one ABAP program, read end to end';
const DESCRIPTION = 'A guided walk through a sample SAP ABAP program in the real product: its process as BPMN, its hidden rules, clean core levels and the decision basis. No account.';

export const metadata: Metadata = withTwitterCard({
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: 'https://clean-core.io/demo' },
  robots: { index: false, follow: true },
  openGraph: { title: TITLE, description: DESCRIPTION, url: 'https://clean-core.io/demo', type: 'website', siteName: 'Clean-Core.io' },
});

export default function DemoPage() {
  return <DemoAnalyze data={buildDemoAnalyze()} />;
}
