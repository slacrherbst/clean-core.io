import React from 'react';
import {
  Ban,
  BellOff,
  CircleHelp,
  Clock,
  Coins,
  Database,
  Eye,
  EyeOff,
  FileText,
  FlaskConical,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Pencil,
  Repeat,
  Save,
  Send,
  ShieldOff,
  SkipForward,
  Undo2,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';
import { LimitPicture, StepPicture, type PictureNode } from '@/components/ui393';

const n = (icon: PictureNode['icon'], label: string, tone?: PictureNode['tone']): PictureNode => ({ icon, label, tone });
const steps = (nodes: PictureNode[], links?: ReadonlyArray<'solid' | 'dashed' | 'none'>) => <StepPicture nodes={nodes} links={links} />;

/** One picture per kind of talking point; a kind without its own gets the picture of its family. */
const PICTURES: Record<string, () => React.ReactNode> = {
  'approval-not-awaited': () => steps([n(<Send />, 'request'), n(<UserCheck />, 'answer', 'muted'), n(<Save />, 'done', 'strong')], ['dashed', 'none']),
  'test-run-leaves-traces': () => steps([n(<FlaskConical />, 'test run'), n(<Database />, 'real data', 'warn')]),
  'ends-untold': () => steps([n(<X />, 'stopped'), n(<BellOff />, 'nobody told', 'muted')], ['dashed']),
  'silent-end': () => steps([n(<X />, 'stopped'), n(<BellOff />, 'nobody told', 'muted')], ['dashed']),
  'past-the-standard': () => steps([n(<FileText />, 'program'), n(<ShieldOff />, 'no check', 'muted'), n(<Database />, 'SAP data', 'warn')]),
  'result-never-checked': () => steps([n(<Mail />, 'step'), n(<EyeOff />, 'result', 'muted')], ['dashed']),
  'problems-never-shown': () => steps([n(<CircleHelp />, 'problem', 'warn'), n(<EyeOff />, 'not shown', 'muted')], ['dashed']),
  'message-never-appears': () => steps([n(<FileText />, 'message'), n(<EyeOff />, 'not shown', 'muted')], ['dashed']),
  'fixed-recipient': () => steps([n(<Mail />, 'e-mail'), n(<UserRound />, 'one address')]),
  'named-person': () => steps([n(<FileText />, 'program'), n(<UserRound />, 'one person')]),
  'never-saved': () => steps([n(<Pencil />, 'entered'), n(<Save />, 'not kept', 'muted')], ['dashed']),
  'lock-kept': () => steps([n(<Lock />, 'locked'), n(<UserRound />, 'others wait', 'muted')], ['dashed']),
  'input-deleted-first': () => steps([n(<X />, 'deleted'), n(<Save />, 'then saved', 'muted')], ['dashed']),
  'saved-before-next-step': () => steps([n(<Save />, 'saved'), n(<X />, 'next fails', 'warn')], ['dashed']),
  'file-before-booking': () => steps([n(<FileText />, 'file'), n(<Save />, 'booking', 'muted')], ['dashed']),
  'mail-before-booking': () => steps([n(<Mail />, 'e-mail'), n(<Save />, 'booking', 'muted')], ['dashed']),
  'rollback-takes-earlier-work': () => steps([n(<Save />, 'done'), n(<Undo2 />, 'undone', 'warn')]),
  'limit-without-currency': () => steps([n(<Hash />, 'limit'), n(<Coins />, 'which one?', 'muted')], ['dashed']),
  'total-over-currencies': () => steps([n(<Coins />, 'EUR'), n(<Coins />, 'USD'), n(<Hash />, 'one total', 'warn')]),
  'second-person-by-last-change': () => steps([n(<UserRound />, 'creates'), n(<UserCheck />, 'last change', 'muted')], ['dashed']),
  'key-without-function': () => steps([n(<KeyRound />, 'key'), n(<X />, 'nothing', 'muted')], ['dashed']),
};

const FAMILIES: ReadonlyArray<[RegExp, () => React.ReactNode]> = [
  [/limit|step-caught|two-steps|only-one-direction/, () => <LimitPicture bars={[{ height: 22, label: 'below' }, { height: 36, label: 'at it' }, { height: 54, label: 'above', over: true }]} />],
  [/missing|zero|unit|currenc|check-skipped/, () => steps([n(<CircleHelp />, 'missing', 'muted'), n(<Hash />, 'zero'), n(<Save />, 'goes on')], ['dashed', 'solid'])],
  [/check|setting/, () => steps([n(<ShieldOff />, 'check', 'muted'), n(<SkipForward />, 'left out')], ['dashed'])],
  [/never-runs|switched-off|does-nothing/, () => steps([n(<FileText />, 'written'), n(<Ban />, 'never runs', 'muted')], ['dashed'])],
  [/previous|carried|value-of/, () => steps([n(<FileText />, 'one record'), n(<Repeat />, 'the next one', 'warn')])],
  [/count|total|rounding|whole/, () => steps([n(<Hash />, 'counted'), n(<Eye />, 'shown', 'muted')], ['dashed'])],
  [/typed|proposal|replaced/, () => steps([n(<Pencil />, 'entered'), n(<Repeat />, 'replaced', 'warn')])],
  [/today|then|date|before/, () => steps([n(<Clock />, 'today'), n(<Clock />, 'back then', 'muted')], ['dashed'])],
];

export function talkPicture(kind: string): React.ReactNode {
  const own = PICTURES[kind] ?? FAMILIES.find(([re]) => re.test(kind))?.[1];
  return own ? own() : steps([n(<FileText />, 'the code'), n(<CircleHelp />, 'your answer', 'muted')], ['dashed']);
}
