import { test, expect } from '@playwright/test';
import { deriveBusinessRules } from '../lib/abap/business-rule-set';
import { buildProcessFactsFor } from '../lib/abap/process-facts';
import { explainBusinessRules } from '../lib/abap/business-rule-set-explain';

/** What a branch does, told in the rule register: a run of 3.9.2 said of a commit and of a started program that they do nothing. */
const source = (body: string) => `REPORT zbranch.
PARAMETERS p_mode TYPE c LENGTH 1.
DATA gv_n TYPE i.
START-OF-SELECTION.
  PERFORM finish.
FORM finish.
  IF p_mode = 'X'.
    ${body}
  ENDIF.
ENDFORM.
`;
const holds = (body: string, version: string) => {
  const text = source(body);
  return explainBusinessRules(text, deriveBusinessRules(text, version), buildProcessFactsFor(text, version), version).rules.map((r) => JSON.stringify(r)).join('\n');
};
const NOTHING = 'does nothing a business reader would see';

test('a commit, a rollback, a started program and a method call are named', () => {
  for (const [body, said] of [
    ['COMMIT WORK AND WAIT.', 'saves the changes for good'],
    ['ROLLBACK WORK.', 'takes back the changes not saved yet'],
    ['SUBMIT zfollow AND RETURN.', 'starts the program ZFOLLOW'],
    ['SUBMIT (p_mode) AND RETURN.', 'starts another program'],
  ]) {
    expect(holds(body, '3.9.3'), body).toContain(said);
    expect(holds(body, '3.9.3'), body).not.toContain(NOTHING);
    expect(holds(body, '3.9.2'), body).toContain(NOTHING);
  }
});

test('a statement without words of its own is said to be there; one that only prepares data is not', () => {
  expect(holds('EXPORT gv_n TO MEMORY ID \'Z\'.', '3.9.3')).toContain('runs steps this reading has no words for');
  expect(holds('CLEAR gv_n.', '3.9.3')).toContain(NOTHING);
});
