import type { OwnCodeIssue } from '../own-code-import';
import { declarationOperandSentence } from '../abap-input-check';
import { START_NARRATIVE_CEILING_MS } from '../model-stages';

/**
 * Interface text of the page "Add a program" (3.9.3,
 * `components/workspace/OwnCodeImport.tsx`).
 *
 * Plain strings only; a sentence with a number or a name in it is a function
 * below, so the component never writes a word of its own (D.29).
 */
export const OWN_CODE_MESSAGES = {
  'add.eyebrow': 'Add a program',
  'add.title': 'Which program do you want to understand?',
  'add.lead': 'Choose a file, paste the code or take an example. You see what will be read before anything is uploaded.',
  'add.go': 'Add the program',
  'add.example': 'Take an example',
  'add.factsTitle': 'What happens with the code',
  'add.fact.checked': 'First it is checked in your browser',
  'add.fact.checkedText': 'Nothing is uploaded or stored until you press Start.',
  'add.fact.stored': 'Then it is stored in the EU',
  'add.fact.storedText': 'Only you can open it, and people you invite.',
  'add.fact.read': 'The engine reads it, without a model',
  'add.fact.readText': 'Every result points to its program line.',
  'add.fact.deleted': 'You can delete it at any time',
  'add.fact.deletedText': 'Backup copies age out within 30 days.',
  'add.program': '1. The program',
  'add.programSub': 'One project holds one program with its includes.',
  'add.from': 'Where does the program come from?',
  'add.fromFile': 'File',
  'add.fromPaste': 'Paste',
  'add.fromExample': 'Example',
  'add.examplesNote': 'Realistic, fictional programs. Free the first time for each example; a snippet or a repeat uses a run.',
  'add.take': 'Take this one',
  'add.taken': 'Taken',
  'add.usesRun': 'each uses a run',
  'add.exampleFailed': 'The example could not be loaded. Try again.',
  'add.read': 'What will be read',
  'add.readExample': 'An example of this product, counted by the same readers. Nothing has been stored yet.',
  'add.readEmpty': 'Add the program to see it. Counted in your browser, without a model.',
  'add.readChecked': 'Checked in your browser. Nothing has been uploaded or stored yet.',
  'add.readNames': 'Names of the programs and tables',
  'add.system': '2. The SAP system',
  'add.systemSub': 'It decides what counts as clean. The same program can be fine in one and need a rebuild in the other.',
  'add.does': '3. What the start does',
  'add.doesSub': 'What it uses, and where a language model helps.',
  'add.col.what': 'What',
  'add.col.who': 'Who does it',
  'add.col.counted': 'Counted',
  'add.engine': 'Map, rules, findings, score',
  'add.engineWho': 'The engine. No model.',
  'add.summary': 'Summary in words',
  'add.names': 'Step names in business language',
  'add.namesOff': 'Steps keep their technical names from the code.',
  'add.notCounted': 'Not counted',
  'add.on': 'On',
  'add.off': 'Off',
  'add.ownKey': 'Use your own model key instead',
  'add.newToCleanCore': 'New to clean core?',
  'add.remove': 'Remove',
  'add.cannotStart': 'This cannot start yet',
  'add.toStart': 'Add the program to start',
  'add.toName': 'Give the project a name',
  'add.toRead': 'Read the named lines first',
  'add.ready': 'Ready to analyze',
  'add.foot': 'We do not sell, rent or commercially use your code.',
  'ownCode.name': 'Project name',
  'ownCode.nameHelp': 'Only you see it, and people you invite to read.',
  'ownCode.nameMissing': 'Give the project a name.',
  'ownCode.drop': 'Drop files here or choose files',
  'ownCode.choose': 'Choose files',
  'ownCode.reading': 'Reading the files…',
  // AB-14a: the home page's "Paste the code" lands here with the field open.
  'ownCode.pasteLabel': 'ABAP source',
  'ownCode.pasteHelp': 'One program. It is checked like a file, in your browser; nothing is uploaded or stored yet.',
  'ownCode.pasteAdd': 'Add the code',
  'ownCode.figLines': 'Lines',
  'ownCode.figObjects': 'Programs and includes',
  'ownCode.figRoutines': 'Routines',
  'ownCode.figTablesRead': 'Tables read',
  'ownCode.figTablesWritten': 'Tables written',
  'ownCode.notDeterminedLead': 'Named in the code, not uploaded. The analysis lists them as not read; you can add them now or later:',
  'ownCode.payOwnKey': 'Runs on your own model key',
  'ownCode.payOwnKeyOn': 'No limit and not counted against the free analysis runs. Change the key in',
  'ownCode.payOwnKeyOffBefore': 'To run on your own model key (Google Gemini or Claude) instead, with no limit, add it in',
  'ownCode.payOwnKeyOffLink': 'Profile settings',
  'add.sameSource': 'The same code again is free.',
  'ownCode.narrativeOff': 'Switched off in Profile settings. The analysis runs without it.',
  'ownCode.narrativeNoKey': 'No model key is available to this account. The analysis runs without it.',
  'ownCode.namesSwitch': 'Name steps in business language',
  'ownCode.namesNoKey': 'No model key is available to this account, so steps keep their technical names.',
  'ownCode.namesSaveFailed': 'The setting could not be saved.',
  'ownCode.cancel': 'Cancel',
  'ownCode.start': 'Start analysis',
  'ownCode.createFailed': 'The project could not be created. Nothing was saved.',
  'ownCode.nothingCreated': 'Nothing was created.',
  'ownCode.personalDataPending': 'Read the lines above and tick the box to carry on.',
  'ownCode.blockedJoined':
    'The joined source fails the security check. Remove the file that carries the flagged content.',
  // The intro of "Add a program" and the clean core diagram.
  'coreDiagram.label':
    'The SAP core with a boundary of released interfaces; an in-app extension docks on the boundary, a side-by-side extension connects through an API, a modification breaks into the core',
  'coreDiagram.boundary': 'boundary: released interfaces',
  'coreDiagram.core': 'SAP core',
  'coreDiagram.standard': 'standard',
  'coreDiagram.inApp': 'in-app',
  'coreDiagram.abapCloud': 'ABAP Cloud',
  'coreDiagram.sideBySide': 'side-by-side',
  'coreDiagram.btp': 'SAP BTP',
  'coreDiagram.api': 'API',
  'coreDiagram.modification': 'modification',
  'coreDiagram.changesCode': 'changes SAP code',
} as const;

const KB = (bytes: number) => `${Math.ceil(bytes / 1024).toLocaleString('en')} KB`;
const MB = (bytes: number) => `${Math.round(bytes / (1024 * 1024)).toLocaleString('en')} MB`;
const list = (names: readonly string[]) => names.join(', ');

/**
 * The one wording of the size limit wherever a program is added — the home page, the own-code import and Analyze
 * (UX review 22.11.2026, Q5): "up to 256 KB of ABAP source". The limit is the server's (`lib/source-limit.ts`).
 */
export function sourceSizeLimit(limitBytes: number): string {
  return `up to ${KB(limitBytes)} of ABAP source`;
}

/** What the drop zone takes; the limit is the server's, printed from the constant. */
export function ownCodeDropLimit(limitBytes: number): string {
  return `The main program and every include it uses, as .abap or .txt files or as one ZIP. An abapGit export works too. U${sourceSizeLimit(limitBytes).slice(1)}.`;
}

/** Who writes the summary in words, and how long the start waits for it. */
export function addSummaryWho(company: string): string {
  return `${company}, from the evidence. ${Math.round(START_NARRATIVE_CEILING_MS / 1000)} seconds at most.`;
}

export function addNamesWho(company: string): string {
  return `${company}. Marked as AI-generated.`;
}

/** The fold with the trust claims; the number is the register's. */
export function trustFoldTitle(n: number): string {
  const words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  return `Why you can trust this, ${words[n] ?? n} points with their source`;
}

/** The fold with the short snippets under the examples. */
export function addSnippets(n: number): string {
  return `${n} short snippets`;
}

export function ownCodeFilesAdded(n: number): string {
  return `${n.toLocaleString('en')} ${n === 1 ? 'file' : 'files'} added`;
}

export function ownCodeRemove(name: string): string {
  return `Remove ${name}`;
}

/** The right side of a row: what the file holds. */
export function ownCodeRowMeta(sources: number, lines: number, zip: boolean): string {
  const l = `${lines.toLocaleString('en')} ${lines === 1 ? 'line' : 'lines'}`;
  if (!zip) return l;
  return `${sources.toLocaleString('en')} ${sources === 1 ? 'source' : 'sources'} · ${l}`;
}

/** The success line under a row. */
export function ownCodeChecked(objects: readonly string[]): string {
  return `Checked: ABAP source — ${list(objects)}.`;
}

/** One sentence per finding of a check. */
export function ownCodeIssueText(issue: OwnCodeIssue): string {
  switch (issue.kind) {
    case 'not-source':
      return 'Not ABAP source. Remove it — the analysis reads only .abap and .txt files, or a ZIP of them.';
    case 'too-large':
      return `This file is ${issue.bytes >= 1024 * 1024 ? MB(issue.bytes) : KB(issue.bytes)}; one file may be at most ${issue.limit >= 1024 * 1024 ? MB(issue.limit) : KB(issue.limit)}. Remove it and upload the program and its includes on their own.`;
    case 'binary':
      return 'This is not a text file. Remove it — export the source from SE38 or ADT as text.';
    case 'not-abap':
      return 'No ABAP statement found — no REPORT, FORM, METHOD, declaration or SELECT. Remove it.';
    case 'blocked':
      return `${issue.reason} Remove it.`;
    case 'encoding':
      return 'Not UTF-8 — read as Windows-1252, the SAP GUI download default. Check that umlauts in texts look right.';
    case 'duplicate-same':
      return `Same source twice — the copy in ${issue.keptFrom} is used.`;
    case 'duplicate-different':
      return `${issue.object} is also in ${issue.other}, with different text. Remove the copy you do not want analyzed.`;
    case 'zip-unreadable':
      return 'This ZIP could not be opened. Remove it, or upload the files on their own.';
    case 'zip-limit':
      return 'This ZIP holds more than one program reasonably can, or expands too far. Remove it and upload the program with its includes.';
    case 'zip-empty':
      return 'No ABAP source in this ZIP. Remove it.';
    case 'zip-skipped':
      return `Not read — not ABAP source: ${list(issue.names)}.`;
    case 'zip-abapgit-metadata':
      return `abapGit description files not read (${issue.count}): they describe the objects, the .abap files hold the code that is analyzed.`;
    case 'second-program':
      return `${issue.object} is a second program besides ${issue.main}. One project holds one program with its includes — remove one.`;
    case 'not-referenced':
      return `${issue.object} is not named by an INCLUDE statement. It is read after the program.`;
    case 'include-cycle':
      return `The includes form a loop: ${issue.chain.join(' → ')}. SAP would not activate this program either — remove the INCLUDE line that closes the loop.`;
    case 'include-repeated':
      return `${issue.name} is included more than once (${issue.lines.length === 1 ? 'line' : 'lines'} ${issue.lines.join(', ')} of this file, after it was already read). Its routines and data would stand twice — remove the extra INCLUDE line.`;
    case 'missing-includes':
      return `Referenced but missing: ${list(issue.names)}. These stay Not determined.`;
    case 'invalid-declaration':
      return `${declarationOperandSentence(issue.problem)} The analysis reads it as written and repairs nothing.`;
  }
}

/** The footer strip. */
export function ownCodeAttention(n: number): string {
  return `${n.toLocaleString('en')} ${n === 1 ? 'file needs' : 'files need'} attention:`;
}

export function ownCodeTooLarge(bytes: number, limit: number): string {
  return `Together the files are ${KB(bytes)} of source; one analysis reads at most ${KB(limit)}. Analyze the program in parts.`;
}

/**
 * What the start does next, in the footer — assessed against the target the
 * reader actually chose (roadmap 3.0.21 (12)). It used to name SAP Cloud ERP
 * Private whatever was chosen, also beside a chosen Public Edition.
 */
export function ownCodeStartNext(callsModel: boolean, targetName: string): string {
  return callsModel
    ? `Next: your workspace reads the code, the model writes the narrative, and both are signed as one run, assessed against ${targetName}. Counted only once the run is signed.`
    : `Next: your workspace reads the code and signs the reading — no model call, assessed against ${targetName}. Counted only once the run is signed.`;
}

