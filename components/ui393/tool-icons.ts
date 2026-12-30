import { Calculator, FileText, FlaskConical, Package, PenTool, Route, ScanSearch, Shuffle, type LucideIcon } from 'lucide-react';
import type { PhaseKey } from '@/lib/workflow-steps';

/** One icon per tool, the same in the tool bar and wherever a tool is named with a picture. */
export const TOOL_ICONS: Readonly<Record<PhaseKey, LucideIcon>> = {
  analyze: ScanSearch,
  tco: Calculator,
  design: PenTool,
  transformation: Shuffle,
  documentation: FileText,
  testing: FlaskConical,
  delivery: Package,
};
export const DECIDE_ICON = Route;
