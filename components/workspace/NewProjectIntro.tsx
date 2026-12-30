'use client';

import React, { useMemo } from 'react';
import { Box, CircleHelp, Cloud, Database, FileCode, FileCode2, Layers, PenLine, ScanSearch, TriangleAlert, Upload } from 'lucide-react';
import {
  CLEAN_CORE_LEVEL_CAVEAT,
  CLEAN_CORE_MEANING,
  CLEAN_CORE_SCHEMA,
  NEW_PROJECT_CORE,
  NEW_PROJECT_DIFFERENCES,
  cleanCoreLadder,
  evidenceStations,
  type CatalogArtifactFigures,
} from '@/lib/new-project-content';
import type { TravellingFact } from '@/lib/three-views-stage';
import { CardTitle, Columns, PointList } from '@/components/ui393';
import CcProvenanceChip from '@/components/cc/ProvenanceChip';
import { CcCleanCoreLevel } from '@/components/cc/Identifier';
import { wt, newProjectCatalogLine } from '@/lib/workspace-messages';
import ThreeViewsStage from './ThreeViewsStage';
import CleanCoreDiagram from './CleanCoreDiagram';

/**
 * "New to clean core?" on "Add a program": what the product does differently, what clean core means, the four levels and
 * where the evidence comes from. Until 3.9.3 it stood open above the start as part 1 of "New project"; it is one fold
 * now, with everything it said.
 *
 * **The figures are not written here.** The SAP catalog is shown "with count and date of the last sync from the catalog,
 * never fixed in the text" (`DESIGN.md` §6.1.1): entry counts and sync dates arrive as props from the server, which
 * reads the two synced artifacts, and the fact of the three views is derived from the example's own source by the
 * route (`lib/three-views-stage.ts`).
 */

type Icon = React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>;
const DIFFERENCE_ICONS: Record<string, Icon> = { 'file-code': FileCode, 'circle-help': CircleHelp, layers: Layers };
const STATION_ICONS: Record<string, Icon> = { source: FileCode2, engine: ScanSearch, 'sap-data': Database, 'your-imports': Upload, model: PenLine };
const PLACE_ICONS: Record<string, Icon> = { core: Box, inside: Layers, outside: Cloud, breach: TriangleAlert };

export default function NewProjectIntro({
  catalogArtifacts,
  stageFact = null,
}: {
  /** The two synced SAP artifacts, as the catalog reports them. */
  catalogArtifacts: CatalogArtifactFigures[];
  /** The one fact the three views carry; `null` when the example could not be read, and the stage then does not render. */
  stageFact?: TravellingFact | null;
}) {
  const stations = useMemo(() => evidenceStations(catalogArtifacts), [catalogArtifacts]);
  const ladder = useMemo(() => cleanCoreLadder(), []);

  return (
    <div data-new-project-glances="" className="flex flex-col gap-6">
      <div>
        <p data-new-project-core="">{NEW_PROJECT_CORE}</p>
        <PointList
          items={NEW_PROJECT_DIFFERENCES.map((line) => {
            const Icon = DIFFERENCE_ICONS[line.icon] ?? CircleHelp;
            return { key: line.key, icon: <Icon size={18} aria-hidden={true} />, text: <span data-new-project-difference={line.key}>{line.text}</span> };
          })}
        />
      </div>
      <Columns of={2}>
        <div>
          <CardTitle>{wt('newProject.cleanCoreMeans')}</CardTitle>
          <p>{CLEAN_CORE_MEANING}</p>
          <PointList
            items={CLEAN_CORE_SCHEMA.map((part) => {
              const Icon = PLACE_ICONS[part.place];
              return { key: part.key, icon: <Icon size={18} aria-hidden={true} />, text: <><b>{part.label}</b> {part.note}</> };
            })}
          />
        </div>
        <CleanCoreDiagram />
      </Columns>
      <Columns of={2}>
        <div>
          <CardTitle>{wt('newProject.fourLevels')}</CardTitle>
          <div data-new-project-ladder="">
            <PointList
              items={ladder.map((level) => ({
                key: level.value,
                icon: <CcCleanCoreLevel value={level.value} />,
                text: <span data-level={level.value}>{level.label}</span>,
              }))}
            />
          </div>
          <p data-new-project-level-caveat="">{CLEAN_CORE_LEVEL_CAVEAT}</p>
        </div>
        <div data-new-project-evidence="">
          <CardTitle>{wt('newProject.evidenceFrom')}</CardTitle>
          <PointList
            items={stations.map((station) => {
              const Icon = STATION_ICONS[station.key];
              return {
              key: station.key,
              icon: <Icon size={18} aria-hidden={true} />,
              side: <span><CcProvenanceChip value={station.provenance} /></span>,
              text: (
                <span data-evidence-station={station.key}>
                  <b>{station.label}</b>
                  {station.optional ? ` (${wt('newProject.optional')})` : ''} {station.note}
                  {(station.figures ?? []).map((artifact) => (
                    <span key={artifact.file} data-catalog-artifact={artifact.file} className="block">
                      {/* `en`, explicitly: a bare `toLocaleString()` prints 25.467 on a German machine. */}
                      {newProjectCatalogLine(artifact.file, artifact.entries.toLocaleString('en'))}{' '}
                      <span data-catalog-synced="">{artifact.fetchedAt || wt('newProject.notRecorded')}</span>
                    </span>
                  ))}
                </span>
              ),
              };
            })}
          />
        </div>
      </Columns>
      <ThreeViewsStage fact={stageFact} />
    </div>
  );
}
