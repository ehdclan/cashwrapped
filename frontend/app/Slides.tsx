"use client";

import { useEffect, useState } from "react";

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
  personality: string;
};

type Slide = {
  colors: string;     // Tailwind background + text colour
  tag?: "DR" | "CR";  // debit or credit, like a bank alert
  alert: string;      // the small alert line at the top
  big: string;        // the one huge thing on the slide
  sub?: React.ReactNode;
};

const naira = (amount: number, kobo = false) =>
  "₦" + amount.toLocaleString("en-NG", { minimumFractionDigits: kobo ? 2 : 0, maximumFractionDigits: kobo ? 2 : 0 });

const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00`).toLocaleDateString("en-GB", options);

export function buildSlides(w: WrappedData): Slide[] {
  const period = `${day(w.from, { day: "numeric", month: "short" })} – ${day(w.to, { day: "numeric", month: "short", year: "numeric" })}`;
  const kept = w.total_received - w.total_spent;
  const categories = Object.entries(w.spending_by_category).slice(0, 6);
  const biggest = categories[0]?.[1] ?? 1;

  const slides: (Slide | false)[] = [
    {
      colors: "bg-night text-paper",
      alert: `CashWrapped · ${period}`,
      big: `${w.name},`,
      sub: "here's your year in money. Tap to keep going.",
    },
    {
      colors: "bg-debit text-paper",
      tag: "DR",
      alert: `${naira(w.total_spent, true)} · ${w.transactions.toLocaleString()} transactions`,
      big: naira(w.total_spent),
      sub: "left your accounts.",
    },
    {
      colors: "bg-credit text-paper",
      tag: "CR",
      alert: naira(w.total_received, true),
      big: naira(w.total_received),
      sub: kept >= 0 ? `came in. You kept ${naira(kept)} more than you spent.` : `came in. You spent ${naira(-kept)} more than that.`,
    },
    {
      colors: "bg-paper text-ink",
      tag: "DR",
      alert: "By category",
      big: "Where it went",
      sub: (
        <>
          <ul className="mt-2 space-y-3">
            {categories.map(([name, amount]) => (
              <li key={name}>
                <div className="flex justify-between font-mono text-sm">
                  <span>{name}</span>
                  <span>{naira(amount)}</span>
                </div>
                <div className="mt-1 h-2 bg-ink/10">
                  <div className="h-full bg-debit" style={{ width: `${(amount / biggest) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs opacity-60">A transfer with a note like “food” counts in Transfers and in Food.</p>
        </>
      ),
    },
    !!w.top_person_sent && {
      colors: "bg-night text-paper",
      tag: "DR",
      alert: `${naira(w.top_person_sent.amount, true)} · ${w.top_person_sent.times} transfers`,
      big: w.top_person_sent.name,
      sub: `got the most money from you: ${naira(w.top_person_sent.amount)}.`,
    },
    !!w.top_person_received && {
      colors: "bg-credit text-paper",
      tag: "CR",
      alert: `${naira(w.top_person_received.amount, true)} · ${w.top_person_received.times} transfers`,
      big: w.top_person_received.name,
      sub: `sent you the most money: ${naira(w.top_person_received.amount)}.`,
    },
    {
      colors: "bg-marker text-ink",
      tag: "DR",
      alert: `${naira(w.biggest_day.amount, true)} · biggest day`,
      big: day(w.biggest_day.date, { weekday: "short", day: "numeric", month: "short" }),
      sub: `You spent ${naira(w.biggest_day.amount)} in one day.`,
    },
    {
      colors: "bg-debit text-paper",
      tag: "DR",
      alert: `${naira(w.biggest_month.amount, true)} · ${w.biggest_month.month}`,
      big: w.biggest_month.month.split(" ")[0],
      sub: `was your most expensive month: ${naira(w.biggest_month.amount)}.`,
    },
    {
      colors: "bg-paper text-ink",
      tag: "DR",
      alert: `${naira(w.bank_charges, true)} · bank charges`,
      big: naira(w.bank_charges),
      sub: `went to stamp duty, VAT, SMS alerts and transfer fees.${
        w.interest_earned > 0 ? ` Your savings earned ${naira(w.interest_earned)} back in interest.` : ""
      }`,
    },
    !!w.favourite_note && {
      colors: "bg-marker text-ink",
      alert: "Your transfer notes",
      big: `“${w.favourite_note.word}”`,
      sub: `You typed it ${w.favourite_note.times} times.`,
    },
    {
      colors: "bg-night text-paper",
      alert: "Your money personality",
      big: w.personality,
      sub: "That's your year. Screenshot it before you go.",
    },
  ];
  return slides.filter((slide): slide is Slide => !!slide);
}

export function SlideFrame({ slide, index, total }: { slide: Slide; index: number; total: number }) {
  // Shrink the big text until its longest word fits on one line, so numbers and names never split.
  // cqw = % of this slide's width (works on phones and in the desktop frame alike).
  const longest = Math.max(...slide.big.split(" ").map((word) => word.length));
  const fontSize = `min(7.5rem, ${Math.min(18, 170 / longest)}cqw)`;

  return (
    <section className={`@container relative flex h-full w-full flex-col overflow-hidden px-6 pt-5 pb-10 ${slide.colors}`}>
      {/* Progress, like stories */}
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full bg-current ${i <= index ? "opacity-90" : "opacity-20"}`} />
        ))}
      </div>

      {/* key={index} restarts the rise animation on every slide */}
      <div key={index} className="flex flex-1 flex-col justify-center">
        <p className="rise flex items-center gap-2 font-mono text-xs tracking-wide uppercase">
          {slide.tag && <span className="border border-current px-1 font-semibold">{slide.tag}</span>}
          <span className="opacity-80">{slide.alert}</span>
        </p>
        <h2 className="rise rise-2 mt-4 font-display leading-[0.85] uppercase" style={{ fontSize }}>
          {slide.big}
        </h2>
        {slide.sub && <div className="rise rise-3 mt-5 text-lg leading-snug">{slide.sub}</div>}
      </div>
    </section>
  );
}

export default function Slides({ data, onRestart }: { data: WrappedData; onRestart: () => void }) {
  const slides = buildSlides(data);
  const [index, setIndex] = useState(0);
  const last = slides.length - 1;
  const go = (step: number) => setIndex((i) => Math.min(Math.max(i + step, 0), last));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight" || event.key === " ") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="fixed inset-0 grid place-items-center bg-ink">
      <div className="relative h-full w-full sm:h-[92dvh] sm:max-w-[440px] sm:overflow-hidden sm:rounded-3xl" aria-live="polite">
        <SlideFrame slide={slides[index]} index={index} total={slides.length} />
        {/* Tap the left third to go back, anywhere else to go forward */}
        <button aria-label="Previous slide" className="absolute inset-y-0 left-0 w-1/3" onClick={() => go(-1)} />
        <button aria-label="Next slide" className="absolute inset-y-0 right-0 w-2/3" onClick={() => go(1)} />
        {index === last && (
          <button
            onClick={onRestart}
            className="absolute right-6 bottom-8 left-6 rounded-full bg-paper py-3 font-semibold text-ink focus-visible:outline-4 focus-visible:outline-marker"
          >
            Make another Wrapped
          </button>
        )}
      </div>
    </div>
  );
}
