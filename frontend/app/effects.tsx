"use client";

import confetti from "canvas-confetti";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";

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

/** A dispatch rider (our own drawing) zooming across the bottom of the slide, box on the back, wheels spinning. */
export function Rider({ still = false }: { still?: boolean }) {
  const wheel = (cx: number) => (
    <motion.g animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 0.4, ease: "linear" }}>
      <circle cx={cx} cy="80" r="12" fill="#1a1a1a" stroke="currentColor" strokeWidth="2" />
      <circle cx={cx} cy="80" r="4" fill="#fafaf7" />
      <line x1={cx - 9} y1="80" x2={cx + 9} y2="80" stroke="#fafaf7" strokeWidth="2" />
    </motion.g>
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[10%] overflow-hidden">
      <motion.div
        className={still ? "ml-[35%] w-40" : "w-40 md:w-56"}
        animate={still ? undefined : { x: ["-45vw", "105vw"] }}
        transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 0.8, ease: "easeInOut" }}
      >
        <motion.svg viewBox="-20 0 170 96" animate={{ y: [0, -3, 0] }} transition={{ repeat: Infinity, duration: 0.3 }}>
          {/* speed lines */}
          {[48, 62, 76].map((y, i) => (
            <motion.line key={y} x1="-18" x2="10" y1={y} y2={y} stroke="currentColor" strokeWidth="3" strokeLinecap="round"
              animate={{ opacity: [0, 0.7, 0], x: [8, -6] }} transition={{ repeat: Infinity, duration: 0.5, delay: i * 0.15 }} />
          ))}
          {/* delivery box */}
          <rect x="22" y="22" width="40" height="36" rx="4" fill="#ffd400" stroke="currentColor" strokeWidth="2" />
          <line x1="22" y1="34" x2="62" y2="34" stroke="currentColor" strokeWidth="2" />
          {/* scooter */}
          <rect x="26" y="60" width="74" height="10" rx="5" fill="#c8102e" />
          <line x1="98" y1="66" x2="116" y2="30" stroke="#c8102e" strokeWidth="6" strokeLinecap="round" />
          <line x1="110" y1="30" x2="124" y2="28" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          <circle cx="120" cy="40" r="3.5" fill="#ffd400" />
          {/* rider */}
          <path d="M72 60 L92 62 L96 74" fill="none" stroke="#1f1d7a" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <line x1="72" y1="58" x2="86" y2="30" stroke="#0a7d4f" strokeWidth="13" strokeLinecap="round" />
          <line x1="88" y1="34" x2="112" y2="31" stroke="#8d5524" strokeWidth="5" strokeLinecap="round" />
          <circle cx="90" cy="19" r="9" fill="#8d5524" />
          <path d="M80 19 A10 10 0 0 1 100 19 Z" fill="#ffd400" stroke="currentColor" strokeWidth="1.5" />
          {wheel(40)}
          {wheel(114)}
        </motion.svg>
      </motion.div>
    </div>
  );
}

/** A Lottie animation (an animation saved as JSON) from /public, looping in a strip along the bottom of the slide.
 *  The player loads only when a slide needs it, so other slides don't download it. */
export function Lottie({ src, frame }: { src: string; frame?: number }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let stop = () => {};
    let closed = false; // the slide closed before the player finished loading
    import("lottie-web").then(({ default: lottie }) => {
      if (closed || !box.current) return;
      const animation = lottie.loadAnimation({
        container: box.current, renderer: "svg", loop: true, autoplay: frame === undefined, path: src,
        rendererSettings: { preserveAspectRatio: "xMidYMid slice" }, // fill the strip, cropping the edges
      });
      if (frame !== undefined) animation.addEventListener("DOMLoaded", () => animation.goToAndStop(frame, true));
      stop = () => animation.destroy();
    });
    return () => {
      closed = true;
      stop();
    };
  }, [src, frame]);
  return <div ref={box} aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[38%]" />;
}
