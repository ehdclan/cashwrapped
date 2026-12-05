// Phone vibrations for taps, guesses and confetti.
// Android: the Vibration API. iPhone (iOS 18+): Safari has no Vibration API, but flipping a
// switch-style checkbox makes the phone tick, so we flip a hidden one. iPhones only allow it
// straight after a real tap, so call buzz() from tap/click/key handlers.

export const TICK = 10;
export const PARTY = [30, 60, 30, 60, 80];

let toggle: HTMLLabelElement | undefined;

export function buzz(pattern: number | number[] = TICK) {
  if ("vibrate" in navigator) {
    navigator.vibrate(pattern);
    return;
  }
  if (!toggle) {
    toggle = document.createElement("label");
    toggle.ariaHidden = "true";
    toggle.style.display = "none";
    toggle.innerHTML = '<input type="checkbox" switch>';
    document.body.append(toggle);
  }
  toggle.click(); // one tick: iPhones can't play a pattern
}
