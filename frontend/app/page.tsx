"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

import demo from "./demo.json"; // a made-up year, made by backend/make_demo.py
import StatementGuide from "./guide";
import Slides, { ICONS, type PersonStats, type WrappedData } from "./Slides";
import { naira } from "./voice";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

type Alert = { tag: "DR" | "CR"; amount: number; note: string };

// Made-up alerts for the animations. A year of these is what we turn into a Wrapped.
// While a Wrapped loads, real ones from the uploaded statement take over (see /peek in backend/api.py).
const SAMPLE_ALERTS: Alert[] = [
  { tag: "DR", amount: 4500, note: "Shawarma" },
  { tag: "CR", amount: 50000, note: "Upkeep from Dad" },
  { tag: "DR", amount: 52.5, note: "SMS alert charges" },
  { tag: "DR", amount: 3000, note: "MTN" },
  { tag: "CR", amount: 12.31, note: "Interest" },
  { tag: "DR", amount: 15000, note: "Aunty's birthday" },
  { tag: "DR", amount: 5000, note: "SportyBet" },
  { tag: "DR", amount: 2000, note: "Offering" },
];

const LOADING_LINES = [
  "Opening your statements…",
  "Counting your shawarmas…",
  "Finding who you send money to the most…",
  "Adding up what the bank ate…",
  "Reading your transfer notes…",
  "Almost there…",
];

function AlertCard({ tag, amount, note }: Alert) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-3 text-ink shadow-lg backdrop-blur transition-colors dark:bg-[#2c2c2e]/95 dark:text-paper">
      <span className={`rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold text-paper ${tag === "DR" ? "bg-debit" : "bg-credit"}`}>
        {tag}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-sm font-semibold">{naira(amount, true)}</p>
        <p className="truncate text-xs opacity-60">{note}</p>
      </div>
      {ICONS[note] && (
        <Image src={ICONS[note]} alt="" width={32} height={32} unoptimized className="size-8 rounded-lg bg-white object-contain" />
      )}
    </div>
  );
}

/** Alerts land one after another and stack up, like a phone's lock screen on a busy day. */
function AlertStack({ alerts = SAMPLE_ALERTS }: { alerts?: Alert[] }) {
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
            <AlertCard {...alerts[n % alerts.length]} />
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
      className="flex aspect-[9/19.5] w-72 flex-col rounded-[2.75rem] border-8 border-ink bg-[#f2f2f7] p-4 pt-8 text-ink shadow-2xl transition-colors dark:border-[#2c2c2c] dark:bg-night dark:text-paper"
      aria-hidden
    >
      {/* The Dynamic Island, with its camera */}
      <div className="mx-auto -mt-4 mb-4 flex h-7 w-24 items-center justify-end rounded-full bg-ink px-2.5">
        <span className="size-2.5 rounded-full bg-[#1c2433] ring-1 ring-white/10" />
      </div>
      <p className="text-center text-sm opacity-80">Thursday, 31 December</p>
      <p className="text-center font-display text-7xl leading-none">23:59</p>
      <div className="mt-6">
        <AlertStack />
      </div>
      {/* The home bar */}
      <div className="mx-auto mt-auto h-1 w-24 rounded-full bg-current/60" />
    </motion.div>
  );
}

function Title() {
  const words = [
    { text: "Cash", color: "text-ink dark:text-paper" },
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

function Loading({ alerts }: { alerts: Alert[] }) {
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
        {/* A new key when the real alerts arrive: the stack starts over with them */}
        <AlertStack key={alerts === SAMPLE_ALERTS ? "samples" : "real"} alerts={alerts} />
      </div>
      <AnimatePresence mode="wait">
        <motion.p
          key={line}
          initial={{ y: 12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -12, opacity: 0 }}
          className="text-center font-display text-4xl uppercase"
        >
          {LOADING_LINES[line]}
        </motion.p>
      </AnimatePresence>
    </motion.div>
  );
}

// The banks /bank-request accepts (WANTED_BANKS in backend/api.py)
const WANTED_BANKS = ["Moniepoint", "Zenith", "UBA", "First Bank", "Fidelity", "FCMB", "Sterling", "Stanbic IBTC", "Union Bank",
  "Wema", "Ecobank", "Paga", "FairMoney", "Carbon", "Other"];

/** When we can't read someone's bank: ask which one, so we know which to add next. Sends the bank's name only. */
function BankRequest() {
  const [sent, setSent] = useState(false);
  if (sent) return <p className="mt-3 text-sm">Thanks! The most-asked banks get added first.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        fetch(`${API_URL}/bank-request`, { method: "POST", body: new FormData(e.currentTarget) }).catch(() => {});
        setSent(true);
      }}
      className="mt-3 flex gap-2"
    >
      <select name="bank" required aria-label="Your bank" defaultValue=""
        className="min-w-0 flex-1 rounded-full border border-current/25 bg-transparent px-3 py-2 text-sm">
        <option value="" disabled>Which bank is it?</option>
        {WANTED_BANKS.map((bank) => <option key={bank}>{bank}</option>)}
      </select>
      <button className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-paper focus-visible:outline-4 focus-visible:outline-marker dark:bg-paper dark:text-ink">
        Ask for it
      </button>
    </form>
  );
}

/** Light or dark homepage. No state: CSS shows the right icon, the class on <html> is the truth. */
function ThemeToggle() {
  const flip = () => {
    localStorage.theme = document.documentElement.classList.toggle("dark") ? "dark" : "light";
  };
  return (
    <button
      onClick={flip}
      aria-label="Switch between light and dark mode"
      className="fixed top-4 right-4 z-30 grid size-11 place-items-center rounded-full border-2 border-current text-lg transition-transform hover:rotate-12 focus-visible:outline-4 focus-visible:outline-marker"
    >
      <span className="dark:hidden" aria-hidden>🌙</span>
      <span className="hidden dark:inline" aria-hidden>☀️</span>
    </button>
  );
}

export default function Home() {
  const [files, setFiles] = useState<File[]>([]);
  const [passwords, setPasswords] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<{ wrapped: WrappedData; people: PersonStats[] } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [alerts, setAlerts] = useState(SAMPLE_ALERTS);

  // The backend sleeps when nobody uses it, and takes a few seconds to wake. Start waking it now,
  // while they find their statement. "no-cors": we only need the request to arrive, not to read the reply.
  useEffect(() => {
    fetch(`${API_URL}/ping`, { mode: "no-cors" }).catch(() => {});
  }, []);

  const choose = (list: FileList | null) => {
    setFiles(Array.from(list ?? []).filter((file) => file.type === "application/pdf").slice(0, 5));
    setPasswords([]);
  };

  // Drop one file, and its password with it, so every password stays next to its own file
  const remove = (i: number) => {
    setFiles(files.filter((_, n) => n !== i));
    setPasswords(passwords.filter((_, n) => n !== i));
  };

  async function makeWrapped(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setAlerts(SAMPLE_ALERTS);

    // Meanwhile, a quick look at the first statement's first pages gives the loading screen real alerts
    const peek = new FormData();
    peek.append("file", files[0]);
    peek.append("password", passwords[0] ?? "");
    fetch(`${API_URL}/peek`, { method: "POST", body: peek })
      .then((response) => response.json())
      .then((body) => body.alerts?.length && setAlerts(body.alerts))
      .catch(() => {}); // no preview: the samples keep playing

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
        <Slides data={result.wrapped} people={result.people} accounts={files.length || 1} onRestart={() => setResult(null)} />
      ) : (
        <main className="mx-auto grid min-h-dvh max-w-6xl items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_auto] lg:gap-20">
          <ThemeToggle />
          <div className="min-w-0 max-w-xl">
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
              quietly ate.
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
                  dragging ? "border-debit bg-debit/5" : "border-ink/25 bg-white hover:border-debit dark:border-paper/25 dark:bg-white/5"
                }`}
              >
                <input
                  type="file"
                  accept="application/pdf"
                  multiple
                  className="sr-only"
                  onChange={(e) => {
                    choose(e.target.files);
                    e.target.value = ""; // so choosing the same file again (after removing it) still counts
                  }}
                />
                <motion.span
                  className="mx-auto mb-2 block w-fit rounded-md bg-debit px-2 py-1 font-mono text-xs font-semibold text-paper"
                  animate={{ y: dragging ? -6 : [0, -4, 0] }}
                  transition={dragging ? {} : { repeat: Infinity, duration: 2 }}
                >
                  PDF
                </motion.span>
                <span className="block font-semibold">Drop your bank statements here</span>
                <span className="block text-sm opacity-60">or tap to choose · up to 5 · OPay, PalmPay, ALAT, Kuda, GTBank and Access</span>
              </motion.label>

              <AnimatePresence>
                {files.map((file, i) => (
                  <motion.div
                    key={file.name}
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="flex items-center gap-3 overflow-hidden rounded-2xl bg-white px-4 py-3 shadow-sm dark:bg-white/10"
                  >
                    <span className="min-w-0 flex-1 truncate font-mono text-sm">{file.name}</span>
                    <input
                      type="password"
                      placeholder="Password, if any"
                      aria-label={`Password for ${file.name}`}
                      className="w-40 rounded-lg border border-ink/20 px-2 py-1 text-sm dark:border-paper/25 dark:bg-transparent"
                      value={passwords[i] ?? ""}
                      onChange={(e) => {
                        const next = [...passwords];
                        next[i] = e.target.value;
                        setPasswords(next);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => remove(i)}
                      disabled={loading}
                      aria-label={`Remove ${file.name}`}
                      className="-mr-2 grid size-8 shrink-0 place-items-center rounded-full text-xl leading-none opacity-60 hover:bg-debit/10 hover:text-debit hover:opacity-100 disabled:opacity-30 focus-visible:outline-2"
                    >
                      ×
                    </button>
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

            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                onClick={() => setResult(demo as unknown as { wrapped: WrappedData; people: PersonStats[] })}
                className="text-sm font-semibold underline underline-offset-4 focus-visible:outline-2"
              >
                No statement handy? Try a made-up year
              </button>
              <StatementGuide />
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ x: -10, opacity: 0 }}
                  animate={{ x: [0, -8, 8, -4, 0], opacity: 1 }}
                  exit={{ opacity: 0 }}
                  role="alert"
                  className="mt-4 rounded-2xl bg-debit/10 p-3 text-debit dark:bg-debit dark:text-paper"
                >
                  {error}
                  {/* The backend's message for a bank it can't read yet (parse_statement in backend/statements.py) */}
                  {error.includes("can't read this bank") && <BankRequest />}
                </motion.div>
              )}
            </AnimatePresence>

            <p className="mt-6 font-mono text-xs opacity-60">
              Your statements are read once to build your Wrapped, then thrown away. We never save them.{" "}
              <Link href="/privacy" className="underline underline-offset-2">How we handle your data</Link>
            </p>
          </div>

          <div className="mx-auto w-full max-w-sm">
            <Phone />
          </div>
        </main>
      )}
      {loading && <Loading alerts={alerts} />}
    </MotionConfig>
  );
}
