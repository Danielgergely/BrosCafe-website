// Live sales dashboard: now against earlier days, weeks and months, each cut at the same point ("slice"), plus the
// whole period ("full"). Works from the stored days only; no calls to the till.
import type { Doc } from '../db';
import { addDays, NORMAL, weekdayOf } from './daytypes';
import { pyRound, takenBy } from './forecasts';

/** [minute of the day it was paid, amount] */
export type ReceiptTime = [number, number];
export interface SalesDay { date: string; hours: Record<string, number>; total: number; receipts: number; kind: string; name: string | null; name_hu: string | null; times?: ReceiptTime[] }
interface Cut { hour: number; minute: number }
interface Sum { gross: number; receipts: number; days: number }

const DAYS_BACK = 7;
const WEEKS = 8;
const MONTHS = 6;

/** A day up to the cut, from its receipts; while a day's receipt times are not fetched yet, estimated from the hours. */
function part(day: SalesDay, cut?: Cut): { gross: number; receipts: number } {
  if (!cut || !day.total) return { gross: day.total, receipts: day.receipts };
  if (day.times?.length) {
    const paid = day.times.filter(([minute]) => minute <= cut.hour * 60 + cut.minute);
    return { gross: paid.reduce((a, [, amount]) => a + amount, 0), receipts: paid.length };
  }
  const gross = takenBy(day.hours, cut.hour, cut.minute);
  return { gross, receipts: (day.receipts * gross) / day.total };
}

function sum(days: SalesDay[], cutOf: (d: SalesDay, i: number) => Cut | undefined = () => undefined): Sum {
  const parts = days.map((d, i) => part(d, cutOf(d, i)));
  return { gross: pyRound(parts.reduce((a, p) => a + p.gross, 0)), receipts: pyRound(parts.reduce((a, p) => a + p.receipts, 0)), days: days.length };
}

const flags = (days: SalesDay[]) => days.filter((d) => d.kind !== NORMAL).map(({ date, kind, name, name_hu }) => ({ date, kind, name, name_hu }));

/**
 * `days`: open days up to and including today, oldest first. Without sales today (Sunday, before opening) the last
 * open day stands in, as a whole.
 */
export function compare(days: SalesDay[], today: string, now: Cut): Doc | null {
  const open = days.filter((d) => d.total > 0);
  const anchor = open[open.length - 1];
  if (!anchor) return null;
  const live = anchor.date === today;
  const cut = live ? now : undefined;
  const weekday = weekdayOf(anchor.date);

  const day = open.filter((d) => weekdayOf(d.date) === weekday).slice(-(DAYS_BACK + 1)).map((d) => ({
    start: d.date, end: d.date, current: d === anchor, partial_history: false, flags: flags([d]),
    // today's own figures are what came in so far
    slice: sum([d], () => (d === anchor ? undefined : cut)), full: sum([d]),
  }));

  const monday = addDays(anchor.date, -weekday);
  const week: Doc[] = [];
  for (let back = WEEKS - 1; back >= 0; back--) {
    const start = addDays(monday, -7 * back);
    const all = open.filter((d) => d.date >= start && d.date < addDays(start, 7));
    if (!all.length) continue;
    const same = all.filter((d) => weekdayOf(d.date) <= weekday);
    week.push({
      start, end: addDays(start, 5), current: back === 0, partial_history: addDays(open[0].date, -weekdayOf(open[0].date)) === start && weekdayOf(open[0].date) > 0,
      flags: flags(same), slice: sum(same, (d) => (d !== anchor && weekdayOf(d.date) === weekday ? cut : undefined)), full: sum(all),
    });
  }

  // Months: the same number of open days, the last of them cut. Calendar dates would shift with Sundays and holidays.
  const openDays = open.filter((d) => d.date.slice(0, 7) === anchor.date.slice(0, 7)).length;
  const month = [...new Set(open.map((d) => d.date.slice(0, 7)))].slice(-MONTHS).map((m) => {
    const all = open.filter((d) => d.date.slice(0, 7) === m);
    const same = all.slice(0, openDays);
    return {
      start: `${m}-01`, end: all[all.length - 1].date, current: m === anchor.date.slice(0, 7), partial_history: m === open[0].date.slice(0, 7) && Number(open[0].date.slice(8)) > 3,
      flags: flags(same), slice: sum(same, (d, i) => (d !== anchor && i === openDays - 1 ? cut : undefined)), full: sum(all),
    };
  });

  const baskets = open.filter((d) => d.receipts > 0).slice(-15).map((d) => pyRound(d.total / d.receipts));
  return { anchor: anchor.date, live, open_days: openDays, day, week, month, baskets };
}
