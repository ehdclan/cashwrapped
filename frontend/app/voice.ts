// Everything CashWrapped *says* lives here. Edit freely: it's copy, not logic.

export const naira = (amount: number, kobo = false) =>
  "₦" + amount.toLocaleString("en-NG", { minimumFractionDigits: kobo ? 2 : 0, maximumFractionDigits: kobo ? 2 : 0 });

/** Short amounts for guess buttons: ₦770K, ₦12.4M */
export const compact = (amount: number) =>
  "₦" + new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 }).format(amount);

// Rough Lagos prices for "that's X plates of jollof". Update them when prices change.
const THINGS = {
  jollof: { price: 2500, one: "plate of jollof", many: "plates of jollof" },
  rice: { price: 95000, one: "50kg bag of rice", many: "50kg bags of rice" },
  danfo: { price: 800, one: "danfo ride", many: "danfo rides" },
  data: { price: 1000, one: "1GB data bundle", many: "1GB data bundles" },
};

const inThings = (amount: number, thing: keyof typeof THINGS) => {
  const { price, one, many } = THINGS[thing];
  const count = Math.floor(amount / price);
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
};

const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

export const intro = "oya, let's see where your money went. Tap or swipe to keep going.";

/** "account" or "accounts", depending on how many statements they uploaded */
export const accountWord = (accounts: number) => (accounts === 1 ? "account" : "accounts");

export const spent = (total: number, accounts: number) =>
  total < 200_000
    ? `left your ${accountWord(accounts)}. Your wallet survived the year!`
    : `left your ${accountWord(accounts)}. That's ${inThings(total, "rice")}!`;

export const received = (kept: number) =>
  kept >= 0
    ? `came in. You kept ${naira(kept)} more than you spent. Steady!`
    : `came in. You spent ${naira(-kept)} more than that. Who is funding this lifestyle?`;

export const topSent = (amount: number, times: number) =>
  `got the most money from you: ${naira(amount)}. ` +
  (times === 1 ? "One transfer. One big one." : `${plural(times, "transfer")}. If they don't pick your call, ehn!`);

export const topReceived = (amount: number, times: number) =>
  `sent you the most money: ${naira(amount)}. ` +
  (times >= 10 ? "Na your person be that. Keep them close!" : "Remember them at Christmas!");

export const biggestDay = (amount: number) =>
  `You spent ${naira(amount)} in one day. ` +
  (amount >= 1_000_000 ? "Whatever happened, we hope it was worth it!" : "Big day, small damage.");

export const biggestMonth = (month: string, amount: number) =>
  `was your most expensive month: ${naira(amount)}. ${month} did not come to play!`;

export const food = (amount: number) =>
  `went on food. That's ${inThings(amount, "jollof")}! Your stomach ran this economy.`;

export const charges = (amount: number, interest: number, accounts: number) =>
  `quietly went to your ${accounts === 1 ? "bank" : "banks"}: stamp duty, VAT, SMS alerts, transfer fees. ` +
  (amount >= THINGS.jollof.price
    ? `That's ${inThings(amount, "jollof")} you'll never taste!`
    : `That's ${inThings(amount, "danfo")} gone.`) +
  (interest > amount
    ? " But your savings earned more than that in interest. You won this round!"
    : interest > 0
      ? ` Your savings earned ${naira(interest)} back. Small consolation.`
      : "");

export const note = (word: string, times: number) =>
  `You typed it ${plural(times, "time")}. ` +
  (/offering|tithe|seed|church/i.test(word)
    ? "Heaven has your receipts 🙏"
    : /food|shawarma|chicken|rice|cake|suya/i.test(word)
      ? "Your stomach is the real CEO."
      : "It's practically your signature now.");

// One line per personality (the names come from PERSONALITIES in backend/wrapped.py)
const TAGLINES: Record<string, string> = {
  "The Swipe Lord": "Your card did more cardio than you this year.",
  "The Foodie": "Your stomach ran this economy.",
  "Add-to-Cart Champion": "Dispatch riders know your address by heart.",
  "Always on the Move": "Uber and Bolt drivers should send you a Christmas card.",
  "The Binge Watcher": "Netflix and DSTV knew you'd always come back.",
  "Always Online": "Your data never finished. Your money did.",
  "Keeper of the Light": "NEPA took light. You bought it back.",
  "Responsible Adult": "Bills paid. Lights on. Parents proud.",
  "Cash is King": "You still trust paper money. Respect.",
  "The Cheerful Giver": "Heaven has your receipts.",
  "The Generous One": "Everybody's birthday was your expense.",
  "Family First": "Upkeep, upkeep, upkeep. Family is everything.",
  "The Village Bank": "People borrowed from you like you're a microfinance bank.",
  "The Drip Lord": "Your outfits had a budget. A big one.",
  "Home Keeper": "Your house got more upgrades than your phone.",
  "Home Improver": "Your house got more upgrades than your phone.",
  "The Odds Whisperer. OGBAFIA!": "Every weekend, a new prophecy.",
  "The Plug": "Money flowed through you to everybody. You're the plug.",
};
export const tagline = (personality: string) =>
  TAGLINES[personality] ?? "That's your year. Screenshot it before you go.";

/** Round to 2 significant figures, so every guess button looks alike: ₦12M, not ₦12.4M */
export const roughly = (amount: number) => Number(amount.toPrecision(2));

// Reactions to a guess. `n` (the slide number) picks one, so the same line doesn't come back every time.
const SPOT_ON = ["Spot on! You know your money.", "Exactly right! Are you secretly an accountant?", "Bullseye! Nothing escapes you."];
const TOO_LOW = ["Reality hit harder.", "Ehn, sit down for this one.", "Your bank app has been keeping secrets.", "Oh dear. It's more!"];
const TOO_HIGH = ["Not as bad as you feared!", "Relax, it's less. Small win!", "You expected worse. Breathe!"];
const WRONG_PERSON = ["took the crown.", "collected more. Surprise!", "quietly beat them to it."];
const one = (lines: string[], n: number) => lines[n % lines.length];
const first = (name: string) => name.split(" ")[0];

export const guessResult = (picked: number, answer: number, n: number) =>
  picked === roughly(answer)
    ? one(SPOT_ON, n)
    : `You guessed ${compact(picked)}. ${one(picked < answer ? TOO_LOW : TOO_HIGH, n)}`;

export const personResult = (picked: string, answer: string, n: number) =>
  picked === answer ? one(SPOT_ON, n) : `Not ${first(picked)}! ${first(answer)} ${one(WRONG_PERSON, n)}`;

/** Four choices for a guess: the real answer plus three wrong ones, smallest first. */
export function choices(answer: number) {
  // Which wrong answers we use depends on the amount, so the right one isn't always in the same spot
  const sets = [[0.4, 0.65, 1.8], [0.55, 1.5, 2.4], [0.25, 0.5, 0.75], [1.3, 1.7, 2.5]];
  const wrong = sets[Math.floor(answer) % 4].map((m) => roughly(answer * m));
  return [...wrong, roughly(answer)].sort((a, b) => a - b);
}

// One slide each for these categories when they show up (at most 6, top of this list first).
// The line follows the big amount.
export const SPOTLIGHTS: Record<string, (amount: number) => string> = {
  Betting: (amount) =>
    amount < 20_000
      ? "went to betting. Small stakes. Discipline!"
      : `went to betting. That's ${inThings(amount, "jollof")} on "sure odds"!`,
  Electricity: () => "went on electricity tokens. NEPA, you're welcome!",
  "Airtime & data": (amount) => `went on airtime and data. That's ${inThings(amount, "data")}! Scrolling isn't free.`,
  "TV & subscriptions": () => "went on TV and subscriptions. Netflix, DStv, Spotify… they all ate!",
  Transport: (amount) => `went on getting around. That's ${inThings(amount, "danfo")}!`,
  "Online shopping": () => "went on online shopping. Dispatch riders know your gate by now!",
  "Cash withdrawal": () => "came out as cash. Where did it go? Only you know!",
  Gifts: () => "went on gifts. Everybody's birthday was your business!",
  "Church & giving": () => "went to church and giving. Heaven has your receipts!",
  Family: () => "went to family. That's love!",
  "Looking good": () => "went on looking good. The drip wasn't free!",
};

// Big Nigerian brands that get their own slide (names come from MERCHANTS in backend/wrapped.py)
export const MERCHANT_LINES: Record<string, (times: number) => string> = {
  Chowdeck: (times) => `went to Chowdeck in ${plural(times, "order")}. Your rider knows your gate colour!`,
  "Bokku Mart": (times) => `went to Bokku Mart in ${plural(times, "trip")}. Cheap cheap adds up!`,
  Glovo: (times) => `went to Glovo in ${plural(times, "order")}. Who needs a kitchen?`,
  Konga: (times) => `went to Konga in ${plural(times, "order")}. Your doorbell is tired!`,
  Jumia: (times) => `went to Jumia in ${plural(times, "order")}. Jumia dispatch riders know you by name!`,
  "Spar Market": (times) => `went to Spar in ${plural(times, "trip")}. You came for bread, left with a full trolley!`,
  "Domino's": (times) => `went to Domino's in ${plural(times, "order")}. Pizza is a food group now!`,
  KFC: (times) => `went to KFC in ${plural(times, "order")}. Your Streetwise combo is basically a subscription!`,
};
