"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useState } from "react";

import Slides, { type PersonStats, type WrappedData } from "./Slides";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

// Made-up alerts for the animations. A year of these is what we turn into a Wrapped.
const SAMPLE_ALERTS = [
  { tag: "DR", amount: "₦4,500.00", note: "Shawarma" },
  { tag: "CR", amount: "₦50,000.00", note: "Upkeep from Dad" },
  { tag: "DR", amount: "₦52.50", note: "SMS alert charges" },
  { tag: "DR", amount: "₦3,000.00", note: "MTN data" },
  { tag: "CR", amount: "₦12.31", note: "Interest" },
  { tag: "DR", amount: "₦15,000.00", note: "Aunty's birthday" },
  { tag: "DR", amount: "₦25.00", note: "Stamp duty" },
  { tag: "DR", amount: "₦2,000.00", note: "Offering" },
] as const;

const LOADING_LINES = [
  "Opening your statements…",
  "Counting your shawarmas…",
  "Finding who you send money to the most…",
  "Adding up what the bank chopped…",
  "Reading your transfer notes…",
  "Almost there…",
];

function AlertCard({ tag, amount, note }: (typeof SAMPLE_ALERTS)[number]) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-paper/95 px-4 py-3 text-ink shadow-lg backdrop-blur">
      <span className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold text-paper ${tag === "DR" ? "bg-debit" : "bg-credit"}`}>
        {tag}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-sm font-semibold">{amount}</p>
        <p className="truncate text-xs opacity-60">{note}</p>
      </div>
    </div>
  );
}

/** Alerts land one after another and stack up, like a phone's lock screen on a busy day. */
function AlertStack() {
  const [count, setCount] = useState(1);
  useEffect(() => {
    const timer = setInterval(() => setCount((c) => c + 1), 1400);
    return () => clearInterval(timer);
  }, []);
  const newestFirst = Array.from({ length: Math.min(count, 4) }, (_, depth) => count - 1 - depth);

  return (
    <div className="relative h-72 w-full" aria-hidden>
      <AnimatePresence initial={false}>
        {newestFirst.map((n, depth) => (
          <motion.div
            key={n}
            className="absolute inset-x-0 top-0"
            style={{ zIndex: 10 - depth }}
            initial={{ y: -90, opacity: 0, scale: 0.9 }}
            animate={{ y: depth * 70, opacity: 1 - depth * 0.22, scale: 1 - depth * 0.04 }}
            exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.3 } }}
            transition={{ type: "spring", stiffness: 320, damping: 24 }}
          >
            <AlertCard {...SAMPLE_ALERTS[n % SAMPLE_ALERTS.length]} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** A phone showing 23:59 on New Year's Eve, with the year's alerts still coming in. */
function Phone() {
  return (
    <motion.div
      initial={{ y: 40, opacity: 0, rotate: 6 }}
      animate={{ y: 0, opacity: 1, rotate: 3 }}
      transition={{ type: "spring", stiffness: 120, damping: 16, delay: 0.3 }}
      className="w-full max-w-sm rounded-[2.75rem] border-8 border-ink bg-night p-5 pt-8 text-paper shadow-2xl"
      aria-hidden
    >
      <p className="text-center text-sm opacity-80">Thursday, 31 December</p>
      <p className="text-center font-display text-7xl leading-none">23:59</p>
      <div className="mt-6">
        <AlertStack />
      </div>
    </motion.div>
  );
}

function Title() {
  const words = [
    { text: "Cash", color: "text-ink" },
    { text: "Wrapped", color: "text-debit" },
  ];
  let letter = 0;
  return (
    <h1 aria-label="CashWrapped" className="font-display text-[clamp(3.5rem,16vw,7rem)] leading-[0.85] uppercase">
      {words.map(({ text, color }) => (
        <span key={text} className={`inline-block overflow-hidden ${color}`} aria-hidden>
          {text.split("").map((char) => (
            <motion.span
              key={letter}
              className="inline-block"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 22, delay: 0.04 * letter++ }}
            >
              {char}
            </motion.span>
          ))}
        </span>
      ))}
    </h1>
  );
}

function Loading() {
  const [line, setLine] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setLine((l) => Math.min(l + 1, LOADING_LINES.length - 1)), 2200);
    return () => clearInterval(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-10 bg-night px-6 text-paper"
      role="status"
    >
      <div className="w-full max-w-xs">
        <AlertStack />
      </div>
      <AnimatePresence mode="wait">
        <motion.p
          key={line}
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -12, opacity: 0 }}
          className="font-display text-4xl uppercase"
        >
          {LOADING_LINES[line]}
        </motion.p>
      </AnimatePresence>
    </motion.div>
  );
}

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [passwords, setPasswords] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<{ wrapped: WrappedData; people: PersonStats[] } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const choose = (list: FileList | null) => {
    setFiles(Array.from(list ?? []).filter((file) => file.type === "application/pdf").slice(0, 5));
    setPasswords([]);
  };

  async function makeWrapped(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");

    // One password per file, in the same order ("" when a file has none)
    const form = new FormData();
    files.forEach((file, i) => {
      form.append("files", file);
      form.append("passwords", passwords[i] ?? "");
    });

    try {
      const response = await fetch(`${API_URL}/wrapped`, { method: "POST", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.detail);
      setResult(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      {result ? (
        <Slides data={result.wrapped} people={result.people} accounts={files.length} onRestart={() => setResult(null)} />
      ) : (
        <main className="mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_auto] lg:gap-20">
          <div className="max-w-xl">
            <motion.p
              initial={{ y: -20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              className="flex items-center gap-2 font-mono text-xs tracking-wide uppercase"
            >
              <span className="border border-current px-1 font-semibold">CR</span> Your year in money
            </motion.p>
            <div className="mt-3">
              <Title />
            </div>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="mt-5 text-xl leading-snug"
            >
              Every alert from your year, wrapped into one story: who got your money, your wildest day, and what your bank
              quietly chopped.
            </motion.p>

            <motion.form
              onSubmit={makeWrapped}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8 }}
              className="mt-8 space-y-4"
            >
              <motion.label
                animate={{ scale: dragging ? 1.03 : 1 }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  choose(e.dataTransfer.files);
                }}
                className={`block cursor-pointer rounded-3xl border-2 border-dashed p-6 text-center transition-colors focus-within:outline-4 focus-within:outline-marker ${
                  dragging ? "border-debit bg-debit/5" : "border-ink/25 bg-white hover:border-debit"
                }`}
              >
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="sr-only"
                  onChange={(e) => choose(e.target.files)}
                />
                <motion.span
                  className="mx-auto mb-2 block w-fit rounded-md bg-debit px-2 py-1 font-mono text-xs font-semibold text-paper"
                  animate={{ y: dragging ? -6 : [0, -4, 0] }}
                  transition={dragging ? {} : { repeat: Infinity, duration: 2 }}
                >
                  PDF
                </motion.span>
                <span className="block font-semibold">Drop your bank statements here</span>
                <span className="block text-sm opacity-60">or tap to choose · up to 5 · OPay and ALAT for now</span>
              </motion.label>

              <AnimatePresence>
                {files.map((file, i) => (
                  <motion.div
                    key={file.name}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-3 overflow-hidden rounded-2xl bg-white px-4 py-3 shadow-sm"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-sm">{file.name}</span>
                    <input
                      type="password"
                      placeholder="Password, if any"
                      aria-label={`Password for ${file.name}`}
                      className="w-40 rounded-lg border border-ink/20 px-2 py-1 text-sm"
                      value={passwords[i] ?? ""}
                      onChange={(e) => {
                        const next = [...passwords];
                        next[i] = e.target.value;
                        setPasswords(next);
                      }}
                    />
                  </motion.div>
                ))}
              </AnimatePresence>

              <motion.button
                disabled={!files.length || loading}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                className="w-full rounded-full bg-debit py-4 text-lg font-semibold text-paper shadow-lg disabled:opacity-40 focus-visible:outline-4 focus-visible:outline-marker"
              >
                Make my Wrapped
              </motion.button>
            </motion.form>

            <AnimatePresence>
              {error && (
                <motion.p
                  initial={{ x: -10, opacity: 0 }}
                  animate={{ x: [0, -8, 8, -4, 0], opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 rounded-2xl bg-debit/10 p-3 text-debit"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            <p className="mt-6 font-mono text-xs opacity-60">
              Your statements are read once to build your Wrapped, then thrown away. We never save them.
            </p>
          </div>

          <div className="mx-auto w-full max-w-sm">
            <Phone />
          </div>
        </main>
      )}
      {loading && <Loading />}
    </MotionConfig>
  );
}
