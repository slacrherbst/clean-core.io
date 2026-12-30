import { jsonLdHtml } from '@/lib/json-ld';
import type { Metadata } from 'next';
import { withTwitterCard } from '@/lib/page-metadata';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRight, Check, Cloud, Layers, PenTool, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import PublicHeader from '@/components/PublicHeader';
import LandingModalsLazy from '@/components/landing/LandingModalsLazy';
import SectionHeader from '@/components/SectionHeader';
import { PublicFooter } from '@/components/SiteFooter';
import AuthLink from '@/components/landing/AuthLink';
import { publicButton } from '@/components/landing/public-button';
import HeroPictures from '@/components/landing/HeroPictures';
import ProductPicture from '@/components/landing/ProductPicture';
import RuleAnswer from '@/components/landing/RuleAnswer';
import CopyLinkButton from '@/components/landing/CopyLinkButton';
import CcProvenanceChip from '@/components/cc/ProvenanceChip';
import {
  Card,
  Columns,
  Definitions,
  Fold,
  FoldList,
  ForItFold,
  ForReaders,
  InlineLink,
  LevelMark,
  LineMark,
  LinkRow,
  LinkStrip,
  MarkRows,
  Pill,
  PublicClosing,
  Tile,
  Why,
} from '@/components/ui393';
import { DECIDE_ICON as DecideIcon, TOOL_ICONS } from '@/components/ui393/tool-icons';
import { APP_VERSION, APP_RELEASE_DATE_ISO } from '@/lib/version';
import { getFacts, formatObjectCount } from '@/lib/facts';
import { getReferenceAnalysis } from '@/lib/reference-analysis';
import { getAllCatalogObjectNames, objectToSlug } from '@/lib/abap/catalog-index';
import { CLEAN_CORE_LEVEL } from '@/lib/clean-core-level';
import { PUBLIC_CLOUD_FIT_BUCKETS, PUBLIC_CLOUD_FIT_BUCKET_LABELS } from '@/lib/abap/public-cloud-fit';
import { STARTER_EXAMPLES } from '@/lib/starter-examples';
import { TRUST_CLAIMS, SECURITY_MODEL_URL } from '@/lib/trust-claims';
import { DEMO_OBJECT_NAME, DEMO_SOURCE_FILE } from '@/lib/demo-marks';
import { landingHero } from '@/lib/landing-process';
import { demoLadder, DEMO_FIGURES, RULE_SENTENCES } from '@/lib/landing-35';
import { GUTTER_CLASS, SHELL_WIDTH_CLASS } from '@/lib/family-frame';
import { PHASES, type PhaseKey } from '@/lib/workflow-steps';
import { BTP, BTP_FIRST } from '@/lib/sap-naming';
import { LANDING_FAQ } from '@/lib/landing-faq';
import { OWN_KEY_PROVIDERS_PHRASE } from '@/lib/model-providers';
import type { ProvenanceValue } from '@/lib/provenance';
import { CARD_SHOTS, HERO_SHOTS } from '@/lib/landing-shots';
import '@/components/landing/landing-393.css';

/**
 * The public start page in the picture language of the tools (release 3.9.3, ADR-155): a build of the accepted mockup of
 * 30.12.2026, on the story of the landing page 3.5 (ADR-122): one shared story for Business, IT and Management, a plain
 * headline for everyone, one line per reader in every section, the depth in closed "For IT" folds. No reader gate, no
 * measurement: a signed-out visit contacts only its own origin.
 *
 * What holds the page together:
 *
 *   - **Every figure and every claim is read, not typed.** The rules from `pickHeroRules`, their number from the example
 *     run, levels from the catalog at render time, the demo's figures from `lib/demo-release.json`, the reference run
 *     from `lib/reference-analysis.ts`, the trust lines from `lib/trust-claims.ts`, the FAQ from `lib/landing-faq.ts`.
 *   - **The pictures are the product.** `scripts/capture-landing-shots.ts` takes them from the demo, which renders the
 *     same views as a project; `public/screens/manifest.json` records from which state, and
 *     `tests/landing-pictures.spec.ts` fails when a release ships older ones (ADR-155, owner 30.12.2026; it replaces
 *     the rule "no picture of the product" of ADR-122).
 *   - **One look.** Cards, folds, chips and buttons are the kit's (`components/ui393`); every section title comes from
 *     `SectionHeader` (`tests/landing-style-guard.spec.ts`); one content width, the shell's.
 *   - **The tools stand in the order of the tool bar**, here, in the cards and in the `HowTo` node.
 */
export const revalidate = 300;

/**
 * Title and description follow the searches that already reach this page
 * ("SAP Clean Core Accelerator", "ABAP code analysis"). The description stays
 * under ~160 characters so Google shows it whole; the social card carries the
 * approved short USP (owner decision 01.10.2026), which the whitepaper's
 * title repeats.
 */
// The approved title (owner, 25.11.2026) without the " | Clean-Core.io" suffix: with it the title is 70
// characters, over TITLE_MAX (60, tests/seo-snippet-length-guard.spec.ts); Google shows the site name
// above the title anyway, and og:site_name carries it.
const HOME_TITLE = 'SAP Clean Core Accelerator · ABAP Analysis & Re-design';
const HOME_SHARE_TITLE = 'Clean-Core.io — SAP Clean Core Accelerator for custom ABAP';
/**
 * The share text (og:description, and the start of the JSON-LD description).
 * Since 3.5.2 it says "a rebuild draft you review": the code is a draft and the
 * tests run against mocks or in your own system, so "a tested rebuild" claimed
 * more than the product does (landing evolution 25.11.2026, ADR-122 amendment).
 */
const HOME_SHARE_DESCRIPTION =
  'From custom ABAP nobody understands to a rebuild draft you review, on one chain of evidence you can check. The process as BPMN with line anchors, SAP clean core level A–D per object, signed runs. Free for the SAP community.';

export const metadata: Metadata = withTwitterCard({
  title: HOME_TITLE,
  description:
    'Free SAP clean core tool. It reads custom ABAP before any AI and draws its process as BPMN. Then it drafts the rebuild, with a signed audit pack.',
  alternates: {
    canonical: 'https://clean-core.io',
  },
  openGraph: {
    title: HOME_SHARE_TITLE,
    description: HOME_SHARE_DESCRIPTION,
    url: 'https://clean-core.io',
    type: 'website',
    siteName: 'Clean-Core.io',
  },
});

/** The public demo (ADR-154), the product's own pages on the example: no account, no third-party request, no model call. */
const SHOWCASE = '/demo';
/**
 * The first click (UX review 22.11.2026, L4 and Q10): the showcase, and the button says what it is —
 * a click-through that needs no account, not a video. Its length as the owner counted it (13.11.2026)
 * stays in the text around it.
 */
const SHOWCASE_CTA = 'Try the demo, no account';
/** The second path opens the unchanged sign-in dialog; the button says so. */
const DO_CTA = 'Analyze your own code, free account';
/** The repository the product publishes as its own. */
const REPO = 'https://github.com/sonnyfrenzel-rgb/clean-core.io';

/** When an object lands in a bucket — `DESIGN.md` §5.6, as `lib/abap/public-cloud-fit.ts` checks it. */
const BUCKET_RULE: Record<string, string> = {
  retire:
    'The rule it serves is confirmed “Drop”, or a usage import shows no executions over at least 13 months; then it is a candidate, an open check, not a verdict.',
  'no-catalogued-path':
    'Needed, below the target platform’s bar, and SAP’s Cloudification Repository names no released API and no successor for it.',
  rebuild:
    'Needed, below the bar, and a successor or an extension path is named, and every modification or own write to an SAP table.',
  keep: 'Needed and permitted on the target platform: SAP S/4HANA Cloud Public Edition (part of SAP Cloud ERP) level A only, SAP Cloud ERP Private (formerly SAP S/4HANA Cloud Private Edition) level A or B.',
};

const ARROW = <ArrowRight size={18} aria-hidden="true" />;

/**
 * "Analyze, then Re-design": the six steps after the analysis, in the order of the tool bar (Decide, Economics, Design,
 * Transformation, Documentation, Testing, Delivery; owner 30.12.2026). The tool names over each step are read from
 * `PHASES` (`phases`), so the page and the tool bar cannot name the tools differently; the decision has a tool of its
 * own that is no phase. `howTo` is the step's sentence in the `HowTo` JSON-LD node, `shot` the picture of the card.
 */
const REDESIGN_STEPS: Array<{
  id: string;
  phases: PhaseKey[];
  tool?: string;
  shot: keyof typeof CARD_SHOTS;
  title: string;
  text: string;
  howTo: string;
  chip?: 'simulation' | 'proposed';
  link?: { href: string; label: string };
}> = [
  {
    id: 'decide',
    phases: [],
    tool: 'Decide',
    shot: 'decide',
    title: 'Decide',
    text: 'Keep, rebuild, move to SAP standard or retire. The tool indicates an option with its reasons; a person decides, on record.',
    howTo: 'Keep, rebuild, move to SAP standard or retire. The tool indicates an option with its reasons, and a person decides.',
  },
  {
    id: 'redesign-price',
    phases: ['tco'],
    shot: 'economics',
    title: 'Price it',
    text: 'What keeping it costs, and what a change would cost, calculated on your own figures.',
    howTo: 'What keeping the program costs, and what a change would cost, on your own figures.',
    chip: 'simulation',
  },
  {
    id: 'redesign-design',
    phases: ['design'],
    shot: 'design',
    title: 'Design the target',
    text: 'The decided option, made concrete for this program: the target route and the open business questions, up to sign-off.',
    howTo: 'The decided option, made concrete for this program, up to sign-off.',
    chip: 'proposed',
  },
  {
    id: 'redesign-code',
    phases: ['transformation'],
    shot: 'transformation',
    title: 'Draft the code',
    text: 'A model drafts the RAP or CAP code for the target, every line marked. A draft for review, never a finished product.',
    howTo: 'A model drafts RAP or CAP code for review, every line marked.',
    chip: 'proposed',
  },
  {
    id: 'redesign-test',
    phases: ['documentation', 'testing'],
    shot: 'testing',
    title: 'Document and test it',
    text: 'A document a successor can read. Tests on the side-by-side route run here against mocks; in-app, you run them in your own system and record the result.',
    howTo:
      'On the side-by-side route the tests run here against mocks. On the in-app route you run them in your own system and record the result.',
  },
  {
    id: 'redesign-handover',
    phases: ['delivery'],
    shot: 'delivery',
    title: 'Hand it over',
    text: 'An abapGit package for ADT and a signed audit pack that anyone can verify, without an account.',
    howTo: 'An abapGit package and a signed audit pack that anyone can verify without an account.',
    link: { href: '/verify-pack', label: 'Verify an audit pack →' },
  },
];

/** The closing card, as the video ends: the claim and the five things it does that others do not. */
const END_CLAIM = 'Legacy ABAP, finally explained.';
const END_USPS = [
  'The process as BPMN, every step back to its line',
  'Hidden business rules, found in the code',
  'Clean core gaps, each with its level and line',
  'Engine first, AI second, and “Not determined” instead of a guess',
  'A signed audit pack anyone can verify',
];

const phaseLabel = (key: PhaseKey) => PHASES.find((p) => p.key === key)!.label;

/** Where a statement comes from, in the words of the provenance list. */
const PROVENANCE_ROWS: Array<{ value: ProvenanceValue; text: string }> = [
  { value: 'reconstructed', text: 'Read from the code by the engine, with its line.' },
  { value: 'imported', text: 'SAP’s data, or your ATC and usage files.' },
  { value: 'proposed', text: 'Written by a model; marked until someone confirms it.' },
  { value: 'not-determined', text: 'The code cannot show it; said, not guessed.' },
  { value: 'simulation', text: 'Your assumptions, never passed off as fact.' },
];

export default function Home() {
  const facts = getFacts();
  const catalogObjects = formatObjectCount(facts);
  const reference = getReferenceAnalysis();
  const withPage = new Set(getAllCatalogObjectNames());
  const lines = (n: number) => n.toLocaleString('en-US');
  const hero = landingHero(DEMO_SOURCE_FILE, DEMO_OBJECT_NAME);
  const ladder = demoLadder();
  const inApp = DEMO_FIGURES.recommendedRoute.startsWith('In-App');
  const sideBySide = DEMO_FIGURES.recommendedRoute.startsWith('Side');
  const demoExample = STARTER_EXAMPLES.find((e) => e.name === DEMO_OBJECT_NAME);
  const trust = (id: string) => TRUST_CLAIMS.find((c) => c.id === id)!;
  const architectureUrl = SECURITY_MODEL_URL.replace(/SECURITY\.md$/, 'docs/ARCHITECTURE.md');
  const catalogHref = (name: string) => (withPage.has(name) ? `/catalog/${objectToSlug(name)}` : '/sap-clean-core-object-classification');

  /**
   * Where Clean-Core.io stands next to SAP's own tools. Defined once and
   * rendered once — a table that stacks on a phone through CSS, not a second
   * copy (`tests/landing-consistency-guard.spec.ts`).
   */
  const toolchainRows: Array<{ tool: string; purpose: string; relation: string }> = [
    {
      tool: 'ABAP Test Cockpit (ATC)',
      purpose: 'The authoritative check for clean core violations; keep using it.',
      relation: `Reads the same SAP Cloudification Repository (${catalogObjects}, classified) and shows its reading as level A–D. Import ATC results to compare them with the engine.`,
    },
    {
      tool: 'ABAP Development Tools (ADT)',
      purpose: 'Where ABAP is developed, compiled and unit-tested; ABAP Unit and the CDS Test Double Framework are on board.',
      relation: 'Generated drafts arrive as an abapGit package that you import, compile and test there.',
    },
    {
      tool: 'Joule for Developers and the Custom Code Migration Agent',
      purpose: 'SAP’s AI for ABAP developers, inside your system: it explains code and fixes what ATC finds, under SAP’s licence.',
      relation: 'They tell developers what to fix. Clean-Core.io shows the business what the code does and carries the same evidence through a design, a code draft and tests to a decision; what stays goes to them. ATC stays the authority.',
    },
    {
      tool: 'SAP Signavio',
      purpose: 'Process modelling, under its own licence.',
      relation: 'The process leaves as a BPMN 2.0 XML file. Import into SAP Signavio has not been verified yet; there is no connection to a Signavio workspace.',
    },
    {
      tool: 'SAP Cloud ALM',
      purpose: 'Project and application lifecycle, under SAP’s licence.',
      relation: 'No adapter. The handover package is a set of files you take along.',
    },
  ];

  /**
   * Structured data. Every sentence is one the page also says; the FAQ is the
   * visible list (`lib/landing-faq.ts`); version and date from `lib/version.ts`.
   * No rating, no review, no figure typed in; a VideoObject only once the
   * video is published.
   */
  const schemaJson = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': 'https://clean-core.io/#organization',
        name: 'Clean-Core.io',
        // Answer engines mixed the name up with a cleaning-business CRM and a
        // listed company that use "CleanCore". The spelling with the domain, the
        // topics and the disambiguating sentence say which Clean-Core this is;
        // nothing here names the others.
        alternateName: ['clean-core.io', 'Clean-Core.io SAP clean core accelerator'],
        disambiguatingDescription:
          'A free community web app for SAP custom ABAP and SAP clean core. Not the cleaning-business software or the listed company that use the name CleanCore.',
        url: 'https://clean-core.io',
        logo: 'https://clean-core.io/logo.png',
        description: 'An independent community project for the SAP community, not affiliated with or endorsed by SAP SE.',
        knowsAbout: [
          'SAP clean core',
          'SAP Cloudification Repository',
          'ABAP custom code analysis',
          { '@type': 'Thing', name: 'ABAP', sameAs: 'https://en.wikipedia.org/wiki/ABAP' },
          { '@type': 'Thing', name: 'SAP S/4HANA', sameAs: 'https://en.wikipedia.org/wiki/SAP_S/4HANA' },
          { '@type': 'Thing', name: 'Business Process Model and Notation', sameAs: 'https://en.wikipedia.org/wiki/Business_Process_Model_and_Notation' },
          'ABAP RESTful Application Programming Model (RAP)',
          'SAP Cloud Application Programming Model (CAP)',
        ],
        sameAs: [REPO, 'https://www.linkedin.com/company/clean-core-io'],
        founder: {
          '@type': 'Person',
          name: 'Felix Frenzel',
          jobTitle: 'Founder & Community Builder',
          url: 'https://www.linkedin.com/in/felix-frenzel-3327741b8/',
          sameAs: ['https://www.linkedin.com/in/felix-frenzel-3327741b8/', 'https://github.com/sonnyfrenzel-rgb'],
        },
      },
      {
        '@type': 'WebSite',
        '@id': 'https://clean-core.io/#website',
        name: 'Clean-Core.io',
        url: 'https://clean-core.io',
        inLanguage: 'en',
        publisher: { '@id': 'https://clean-core.io/#organization' },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': 'https://clean-core.io/#software',
        name: 'Clean-Core.io',
        url: 'https://clean-core.io',
        applicationCategory: 'BusinessApplication',
        applicationSubCategory: 'SAP custom code analysis and clean core modernization',
        operatingSystem: 'Web browser',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
        publisher: { '@id': 'https://clean-core.io/#organization' },
        description: `${HOME_SHARE_DESCRIPTION} Not affiliated with or endorsed by SAP SE.`,
        featureList: [
          'Deterministic ABAP static code analysis that reads the program before any language model does',
          'Business process reconstructed from ABAP as BPMN 2.0, with a line anchor on every element or the reason it has none',
          'BPMN editor with revisions; BPMN 2.0 XML export and import (no SAP Signavio connection; import into SAP Signavio not verified)',
          'Business rules hard-coded in the program, each with its line, to keep, change, drop or clarify',
          'SAP clean core level A–D for each SAP object the code uses, or Unknown where SAP’s published data holds no answer, derived by Clean-Core.io’s versioned rule from the states SAP publishes in its Cloudification Repository — an orientation; ABAP Test Cockpit stays the authority',
          'Clean Core Score, 5–100, higher is better, in four bands — published by Clean-Core.io, not an SAP metric',
          'Business, IT and Management views of the same project; an indication for the decision, never the decision',
          'Target design, transformed RAP or CAP code draft and test scenarios — for CAP run against mocks in an isolated runner, for RAP an ABAP Unit class that runs only in your own system',
          'Re-design walks a program from the evidence of its signed run to a handover. It records the decision and prices the ways on your own figures; for a rebuild, when you choose to write the design, a model then drafts the target design, RAP or CAP code, documentation and test scenarios.',
          'Every completed analysis sealed as a signed run (HMAC); audit pack for handover signed over the run with HMAC and Ed25519',
          'Read access by invitation, bound to one confirmed e-mail address, until it is withdrawn; an invitation link nobody accepts expires',
          `Own model key: ${OWN_KEY_PROVIDERS_PHRASE}`,
          'A guided demo without an account',
          'Stored in the EU; no analytics, advertising or tracking cookies',
        ],
        softwareVersion: APP_VERSION,
        datePublished: '2025-01-15',
        // Moves with every release instead of going stale at a typed date.
        dateModified: APP_RELEASE_DATE_ISO,
      },
      {
        '@type': 'FAQPage',
        '@id': 'https://clean-core.io/#faq',
        mainEntity: LANDING_FAQ.map((f) => ({
          '@type': 'Question',
          name: f.q,
          ...(f.lang ? { inLanguage: f.lang } : {}),
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
      {
        // The six steps the "Analyze, then Re-design" section shows, and nothing it does not.
        '@type': 'HowTo',
        '@id': 'https://clean-core.io/#redesign',
        name: 'From custom ABAP to a rebuild draft with Clean-Core.io',
        isAccessibleForFree: true,
        step: REDESIGN_STEPS.map((s, i) => ({
          '@type': 'HowToStep',
          position: i + 1,
          name: s.title,
          text: s.howTo,
          url: `https://clean-core.io/#${s.id}`,
        })),
      },
      {
        // The start page is the root of the trail, so its trail is itself.
        '@type': 'BreadcrumbList',
        itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Clean-Core.io', item: 'https://clean-core.io' }],
      },
    ],
  };

  const AnalyzeIcon = TOOL_ICONS.analyze;

  return (
    <div className="lp min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(schemaJson) }} />

      <PublicHeader signInHref="?auth=signin" />

      <main id="main" className={`lp-main ${GUTTER_CLASS} ${SHELL_WIDTH_CLASS}`}>
        {/* 0 · hero */}
        <section className="lp-top" id="hero" aria-labelledby="hero-title">
          <div className="lp-hero">
            <div className="lp-say">
              <p className="lp-kicker">
                <Users size={16} aria-hidden="true" />
                Free for the SAP community
              </p>
              <h1 id="hero-title">
                <span className="lp-h1k">SAP Clean Core Accelerator</span> <span className="lp-h1m">Know what your custom ABAP does.</span>
              </h1>
              {/* The hero says at most 25 words (UX review 22.11.2026, Q10): kicker, headline and this line. */}
              <p className="lp-lead">Its process, rules and clean core gaps, line by line.</p>
              <div className="lp-cta">
                <Link href={SHOWCASE} className={publicButton('primary')} data-cta-see="">
                  <span className="whitespace-normal">{SHOWCASE_CTA}</span> {ARROW}
                </Link>
                <AuthLink to="/dashboard" variant="secondary" testId="hero-start">
                  <span className="whitespace-normal">{DO_CTA}</span>
                </AuthLink>
              </div>
            </div>
            <HeroPictures shots={HERO_SHOTS} note={`Example · ${DEMO_OBJECT_NAME}, a fictitious program shipped with the product`} />
          </div>

          {/* The chain under the hero (landing evolution 25.11.2026): three jump links, never a gate. Everything is free,
              so no step is marked free on its own. */}
          <nav className="lp-chain" aria-labelledby="readers-k">
            <p id="readers-k">One chain of evidence, from code to handover. Free at every step.</p>
            <LinkStrip
              items={[
                {
                  href: '#process',
                  icon: <AnalyzeIcon aria-hidden={true} />,
                  title: `1 · ${PHASES[0].label}`,
                  text: 'What does it do, which rules and which clean core gaps?',
                  data: { 'data-landing-phase': PHASES[0].key },
                },
                { href: '#decide', icon: <DecideIcon aria-hidden={true} />, title: '2 · Decide', text: 'Keep, rebuild, move to SAP standard or retire?' },
                {
                  href: '#redesign',
                  icon: <PenTool aria-hidden={true} />,
                  title: '3 · Re-design',
                  text: 'Price it, design it, draft code, documentation and tests',
                },
              ]}
            />
          </nav>
        </section>

        {/* 1 · process and the rules in it (one section since 23.11.2026, UX review L3) */}
        <section className="lp-sec" id="process" aria-labelledby="process-title">
          <SectionHeader eyebrow="From code to process" title="What does it do, and which rules are hidden in it?" titleId="process-title">
            The process the code runs, as a map in plain words, and every limit, plant or tolerance written into it. Each
            with its line.
          </SectionHeader>
          <div className="lp-stack">
            <ForReaders
              business="The steps in your words, and each rule to keep, change, drop or clarify."
              it="Every element and every hard-coded literal carries its line, read before any model."
              management="What the program is for, and which decisions are the business’s to make."
            />
            <Card>
              <div className="lp-rules" role="list" aria-label="Three rules of the example, read from the code">
                {hero.rules.shown.map((r, i) => {
                  const sentence = RULE_SENTENCES[r.label];
                  return (
                    <div key={r.id} role="listitem" data-landing-rule={r.label}>
                      <div>
                        <h3>{sentence?.text ?? r.plain}</h3>
                        <p>
                          <LineMark line={r.line} />
                          <code>{r.label}</code>
                          <CcProvenanceChip value="reconstructed" />
                          {sentence && <span>{sentence.effect}</span>}
                        </p>
                      </div>
                      <RuleAnswer initial={i === 0 ? 'Keep' : i === 1 ? 'Clarify' : undefined} />
                    </div>
                  );
                })}
              </div>
              <p className="lp-cardnote">
                Three of the {hero.rules.total} rules the engine reads from the fictitious demo program. The answers here
                are only a picture; in the product they are recorded as the signed-in account: a self-declaration, not a
                mandate.
              </p>
            </Card>
            <ForItFold title="How the map is built, and what leaves as a file">
              <ul>
                <li>
                  A deterministic ABAP engine parses the program first, with no model. The same file gives the same map.
                  Start and end events, tasks, decision points and sub-processes each carry a line anchor, or the reason
                  they have none.
                </li>
                <li>
                  Business names come from a model only with the engine&apos;s facts per element, swap in visibly and
                  carry the <CcProvenanceChip value="proposed" /> mark. Without facts, the engine&apos;s own label stays.
                </li>
                <li>
                  Object-oriented programs: classes, methods and a status field with its transitions read as the process;
                  technical methods fold into their caller.
                </li>
                <li>
                  Full screen with the step list, search and an <b>Edit</b> switch; every save is a new revision, the
                  reconstruction stays revision 1.
                </li>
                <li>
                  Export and import as standard BPMN 2.0 XML. Import into SAP Signavio is not verified; there is no
                  connection to a Signavio workspace.
                </li>
              </ul>
            </ForItFold>
            <LinkRow>
              <InlineLink href={SHOWCASE}>The map and the rules in the demo →</InlineLink>
              <InlineLink href="/features/process-blueprints">Process blueprints</InlineLink>
              <InlineLink href="/abap-custom-code-analysis">ABAP code analysis</InlineLink>
              <InlineLink href="/features/extensibility-routing">Extensibility routing</InlineLink>
              <InlineLink href="/features/cloudification-catalog">Cloudification catalog</InlineLink>
            </LinkRow>
          </div>
        </section>

        {/* 2 · clean core */}
        <section className="lp-sec" id="clean-core" aria-labelledby="cc-title">
          <SectionHeader eyebrow="SAP clean core" title="How far is it from a clean core, and where can it go?" titleId="cc-title">
            Clean core keeps SAP standard untouched. Clean-Core.io shows, object by object, how far a program is from it,
            and the route that fits.
          </SectionHeader>
          <div className="lp-stack">
            <ForReaders
              business="Why an upgrade can hurt, in one sentence per part."
              it="Level A–D per SAP object from SAP’s published data; the route with its reason."
              management="How much of it can stay, and what has to be rebuilt."
            />
            <Columns of={2}>
              <Card pad data-landing-ladder="">
                <h3>Four levels, the SAP objects of the example</h3>
                <p className="lp-sub">A is what SAP releases for extensions; D is what SAP advises against.</p>
                <MarkRows
                  rows={ladder.map((step) => ({
                    key: step.level,
                    mark: (
                      <LevelMark value={step.level} />
                    ),
                    title: `Level ${step.level} · ${CLEAN_CORE_LEVEL[step.level].label}`,
                    children:
                      step.objects.length === 0 ? (
                        <p>
                          {step.level === 'A'
                            ? 'Upgrade-stable. What a rebuild aims for. No object of the example is on A yet.'
                            : 'No object of the example on this level.'}
                        </p>
                      ) : (
                        step.objects.map((o) => (
                          <p key={o.code} className="lp-obj">
                            {o.label && <span>{o.label}</span>}
                            {withPage.has(o.code) ? (
                              <InlineLink href={catalogHref(o.code)}>
                                <code>{o.code}</code>
                              </InlineLink>
                            ) : (
                              <code>{o.code}</code>
                            )}
                            <LineMark line={o.line} />
                            {o.source === 'catalog' ? <CcProvenanceChip value="imported" note="SAP release data" /> : <CcProvenanceChip value="reconstructed" />}
                          </p>
                        ))
                      ),
                  }))}
                />
              </Card>
              <Card pad>
                <h3>Where it can go</h3>
                <p className="lp-sub">The route follows the evidence. You choose; ATC stays the authority.</p>
                <MarkRows
                  rows={[
                    {
                      key: 'key-user',
                      mark: <Tile><SlidersHorizontal size={20} aria-hidden={true} /></Tile>,
                      title: 'Key user tools',
                      children: <p>Small changes SAP&apos;s key user tools cover: custom fields, custom logic, custom CDS views. Each candidate with its limit.</p>,
                    },
                    {
                      key: 'in-app',
                      mark: <Tile><Layers size={20} aria-hidden={true} /></Tile>,
                      title: <>In-app with ABAP Cloud {inApp ? <Pill tone="info">indicated for the example</Pill> : null}</>,
                      children: <p>On the stack, with released APIs; a RAP draft as an abapGit package.</p>,
                      strong: inApp,
                    },
                    {
                      key: 'side-by-side',
                      mark: <Tile><Cloud size={20} aria-hidden={true} /></Tile>,
                      title: <>Side-by-side on {BTP} {sideBySide ? <Pill tone="info">indicated for the example</Pill> : null}</>,
                      children: <p>Beside the core, on {BTP_FIRST}; a CAP draft.</p>,
                      strong: sideBySide,
                    },
                  ]}
                />
              </Card>
            </Columns>
            <ForItFold title="Where the levels come from, and the free SAP object catalog">
              <ul>
                <li>
                  Levels are Clean-Core.io&apos;s versioned reading of the states SAP publishes in its Cloudification
                  Repository and object classification: an orientation, never part of a signed audit pack. Confirm with
                  ABAP Test Cockpit; import ATC results to compare them with the engine.
                </li>
                <li>
                  The free SAP object catalog shows each object&apos;s release state, level and successor, without an
                  account: {catalogObjects} classified, synced {facts.catalogSyncDate}.{' '}
                  <InlineLink href="/catalog">Open the SAP object catalog →</InlineLink>
                </li>
                <li>
                  Target platforms: SAP S/4HANA Cloud Public Edition (part of SAP Cloud ERP) keeps level A only; SAP Cloud
                  ERP Private keeps level A or B. Change the target and the page says what moved.
                </li>
              </ul>
            </ForItFold>
            <LinkRow>
              <InlineLink href="/clean-core-explained">Clean core, explained without the jargon →</InlineLink>
              <InlineLink href="/method/levels">How levels are assigned</InlineLink>
              <InlineLink href="/sap-clean-core-object-classification">Object classification A–D</InlineLink>
              <InlineLink href="/clean-core-score">Clean Core Score</InlineLink>
              <InlineLink href="/knowledge">Knowledge base</InlineLink>
            </LinkRow>
          </div>
        </section>

        {/* 3 · Analyze, then Re-design: the six steps after the analysis. The decision is step 1, so the `#decide`
            anchor stays on its card. */}
        <section className="lp-sec" id="redesign" aria-labelledby="redesign-title">
          <SectionHeader eyebrow="Analyze, then Re-design" title="How do you get from analysis to a rebuild draft?" titleId="redesign-title">
            Re-design walks the rest on the same evidence: decide, price it, design the target, let a model draft the
            code, documentation and tests, then hand over a signed pack. All of it is free, like the analysis.
          </SectionHeader>
          <div className="lp-stack">
            <ForReaders
              business="The open questions before the decision, then a document your successor can read."
              it="A RAP or CAP draft as an abapGit package, with test scenarios, every line marked."
              management="Costs on your own figures, an indication with its reasons, and your decision on record."
            />
            <ol id="after" className="lp-six" aria-label="The six steps of Re-design">
              {REDESIGN_STEPS.map((s, i) => (
                <li key={s.id} id={s.id}>
                  <ProductPicture shot={CARD_SHOTS[s.shot]} />
                  <p className="lp-tool">
                    <span className="lp-no" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span>
                      {s.tool ??
                        s.phases.map((k, j) => (
                          <span key={k}>
                            {j > 0 && ' · '}
                            <span data-landing-phase={k} data-landing-phase-title="">
                              {phaseLabel(k)}
                            </span>
                          </span>
                        ))}
                    </span>
                    {s.chip && (
                      <span className="lp-end">
                        <CcProvenanceChip value={s.chip} />
                      </span>
                    )}
                  </p>
                  <h3>{s.title}</h3>
                  <p className="lp-text">{s.text}</p>
                  {s.link ? (
                    <p className="lp-more">
                      <InlineLink href={s.link.href}>{s.link.label}</InlineLink>
                    </p>
                  ) : null}
                </li>
              ))}
            </ol>
            <Why
              icon={<ShieldCheck size={26} aria-hidden={true} />}
              title="Your system stays as it is."
              reasons={[{ text: 'Clean-Core.io deploys nothing to it.' }, { text: 'A person reviews every draft, and ABAP Test Cockpit stays the authority.' }]}
            />
            <ForItFold title="Four buckets, one rule per object">
              <Definitions lined wide items={PUBLIC_CLOUD_FIT_BUCKETS.map((b) => ({ title: PUBLIC_CLOUD_FIT_BUCKET_LABELS[b], text: BUCKET_RULE[b] }))} />
              <p>The first rule that applies wins. Why 13 months: period-end and year-end programs run once a year.</p>
            </ForItFold>
            <LinkRow>
              <InlineLink href={`${SHOWCASE}/transformation`}>See every tool in the demo →</InlineLink>
              <InlineLink href="/how-it-works">How it works, and its limits</InlineLink>
              <InlineLink href="/features/rap-cap-engine">RAP and CAP drafts</InlineLink>
              <InlineLink href="/features/modernization-assessment">Modernization assessment</InlineLink>
              <InlineLink href="/features/audit-evidence">Audit evidence</InlineLink>
              <InlineLink href="/whitepaper">Whitepaper</InlineLink>
            </LinkRow>
          </div>
        </section>

        {/* 4 · evidence, and what happens to your code (one section since 23.11.2026, UX review L3) */}
        <section className="lp-sec" id="evidence" aria-labelledby="evidence-title">
          <SectionHeader eyebrow="Evidence and your code" title="Can you check what it says, and is your code safe?" titleId="evidence-title">
            Every statement says where it comes from; every analysis is a signed run. Your code is stored in the EU, open
            only to you and whom you invite.
          </SectionHeader>
          <div className="lp-stack">
            <ForReaders
              business="What is read from the code, what AI wrote, and who will see the program."
              it="Signed runs, an offline verifier, and what leaves your system."
              management="A decision you can defend in an audit, and where the data lives."
            />
            <Columns of={2}>
              <Card pad>
                <h3>Where a statement comes from</h3>
                <Definitions lined items={PROVENANCE_ROWS.map((r) => ({ title: <CcProvenanceChip value={r.value} />, text: r.text }))} />
              </Card>
              <Card pad data-landing-reference="">
                <h3 className="lp-h3chip">
                  The reference run <CcProvenanceChip value="reconstructed" />
                </h3>
                <Definitions lined
                  items={[
                    { title: 'Program', text: <><code>{reference.fileName}</code> · {lines(reference.linesOfCode)} lines of code</> },
                    { title: 'Findings', text: `${reference.totalFindings} findings` },
                    { title: 'Engine', text: 'deterministic · the same file gives the same result, computed when the page is built' },
                    {
                      title: 'In the product',
                      text: 'every completed analysis is a signed run (HMAC); its audit pack is signed with HMAC and Ed25519 and verifies offline',
                    },
                  ]}
                />
                <p className="lp-small">
                  A signature proves where a run came from and that it is unchanged, not that it is right. A demo run is
                  never signed.
                </p>
              </Card>
            </Columns>
            {/* One line of trust: each title with the document that says so, read from lib/trust-claims.ts. The full
                sentences stand in the FAQ and on /trust. */}
            <Card>
              <ul className="lp-trust" data-landing-trust="">
                {[
                  { title: 'Stored in the EU', claim: trust('residency') },
                  { title: 'Only you, and whom you invite', claim: trust('access') },
                  { title: 'Never sold; training under your key’s terms', claim: trust('training') },
                ].map((item) => {
                  const source = item.claim.sources[0];
                  return (
                    <li key={item.title}>
                      <Check size={18} aria-hidden="true" />
                      <span>
                        <b>{item.title}</b>
                        <InlineLink href={source.href}>{source.label}</InlineLink>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Card>
            {/* One "For IT" fold since 3.5.2: the reference run, the facts and SAP's own tools. */}
            <ForItFold title="The reference run, the facts, and SAP's own tools">
              <h4>The reference run in detail: the SAP objects it touched</h4>
              <div data-landing-rollcall-card="">
                <ul className="lp-buckets">
                  {[reference.resolved, reference.decision, reference.handedBack].map((b) => (
                    <li key={b.label}>
                      <strong>{b.count}</strong>
                      <b>{b.label}</b>
                      <p>{b.meaning}</p>
                      {b.uncalled > 0 && <p>{b.uncalled} of them in routines the program never calls.</p>}
                    </li>
                  ))}
                </ul>
                <p>
                  With the successor from SAP&apos;s own release data. Where the engine uses a curated field-level mapping
                  instead, the finding says so.
                </p>
                <ul className="lp-roll" data-landing-rollcall="">
                  {reference.rollCall
                    .filter((o) => o.fromSapData && o.successor)
                    .slice(0, 8)
                    .map((o) => (
                      <li key={o.name}>
                        {withPage.has(o.name) ? <InlineLink href={`/catalog/${objectToSlug(o.name)}`}>{o.name}</InlineLink> : <span>{o.name}</span>}
                        <ArrowRight size={15} aria-hidden="true" />
                        <code>{o.successor}</code>
                      </li>
                    ))}
                </ul>
                {reference.businessDecisions[0] && (
                  <p data-landing-quote="">
                    One finding lands on the business: {reference.businessDecisions[0].title} (L
                    {reference.businessDecisions[0].lineStart}). The engine&apos;s recommendation, quoted unedited: &ldquo;
                    {reference.businessDecisions[0].recommendation}&rdquo;
                  </p>
                )}
              </div>
              <h4>The facts, precisely</h4>
              <p>Everything here is in the code, the Privacy Policy or SECURITY.md; follow the links.</p>
              <Definitions lined
                wide
                items={[
                  {
                    title: 'Engine first',
                    text: 'A deterministic ABAP engine reads the program before any model: findings at their line, the route, the score. The engine itself calls no model.',
                  },
                  {
                    title: 'What a model writes',
                    text: (
                      <>
                        Business names, text, designs and code drafts, marked <CcProvenanceChip value="proposed" />, and in
                        every exported artefact as a header comment and a metadata field.
                      </>
                    ),
                  },
                  {
                    title: 'Line anchors',
                    text: 'Every element of the map, every finding and every sentence of the text points to program, include and line, or says why it cannot.',
                  },
                  {
                    title: 'Levels A–D',
                    text: 'From SAP’s Cloudification Repository and object classification, by a versioned rule. ATC stays the authority; import ATC results to compare.',
                  },
                  { title: 'Routes', text: `Key user candidates, in-app with ABAP Cloud (RAP), side-by-side on ${BTP} (CAP), each with its reasons and limits.` },
                  {
                    title: 'Signed runs',
                    text: 'Every completed analysis is an immutable run, signed by the server with HMAC. The audit pack exported from it is signed with HMAC and Ed25519 and verifies offline.',
                  },
                  {
                    title: 'abapGit',
                    text: 'Upload an abapGit package (your dictionary texts stay with the project); drafts leave as an abapGit package for ADT.',
                  },
                  { title: 'Model calls', text: 'Only through our server; keys never reach the browser. Platform model: Google Gemini.' },
                  {
                    title: 'Own key (BYOK)',
                    text: `Your own key, stored encrypted: ${OWN_KEY_PROVIDERS_PHRASE}. The provider bills you under your own agreement.`,
                  },
                  {
                    title: 'What is kept',
                    text: 'Your code and the generated artefacts, in the EU, until you delete them; backup copies age out within 30 days. Access logs as the Privacy Policy §9 says.',
                  },
                  {
                    title: 'Open by design',
                    text: (
                      <>
                        The source code is public, including the security rules (firestore.rules) and the security model in
                        SECURITY.md: <InlineLink href={REPO}>github.com/sonnyfrenzel-rgb/clean-core.io</InlineLink>.
                      </>
                    ),
                  },
                  { title: 'Not an SAP product', text: 'Independent, not affiliated with or endorsed by SAP SE.' },
                ]}
              />
              <h4>Next to SAP&apos;s own tools</h4>
              <div className="lp-tools" role="table" aria-label="SAP tools and how Clean-Core.io relates to them" data-landing-tools="">
                <div role="row" data-head="">
                  <span role="columnheader">SAP tool</span>
                  <span role="columnheader">How Clean-Core.io relates</span>
                </div>
                {toolchainRows.map((row) => (
                  <div key={row.tool} role="row">
                    <span role="rowheader">
                      <b>{row.tool}</b>
                      {row.purpose}
                    </span>
                    <span role="cell">{row.relation}</span>
                  </div>
                ))}
              </div>
            </ForItFold>
            <LinkRow>
              <InlineLink href="/verify-pack">Verify an audit pack →</InlineLink>
              <InlineLink href="/reference-analysis">Open the reference run</InlineLink>
              <InlineLink href={SECURITY_MODEL_URL}>SECURITY.md on GitHub</InlineLink>
              <InlineLink href={architectureUrl}>Architecture</InlineLink>
              <InlineLink href="/trust">Trust and privacy</InlineLink>
            </LinkRow>
          </div>
        </section>

        {/* 5 · start */}
        <section className="lp-sec" id="start" aria-labelledby="start-title">
          <SectionHeader eyebrow="Start · free" title="What does it cost, and how do we start?" titleId="start-title">
            Nothing. The demo needs no account, your own code a free one.
          </SectionHeader>
          <div className="lp-stack">
            <ForReaders
              business="Bring the Z program nobody can explain any more."
              it="A file, pasted code or an abapGit package; your own key after five runs."
              management="No contract, no payment and no sales call."
            />
            <Columns of={2}>
              <Card pad>
                <h3>Three steps</h3>
                <MarkRows
                  ordered
                  rows={[
                    {
                      key: 'demo',
                      mark: <span className="lp-no">1</span>,
                      title: SHOWCASE_CTA,
                      children: (
                        <p>
                          One fictitious program, {DEMO_OBJECT_NAME}
                          {demoExample ? ` (${lines(demoExample.lines)} lines)` : ''}, read end to end. No account, nothing
                          saved, no AI call.
                        </p>
                      ),
                    },
                    {
                      key: 'account',
                      mark: <span className="lp-no">2</span>,
                      title: 'Create a free account',
                      children: <p>With Google, or with e-mail and password. No payment, no card.</p>,
                    },
                    {
                      key: 'own',
                      mark: <span className="lp-no">3</span>,
                      title: 'Bring your own Z program',
                      children: (
                        <>
                          <p>Upload a file or an abapGit package, or paste the code. The process map appears first.</p>
                          <div className="lp-act" data-landing-it-path="">
                            <AuthLink to="/admin/new-project/upload" variant="secondary" size="sm" testId="it-own-code">
                              See it with your own code
                            </AuthLink>
                          </div>
                        </>
                      ),
                    },
                  ]}
                />
              </Card>
              <Card pad data-testid="card-price">
                <div className="lp-price">
                  <h3>Free Community Edition</h3>
                  <ul className="lp-checks">
                    <li>
                      <Check size={18} aria-hidden="true" />
                      <span>
                        <b>Five free analysis runs</b> per account, once, not per month.
                      </span>
                    </li>
                    <li>
                      <Check size={18} aria-hidden="true" />
                      <span>
                        Each of the <b>{STARTER_EXAMPLES.length} examples</b> free the first time.
                      </span>
                    </li>
                    <li>
                      <Check size={18} aria-hidden="true" />
                      <span>Every tool and every view included.</span>
                    </li>
                    <li>
                      <Check size={18} aria-hidden="true" />
                      <span>
                        <b>No quota with your own key</b>: {OWN_KEY_PROVIDERS_PHRASE}. The provider bills it under your own
                        agreement; we take no payment.
                      </span>
                    </li>
                  </ul>
                  <div className="lp-cta lp-full">
                    <AuthLink to="/dashboard" variant="primary" testId="start-own-code">
                      <span className="whitespace-normal">{DO_CTA}</span>
                    </AuthLink>
                    <Link href={SHOWCASE} className={publicButton('secondary')} data-cta-see="">
                      {SHOWCASE_CTA}
                    </Link>
                  </div>
                </div>
              </Card>
            </Columns>
            {/* A copy button: nothing goes to our server. The demo link is shared as a link, never as a handoff to a
                colleague or a manager (owner go 26.11.2026, Q6). */}
            <Card>
              <div className="lp-share" data-landing-share="">
                <p>
                  <b>Share the demo link.</b> It needs no account.
                </p>
                <CopyLinkButton url={`https://clean-core.io${SHOWCASE}`}>Copy the demo link</CopyLinkButton>
              </div>
            </Card>
          </div>
        </section>

        {/* 6 · FAQ — the same list as the JSON-LD FAQPage above. */}
        <section className="lp-sec" id="faq" aria-labelledby="faq-title">
          <SectionHeader eyebrow="FAQ" title="Questions people ask before they start" titleId="faq-title" />
          <div data-landing-faq="">
            <FoldList>
              {LANDING_FAQ.map((f) => (
                <Fold key={f.q} title={<h3 data-faq-question="">{f.q}</h3>}>
                  <div className="lp-answer" lang={f.lang}>
                    <p data-faq-answer="">{f.a}</p>
                    {f.more && (
                      <p>
                        <InlineLink href={f.more.href}>{f.more.label}</InlineLink>
                      </p>
                    )}
                  </div>
                </Fold>
              ))}
            </FoldList>
          </div>
        </section>

        {/* The closing card, as the video ends (landing evolution 25.11.2026): the claim and the five USPs. */}
        <section className="lp-sec" aria-label="Where to start">
          <PublicClosing
            title={END_CLAIM}
            label="What Clean-Core.io does"
            points={END_USPS}
            actions={
              <>
                <AuthLink to="/dashboard" variant="secondary" testId="footer-start">
                  Start free
                </AuthLink>
                <Link href={SHOWCASE} className={publicButton('primary')} data-cta-see="">
                  {SHOWCASE_CTA} {ARROW}
                </Link>
              </>
            }
          />
        </section>
      </main>

      {/* Every page with search reach, the legal pages, the version. */}
      <PublicFooter />

      <Suspense fallback={null}>
        <LandingModalsLazy />
      </Suspense>
    </div>
  );
}
