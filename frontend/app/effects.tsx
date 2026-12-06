"use client";

import confetti from "canvas-confetti";
import { motion } from "motion/react";

const PALETTE = ["#c8102e", "#0a7d4f", "#ffd400", "#fafaf7", "#1f1d7a"];

/** Two confetti cannons, one from each side of the screen. */
export function confettiBurst() {
  for (const [angle, x] of [[60, 0], [120, 1]]) {
    confetti({
      particleCount: 90, angle, spread: 65, startVelocity: 55, origin: { x, y: 0.75 },
      colors: PALETTE, disableForReducedMotion: true,
    });
  }
}

// Spread items across the width without randomness: same layout on every render
const spot = (i: number) => (i * 37 + 9) % 88;

/** Balloons floating up from the bottom, swaying as they go. */
export function Balloons({ count = 9 }: { count?: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const color = ["#c8102e", "#ffd400", "#0a7d4f", "#fafaf7"][i % 4];
        return (
          <motion.svg
            key={i}
            viewBox="0 0 40 72"
            className="absolute top-0 w-12 text-ink md:w-20"
            style={{ left: `${spot(i)}%` }}
            initial={{ y: "105vh" }}
            animate={{ y: "-30vh", x: [0, 14, -10, 12, 0], rotate: [-5, 5, -5, 5, -5] }}
            transition={{ duration: 5 + (i % 3), delay: (i % 4) * 0.3, ease: "easeOut" }}
          >
            <ellipse cx="20" cy="22" rx="16" ry="20" fill={color} />
            <ellipse cx="13" cy="14" rx="4" ry="6" fill="white" opacity="0.35" />
            <path d="M17 41 L23 41 L20 46 Z" fill={color} />
            <path d="M20 46 C 15 54, 25 61, 18 72" stroke="currentColor" strokeOpacity="0.4" fill="none" />
          </motion.svg>
        );
      })}
    </div>
  );
}

/** ₦1000 notes (public/naira-1000.svg): fluttering up and away ("out") or raining down ("in"). */
export function Notes({ direction }: { direction: "out" | "in" }) {
  const out = direction === "out";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: 12 }, (_, i) => {
        const tilt = i % 2 ? 1 : -1;
        return (
          <motion.div
            key={i}
            className="absolute top-0 aspect-[151/78] w-24 rounded-sm bg-[url(/naira-1000.svg)] bg-cover shadow-lg md:w-36"
            style={{ left: `${spot(i)}%` }}
            initial={{ y: out ? "75vh" : "-12vh", opacity: out ? 0 : 1 }}
            animate={{
              y: out ? "-15vh" : "110vh",
              opacity: out ? [0, 1, 1, 0] : 1,
              rotate: [0, 30 * tilt, -25 * tilt, 40 * tilt],
              x: [0, 20 * tilt, -15 * tilt, 10 * tilt],
            }}
            transition={{ duration: 2.6 + (i % 4) * 0.4, delay: (i % 6) * 0.15, ease: "easeOut" }}
          />
        );
      })}
    </div>
  );
}

// Jollof, chicken, shawarma, burger, pizza, stew, suya, doughnut, drink, noodles, meat, meat pie
const FOOD = ["🍛", "🍗", "🌯", "🍔", "🍕", "🥘", "🍢", "🍩", "🥤", "🍜", "🍖", "🥟"];

/** Food floating up behind the "went on food" slide, swaying and turning as it rises, for as long as the slide is open. */
export function Food() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {[...FOOD, ...FOOD, ...FOOD].map((item, i) => (
        <motion.span
          key={i}
          className="absolute top-0 text-4xl md:text-6xl"
          style={{ left: `${spot(i)}%` }}
          initial={{ y: "105vh" }}
          animate={{ y: "-12vh", x: [0, 18, -14, 10, 0], rotate: [0, 18, -14, 10, 0], scale: [0.9, 1.1, 0.95, 1.05, 0.9] }}
          transition={{ duration: 6 + (i % 4), delay: (i % 12) * 0.5 + Math.floor(i / 12) * 2, repeat: Infinity, ease: "linear" }}
        >
          {item}
        </motion.span>
      ))}
    </div>
  );
}
