"use client";

export const TICK = 10;
export const PARTY = [30, 60, 30, 60, 80];

// Android: real vibration patterns. iPhones have no vibration API, so this does nothing there (see Switch).
export function buzz(pattern: number | number[] = TICK) {
  navigator.vibrate?.(pattern);
}

// iPhone (iOS 18+): flipping a switch-style checkbox makes the phone tick, but only when
// the person's own tap flips it. So this invisible switch goes inside a <label> they tap.
export function Switch() {
  return (
    <input type="checkbox" {...{ switch: "" }} aria-hidden tabIndex={-1}
      onClick={(e) => e.stopPropagation()} // so a button's onClick doesn't run twice
      className="invisible absolute size-px" />
  );
}

// For buttons: an invisible label over the whole button, so tapping the button flips the switch
export function Tick() {
  return (
    <label aria-hidden className="absolute inset-0 [-webkit-tap-highlight-color:transparent]">
      <Switch />
    </label>
  );
}