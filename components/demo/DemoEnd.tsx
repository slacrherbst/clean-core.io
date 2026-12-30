'use client';

import React from 'react';
import { FileUp, UserPlus, Workflow } from 'lucide-react';
import StageFrame from '@/components/StageFrame';
import { Card, Closing, Columns, FootNotes, InlineLink, LineList, Opening, Section, UiButton } from '@/components/ui393';
import { DEMO_STEPS, withGuidePlace } from '@/lib/demo-guide';
import { DEMO_ANALYZE_ROUTE, DEMO_ROUTE } from '@/lib/demo-marks';
import { OWN_KEY_PROVIDERS_PHRASE } from '@/lib/model-providers';
import { signInLinkFor, signUpLinkFor } from '@/lib/return-path';

const STEPS = [
  { icon: <UserPlus size={20} aria-hidden={true} />, title: 'Create a free account', text: 'With Google or with e-mail and password. No payment, no card.' },
  { icon: <FileUp size={20} aria-hidden={true} />, title: 'Add one program', text: 'A file or pasted code. You are told what is read, stored and counted before it starts.' },
  { icon: <Workflow size={20} aria-hidden={true} />, title: 'Read its process', text: 'The map, the rules and the way on of your own program, each tied to its code.' },
];

const ACCOUNT = [
  'Every tool you have seen, and the three views: Business, IT and Management.',
  'This example, and every other, free the first time you run it.',
  'Five free analysis runs for your own code, once, not per month.',
  `Your own key, no quota: ${OWN_KEY_PROVIDERS_PHRASE}. The provider bills you directly.`,
  'Free for the SAP community. No paid tier.',
];
const CODE = [
  'Stored in the EU (Google Cloud, europe-west1).',
  'The analysis calls no model. A model step runs only for you, the owner: when you start it, or when you switched on automatic steps.',
  'Shared only by invitation: read access bound to one confirmed e-mail address, with expiry and revocation.',
  'Your own key is stored encrypted and used only on the server. An own Claude key comes with an additional agreement: a model step’s data then goes to Anthropic and is processed in the United States.',
];

/** The end of the guide: what an account adds, what happens to the code, and the way back. Its place is in the address. */
export default function DemoEnd() {
  const back = (href: string) => withGuidePlace(href, { step: DEMO_STEPS, running: false });
  return (
    <StageFrame stage="end" className="cc" data-demo-end="">
      <Opening
        eyebrow="That was the example"
        title="Analyze your own Z program with a free account"
        lead="The same reading, for a program from your own system, before you decide anything."
        actions={
          <>
            <UiButton variant="primary" href={signUpLinkFor('/admin/new-project/upload')} data-demo-end-signup="">
              Create a free account
            </UiButton>
            <UiButton variant="secondary" href={signInLinkFor('/dashboard?from=demo')} data-demo-end-signin="">
              Sign in
            </UiButton>
          </>
        }
        factsTitle="Three steps"
        facts={STEPS}
        linked
      />
      <Section title="What you get, and what happens to your code">
        <Columns of={2}>
          <Card pad>
            <h3>In your account</h3>
            <LineList items={ACCOUNT.map((text) => ({ key: text, text }))} />
          </Card>
          <Card pad>
            <h3>Your code</h3>
            <LineList items={CODE.map((text) => ({ key: text, text }))} />
          </Card>
        </Columns>
      </Section>
      <Closing
        title="Not yet?"
        text="The example stays open. No account, nothing saved, no AI call."
        actions={
          <>
            <UiButton variant="secondary" href={back(`${DEMO_ROUTE}/tco`)}>
              Look at the costs
            </UiButton>
            <UiButton variant="primary" href={back(DEMO_ANALYZE_ROUTE)} data-demo-end-back="">
              Back to the example
            </UiButton>
          </>
        }
      />
      <FootNotes
        items={[
          <InlineLink key="t" href="/terms">
            Terms of Service
          </InlineLink>,
          <InlineLink key="p" href="/datenschutz">
            Privacy Policy
          </InlineLink>,
          <InlineLink key="i" href="/impressum">
            Legal Notice
          </InlineLink>,
        ]}
      />
    </StageFrame>
  );
}
