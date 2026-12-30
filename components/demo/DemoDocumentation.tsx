'use client';

import React, { useMemo } from 'react';
import DocumentationView, { DocFold } from '@/components/documentation/DocumentationView';
import { ProcessDocumentAppendix } from '@/components/documentation/DocAppendix';
import ProcessDocumentationView from '@/components/documentation/ProcessDocumentationView';
import CcAnchor from '@/components/cc/Anchor';
import CcTable from '@/components/cc/Table';
import { Honest, SourceDialog } from '@/components/ui393';
import { useAroundTheMap } from '@/hooks/useAroundTheMap';
import { couplingSummary, inventorySummary } from '@/lib/documentation-lists';
import { documentationPage } from '@/lib/documentation-page';
import type { DocumentationReading } from '@/lib/documentation-reading';
import type { DemoProject } from '@/lib/demo-project';
import { DEMO_ROUTE, DEMO_SUBJECT } from '@/lib/demo-marks';

/**
 * Documentation in the demo: the same view a project opens (`components/documentation/DocumentationView.tsx`), over
 * the map and the description `lib/demo-project.ts` read from the example on the server. Two things differ, and both
 * are said on the page: the files need an account, and the SOP and RACI a model proposes are not shown, because the
 * demo calls no model.
 */
export default function DemoDocumentation({ demo, source, reading }: { demo: DemoProject; source: string | null; reading: DocumentationReading | null }) {
  const { process, inventory, coupling } = demo.documentation;
  const around = useAroundTheMap({ project: null, projectId: 'demo', owner: false, model: false, source });
  const page = useMemo(() => (process?.document ? documentationPage({ document: process.document, model: process.model, around: around.text }) : null), [process, around.text]);

  if (!process?.document || !page) {
    return <Honest title="The process could not be read from the example" text="A real run reads the process from your code and writes its description here." />;
  }

  return (
    <div data-demo-documentation="" data-demo-process-document="">
      <DocumentationView
        page={page}
        document={process.document}
        title={DEMO_SUBJECT}
        reading={reading ?? 'failed'}
        rolesPending={around.state === 'reading'}
        sourceLine={`${demo.sourceFile}, the example of this demo`}
        exports={{ kinds: ['docx', 'html', 'md', 'print', 'bpmn'], onExport: () => undefined, account: true, note: 'With an account you take the description of your own program away in this format.' }}
        analyzeHref={`${DEMO_ROUTE}/analyze`}
        questionsHref={`${DEMO_ROUTE}/design`}
        next={{ label: 'Testing', href: `${DEMO_ROUTE}/testing` }}
        proposals={
          <DocFold id="model-proposals" title="Who does what, as a table" count="not written in the demo">
            <div data-demo-business-layer="">
              <p>If your standard asks for a work instruction or for responsibility letters (RACI), a language model can suggest them. They are then marked as a suggestion, and your company decides. The demo calls no model and shows none.</p>
            </div>
          </DocFold>
        }
        appendix={
          <>
            <DocFold id="appendix" title="The full appendix, as every file prints it" count="steps, tables, wording, elements, statements">
              <ProcessDocumentAppendix document={process.document}>
                <ProcessDocumentationView appendix doc={process.engine} groups={process.document.appendix.groups} />
              </ProcessDocumentAppendix>
            </DocFold>
            <DocFold id="inventory" title="SAP objects behind the text" count={String(inventory.length)}>
              <p>{inventorySummary(inventory)}</p>
              <div data-testid="demo-inventory" className="mt-3">
                <CcTable
                  caption="Objects parsed out of the demo source"
                  columns={[
                    { key: 'object', label: 'Object' },
                    { key: 'type', label: 'Type' },
                    { key: 'criticality', label: 'Criticality' },
                    { key: 'lines', label: 'Lines' },
                  ]}
                  rows={inventory.map((o) => ({
                    key: `${o.objectName}-${o.lineStart ?? 0}`,
                    cells: {
                      object: <span className="font-cc-mono">{o.objectName}</span>,
                      type: o.type,
                      criticality: o.criticality,
                      lines: o.lineStart ? (
                        <CcAnchor label={o.lineEnd ? `Source lines ${o.lineStart} to ${o.lineEnd}` : `Source line ${o.lineStart}`}>{`L${o.lineStart}${o.lineEnd ? `-${o.lineEnd}` : ''}`}</CcAnchor>
                      ) : (
                        'none'
                      ),
                    },
                  }))}
                />
              </div>
            </DocFold>
            <DocFold id="coupling" title="Tables this program is coupled to" count={String(coupling.length)}>
              <p>{couplingSummary(coupling)}</p>
              <ul className="m-0 mt-3 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
                {coupling.map((t) => (
                  <li key={t.tableName} className="rounded-cc-row border border-cc-line px-3 py-2 cc-text-cell text-cc-ink-muted">
                    <span className="font-cc-mono font-semibold text-cc-ink">{t.tableName}</span>, {t.accessType}, {t.isCustom ? 'custom' : 'SAP standard'}, risk {t.riskLevel}
                  </li>
                ))}
              </ul>
            </DocFold>
          </>
        }
      />
      <SourceDialog source={source} fileName={demo.sourceFile} />
    </div>
  );
}
