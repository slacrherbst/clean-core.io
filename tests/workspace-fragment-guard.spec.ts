/**
 * A view switch keeps a subject `#fragment` — Gegenreview c5085bb, CR-14 —
 * but not a place of the old view, and opens the new view at its top
 * (Sonny, 10.10.2026: from IT on `#architecture`, Business bounced straight
 * back to IT).
 *
 * Source pin for the redirect page and the helper; the behaviour in a
 * browser is held by `workspace-view-switch.spec.ts`.
 */
import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { viewSwitchHash } from '../lib/view-switch';
import { LAYERS } from '../lib/workspace-model';
import { IT_SECTION_IDS } from '../lib/it-sections';
import { BUSINESS_MAP_ID } from '../lib/business-layers';
import { MANAGEMENT_IDS } from '../lib/management-sections';

const PAGE = path.join(__dirname, '..', 'app', '(app)', 'project', '[projectId]', 'page.tsx');

test('the old workspace page switches no view of its own: it is a redirect into Analyze (AB-11)', () => {
  const page = fs.readFileSync(PAGE, 'utf8');
  expect(page).not.toContain('router.push(`?${query.toString()}');
});

test('a subject is carried over, a place of the old view is not', () => {
  for (const subject of ['#L42', '#L231', '#BR-004', '']) expect(viewSwitchHash(subject), subject).toBe(subject);
  for (const layer of LAYERS) expect(viewSwitchHash(`#${layer}`), layer).toBe('');
  for (const id of Object.values(IT_SECTION_IDS)) expect(viewSwitchHash(`#${id}`), id).toBe('');
  for (const id of Object.values(MANAGEMENT_IDS)) expect(viewSwitchHash(`#${id}`), id).toBe('');
  for (const place of [BUSINESS_MAP_ID, 'business-rules']) expect(viewSwitchHash(`#${place}`), place).toBe('');
});

test('the redirect of an old workspace address keeps the origin of a choice (package A)', () => {
  // The arrival's query, origin included, is handed to the redirect table (lib/workspace-redirect.ts).
  const page = fs.readFileSync(PAGE, 'utf8');
  expect(page).toContain('workspaceRedirectHref({ projectId, search: window.location.search, hash: window.location.hash })');
});
