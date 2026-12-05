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
            className="absolute w-12 text-ink md:w-20"
            style={{ left: `${spot(i)}%` }}
            initial={{ top: "105%" }}
            animate={{ top: "-30%", x: [0, 14, -10, 12, 0], rotate: [-5, 5, -5, 5, -5] }}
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

/** Naira notes: fluttering up and away ("out") or raining down ("in"). */
export function Notes({ direction }: { direction: "out" | "in" }) {
  const out = direction === "out";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden opacity-30">
      {Array.from({ length: 12 }, (_, i) => {
        const tilt = i % 2 ? 1 : -1;
        return (
          <motion.svg
            key={i}
            viewBox="0 0 64 32"
            className="absolute w-16 md:w-28"
            style={{ left: `${spot(i)}%` }}
            initial={{ top: out ? "75%" : "-12%", opacity: out ? 0 : 1 }}
            animate={{
              top: out ? "-15%" : "110%",
              opacity: out ? [0, 1, 1, 0] : 1,
              rotate: [0, 30 * tilt, -25 * tilt, 40 * tilt],
              x: [0, 20 * tilt, -15 * tilt, 10 * tilt],
            }}
            transition={{ duration: 2.6 + (i % 4) * 0.4, delay: (i % 6) * 0.15, ease: "easeOut" }}
          >
            <rect x="1" y="1" width="62" height="30" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="5" y="5" width="54" height="22" rx="2" fill="currentColor" opacity="0.35" />
            <text x="32" y="22" textAnchor="middle" fontSize="15" fontWeight="800" fill="currentColor">₦1000</text>
          </motion.svg>
        );
      })}
    </div>
  );
}
