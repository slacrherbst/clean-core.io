'use client';

import React, { useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { serverTimestamp, updateDoc } from 'firebase/firestore';
import { createWithinCeiling } from '@/lib/write-ceiling';
import { getDb, handleFirestoreError, OperationType } from '@/lib/firebase';
import { landViewedCode, loadStarterExample, type StarterExample, type ViewedCode } from '@/lib/starter-examples';
import { personalDataHintKey, scanForPersonalDataHints, type PersonalDataHint } from '@/lib/personal-data-hints';
import PersonalDataHints from '@/components/PersonalDataHints';
import { isUnchangedShippedExample } from '@/lib/shipped-example-fingerprint';
import {
  COMMUNITY_QUOTA_FALLBACK,
  OWN_KEY_ACTION,
  OWN_KEY_HREF,
  quotaExhausted,
  quotaSpentSentence,
  runsAreSelfFunded,
  starterExampleIsFree,
  type QuotaSubject,
} from '@/lib/run-quota-rule';
import { describeStarterExampleCost, startModelLine, starterExampleFootnote } from '@/lib/run-cost';
import { useModelAvailability } from '@/hooks/useModelAvailability';
import { describeSnippet, exampleTiers, exampleWords, type ExampleSnippet } from '@/lib/example-catalog';
import { EXAMPLE_SNIPPETS } from '@/lib/example-snippets';
import { formatNumber } from '@/lib/format';
import CcDialog from '@/components/cc/Dialog';
import {
  Card, CardTitle, Columns, FieldGap, Fold, FoldList, Hint, Pill, Strip, StartRows, TextButton, UiButton, WordLink,
} from '@/components/ui393';
import TargetEditionChoice, { type TargetEdition } from '@/components/TargetEditionChoice';
import { leaveStartRelease } from '@/lib/start-release-handoff';
import { leaveRedesignAfterAnalysis } from '@/lib/home-start-handoff';
import { addSnippets, homeAllExamples, wt } from '@/lib/workspace-messages';

/**
 * The examples, on every page that offers them (3.9.3: one kind of row, the
 * screen kit's `StartRows`): "My workspace" of a new account, "Add a program"
 * and the old dashboard. The recommended one first, then the others by what
 * they show, the short snippets folded under them. "View code" is on every
 * row, and nothing that could be started before is gone.
 *
 * Roadmap 0.9 / ADR-039: each *shipped* example costs nothing the first time an
 * account runs it, and the screen says before the click what a repeat costs. A
 * short snippet is an ordinary analysis from the first run, and its tag says
 * so. Both decisions are re-taken on the server from the source's fingerprint;
 * nothing said here grants anything.
 */

type Account = QuotaSubject | null | undefined;

export type ExampleItem =
  | { kind: 'example'; key: string; example: StarterExample }
  | { kind: 'snippet'; key: string; snippet: ExampleSnippet };

const lines = (n: number) => `${formatNumber(n) ?? n} lines`;

/**
 * What the home page's other buttons may ask of the recommended example
 * (ADR-123): the banner after the demo ("Run Z_MM_PO_APPROVAL yourself") and
 * the Re-design card ("Re-design an example end to end", W4) start the same
 * example through this component's own rule — the same edition, cost check,
 * personal-data panel and project — and never a second copy of it.
 */
export interface HomeExampleStarter {
  /** Starts the recommended example; `design` opens Design once its run is signed. */
  startRecommended: (after?: 'design') => void;
}

/** The object an example or a snippet defines. */
export function exampleObject(item: ExampleItem): string {
  return item.kind === 'example' ? item.example.name : objectName(item.snippet);
}

function objectName(snippet: ExampleSnippet): string {
  return snippet.name.replace(/\.(abap|txt)$/i, '');
}

export default function StarterExamples({
  userId,
  account,
  variant = 'gallery',
  beside,
  starterRef,
  taken = null,
  onTake,
}: {
  userId: string;
  account: Account;
  /**
   * `gallery`: the target question and every example, started from its row. `home`: a new account's "Start here", the
   * reader's own program (`beside`) next to three examples, one target question for both. `take`: "Add a program",
   * where a row is chosen and the page's one start button starts it (`onTake`).
   */
  variant?: 'gallery' | 'home' | 'take';
  /** `home`: the card beside the examples; it gets the target the reader chose under both. */
  beside?: (target: { edition: TargetEdition; release: string }) => React.ReactNode;
  /** Lets the page's other starts start the recommended example (`HomeExampleStarter`). */
  starterRef?: React.Ref<HomeExampleStarter>;
  /** `take`: the key of the chosen row. */
  taken?: string | null;
  /** `take`: a row was chosen; its source is loaded and nothing is stored. */
  onTake?: (item: ExampleItem, code: string) => void;
}) {
  const router = useRouter();
  const tiers = useMemo(() => exampleTiers(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  /** The edition the first run is assessed against — asked before the start. */
  const [edition, setEdition] = useState<TargetEdition>('private');
  /** The Private Edition release the first run reads; `''` reads SAP's latest list. */
  const [release, setRelease] = useState('');
  const [viewing, setViewing] = useState<ViewedCode | null>(null);
  /**
   * What the last look at an example's source found, and which card it was
   * about. A snippet with shapes that often indicate personal data shows
   * them before the source is written, the same panel and the same words as
   * every other path a source takes into the product. An unchanged shipped
   * example is recognised by its fingerprint and skips the panel: it is the
   * product's own text, with no lines of the reader's in it (owner 16.10.2026).
   */
  const [scanned, setScanned] = useState<{ key: string; hints: PersonalDataHint[] } | null>(null);
  /** The hint set the reader said they had checked — see `personalDataHintKey`. */
  const [personalDataAckFor, setPersonalDataAckFor] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  /** Where the next project opens once its run is signed — Design for a re-design start (W4). */
  const afterRun = useRef<'design' | null>(null);
  // Whether the start asks the model for the narrative (owner decision
  // 03.10.2026): the account's analysis stage and a key, said before the click —
  // and the main switch "All automatic AI steps", without which the first run
  // asks no model (legal review 06.11.2026, N2; `hooks/useStartRun.ts`).
  const model = useModelAvailability();
  const startCallsModel = model.enabled('analyze') && model.autoModelSteps;

  const limit = account?.transformationsLimit ?? COMMUNITY_QUOTA_FALLBACK;
  const atLimit = quotaExhausted(account);

  const examples: ExampleItem[] = useMemo(
    () =>
      [tiers.startHere, ...tiers.next.map((n) => n.example), ...tiers.more].map((example) => ({
        kind: 'example' as const,
        key: example.file,
        example,
      })),
    [tiers],
  );
  const snippets: ExampleItem[] = useMemo(
    () => EXAMPLE_SNIPPETS.map((snippet) => ({ kind: 'snippet' as const, key: snippet.id, snippet })),
    [],
  );

  /** Free for a shipped example's first run; everything else uses one run. */
  const selfFunded = runsAreSelfFunded(account);
  const free = (item: ExampleItem) =>
    selfFunded || (item.kind === 'example' && starterExampleIsFree(account, item.example.name));

  const create = async (item: ExampleItem) => {
    setBusy(item.key);
    setConfirming(null);
    setFailed(null);
    try {
      const isExample = item.kind === 'example';
      const legacyCode = isExample ? await loadStarterExample(item.example.file) : item.snippet.code;
      // The last moment the source is only in the browser. Nothing is blocked:
      // the next Start goes through once the box is ticked for these lines.
      // A shipped example that arrives unchanged is the product's own text and
      // skips the hint (roadmap 3.0.17 (4)). The check is the fingerprint of
      // the text actually fetched, not the card that was clicked; a snippet,
      // or an example served changed, is scanned as before.
      const found = isUnchangedShippedExample(legacyCode) ? [] : scanForPersonalDataHints(legacyCode);
      if (found.length > 0 && personalDataAckFor !== personalDataHintKey(found)) {
        setScanned({ key: item.key, hints: found });
        setBusy(null);
        return;
      }
      const docRef = await createWithinCeiling(getDb(), 'projects', userId, {
        name: isExample ? item.example.name : objectName(item.snippet),
        status: 'uploaded',
        legacyCode,
        userId,
        createdAt: serverTimestamp(),
        fromExample: true,
      });
      // The target the start's run is signed against. The create rule takes no
      // `s4Deployment`; the owner's update does (firestore.rules), so it is the
      // second write, before the workspace opens and signs.
      try {
        await updateDoc(docRef, { s4Deployment: edition });
      } catch (error) {
        // Not handleFirestoreError: it throws, and the sentence below would never land.
        console.error('[StarterExamples] target system not saved', error);
        setFailed('The project was created, but its target system could not be saved. Open it from My workspace and choose the target in Analyze.');
        setBusy(null);
        return;
      }
      // The same door "New project" uses: Analyze in the Business view —
      // every project opens there (plan AB-2, ADR-109) — which signs the
      // engine's reading at once, so the map stands (ADR-072).
      // The release is not a field the browser may write; the first run
      // carries it (`lib/start-release-handoff.ts`), as Change target does.
      leaveStartRelease(docRef.id, edition === 'private' ? release : '');
      if (afterRun.current === 'design') leaveRedesignAfterAnalysis(docRef.id);
      afterRun.current = null;
      // The project's entry since AB-2 (ADR-109): Analyze, Business view, which signs the engine's reading at once.
      router.push(`/project/${docRef.id}/analyze?first=1`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'projects');
      setFailed('The project could not be created. Nothing was saved — try again.');
      setBusy(null);
    }
  };

  /** A free first run goes straight through; anything that uses a run is told so first. */
  const start = (item: ExampleItem, after: 'design' | null = null) => {
    if (busy) return;
    afterRun.current = after;
    if (free(item)) {
      void create(item);
      return;
    }
    if (atLimit) {
      setLimitHit(true);
      return;
    }
    setConfirming(confirming === item.key ? null : item.key);
  };

  const view = async (item: ExampleItem) => {
    if (item.kind === 'snippet') {
      setViewing({ title: item.snippet.name, code: item.snippet.code });
      return;
    }
    setViewing({ title: item.example.name, code: null });
    try {
      const code = await loadStarterExample(item.example.file);
      setViewing((current) => landViewedCode(current, item.example.name, code));
    } catch {
      setViewing((current) => landViewedCode(current, item.example.name, ''));
    }
  };

  /** `take`: the source is read here and handed to the page, which checks it, counts it and starts it. */
  const take = async (item: ExampleItem) => {
    if (busy || !onTake) return;
    setBusy(item.key);
    setFailed(null);
    try {
      onTake(item, item.kind === 'example' ? await loadStarterExample(item.example.file) : item.snippet.code);
    } catch {
      setFailed(wt('add.exampleFailed'));
    } finally {
      setBusy(null);
    }
  };

  const startHere = examples[0];
  useImperativeHandle(starterRef, () => ({ startRecommended: (after) => start(startHere, after ?? null) }));

  /** What a further run of this row costs, in the words of `lib/run-cost.ts`; `null` while it is free. */
  const repeatWarning = (item: ExampleItem): string | null =>
    selfFunded
      ? null
      : item.kind === 'example'
        ? describeStarterExampleCost(account, item.example.name).rerunWarning
        : `A short snippet is an ordinary analysis: starting it uses 1 of your ${limit} free analysis runs once the analysis completes.`;

  /** What stands under a row once it was clicked: the cost of a repeat, the personal-data panel. */
  const notes = (item: ExampleItem) => {
    const warning = repeatWarning(item);
    const asked = variant === 'take' ? taken === item.key : confirming === item.key;
    const hinted = scanned?.key === item.key ? scanned.hints : null;
    if (!(asked && warning) && !hinted) return null;
    return (
      <>
        {asked && warning ? (
          <Strip
            tone="warning"
            data-testid="starter-example-rerun-warning"
            actions={
              variant === 'take' ? undefined : (
                <>
                  <UiButton onClick={() => setConfirming(null)}>Cancel</UiButton>
                  <UiButton variant="secondary" onClick={() => void create(item)}>
                    {item.kind === 'example' ? 'Run again' : 'Start anyway'}
                  </UiButton>
                </>
              )
            }
          >
            {warning}
          </Strip>
        ) : null}
        {hinted ? (
          <PersonalDataHints
            id={`starter-example-personal-data-${item.key.replace(/[^A-Za-z0-9_-]/g, '-')}`}
            hints={hinted}
            acknowledged={personalDataAckFor !== '' && personalDataAckFor === personalDataHintKey(hinted)}
            onAcknowledge={(next) => setPersonalDataAckFor(next ? personalDataHintKey(hinted) : '')}
          />
        ) : null}
      </>
    );
  };

  const rowOf = (item: ExampleItem) => {
    const name = exampleObject(item);
    // A short snippet may define the same object as an example (Z_SALES_ORDER_CREATOR): its hook is its file, and its
    // buttons say that it is the snippet, so no two rows answer to one name.
    const hook = item.kind === 'example' ? name : item.snippet.name;
    const spoken = item.kind === 'example' ? name : `${name}, short snippet`;
    const described = item.kind === 'snippet' ? describeSnippet(item.snippet.code) : null;
    const cost = item.kind === 'example' ? describeStarterExampleCost(account, item.example.name) : null;
    const words =
      item.kind === 'example'
        ? exampleWords(item.example)
        : { title: described?.title ?? `${described?.kind} ${name}`, line: (described?.shows ?? []).join(', ') };
    const count = item.kind === 'example' ? item.example.lines : (described?.lines ?? 0);
    const chosen = variant === 'take' && taken === item.key;
    return {
      key: item.key,
      data: { 'data-example-kind': item.kind, 'data-example-card': hook },
      title: words.title,
      tags: (
        <span data-example-tags="">
          {item === startHere ? <Pill tone="info">{wt('home.recommended')}</Pill> : null}
          {/* Said on the row the one time it matters: this one would use a run. "Free the first time" stands over all. */}
          {cost && !cost.free ? (
            <span data-testid="starter-example-ran-before">
              <Pill>{cost.badge}</Pill>
            </span>
          ) : null}
        </span>
      ),
      text: words.line,
      code: (
        <>
          <span data-testid="starter-example-name">{name}</span>, <span data-example-lines={count}>{lines(count)}</span>
        </>
      ),
      actions: (
        <>
          <TextButton onClick={() => void view(item)} label={`View the code of ${spoken}`} data-example-view={hook}>
            View code
          </TextButton>
          {variant === 'take' ? (
            <UiButton
              variant={chosen ? 'secondary' : 'ghost'}
              busy={busy === item.key}
              disabled={!!busy && busy !== item.key}
              onClick={() => void take(item)}
              label={`${chosen ? wt('add.taken') : wt('add.take')}: ${spoken}${cost && !cost.free ? ` (${cost.badge})` : ''}`}
              data-example-take={hook}
              data-taken={chosen ? 'true' : undefined}
            >
              {chosen ? wt('add.taken') : wt('add.take')}
            </UiButton>
          ) : (
            <UiButton
              busy={busy === item.key}
              disabled={!!busy && busy !== item.key}
              onClick={() => start(item)}
              label={startLabel(account, name, spoken)}
              data-example-start={hook}
              data-home-start-example={variant === 'home' && item === startHere ? '' : undefined}
            >
              {variant === 'home' ? wt('home.startExample') : 'Start'}
            </UiButton>
          )}
        </>
      ),
      note: notes(item),
    };
  };

  const viewed = tiers && [tiers.startHere, ...tiers.next.map((n) => n.example), ...tiers.more].find((e) => e.name === viewing?.title);

  const problems = (
    <>
      {limitHit ? (
        <Strip
          tone="warning"
          title="Limit reached."
          announce
          actions={
            // The way on, not only "Close" (roadmap 3.0.21 (3)): straight to the own-key card.
            <>
              <UiButton href={OWN_KEY_HREF} data-own-key-link="">
                {OWN_KEY_ACTION}
              </UiButton>
              <UiButton onClick={() => setLimitHit(false)}>Close</UiButton>
            </>
          }
        >
          {quotaSpentSentence(limit)}
        </Strip>
      ) : null}
      {failed ? (
        <Strip tone="error" announce>
          {failed}
        </Strip>
      ) : null}
    </>
  );

  /** Said before the click (§2.8): what the start does with the model. */
  const modelLine = <span data-examples-model={startCallsModel ? 'calls' : 'none'}>{startModelLine(startCallsModel)}</span>;

  const target = (
    <TargetEditionChoice value={edition} onChange={setEdition} disabled={!!busy} release={release} onReleaseChange={setRelease} />
  );

  const dialogs = (
    <>
      <CcDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        title="What are these examples for?"
        lead="Try Clean-Core.io without uploading your own SAP source code first."
        actions={
          <UiButton variant="primary" onClick={() => setAboutOpen(false)}>
            Got it
          </UiButton>
        }
      >
        <div data-examples-about-body="" className="flex flex-col gap-3">
          <p className="m-0">
            Concerns about uploading your own sensitive ABAP directly are natural. These examples exist to remove
            that entry barrier: explore the platform with fictional code first.
          </p>
          <p className="m-0 font-semibold">What you can try with them:</p>
          <ul className="m-0 flex list-disc flex-col gap-2 pl-4">
            <li>
              <strong>Run the pipeline:</strong> start a project and follow the analysis stage by stage.
            </li>
            <li>
              <strong>Understand the target architecture:</strong> see how legacy ABAP is structured into a modern
              service, complete with CDS schemas and SAP BTP service bindings.
            </li>
            <li>
              <strong>Try sandbox testing:</strong> run the generated tests in a restricted runner with live logs.
            </li>
          </ul>
          <p className="m-0 border-t border-cc-line pt-3 cc-text-meta text-cc-ink-muted">
            On data privacy: uploads are processed by the server and stored in your private workspace; nothing is
            shared with other accounts.
          </p>
        </div>
      </CcDialog>

      <CcDialog
        open={!!viewing}
        onClose={() => setViewing(null)}
        title={viewing?.title ?? ''}
        lead={viewed ? `${viewed.summary} Shows: ${viewed.demonstrates}` : undefined}
        size="wide"
        actions={
          <UiButton variant="primary" onClick={() => setViewing(null)}>
            Close
          </UiButton>
        }
      >
        {viewing?.code === null ? (
          <p className="m-0 cc-text-cell text-cc-ink-muted" role="status">
            Loading the code…
          </p>
        ) : viewing?.code === '' ? (
          <p className="m-0 cc-text-cell text-cc-ink-muted">The code could not be loaded.</p>
        ) : (
          <pre data-example-code="" className="m-0 max-h-[60vh] overflow-auto rounded-cc-row border border-cc-line bg-cc-surface-muted p-3 font-cc-mono text-[12px] text-cc-ink">
            {viewing?.code}
          </pre>
        )}
      </CcDialog>
    </>
  );

  if (variant === 'home') {
    return (
      <div data-testid="starter-examples" data-starter-examples-variant="home">
        {problems}
        <Columns of={2}>
          {beside?.({ edition, release })}
          <Card pad data-home-way="example" id="examples">
            <CardTitle>
              <span data-home-cost="examples">{wt('home.exampleTitle')}</span>
            </CardTitle>
            <StartRows label={wt('home.exampleTitle')} items={examples.slice(0, 3).map(rowOf)} />
            <Hint>
              <WordLink href="/admin/new-project#example" data-home-more-examples="">
                {homeAllExamples(examples.length)}
              </WordLink>
            </Hint>
            <Hint>
              <span data-examples-cost="">{modelLine}</span>
            </Hint>
          </Card>
        </Columns>
        <FieldGap>
          <Card pad>{target}</Card>
        </FieldGap>
        {dialogs}
      </div>
    );
  }

  return (
    <div data-testid="starter-examples" data-starter-examples-variant={variant}>
      {problems}
      {variant === 'gallery' ? <Card pad>{target}</Card> : null}
      <StartRows label="Examples" items={examples.map(rowOf)} />
      <FoldList>
        <Fold title={addSnippets(snippets.length)} note={selfFunded ? undefined : wt('add.usesRun')} data-examples-more="">
          <StartRows label="Short snippets" items={snippets.map(rowOf)} />
        </Fold>
        <Fold title="How runs are counted" data-examples-cost="">
          <p>{starterExampleFootnote(account)}</p>
          {/* "Add a program" says who is asked in its own table. */}
          {variant === 'gallery' ? <p>{modelLine}</p> : null}
        </Fold>
      </FoldList>
      <Hint>
        <TextButton onClick={() => setAboutOpen(true)} data-examples-about="">
          What are these examples for?
        </TextButton>
      </Hint>
      {dialogs}
    </div>
  );
}

/** A start button's accessible name: the label replaces the button's text, so the ran-before mark goes into it. */
function startLabel(account: Account, name: string, spoken: string): string {
  const cost = describeStarterExampleCost(account, name);
  return cost.free ? `Start ${spoken}` : `Start ${spoken} (${cost.badge})`;
}
