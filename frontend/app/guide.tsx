"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState } from "react";

import { ICONS } from "./Slides";

type Step = { text: string; image?: { src: string; width: number; height: number } };

/** A screenshot in public/guides/<bank>/, with its size in pixels so the page doesn't jump while it loads */
const shot = (path: string, width: number, height: number) => ({ src: `/guides/${path}.jpg`, width, height });

// How to download a statement in each bank's app. In the screenshots, green circles show where to tap.
// A bank with no steps yet says "coming soon": to add one, put its screenshots in public/guides/<bank>/ and list them here.
const GUIDES: { bank: string; name: string; steps: Step[] }[] = [
  { bank: "opay", name: "OPay", steps: [] },
  { bank: "palmpay", name: "PalmPay", steps: [] },
  {
    bank: "alat",
    name: "ALAT",
    steps: [
      { text: "Open the ALAT app and tap Menu.", image: shot("alat/1", 900, 673) },
      { text: "Tap Manage Account.", image: shot("alat/2", 646, 900) },
      { text: "Tap My Accounts.", image: shot("alat/3", 522, 900) },
      { text: "Tap Personal Account(s).", image: shot("alat/4", 758, 900) },
      { text: "Tap Account Statements. Choose 1 January to today, and get the statement as a PDF.", image: shot("alat/5", 611, 900) },
    ],
  },
  { bank: "kuda", name: "Kuda", steps: [] },
  { bank: "gtb", name: "GTBank", steps: [] },
  { bank: "access", name: "Access", steps: [] },
];

/** "How do I get my statement?": pick your bank, then tap through its screenshots one step at a time. */
export default function StatementGuide() {
  const [open, setOpen] = useState(false);
  const [bank, setBank] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const guide = GUIDES.find((g) => g.bank === bank);
  const steps = guide?.steps ?? [];
  const close = () => setOpen(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-4 text-sm font-semibold text-debit underline underline-offset-4 focus-visible:outline-2">
        Don&apos;t have your statement yet? See how to get it
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal
            aria-label="How to get your bank statement"
            onKeyDown={(e) => e.key === "Escape" && close()}
            onClick={close}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end bg-ink/60 sm:items-center sm:justify-center"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ y: 60 }}
              animate={{ y: 0 }}
              exit={{ y: 60 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-paper p-6 text-ink sm:max-w-md sm:rounded-3xl dark:bg-night dark:text-paper"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-3xl uppercase">Get your statement</h2>
                <button autoFocus onClick={close} className="rounded-full px-3 py-1 font-mono text-sm underline focus-visible:outline-2">
                  Close
                </button>
              </div>

              <p className="mt-1 text-sm opacity-70">Which bank is it from?</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {GUIDES.map((g) => (
                  <button
                    key={g.bank}
                    onClick={() => { setBank(g.bank); setStep(0); }}
                    aria-pressed={bank === g.bank}
                    className={`flex items-center gap-2 rounded-full border-2 py-1 pr-3 pl-1 text-sm font-semibold focus-visible:outline-2 ${
                      bank === g.bank ? "border-debit bg-debit text-paper" : "border-current/20"
                    } ${ICONS[g.bank] ? "" : "pl-3"}`}
                  >
                    {ICONS[g.bank] && (
                      <Image src={ICONS[g.bank]} alt="" width={28} height={28} unoptimized className="size-7 rounded-full bg-white object-contain" />
                    )}
                    {g.name}
                  </button>
                ))}
              </div>

              {guide && !steps.length && (
                <p className="mt-6 rounded-2xl bg-current/5 p-4 text-sm">
                  A {guide.name} guide is coming soon. Meanwhile, look for <strong>Statement</strong> in the app&apos;s menu,
                  and get a PDF from 1 January to today.
                </p>
              )}

              {steps.length > 0 && (
                <div className="mt-6">
                  <p className="font-mono text-xs tracking-wide uppercase opacity-60">
                    Step {step + 1} of {steps.length}
                  </p>
                  <AnimatePresence mode="wait">
                    <motion.div key={`${bank}-${step}`} initial={{ x: 24, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -24, opacity: 0 }}>
                      <p className="mt-1 min-h-12 text-lg leading-snug font-semibold">{steps[step].text}</p>
                      {steps[step].image && (
                        <div className="mt-3 rounded-2xl bg-[#141414] p-2">
                          <Image {...steps[step].image!} alt="" unoptimized className="mx-auto h-auto max-h-[45dvh] w-auto rounded-xl" />
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                  <div className="mt-4 flex gap-3">
                    <button
                      onClick={() => setStep(step - 1)}
                      disabled={step === 0}
                      className="flex-1 rounded-full border-2 border-current py-3 font-semibold disabled:opacity-30 focus-visible:outline-2"
                    >
                      Back
                    </button>
                    <button
                      onClick={() => (step === steps.length - 1 ? close() : setStep(step + 1))}
                      className="flex-1 rounded-full bg-debit py-3 font-semibold text-paper focus-visible:outline-4 focus-visible:outline-marker"
                    >
                      {step === steps.length - 1 ? "Got it" : "Next"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
