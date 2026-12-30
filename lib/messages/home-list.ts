/**
 * Interface text of the home page's project list for returning accounts — AB-14b (plan
 * `docs/design/analyze-business-first-plan.md` §4.2; mockup `docs/roadmap/home-mockup-v2.html`, states 2–9, 11, 12).
 *
 * One part of the catalogue in `lib/workspace-messages.ts`. Plain strings only; a sentence with a number or a name in
 * it is a function beside the object. The status words themselves are the phase contract's (`lib/home-status.ts`).
 */
export const HOME_LIST_MESSAGES = {
  'homeList.newAnalysis': 'New analysis',
  'homeList.tabShared': 'Shared with me',
  'homeList.colActions': 'Actions',
  'homeList.noDate': 'No date',
  'homeList.figures': 'Figures',
  'homeList.filterStatus': 'Status',
  'homeList.anyStatus': 'Any status',
  'homeList.filterLevel': 'Clean core level',
  'homeList.anyLevel': 'Any level',
  'homeList.readOnly': 'Read only',
  'homeList.sharedNote': 'You can read these projects, the code included. Only their owners can change, sign or export them.',
  'homeList.invitesNote': 'An invitation is a link for one confirmed e-mail address. The person can read the project, the code included. You can withdraw it before it expires.',
  'homeList.noInvitations': 'No open invitations.',
  'homeList.nothingMeasured': 'Nothing measured yet',
  'homeList.runTitle': 'Run the analysis?',
  'homeList.runAgainTitle': 'Run the analysis again?',
  'homeList.runConfirm': 'Run analysis',
  'homeList.runNoSource': 'This project has no code to analyze. Open it and upload the program first.',
} as const;

/** The greeting under the title: with the first name when the profile has one. */
export function homeWelcomeBack(firstName: string | null | undefined): string {
  const name = typeof firstName === 'string' ? firstName.trim() : '';
  return name ? `Welcome back, ${name}.` : 'Welcome back.';
}

/** The level filter's option for one level. */
export function homeLevelOption(level: string): string {
  return `Has level ${level} findings`;
}

/** The figures line: the score of the signed run. */
export function homeScoreLabel(score: number): string {
  return `Score ${score} of 100`;
}

/** The first line of the run dialog: which project, how big. */
export function homeRunWhat(name: string, lines: string | null): string {
  return lines ? `${name}, ${lines} lines.` : `${name}.`;
}

/** The list stops at the route's cap — said, never silent. */
export function homeTruncated(shown: number): string {
  return `The first ${shown} projects are listed. Search finds a project among them; tell us if you need more.`;
}
