export const BOND_TASK_POINTS = { walk:4, pet:6, grab:8, match:12 } as const;
export type BondActivity = keyof typeof BOND_TASK_POINTS;
export const DAILY_BOND_MAX = Object.values(BOND_TASK_POINTS).reduce((sum, points) => sum + points, 0);
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone:'Asia/Taipei', year:'numeric', month:'2-digit', day:'2-digit' });
const DAY_MS = 86_400_000;
const TAIPEI_OFFSET_MS = 28_800_000;
export function taipeiBondDate(at: Date = new Date()) {
  const p = Object.fromEntries(dayFormat.formatToParts(at).map(({type,value}) => [type,value]));
  return p.year + '-' + p.month + '-' + p.day;
}
export function untilTaipeiMidnight(at: number = Date.now()) {
  return DAY_MS - ((at + TAIPEI_OFFSET_MS) % DAY_MS);
}
