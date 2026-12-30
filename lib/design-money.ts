/** What Economics holds for the rebuild and for keeping, as Design quotes it. Design computes no amount of its own. Pure. */
import { economicsGuardRail } from './economics-guard-rail';
import type { EconomicsRecord } from './economics-record';
import type { CostAssumptions } from './cost-assumptions';
import { yearsWords } from './economics-answer';
import { formatDays, formatMoneyRangeOutward } from './format';
import type { ManagementMoney } from './design-view';

export function managementMoney(assumptions: CostAssumptions | null | undefined): ManagementMoney {
  if (!assumptions) return { rebuild: null, rebuildDays: null, keep: null, years: null };
  const record = { assumptions } as unknown as EconomicsRecord;
  const rebuild = economicsGuardRail({ targetArchitecture: 'rap', _economics: record });
  const keep = economicsGuardRail({ targetArchitecture: 'keep', _economics: record });
  const range = (r: typeof rebuild) => (r.range ? (formatMoneyRangeOutward(r.range, r.currency)?.replace('–', ' to ') ?? null) : null);
  const { days } = rebuild;
  return {
    rebuild: range(rebuild),
    rebuildDays: days ? (days.low === days.high ? `${formatDays(days.low)} days` : `${formatDays(days.low)} to ${formatDays(days.high)} days`) : null,
    keep: range(keep),
    years: rebuild.years ? yearsWords(rebuild.years) : keep.years ? yearsWords(keep.years) : null,
  };
}
