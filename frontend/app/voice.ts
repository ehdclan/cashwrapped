// Everything CashWrapped *says* lives here. Edit freely: it's copy, not logic.

export const naira = (amount: number, kobo = false) =>
  "₦" + amount.toLocaleString("en-NG", { minimumFractionDigits: kobo ? 2 : 0, maximumFractionDigits: kobo ? 2 : 0 });

/** Short amounts for guess buttons: ₦770K, ₦12.4M */
export const compact = (amount: number) =>
  "₦" + new Intl.NumberFormat("en-NG", { notation: "compact", maximumFractionDigits: 1 }).format(amount);

// ROUGH Lagos prices (late 2026) for "that's 130 50kg bags of rice". Update them when prices change; add more freely.
type Thing = { price: number; one: string; many: string };
const thing = (price: number, one: string, many = `${one}s`): Thing => ({ price, one, many });

const THINGS = {
  food: [
    thing(3000, "plate of jollof", "plates of jollof"),
    thing(4500, "shawarma"),
    thing(3000, "wrap of suya", "wraps of suya"),
    thing(2500, "plate of amala and ewedu", "plates of amala and ewedu"),
    thing(3500, "plate of pounded yam and egusi", "plates of pounded yam and egusi"),
    thing(4000, "bowl of pepper soup", "bowls of pepper soup"),
    thing(3500, "plate of bole and fish", "plates of bole and fish"),
    thing(5000, "plate of fried rice and chicken", "plates of fried rice and chicken"),
    thing(1200, "meat pie"),
    thing(2000, "Mama Put plate"),
  ],
  big: [
    thing(95_000, "50kg bag of rice", "50kg bags of rice"),
    thing(950_000, "PS5"),
    thing(2_600_000, "brand-new iPhone"),
    thing(120_000, "Tiger generator"),
    thing(1_800_000, "year of rent for a Yaba self-contain", "years of rent for a Yaba self-contain"),
    thing(1_500_000, "return ticket to Dubai", "return tickets to Dubai"),
    thing(180_000, "Lagos–Abuja flight"),
    thing(60_000, "set of aso-ebi", "sets of aso-ebi"),
    thing(22_000, "12.5kg gas refill"),
    thing(70_000, "full tank of fuel", "full tanks of fuel"),
    thing(6_500, "crate of eggs", "crates of eggs"),
  ],
  small: [
    thing(50, "sachet of pure water", "sachets of pure water"),
    thing(500, "pack of puff-puff", "packs of puff-puff"),
    thing(500, "bottle of Coke", "bottles of Coke"),
    thing(300, "Gala"),
    thing(1200, "loaf of Agege bread", "loaves of Agege bread"),
    thing(1000, "okada ride"),
  ],
  rides: [
    thing(800, "danfo ride"),
    thing(1000, "okada ride"),
    thing(500, "keke ride"),
    thing(700, "BRT trip"),
    thing(8000, "Bolt ride across Lagos", "Bolt rides across Lagos"),
    thing(8000, "bus ticket to Ibadan", "bus tickets to Ibadan"),
  ],
  data: [
    thing(1000, "1GB data bundle"),
    thing(4500, "10GB monthly plan"),
    thing(200, "midnight data plan"),
  ],
};

// Each kind is a shuffled pile we draw from, so a Wrapped never uses the same comparison twice
// (until the pile runs out). Shuffling with sort() isn't perfectly fair; for copy it doesn't matter.
const piles: Partial<Record<keyof typeof THINGS, Thing[]>> = {};

/** "130 50kg bags of rice": a random thing of this kind that the amount buys at least 2 of (if any does) */
function inThings(amount: number, kind: keyof typeof THINGS) {
  if (!piles[kind]?.length) piles[kind] = [...THINGS[kind]].sort(() => Math.random() - 0.5);
  const pile = piles[kind]!;
  const [{ price, one, many }] = pile.splice(Math.max(pile.findIndex((t) => amount / t.price >= 2), 0), 1);
  const count = Math.floor(amount / price);
  return `${count.toLocaleString()} ${count === 1 ? one : many}`;
}

/** One line at random. Lines that use inThings are written as functions, so only the picked one draws from a pile. */
const pick = (lines: (string | (() => string))[]) => {
  const line = lines[Math.floor(Math.random() * lines.length)];
  return typeof line === "function" ? line() : line;
};

const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

// These all run once per Wrapped (see buildSlides), so a slide keeps its words when you swipe back to it.
// The big text on a slide comes first, then the line: "₦771,746" + " went on food. ..."

export const intro = () =>
  pick([
    "oya, let's see where your money went. Tap or swipe to keep going.",
    "your year in money is ready. Tap or swipe to see it.",
    "e don land! Tap or swipe to see where your money went.",
    "grab a drink. Your money has stories to tell. Tap or swipe to start.",
  ]);

/** "account" or "accounts", depending on how many statements they uploaded */
export const accountWord = (accounts: number) => (accounts === 1 ? "account" : "accounts");

export const spent = (total: number, accounts: number) =>
  `left your ${accountWord(accounts)}. ` +
  (total < 200_000
    ? pick(["Your wallet survived the year!", "Light spender! Your wallet thanks you.", "Very calm year. Respect!"])
    : pick([
        () => `That's ${inThings(total, "big")}!`,
        () => `That could have bought ${inThings(total, "big")}!`,
        () => `Enough for ${inThings(total, "big")}!`,
        () => `In other words: ${inThings(total, "big")}!`,
      ]));

export const received = (kept: number) =>
  kept >= 0
    ? pick([
        `came in. You kept ${naira(kept)} more than you spent. Steady!`,
        `came in. That's ${naira(kept)} more than went out. Saver of the year!`,
        `came in, ${naira(kept)} more than you spent. Your future self says thank you!`,
      ])
    : pick([
        `came in. You spent ${naira(-kept)} more than that. Who is funding this lifestyle?`,
        `came in, but ${naira(-kept)} more went out. Make it make sense!`,
        `came in. Your spending beat it by ${naira(-kept)}. Na wa o!`,
      ]);

export const topSent = (amount: number, times: number) =>
  `got the most money from you: ${naira(amount)}. ` +
  (times === 1
    ? pick(["One transfer. One big one.", "Just one transfer, but what a transfer!", "One alert. They still remember it."])
    : `${plural(times, "transfer")}. ` +
      pick([
        "If they don't pick your call, ehn!",
        "They should be sending you a thank-you card!",
        "Your bank app autofills their name by now!",
        "Na you dey run their account!",
      ]));

export const topReceived = (amount: number, times: number) =>
  `sent you the most money: ${naira(amount)}. ` +
  (times >= 10
    ? pick(["Na your person be that. Keep them close!", "Your personal sponsor! Protect them at all costs!", "Consistent! Nobody shows up like them."])
    : pick(["Remember them at Christmas!", "Send them a thank-you voice note!", "Add them to your prayer list!"]));

export const biggestDay = (amount: number) =>
  `You spent ${naira(amount)} in one day. ` +
  (amount >= 1_000_000
    ? pick([
        "Whatever happened, we hope it was worth it!",
        () => `That's ${inThings(amount, "big")} in 24 hours!`,
        "Your bank app needed a minute to recover!",
      ])
    : pick(["Big day, small damage.", () => `That's ${inThings(amount, "food")} in one day!`, "Na enjoyment you take am, abi?"]));

export const biggestMonth = (month: string, amount: number) =>
  `was your most expensive month: ${naira(amount)}. ` +
  pick([
    `${month} did not come to play!`,
    `${month} carried your money go!`,
    () => `That's ${inThings(amount, "big")} in one month!`,
    `${month}, why?!`,
  ]);

export const food = (amount: number) =>
  `went on food. That's ${inThings(amount, "food")}! ` +
  pick(["Your stomach ran this economy.", "Your belle is fully sponsored!", "Mama Put should name a dish after you.", "You ate good. Literally!"]);

export const charges = (amount: number, interest: number, accounts: number) =>
  `quietly went to your ${accounts === 1 ? "bank" : "banks"}: stamp duty, VAT, SMS alerts, transfer fees. ` +
  (amount >= 100
    ? `That's ${inThings(amount, "small")} ` + pick(["you'll never see again!", "gone, just like that!", "the bank quietly chopped!"])
    : "Small, but it adds up.") +
  (interest > amount
    ? pick([" But your savings earned more than that in interest. You won this round!", " But your interest paid it all back. Who's laughing now?"])
    : interest > 0
      ? pick([` Your savings earned ${naira(interest)} back. Small consolation.`, ` At least interest brought ${naira(interest)} back.`])
      : "");

export const note = (word: string, times: number) =>
  `You typed it ${plural(times, "time")}. ` +
  (/offering|tithe|seed|church/i.test(word)
    ? pick(["Heaven has your receipts 🙏", "Your pastor knows your account number by heart.", "Blessings loading!"])
    : /food|shawarma|chicken|rice|cake|suya/i.test(word)
      ? pick(["Your stomach is the real CEO.", "We see where your heart is. It's in your belle.", "Food first, everything else later!"])
      : pick(["It's practically your signature now.", "Your keyboard types it by itself!", "Trademark it already!"]));

// A few lines per personality (the names come from PERSONALITIES in backend/wrapped.py)
const TAGLINES: Record<string, string[]> = {
  "The Swipe Lord": ["Your card did more cardio than you this year.", "POS machines light up when you walk in."],
  "The Foodie": ["Your stomach ran this economy.", "Every restaurant in your area knows your order."],
  "Add-to-Cart Champion": ["Dispatch riders know your address by heart.", "Your cart is never empty. Neither is your doorstep."],
  "Always on the Move": ["Uber and Bolt drivers should send you a Christmas card.", "Lagos traffic knows you personally."],
  "The Binge Watcher": ["Netflix and DStv knew you'd always come back.", "Just one more episode. All year."],
  "Always Online": ["Your data never finished. Your money did.", "Offline? You don't know her."],
  "Keeper of the Light": ["NEPA took light. You bought it back.", "Your meter number is your second phone number."],
  "Responsible Adult": ["Bills paid. Lights on. Parents proud.", "Adulting? You did it with receipts."],
  "Cash is King": ["You still trust paper money. Respect.", "ATMs know your face."],
  "The Cheerful Giver": ["Heaven has your receipts.", "Your giving is louder than your spending."],
  "The Generous One": ["Everybody's birthday was your expense.", "If gifting was a sport, you'd have gold."],
  "Family First": ["Upkeep, upkeep, upkeep. Family is everything.", "Black tax? No. Family love."],
  "The Village Bank": ["People borrowed from you like you're a microfinance bank.", "Your interest rate? Friendship."],
  "The Drip Lord": ["Your outfits had a budget. A big one.", "Owambe-ready, all year round."],
  "Home Keeper": ["Your house got more upgrades than your phone.", "Home sweet (expensive) home."],
  "Home Improver": ["Your house got more upgrades than your phone."],
  "The Odds Whisperer. OGBAFIA!": ["Every weekend, a new prophecy.", "One more game, then you'll stop. Sure."],
  "The Plug": ["Money flowed through you to everybody. You're the plug.", "Everybody's money passed through your hands."],
};
export const tagline = (personality: string) =>
  pick(TAGLINES[personality] ?? ["That's your year. Screenshot it before you go."]);

/** Round to 2 significant figures, so every guess button looks alike: ₦12M, not ₦12.4M */
export const roughly = (amount: number) => Number(amount.toPrecision(2));

// Reactions to a guess. `n` (the slide number) picks one, so the same line doesn't come back every time.
const SPOT_ON = [
  "Spot on! You know your money.", "Exactly right! Are you secretly an accountant?", "Bullseye! Nothing escapes you.",
  "Correct! Your bank should hire you.",
];
const TOO_LOW = [
  "Reality hit harder.", "Ehn, sit down for this one.", "Your bank app has been keeping secrets.", "Oh dear. It's more!",
  "Hold your chest. It's higher!", "Who has been spending your money?!",
];
const TOO_HIGH = ["Not as bad as you feared!", "Relax, it's less. Small win!", "You expected worse. Breathe!", "Better than you thought. Enjoy it!"];
const WRONG_PERSON = ["took the crown.", "collected more. Surprise!", "quietly beat them to it.", "was the real winner!"];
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
    "went to betting. " +
    (amount < 20_000
      ? pick(["Small stakes. Discipline!", "You dey play am small small. Wise!", "Barely a bet. Respect the restraint!"])
      : pick([
          () => `That's ${inThings(amount, "food")} on "sure odds"!`,
          () => `That could have been ${inThings(amount, "big")}!`,
          "Your bookie says thank you!",
        ])),
  Electricity: (amount) =>
    "went on electricity. " +
    pick(["NEPA, you're welcome!", "Your meter ate well this year!", () => `You could have bought ${inThings(amount, "food")} with that!`]),
  "Airtime & data": (amount) =>
    "went on airtime and data. " +
    pick([() => `That's ${inThings(amount, "data")}! Scrolling isn't free.`, "Your network provider loves you!", "Staying online is a lifestyle!"]),
  "TV & subscriptions": () =>
    "went on TV and subscriptions. " +
    pick(["Netflix, DStv, Spotify… they all ate!", "Your remote control is fully funded!", "Auto-renew said thank you!"]),
  Transport: (amount) =>
    "went on getting around. " + pick([() => `That's ${inThings(amount, "rides")}!`, "Lagos traffic charged you rent!", "Your feet thank you!"]),
  "Online shopping": () =>
    "went on online shopping. " +
    pick(["Dispatch riders know your gate by now!", "Add to cart, checkout, repeat!", "Your doorbell works overtime!"]),
  "Cash withdrawal": () =>
    "came out as cash. " + pick(["Where did it go? Only you know!", "Cash no dey tell story!", "The ATM was your best friend!"]),
  Gifts: () =>
    "went on gifts. " + pick(["Everybody's birthday was your business!", "Generous! People are lucky to know you.", "Santa who?"]),
  "Church & giving": () =>
    "went to church and giving. " + pick(["Heaven has your receipts!", "Your blessings are loading!", "Cheerful giver of the year!"]),
  Family: () => "went to family. " + pick(["That's love!", "Family first, always!", "Upkeep: delivered!"]),
  "Looking good": () =>
    "went on looking good. " + pick(["The drip wasn't free!", "Owambe-ready all year!", "Looking expensive, because it was!"]),
};

// Big Nigerian brands that get their own slide (names come from MERCHANTS in backend/wrapped.py)
// 2026's blockbusters: Spider-Man: Brand New Day and The Odyssey packed cinemas
function cinema(name: string) {
  return (times: number) =>
    `went to ${name} ${plural(times, "time")}. ` +
    pick([
      "Spider-Man: Brand New Day, then The Odyssey. You did the summer properly!",
      "Your spidey sense said: buy the large popcorn.",
      "The Odyssey was three hours. Your popcorn lasted ten minutes.",
      "Nolan, Spidey, and you in the middle seat!",
      "Popcorn budget is a lifestyle!",
    ]);
}

export const MERCHANT_LINES: Record<string, (times: number) => string> = {
  Chowdeck: (times) =>
    `went to Chowdeck in ${plural(times, "order")}. ` +
    pick(["Your rider knows your gate colour!", "Who needs a kitchen anyway?", "Chowdeck should give you shares!"]),
  "Bokku Mart": (times) =>
    `went to Bokku Mart in ${plural(times, "trip")}. ` + pick(["Cheap cheap adds up!", "Bokku! is your second home.", "Discount warrior!"]),
  Glovo: (times) => `went to Glovo in ${plural(times, "order")}. ` + pick(["Who needs a kitchen?", "Glovo riders know your name!"]),
  Konga: (times) => `went to Konga in ${plural(times, "order")}. ` + pick(["Your doorbell is tired!", "Konga came through, again and again!"]),
  Jumia: (times) =>
    `went to Jumia in ${plural(times, "order")}. ` + pick(["Jumia dispatch riders know you by name!", "Black Friday was every Friday!"]),
  "Spar Market": (times) =>
    `went to Spar in ${plural(times, "trip")}. ` +
    pick(["You came for bread, left with a full trolley!", "Spar trolley pusher of the year!"]),
  "Domino's": (times) => `went to Domino's in ${plural(times, "order")}. ` + pick(["Pizza is a food group now!", "Extra cheese, extra spending!"]),
  KFC: (times) =>
    `went to KFC in ${plural(times, "order")}. ` +
    pick(["Your Streetwise combo is basically a subscription!", "Finger lickin' spending!"]),
  Jendol: (times) => `went to Jendol in ${plural(times, "trip")}. ` + pick(["Ikorodu's finest!", "Jendol staff should greet you by name!"]),
  Ebeano: (times) => `went to Ebeano in ${plural(times, "trip")}. ` + pick(["Lekki shopping bags everywhere!", "Ebeano loyalty card on fire!"]),
  Shoprite: (times) => `went to Shoprite in ${plural(times, "trip")}. ` + pick(["You came for one thing...", "Mall rat certified!"]),
  // Includes Pie Express: Food Concepts owns both, and its name often shows instead
  "Chicken Republic": (times) =>
    `went to Chicken Republic and Pie Express in ${plural(times, "order")}. ` +
    pick(["Refuel meal enjoyer!", "Citizen of the Republic!", "Chicken in one hand, meat pie in the other!"]),
  Filmhouse: cinema("Filmhouse"),
  "Genesis Cinemas": cinema("Genesis"),
  Silverbird: cinema("Silverbird"),
  NNPC: (times) => `went to NNPC ${plural(times, "time")}. ` + pick(["Fuel price no fit stop you!", "Your car drinks better than you!"]),
};
