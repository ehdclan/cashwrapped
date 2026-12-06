"use client";

import { AnimatePresence, motion, type Variants } from "motion/react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

import { Balloons, confettiBurst, Food, Lottie, Notes, Rider } from "./effects";
import { type Insight, insightSlide } from "./insights";
import { buzz, PARTY, Switch, Tick, TICK } from "./haptics";
import SharePicker from "./share";
import * as say from "./voice";
import { compact, naira, plural } from "./voice";

type Person = { name: string; amount: number; times: number } | null;

// The JSON our API sends back under "wrapped"
export type WrappedData = {
  name: string;
  from: string;
  to: string;
  total_spent: number;
  total_received: number;
  transactions: number;
  spending_by_category: Record<string, number>;
  top_person_sent: Person;
  top_person_received: Person;
  biggest_day: { date: string; amount: number };
  biggest_month: { month: string; amount: number };
  bank_charges: number;
  interest_earned: number;
  favourite_note: { word: string; times: number } | null;
  merchants: Record<string, { amount: number; times: number }>;
  brands: Record<string, string[]>; // category -> brands paid in it, e.g. {"Airtime & data": ["MTN", "Airtel"]}
  banks: string[];                  // e.g. ["alat", "opay"]
  personality: string;
  insights: Insight[];              // personal facts, most surprising first (see insights.tsx)
};

// One entry of the "people" list our API sends back (only the fields the slides use)
export type PersonStats = { name: string; sent: number };

export type Slide = {
  colors: string;          // Tailwind background + text colour
  tag?: "DR" | "CR";       // debit or credit, like a bank alert
  alert: string;           // the small alert line at the top
  big: string;             // the one huge thing on the slide
  firstName?: string;      // when `big` is someone's full name: their first name, for share images
  amount?: number;         // when set, the big number counts up from ₦0 to this
  guess?: string;          // when set, ask this first and reveal the slide after they pick
  options?: string[];      // names to pick from; without it, the choices are amounts near `amount`
  sub?: React.ReactNode;
  effect?: "confetti" | "balloons" | "money-out" | "money-in" | "food" | "rider" | "shuttlers";
  receipt?: [string, string][]; // only on the final slide
  logo?: string;           // a brand's logo, shown above the alert line
  tallLogo?: boolean;      // a portrait logo (Chicken Republic): shown taller so it stays readable
  icons?: string[];        // or a row of app icons (names from ICONS)
};

const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00`).toLocaleDateString("en-GB", options);

// Brand logos (used with permission, taken from each brand's own website) and slide colours they're readable on.
// Chowdeck's and Konga's names are white, so they need a dark slide.
const BRANDS: Record<string, { logo: string; colors: string; tall?: boolean; effect?: Slide["effect"] }> = {
  Chowdeck: { logo: "/brands/chowdeck.svg", colors: "bg-[#0c513f] text-paper" }, // Chowdeck's own green
  "Bokku Mart": { logo: "/brands/bokku.png", colors: "bg-night text-paper" },
  Konga: { logo: "/brands/konga.png", colors: "bg-night text-paper" },
  Glovo: { logo: "/brands/glovo.svg", colors: "bg-paper text-ink" },
  Jumia: { logo: "/brands/jumia.png", colors: "bg-paper text-ink" },
  "Spar Market": { logo: "/brands/spar.png", colors: "bg-paper text-ink" },
  "Domino's": { logo: "/brands/dominos.png", colors: "bg-night text-paper" },
  KFC: { logo: "/brands/kfc.svg", colors: "bg-paper text-ink" },
  // The black card and safety animation from shuttlers.co. Shown on the Transport slide when you paid Shuttlers.
  Shuttlers: { logo: "/brands/shuttlers.svg", colors: "bg-black text-paper", effect: "shuttlers" },
  "Chicken Republic": { logo: "/brands/chicken-republic.png", colors: "bg-[#ff0000] text-paper", tall: true }, // the logo's own red
};

// App icons (from each brand's own website) for category slides and the loading screen's alerts.
// Keys are the names the backend sends: CATEGORY_BRANDS in backend/wrapped.py, and bank names.
export const ICONS: Record<string, string> = {
  MTN: "/icons/mtn.png",
  Airtel: "/icons/airtel.svg",
  Glo: "/icons/glo.png",
  DStv: "/icons/dstv.png",
  GOtv: "/icons/gotv.png",
  Netflix: "/icons/netflix.png",
  Spotify: "/icons/spotify.png",
  Bolt: "/icons/bolt.png",
  inDrive: "/icons/indrive.png",
  SportyBet: "/icons/sportybet.png",
  Bet9ja: "/icons/bet9ja.png",
  BetKing: "/icons/betking.png",
  "Ikeja Electric": "/icons/ikeja-electric.png",
  "Eko Electricity": "/icons/eko-electricity.png",
  opay: "/icons/opay.svg",
  palmpay: "/icons/palmpay.png",
  alat: "/icons/alat.svg",
  access: "/icons/access.png",
  kuda: "/icons/kuda.png",
};

// Categories that always get the same colour
const CATEGORY_COLORS: Record<string, string> = { "Airtime & data": "bg-paper text-ink" };

// Spotlight slides take turns with these colours
const TURNS = ["bg-night text-paper", "bg-debit text-paper", "bg-paper text-ink", "bg-credit text-paper", "bg-marker text-ink"];

type Scored = [Slide, number]; // a slide and how surprising it is (0–1)

// Besides the intro, money out, money in and the finale, slides compete in two lanes, so neither crowds out the other:
const MAX_BRANDS = 4;      // brands (Chowdeck, Temu...); the rest share one "everywhere else" slide
const MAX_CATEGORIES = 2;  // spending categories (Transport, Online shopping...)
const MAX_SLIDES = 10; // everything else: insights, top people, biggest day...

/** The n highest scores, with a little randomness so close calls go differently each time */
function best(items: Scored[], n: number) {
  return new Set(items.map((item) => [item, item[1] + Math.random() * 0.1] as const).sort((a, b) => b[1] - a[1]).slice(0, n).map(([item]) => item));
}

export function buildSlides(w: WrappedData, people: PersonStats[], accounts: number): Slide[] {
  const period = `${day(w.from, { day: "numeric", month: "short" })} – ${day(w.to, { day: "numeric", month: "short", year: "numeric" })}`;
  const categories = Object.entries(w.spending_by_category).slice(0, 6);
  const biggest = categories[0]?.[1] ?? 1;
  const food = w.spending_by_category["Food"];
  const month = w.biggest_month.month.split(" ")[0];
  const topCategory = categories.find(([name]) => name !== "Transfers")?.[0];
  const share = (amount: number) => amount / Math.max(w.total_spent, 1);
  // Some banks write just "Top up Airtime", without the network: then airtime slides show all three
  const brands: WrappedData["brands"] = { ...w.brands, "Airtime & data": w.brands["Airtime & data"] ?? ["MTN", "Airtel", "Glo"] };

  // Chowdeck, Bokku Mart, then electricity, airtime... whichever show up. Busier ones score higher.
  const spotlight = (name: string, amount: number, line: string, i: number): Slide => {
    // A merchant's own brand, or for a category (Transport), the first brand you paid that has a look of its own
    const brand = BRANDS[name] ?? brands[name]?.map((b) => BRANDS[b]).find(Boolean);
    return {
      colors: brand?.colors ?? CATEGORY_COLORS[name] ?? TURNS[i % TURNS.length],
      logo: brand?.logo,
      tallLogo: brand?.tall,
      icons: brands[name],
      tag: "DR",
      alert: `${naira(amount, true)} · ${name}`,
      big: naira(amount),
      amount,
      sub: line,
      effect: brand?.effect ?? (name === "Online shopping" ? "rider" : undefined),
    };
  };
  // Slides with a brand's own look (logo, colours, animation) are the showiest, so they go first in their lane
  const boost = (slide: Slide) => (slide.logo ? 0.4 : 0);
  const merchants = Object.entries(w.merchants).map(([name, { amount, times }], i): Scored => {
    const slide = spotlight(name, amount, say.MERCHANT_LINES[name]?.(times) ?? `went to ${name}.`, i);
    return [slide, 0.5 + Math.min(times / 40, 0.4) + boost(slide)];
  });
  const spotlights = Object.entries(say.SPOTLIGHTS)
    .filter(([name]) => w.spending_by_category[name] > 0)
    .map(([name, line], i): Scored => {
      const amount = w.spending_by_category[name];
      const slide = spotlight(name, amount, line(amount), merchants.length + i);
      return [slide, 0.35 + Math.min(share(amount) * 2, 0.5) + boost(slide)];
    });

  // Places lane: the top few get their own slide; every other brand goes on one list
  const places = [...merchants, ...spotlights];
  const shownPlaces = new Set([...best(merchants, MAX_BRANDS), ...best(spotlights, MAX_CATEGORIES)]);
  const elsewhere = Object.entries(w.merchants)
    .filter((_, i) => !shownPlaces.has(merchants[i]))
    .sort(([, a], [, b]) => b.amount - a.amount); // biggest spends first
  const elsewhereSlide: Scored | false = elsewhere.length > 0 && [{
    colors: "bg-paper text-ink",
    tag: "DR",
    alert: "Everywhere else you paid",
    big: `+${elsewhere.length} more`,
    sub: (
      <ul className="mt-2 space-y-2 font-mono text-sm">
        {elsewhere.map(([name, { amount, times }]) => (
          <li key={name} className="flex justify-between gap-4 border-b border-dashed border-ink/25 pb-1">
            <span>{name} · {plural(times, "time")}</span>
            <span>{naira(amount)}</span>
          </li>
        ))}
      </ul>
    ),
  }, 0];

  // The backend's insights of these kinds, as slides
  const found = (...kinds: Insight["kind"][]): Scored[] =>
    w.insights.filter((i) => kinds.includes(i.kind)).map((i) => [insightSlide(i, brands, accounts), i.score]);

  // Guess who: the real answer and the next people you sent the most to, in alphabetical order
  const top = w.top_person_sent?.name;
  const suspects = [top, ...people.filter((p) => p.sent > 0 && p.name !== top).sort((a, b) => b.sent - a.sent).map((p) => p.name)]
    .filter((name): name is string => !!name)
    .slice(0, 4)
    .sort();

  // Everyone gets these
  const start: Slide[] = [
    {
      colors: "bg-night text-paper",
      alert: `CashWrapped · ${period}`,
      big: `${w.name},`,
      sub: say.intro(),
      effect: "balloons",
    },
    {
      colors: "bg-debit text-paper",
      tag: "DR",
      alert: `${naira(w.total_spent, true)} · ${w.transactions.toLocaleString()} transactions`,
      big: naira(w.total_spent),
      amount: w.total_spent,
      guess: w.total_spent > 0 ? `How much do you think left your ${say.accountWord(accounts)} this year?` : undefined,
      sub: say.spent(w.total_spent, accounts),
      effect: "money-out",
    },
    {
      colors: "bg-credit text-paper",
      tag: "CR",
      alert: naira(w.total_received, true),
      big: naira(w.total_received),
      amount: w.total_received,
      sub: say.received(w.total_received - w.total_spent),
      effect: "money-in",
    },
  ];

  // These compete for a place, in story order
  const pool: (Scored | false)[] = [
    ...found("payday"),
    [{
      colors: "bg-paper text-ink",
      tag: "DR",
      alert: "By category",
      big: "Where it went",
      sub: (
        <ul className="mt-2 space-y-3">
          {categories.map(([name, amount], i) => (
            <li key={name}>
              <div className="flex justify-between font-mono text-sm">
                <span>{name}</span>
                <span>{naira(amount)}</span>
              </div>
              <div className="mt-1 h-2 bg-ink/10">
                <motion.div
                  className="h-full bg-debit"
                  initial={{ width: 0 }}
                  animate={{ width: `${(amount / biggest) * 100}%` }}
                  transition={{ delay: 0.5 + i * 0.1, type: "spring", stiffness: 120, damping: 20 }}
                />
              </div>
            </li>
          ))}
        </ul>
      ),
    }, 0.6],
    !!food && [{
      colors: "bg-marker text-ink",
      tag: "DR",
      alert: `${naira(food, true)} · food`,
      big: naira(food),
      amount: food,
      guess: "How much do you think you spent on food?",
      sub: say.food(food),
      effect: "food",
    }, 0.4 + Math.min(share(food) * 3, 0.5)],
    ...places.filter((place) => shownPlaces.has(place)),
    elsewhereSlide,
    ...found("betting", "holiday", "favourite_day", "night_owl", "early_bird", "peak_hour", "no_spend_streak", "airtime_streak", "small_change"),
    !!w.top_person_sent && [{
      colors: "bg-night text-paper",
      tag: "DR",
      alert: `${naira(w.top_person_sent.amount, true)} · ${w.top_person_sent.times} transfers`,
      big: w.top_person_sent.name,
      firstName: w.top_person_sent.name.split(" ")[0],
      guess: suspects.length > 1 ? "Who do you think got the most money from you?" : undefined,
      options: suspects,
      sub: say.topSent(w.top_person_sent.amount, w.top_person_sent.times),
    }, 0.9],
    !!w.top_person_received && [{
      colors: "bg-credit text-paper",
      tag: "CR",
      alert: `${naira(w.top_person_received.amount, true)} · ${w.top_person_received.times} transfers`,
      big: w.top_person_received.name,
      firstName: w.top_person_received.name.split(" ")[0],
      sub: say.topReceived(w.top_person_received.amount, w.top_person_received.times),
      effect: "confetti",
    }, 0.6],
    ...found("every_month", "back_and_forth", "small_often", "circle"),
    [{
      colors: "bg-marker text-ink",
      tag: "DR",
      alert: `${naira(w.biggest_day.amount, true)} · biggest day`,
      big: day(w.biggest_day.date, { weekday: "short", day: "numeric", month: "short" }),
      sub: say.biggestDay(w.biggest_day.amount),
      effect: "money-out",
    }, 0.45],
    [{
      colors: "bg-debit text-paper",
      tag: "DR",
      alert: `${naira(w.biggest_month.amount, true)} · ${w.biggest_month.month}`,
      big: month,
      sub: say.biggestMonth(month, w.biggest_month.amount),
    }, 0.4],
    ...found("one_off", "firsts_lasts"),
    [{
      colors: "bg-paper text-ink",
      tag: "DR",
      alert: `${naira(w.bank_charges, true)} · bank charges`,
      big: naira(w.bank_charges),
      amount: w.bank_charges,
      icons: w.banks,
      guess: w.bank_charges > 0 ? `How much do you think your ${accounts === 1 ? "bank" : "banks"} charged you?` : undefined,
      sub: say.charges(w.bank_charges, w.interest_earned, accounts),
      effect: w.interest_earned > w.bank_charges ? "confetti" : undefined,
    }, 0.55],
    !!w.favourite_note && [{
      colors: "bg-marker text-ink",
      alert: "Your transfer notes",
      big: `“${w.favourite_note.word}”`,
      sub: say.note(w.favourite_note.word, w.favourite_note.times),
    }, 0.3 + Math.min(w.favourite_note.times / 30, 0.6)],
  ];

  const finale: Slide = {
    colors: "bg-night text-paper",
    alert: "Your money personality",
    big: w.personality,
    sub: say.tagline(w.personality),
    receipt: [
      ["Money out", naira(w.total_spent)],
      ["Money in", naira(w.total_received)],
      ["Transactions", w.transactions.toLocaleString()],
      ...(topCategory ? [["Top category", topCategory] as [string, string]] : []),
      ["Biggest day", day(w.biggest_day.date, { day: "numeric", month: "short" })],
      ...(w.top_person_sent ? [["Top person", w.top_person_sent.name.split(" ")[0]] as [string, string]] : []),
      ...(w.favourite_note ? [["Fave note", `“${w.favourite_note.word}”`] as [string, string]] : []),
      ["Bank charges", naira(w.bank_charges)],
    ],
  };

  // The places lane is already chosen; the rest keep their most surprising MAX_SLIDES. Then all go back in story order.
  const candidates = pool.filter((p): p is Scored => !!p);
  const placesLane = new Set<Scored>([...shownPlaces, ...(elsewhereSlide ? [elsewhereSlide] : [])]);
  const keep = best(candidates.filter((c) => !placesLane.has(c)), MAX_SLIDES);
  return [...start, ...candidates.filter((c) => placesLane.has(c) || keep.has(c)).map(([slide]) => slide), finale];
}

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Counts up from ₦0, fast then settling, like a balance updating. */
function CountUp({ to }: { to: number }) {
  const [value, setValue] = useState(() => (reducedMotion() ? to : 0));

  useEffect(() => {
    if (reducedMotion()) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const progress = Math.min((now - start) / 1400, 1);
      setValue(to * (1 - (1 - progress) ** 3));
      if (progress < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [to]);

  return (
    <>
      <span aria-hidden>{naira(value)}</span>
      <span className="sr-only">{naira(to)}</span>
    </>
  );
}

// Each slide's lines arrive one after another: the alert drops in, the big text rises, the rest follows
const lines: Variants = { show: { transition: { staggerChildren: 0.15, delayChildren: 0.2 } } };
const dropIn: Variants = {
  hidden: { y: -40, opacity: 0 },
  show: { y: 0, opacity: 1, transition: { type: "spring", stiffness: 500, damping: 22 } },
};
const riseIn: Variants = {
  hidden: { y: 50, opacity: 0, scale: 0.95 },
  show: { y: 0, opacity: 1, scale: 1, transition: { type: "spring", stiffness: 260, damping: 20 } },
};

// App icons pop in one by one, with a little twist
const popIn: Variants = {
  hidden: { scale: 0, rotate: -25 },
  show: { scale: 1, rotate: 0, transition: { type: "spring", stiffness: 400, damping: 14 } },
};

export function bigSize(text: string) {
  // Shrink the big text until its longest word fits on one line, so numbers and names never split.
  // cqw = % of the slide's width (works on phones and in the desktop frame alike).
  const longest = Math.max(...text.split(" ").map((word) => word.length));
  return `min(11rem, ${Math.min(18, 170 / longest)}cqw)`;
}

type Pick = number | string; // an amount, or a person's name

function Question({ slide, onPick }: { slide: Slide; onPick: (choice: Pick) => void }) {
  return (
    <motion.div variants={lines} initial="hidden" animate="show" className="flex flex-1 flex-col justify-center">
      <motion.p variants={dropIn} className="font-mono text-xs tracking-wide uppercase opacity-80">
        Quick guess
      </motion.p>
      <motion.h2 variants={riseIn} className="mt-3 font-display text-[clamp(2.5rem,11cqw,5rem)] leading-[0.9] uppercase">
        {slide.guess}
      </motion.h2>
      <motion.div variants={lines} className={`mt-6 grid max-w-2xl gap-3 ${slide.options ? "grid-cols-1" : "grid-cols-2"}`}>
        {(slide.options ?? say.choices(slide.amount!)).map((choice) => (
          <motion.button
            key={choice}
            variants={riseIn}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => onPick(choice)}
            className="relative rounded-full border-2 border-current px-4 py-3 font-mono text-lg font-semibold focus-visible:outline-4 focus-visible:outline-offset-2"
          >
            {typeof choice === "number" ? compact(choice) : choice}
            <Tick />
          </motion.button>
        ))}
      </motion.div>
    </motion.div>
  );
}

function Reveal({ slide, picked, n }: { slide: Slide; picked?: Pick; n: number }) {
  const underestimated = typeof picked === "number" && picked < slide.amount! && picked !== say.roughly(slide.amount!);
  const result =
    picked === undefined ? null
    : typeof picked === "string" ? say.personResult(picked, slide.big, n)
    : say.guessResult(picked, slide.amount!, n);
  return (
    <motion.div variants={lines} initial="hidden" animate="show" className="flex flex-1 flex-col justify-center">
      {slide.icons?.some((name) => ICONS[name]) && (
        <motion.div variants={lines} className="mb-6 flex flex-wrap gap-4">
          {slide.icons.filter((name) => ICONS[name]).map((name) => (
            <motion.div key={name} variants={popIn}>
              <Image src={ICONS[name]} alt={name} width={112} height={112} unoptimized
                className="size-20 rounded-2xl bg-white object-contain shadow-xl md:size-28" />
            </motion.div>
          ))}
        </motion.div>
      )}
      {slide.logo && (
        <motion.div variants={dropIn} className="mb-6">
          {/* alt is empty: the alert line below already names the brand. width/height only give the file's shape; the
              class sets the size. unoptimized: Next can't resize SVGs. */}
          <Image src={slide.logo} alt="" width={300} height={80} unoptimized className={slide.tallLogo ? "h-32 w-auto md:h-40" : "h-12 w-auto md:h-16"} />
        </motion.div>
      )}
      <motion.p variants={dropIn} className="flex items-center gap-2 font-mono text-xs tracking-wide uppercase">
        {slide.tag && <span className="border border-current px-1 font-semibold">{slide.tag}</span>}
        <span className="opacity-80">{slide.alert}</span>
      </motion.p>
      <motion.h2
        variants={riseIn}
        className="mt-4 font-display leading-[0.85] uppercase tabular-nums"
        style={{ fontSize: bigSize(slide.big) }}
      >
        {/* Reality hit harder than the guess: the number shakes once it lands */}
        <motion.span
          className="inline-block"
          animate={underestimated ? { x: [0, -12, 12, -8, 8, -4, 0] } : {}}
          transition={{ delay: 1.6, duration: 0.5 }}
        >
          {slide.amount !== undefined ? <CountUp to={slide.amount} /> : slide.big}
        </motion.span>
      </motion.h2>
      <motion.div variants={riseIn} className="mt-5 max-w-2xl text-lg leading-snug md:text-2xl">
        {slide.sub}
        {result && <p className="mt-3 font-semibold">{result}</p>}
      </motion.div>
    </motion.div>
  );
}

/** The POS receipt's contents (the finale prints it out; share images show it as is). */
export function Receipt({ rows }: { rows: [string, string][] }) {
  return (
    <>
      <p className="text-center font-semibold tracking-[0.3em]">CASHWRAPPED</p>
      <p className="text-center opacity-60">{rows.find(([label]) => label === "Transactions")?.[1]} transactions</p>
      <div className="my-2 border-t border-dashed border-ink/40" />
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-0.5">
          <span className="uppercase opacity-70">{label}</span>
          <span className="truncate font-semibold">{value}</span>
        </div>
      ))}
      <div className="my-2 border-t border-dashed border-ink/40" />
      <p className="text-center font-semibold">*** APPROVED ***</p>
    </>
  );
}

/** The last slide: a drumroll, the personality slams in, then a receipt of your whole year. */
function Finale({ slide, onRestart, onShare }: { slide: Slide; onRestart: () => void; onShare: () => void }) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setRevealed(true);
      confettiBurst();
      buzz(PARTY); // Android only: iPhones don't allow it without a fresh tap
    }, 1800);
    return () => clearTimeout(timer);
  }, []);

  if (!revealed) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <p className="font-mono text-sm tracking-wide uppercase">Your money personality is…</p>
        <div className="mt-6 flex gap-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="size-4 rounded-full bg-marker"
              animate={{ y: [0, -16, 0] }}
              transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.15 }}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex flex-1 flex-col overflow-y-auto pt-6">
      <Balloons />
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 0.8 }} className="font-mono text-xs tracking-wide uppercase">
        {slide.alert}
      </motion.p>
      <motion.h2
        initial={{ scale: 3, opacity: 0, rotate: -6 }}
        animate={{ scale: 1, opacity: 1, rotate: -2 }}
        transition={{ type: "spring", stiffness: 300, damping: 15 }}
        className="relative z-10 mt-2 font-display leading-[0.85] text-marker uppercase"
        style={{ fontSize: bigSize(slide.big) }}
      >
        {slide.big}
      </motion.h2>
      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="relative z-10 mt-3 text-lg md:text-2xl">
        {slide.sub}
      </motion.p>

      {/* The receipt prints out from the top, like a POS machine */}
      <motion.div
        initial={{ clipPath: "inset(0 0 100% 0)" }}
        animate={{ clipPath: "inset(0 0 0% 0)" }}
        transition={{ delay: 0.8, duration: 1.4, ease: "easeOut" }}
        className="torn relative z-10 mt-6 w-full max-w-md rotate-1 bg-paper px-5 pt-4 font-mono text-xs text-ink shadow-2xl"
      >
        <Receipt rows={slide.receipt!} />
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2.4 }}
        className="relative z-10 mt-6 mb-2 grid w-full max-w-md gap-3"
      >
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={onShare}
          className="rounded-full bg-marker py-3 font-semibold text-ink focus-visible:outline-4 focus-visible:outline-paper"
        >
          Share your slides
        </motion.button>
        <motion.button
          whileTap={{ scale: 0.95 }}
          onClick={onRestart}
          className="rounded-full bg-paper py-3 font-semibold text-ink focus-visible:outline-4 focus-visible:outline-marker"
        >
          Make another Wrapped
        </motion.button>
      </motion.div>
    </div>
  );
}

type FrameProps = {
  slide: Slide;
  n: number; // which guess this is (0 = the first), so each one gets a different reaction
  picked?: Pick;
  onPick: (choice: Pick) => void;
  onRestart: () => void;
  onShare: () => void;
};

function SlideFrame({ slide, n, picked, onPick, onRestart, onShare }: FrameProps) {
  const asking = !!slide.guess && picked === undefined;
  const effect = asking ? undefined : slide.effect;

  useEffect(() => {
    if (effect !== "confetti") return;
    const timer = setTimeout(confettiBurst, 400); // after the slide has slid in: both at once stutters
    return () => clearTimeout(timer);
  }, [effect]);

  return (
    <section className={`relative flex h-full w-full flex-col overflow-hidden px-6 pt-12 pb-10 sm:px-12 ${slide.colors}`}>
      {effect === "balloons" && <Balloons />}
      {effect === "money-out" && <Notes direction="out" />}
      {effect === "money-in" && <Notes direction="in" />}
      {effect === "food" && <Food />}
      {effect === "rider" && <Rider />}
      {effect === "shuttlers" && <Lottie src="/animations/shuttlers-safety.json" />}
      {/* The colour fills the screen; the words stay a readable width in the middle */}
      <div className="@container relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col">
        {slide.receipt ? (
          <Finale slide={slide} onRestart={onRestart} onShare={onShare} />
        ) : asking ? (
          <Question slide={slide} onPick={onPick} />
        ) : (
          <Reveal slide={slide} picked={picked} n={n} />
        )}
      </div>
    </section>
  );
}

// Slides push in from the side you're heading towards
const pages: Variants = {
  // direction 0 = the very first slide: it fades in (its balloons and text animate in too)
  enter: (direction: number) => (direction === 0 ? { opacity: 0 } : { x: direction > 0 ? "100%" : "-100%" }),
  center: { x: 0, scale: 1, opacity: 1 },
  exit: (direction: number) => ({ x: direction >= 0 ? "-25%" : "25%", scale: 0.9, opacity: 0 }),
};

type SlidesProps = { data: WrappedData; people: PersonStats[]; accounts: number; onRestart: () => void };

const TONES: { tone: say.Tone; label: string; hint: string }[] = [
  { tone: "soft", label: "Soft", hint: "Gentle. No judgement." },
  { tone: "honest", label: "Honest", hint: "The facts, with a little side-eye." },
  { tone: "roast", label: "Roast me", hint: "No mercy. You asked for it." },
  { tone: "pidgin", label: "Pidgin", hint: "We go yarn you am as e be." },
];

/** Before the slides: how roasted do you want to be? */
function TonePicker({ onPick }: { onPick: (tone: say.Tone) => void }) {
  return (
    <div className="fixed inset-0 flex flex-col overflow-y-auto bg-night px-6 py-12 text-paper sm:px-12">
      <motion.div variants={lines} initial="hidden" animate="show" className="@container mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center">
        <motion.p variants={dropIn} className="font-mono text-xs tracking-wide uppercase opacity-80">
          Your Wrapped is ready
        </motion.p>
        <motion.h2 variants={riseIn} className="mt-3 font-display text-[clamp(2.5rem,11cqw,5rem)] leading-[0.9] uppercase">
          How should we talk to you?
        </motion.h2>
        <motion.div variants={lines} className="mt-8 grid gap-3 sm:grid-cols-2">
          {TONES.map(({ tone, label, hint }) => (
            <motion.button
              key={tone}
              variants={riseIn}
              whileTap={{ scale: 0.95 }}
              onClick={() => {
                buzz();
                onPick(tone);
              }}
              className="relative rounded-2xl border-2 border-current px-5 py-4 text-left focus-visible:outline-4 focus-visible:outline-offset-2"
            >
              <span className="block font-display text-3xl uppercase">{label}</span>
              <span className="mt-1 block text-sm opacity-80">{hint}</span>
              <Tick />
            </motion.button>
          ))}
        </motion.div>
      </motion.div>
    </div>
  );
}

export default function Slides(props: SlidesProps) {
  const [tone, setTone] = useState<say.Tone | null>(null);
  return tone ? <Story {...props} tone={tone} /> : <TonePicker onPick={setTone} />;
}

function Story({ data, people, accounts, onRestart, tone }: SlidesProps & { tone: say.Tone }) {
  // Built once: the lines are picked at random, and must stay the same when you swipe back
  const [slides] = useState(() => {
    say.setTone(tone);
    return buildSlides(data, people, accounts);
  });
  const [[index, direction], setPage] = useState([0, 0]);
  const [guesses, setGuesses] = useState<Record<number, Pick>>({}); // slide number -> what they picked
  const [sharing, setSharing] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const lastSwipe = useRef(0); // a swipe also ends with the finger lifting: don't count that as a tap too
  const last = slides.length - 1;

  const go = (step: number) => {
    const next = Math.min(Math.max(index + step, 0), last);
    if (next === index) return;
    setPage([next, step]);
    buzz(slides[next].effect === "confetti" && !slides[next].guess ? PARTY : TICK);
  };

  const pick = (choice: Pick) => {
    const slide = slides[index];
    const right = choice === (typeof choice === "string" ? slide.big : say.roughly(slide.amount!));
    setGuesses({ ...guesses, [index]: choice });
    if (right) confettiBurst();
    buzz(right || slide.effect === "confetti" ? PARTY : [20, 40, 20]);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (sharing) return; // the share picker is open on top
      if (event.key === "ArrowRight" || event.key === " ") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 bg-ink">
      <div
        ref={frame}
        className="relative h-full w-full overflow-hidden"
        aria-live="polite"
      >
        <AnimatePresence custom={direction}>
          <motion.label
            key={index}
            custom={direction}
            variants={pages}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="absolute inset-0 touch-pan-y"
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.35}
            onDragEnd={(_, info) => {
              lastSwipe.current = Date.now();
              if (info.offset.x < -80) go(1);
              else if (info.offset.x > 80) go(-1);
            }}
            onTap={(event, info) => {
              // Taps on buttons (guesses, restart) are theirs; anywhere else: left third goes back, the rest forward
              if (Date.now() - lastSwipe.current < 300 || (event.target as HTMLElement).closest("button")) return;
              const box = frame.current!.getBoundingClientRect();
              go(info.point.x - box.left < box.width / 3 ? -1 : 1);
            }}
          >
            <Switch />
            <SlideFrame slide={slides[index]} n={slides.slice(0, index).filter((s) => s.guess).length} picked={guesses[index]} onPick={pick} onRestart={onRestart} onShare={() => setSharing(true)} />
          </motion.label>
        </AnimatePresence>

        {/* Progress, like stories */}
        <div
          className={`pointer-events-none absolute inset-x-6 top-5 z-20 sm:inset-x-12 flex gap-1 ${
            slides[index].colors.includes("text-ink") ? "text-ink" : "text-paper"
          }`}
        >
          {slides.map((_, i) => (
            <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-current/25">
              <motion.span
                className="block h-full bg-current"
                initial={false}
                animate={{ width: i <= index ? "100%" : "0%" }}
                transition={{ duration: 0.4 }}
              />
            </span>
          ))}
        </div>

        {/* For keyboards and screen readers (visible when focused) */}
        <button onClick={() => go(-1)} className="sr-only z-30 focus:not-sr-only focus:absolute focus:bottom-3 focus:left-3 focus:rounded focus:bg-paper focus:p-2 focus:text-ink">
          Previous slide
        </button>
        <button onClick={() => go(1)} className="sr-only z-30 focus:not-sr-only focus:absolute focus:right-3 focus:bottom-3 focus:rounded focus:bg-paper focus:p-2 focus:text-ink">
          Next slide
        </button>
      </div>
      {sharing && <SharePicker slides={slides} onClose={() => setSharing(false)} />}
    </div>
  );
}
