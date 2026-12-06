"use client";

import { toBlob } from "html-to-image";
import Image from "next/image";
import { useRef, useState } from "react";

import { Lottie, Rider } from "./effects";
import { bigSize, ICONS, Receipt, type Slide } from "./Slides";

/** A slide as a still image: final numbers, a still frame of the animation, no confetti, CashWrapped in the corner. 360×640 (9:16). */
function ShareCard({ slide, footer, fullNames }: { slide: Slide; footer: string; fullNames: boolean }) {
  const big = fullNames ? slide.big : (slide.firstName ?? slide.big);
  const icons = slide.icons?.filter((name) => ICONS[name]) ?? [];
  return (
    <div className={`@container relative flex h-[640px] w-[360px] flex-col overflow-hidden px-7 pt-12 pb-7 text-left ${slide.colors}`}>
      {slide.effect === "shuttlers" && <Lottie src="/animations/shuttlers-safety.json" frame={70} />}
      {slide.effect === "rider" && <Rider still />}
      <div className={`flex flex-1 flex-col ${slide.effect === "shuttlers" ? "justify-start" : "justify-center"}`}>
        {icons.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-3">
            {icons.map((name) => (
              <Image key={name} src={ICONS[name]} alt={name} width={80} height={80} unoptimized
                className="size-[72px] rounded-2xl bg-white object-contain" />
            ))}
          </div>
        )}
        {slide.logo && <Image src={slide.logo} alt="" width={300} height={80} unoptimized className={`mb-5 w-auto ${slide.tallLogo ? "h-28" : "h-11"}`} />}
        <p className="flex items-center gap-2 font-mono text-[11px] tracking-wide uppercase">
          {slide.tag && <span className="border border-current px-1 font-semibold">{slide.tag}</span>}
          <span className="opacity-80">{slide.alert}</span>
        </p>
        <h2
          className={`mt-3 font-display leading-[0.85] uppercase tabular-nums ${slide.receipt ? "text-marker" : ""}`}
          style={{ fontSize: bigSize(big) }}
        >
          {big}
        </h2>
        <div className="mt-4 text-base leading-snug">{slide.sub}</div>
        {slide.receipt && (
          <div className="torn mt-5 rotate-1 bg-paper px-4 pt-3 font-mono text-[10px] text-ink">
            <Receipt rows={slide.receipt} />
          </div>
        )}
      </div>
      <p className="font-mono text-[10px] tracking-wide uppercase opacity-70">{footer}</p>
    </div>
  );
}

/** Pick slides, turn them into images, then share (phones) or download (computers). */
export default function SharePicker({ slides, onClose }: { slides: Slide[]; onClose: () => void }) {
  const choices = slides.slice(1); // not the intro: "tap or swipe to keep going" makes no sense in a picture
  const footer = slides[0].alert;  // "CashWrapped · 1 Jan – 4 Dec 2026"
  const [picked, setPicked] = useState<number[]>([]);
  const [fullNames, setFullNames] = useState(false); // first names only by default: those people didn't agree to be posted
  const [images, setImages] = useState<File[] | null>(null); // made from the current picks, ready to share
  const [making, setMaking] = useState(false);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  const toggle = (i: number) => {
    setPicked(picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i]);
    setImages(null);
  };

  async function make() {
    setMaking(true);
    const made: File[] = [];
    for (const i of picked) {
      // 3× the card's size: 1080×1920, a phone screen / Instagram story
      const card = cards.current[i]!.firstElementChild as HTMLElement;
      await toBlob(card, { pixelRatio: 3 }); // iPhones leave pictures out of the first try; the second has them
      const blob = await toBlob(card, { pixelRatio: 3 });
      if (blob) made.push(new File([blob], `cashwrapped-${made.length + 1}.png`, { type: "image/png" }));
    }
    setImages(made);
    setMaking(false);
  }

  // Runs straight from a tap: iPhones only open the share sheet then, which is why making the images is a separate step
  function share() {
    if (!images) return;
    if (canShare && navigator.canShare?.({ files: images })) {
      navigator.share({ files: images, title: "My CashWrapped" }).catch(() => {}); // closing the share sheet is fine
      return;
    }
    for (const file of images) {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
  }

  const label = making
    ? "Making images…"
    : images
      ? `${canShare ? "Share" : "Download"} ${images.length === 1 ? "image" : `${images.length} images`}`
      : picked.length
        ? `Make ${picked.length === 1 ? "image" : `${picked.length} images`}`
        : "Pick slides to share";

  return (
    <div role="dialog" aria-modal aria-label="Share your slides" className="fixed inset-0 z-50 flex flex-col bg-ink text-paper">
      <div className="flex items-center justify-between px-6 pt-6 pb-3">
        <h2 className="font-display text-3xl uppercase">Share your slides</h2>
        <button onClick={onClose} className="rounded-full px-3 py-1 font-mono text-sm underline focus-visible:outline-2">
          Close
        </button>
      </div>
      <label className="mx-6 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={fullNames} onChange={(e) => { setFullNames(e.target.checked); setImages(null); }} />
        Show full names (off: first names only)
      </label>

      <div className="flex flex-1 flex-wrap content-start justify-center gap-2 overflow-y-auto px-4 py-5 sm:gap-3">
        {choices.map((slide, i) => {
          const order = picked.indexOf(i);
          return (
            <button
              key={i}
              onClick={() => toggle(i)}
              aria-pressed={order >= 0}
              aria-label={`${slide.alert}: ${slide.firstName ?? slide.big}`}
              className={`relative h-[192px] w-[108px] shrink-0 overflow-hidden rounded-lg ring-offset-2 ring-offset-ink focus-visible:outline-2 ${
                order >= 0 ? "ring-4 ring-marker" : "opacity-70"
              }`}
            >
              {/* The real 360×640 card at 30%. Its first child is what becomes the image. */}
              <div ref={(el) => { cards.current[i] = el; }} className="pointer-events-none absolute top-0 left-0 origin-top-left scale-[0.3]">
                <ShareCard slide={slide} footer={footer} fullNames={fullNames} />
              </div>
              {order >= 0 && (
                <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-marker font-mono text-xs font-bold text-ink">
                  {order + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="px-6 pt-2 pb-6">
        <button
          onClick={images ? share : make}
          disabled={!picked.length || making}
          className="w-full rounded-full bg-marker py-3 font-semibold text-ink disabled:opacity-50 focus-visible:outline-4 focus-visible:outline-paper"
        >
          {label}
        </button>
      </div>
    </div>
  );
}
