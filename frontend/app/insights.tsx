// One slide per insight the backend found (see insights() in backend/wrapped.py).
import type { Slide } from "./Slides";
import * as say from "./voice";
import { naira } from "./voice";

type Payment = { date: string; amount: number; note: string };

// The JSON under "insights": each has a kind, a score (0–1, how surprising), and its facts
export type Insight = { score: number } & (
  | { kind: "payday"; days: number; amount: number; months: number }
  | { kind: "night_owl" | "early_bird" | "peak_hour"; amount: number; times: number; hour: number }
  | { kind: "no_spend_streak"; days: number; from: string; to: string }
  | { kind: "airtime_streak"; days: number; from: string }
  | { kind: "favourite_day"; day: string; amount: number; share: number }
  | { kind: "holiday"; holiday: string; amount: number; ratio: number }
  | { kind: "circle"; people: number }
  | { kind: "small_often"; name: string; times: number; amount: number }
  | { kind: "back_and_forth"; name: string; sent: number; received: number }
  | { kind: "every_month"; name: string; months: number; of: number; amount: number; for: string }
  | { kind: "betting"; staked: number; won: number }
  | { kind: "small_change"; times: number; amount: number; stamp_duty: number; sms: number }
  | { kind: "firsts_lasts"; first: Payment; last: Payment }
  | { kind: "one_off"; date: string; amount: number; note: string }
);

const short = (iso: string) => new Date(`${iso}T00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const clock = (hour: number) => `${hour % 12 || 12}${hour < 12 ? "AM" : "PM"}`;

/** brands: category -> brand names paid in it, for the app icons on the betting and airtime slides.
 *  accounts: how many statements were uploaded, for "account" or "accounts". */
export function insightSlide(i: Insight, brands: Record<string, string[]>, accounts: number): Slide {
  switch (i.kind) {
    case "payday":
      return { colors: "bg-credit text-paper", tag: "CR", alert: "Payday", big: `${i.days} days`, sub: say.payday(i.days) };
    case "night_owl":
      return { colors: "bg-night text-paper", tag: "DR", alert: `${naira(i.amount)} · after midnight`, big: clock(i.hour), sub: say.nightOwl(i.times) };
    case "early_bird":
      return { colors: "bg-marker text-ink", tag: "DR", alert: `${naira(i.amount)} · before 8am`, big: clock(i.hour), sub: say.earlyBird(i.times) };
    case "peak_hour":
      return { colors: "bg-night text-paper", tag: "DR", alert: `${naira(i.amount)} · your busiest hour`, big: clock(i.hour), sub: say.peakHour(i.times) };
    case "no_spend_streak":
      return { colors: "bg-credit text-paper", alert: `${short(i.from)} – ${short(i.to)} · no spending`, big: `${i.days} days`, sub: say.noSpend(i.days, accounts) };
    case "airtime_streak":
      return { colors: "bg-paper text-ink", tag: "DR", alert: `From ${short(i.from)} · airtime and data`, big: `${i.days} days`, icons: brands["Airtime & data"], sub: say.airtimeStreak(i.days) };
    case "favourite_day":
      return { colors: "bg-debit text-paper", tag: "DR", alert: `${i.share}% of your spending`, big: `${i.day}s`, sub: say.favouriteDay(i.day, i.amount) };
    case "holiday":
      return { colors: "bg-debit text-paper", tag: "DR", alert: `${naira(i.amount)} · ${i.ratio}× a normal day`, big: i.holiday, sub: say.holiday(i.holiday, i.ratio), effect: "confetti" };
    case "circle":
      return { colors: "bg-night text-paper", tag: "DR", alert: "Your circle", big: `${i.people} people`, sub: say.circle() };
    case "small_often":
      return { colors: "bg-marker text-ink", tag: "DR", alert: `${i.times} small transfers · ${naira(i.amount)}`, big: i.name, firstName: i.name, sub: say.smallOften(i.times, i.amount) };
    case "back_and_forth":
      return { colors: "bg-paper text-ink", alert: `${naira(i.sent + i.received)} back and forth`, big: i.name, firstName: i.name, sub: say.backAndForth(i.sent, i.received) };
    case "every_month":
      return { colors: "bg-night text-paper", tag: "DR", alert: `${i.months} of ${i.of} months`, big: i.name, firstName: i.name, sub: say.everyMonth(i.months, i.of, i.amount, i.for) };
    case "betting":
      return {
        colors: "bg-[#e41827] text-paper", tag: "DR", alert: `${naira(i.staked)} staked · ${naira(i.won)} won`, big: naira(i.staked), amount: i.staked,
        guess: "How much do you think you staked on bets?", icons: brands["Betting"], sub: say.betting(i.staked, i.won),
      };
    case "small_change":
      return { colors: "bg-paper text-ink", tag: "DR", alert: `${naira(i.amount)} · under ₦500 each`, big: i.times.toLocaleString(), sub: say.smallChange(i.times, i.amount, i.stamp_duty + i.sms) };
    case "firsts_lasts":
      return {
        colors: "bg-marker text-ink", alert: "Your first and last payments", big: "First & last",
        sub: (
          <>
            <span className="block font-mono text-base">{short(i.first.date)} · {naira(i.first.amount)} · {i.first.note}</span>
            <span className="block font-mono text-base">{short(i.last.date)} · {naira(i.last.amount)} · {i.last.note}</span>
            <span className="mt-3 block">{say.firstsLasts()}</span>
          </>
        ),
      };
    case "one_off":
      return { colors: "bg-debit text-paper", tag: "DR", alert: `${short(i.date)} · ${i.note}`, big: naira(i.amount), amount: i.amount, sub: say.oneOff() };
  }
}
