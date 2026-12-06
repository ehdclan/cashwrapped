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
    thing(2500, "Shuttlers ride to work", "Shuttlers rides to work"),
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

// How roasted people want to be: they pick on the screen before the slides.
export type Tone = "soft" | "honest" | "roast" | "pidgin";
let tone: Tone = "honest";
export const setTone = (chosen: Tone) => {
  tone = chosen;
};
type Line = string | (() => string);
/** One line in the chosen tone (an honest one if that tone has none). */
const by = (lines: Partial<Record<Tone, Line[]>> & { honest: Line[] }) => pick(lines[tone] ?? lines.honest);

/** " 6 7 🤷" when a number is 6 or 7 or has 67 in it (the meme). Empty otherwise. */
const sixSeven = (n: number) => (/^[67]$|67/.test(String(Math.round(n))) ? " 6 7 🤷" : "");

export const plural = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

// These all run once per Wrapped (see buildSlides), so a slide keeps its words when you swipe back to it.
// The big text on a slide comes first, then the line: "₦771,746" + " went on food. ..."

export const intro = () =>
  by({
    honest: [
      "oya, let's see where your money went. Tap or swipe to keep going.",
      "your year in money is ready. Tap or swipe to see it.",
      "grab a drink. Your money has stories to tell. Tap or swipe to start.",
    ],
    soft: [
      "take a deep breath. This is your year in money, no judgement. Tap or swipe to start.",
      "welcome! Let's look back at your year together. Tap or swipe to begin.",
    ],
    roast: [
      "we've seen your statement. We need to talk. Tap or swipe if you're brave.",
      "your bank app has been hiding things from you. Tap or swipe to find out.",
    ],
    pidgin: [
      "oya come see where your money waka go. Tap or swipe make we start.",
      "e don land! Your money get gist for you. Tap or swipe.",
    ],
  });

/** "account" or "accounts", depending on how many statements they uploaded */
export const accountWord = (accounts: number) => (accounts === 1 ? "account" : "accounts");

export const spent = (total: number, accounts: number) =>
  `left your ${accountWord(accounts)}. ` +
  (total < 200_000
    ? pick(["Your wallet survived the year!", "Light spender! Your wallet thanks you.", "Very calm year. Respect!", "Lowkey frugal. We clock it!"])
    : by({
        honest: [
          () => `That's ${inThings(total, "big")}!`,
          () => `That could have bought ${inThings(total, "big")}!`,
          () => `Enough for ${inThings(total, "big")}!`,
          () => `In other words: ${inThings(total, "big")}!`,
        ],
        soft: [
          () => `That's ${inThings(total, "big")}. You lived your life, and that's okay!`,
          () => `Enough for ${inThings(total, "big")}. Every naira had a purpose.`,
        ],
        roast: [
          () => `That's ${inThings(total, "big")}. And what do you have to show for it?`,
          () => `You could have bought ${inThings(total, "big")}. Instead: vibes.`,
        ],
        pidgin: [
          () => `E reach ${inThings(total, "big")}! Money no dey gree stay with you.`,
          () => `Na ${inThings(total, "big")} be that o!`,
        ],
      }));

export const received = (kept: number) =>
  kept >= 0
    ? by({
        honest: [
          `came in. You kept ${naira(kept)} more than you spent. Steady!`,
          `came in. That's ${naira(kept)} more than went out. Saver of the year!`,
          `came in, ${naira(kept)} more than you spent. Your future self says thank you!`,
        ],
        soft: [`came in. You kept ${naira(kept)} more than you spent. Proud of you!`],
        roast: [
          `came in. You kept ${naira(kept)}. Don't let it go to your head.`,
          `came in, ${naira(kept)} more than you spent. Suspiciously responsible.`,
        ],
        pidgin: [`enter. You save ${naira(kept)} pass wetin you spend. Correct person!`],
      })
    : by({
        honest: [
          `came in. You spent ${naira(-kept)} more than that. Who is funding this lifestyle?`,
          `came in, but ${naira(-kept)} more went out. Make it make sense!`,
        ],
        soft: [`came in, and ${naira(-kept)} more went out. Next year will be kinder!`],
        roast: [
          `came in. You spent ${naira(-kept)} more than that. Are you funding the economy alone?`,
          `came in. ${naira(-kept)} more went out. Bold. Very bold.`,
        ],
        pidgin: [
          `enter, but ${naira(-kept)} pass am comot. Who dey sponsor you?`,
          `enter. Your spending beat am by ${naira(-kept)}. Na wa o!`,
        ],
      });

export const topSent = (amount: number, times: number) =>
  `got the most money from you: ${naira(amount)}. ` +
  (times === 1
    ? pick(["One transfer. One big one.", "Just one transfer, but what a transfer!", "One alert. They still remember it."])
    : `${plural(times, "transfer")}. ` +
      by({
        honest: ["They should be sending you a thank-you card!", "Your bank app autofills their name by now!", "Main character in their life, fr.", "Their favourite sponsor. Clock it!"],
        soft: ["They're lucky to have you!", "You really show up for them."],
        roast: ["Do they even say thank you?", "At this point, list them as a dependant.", "Down bad for this one, no cap."],
        pidgin: ["If them no pick your call, ehn!", "Na you dey run their account!"],
      }));

export const topReceived = (amount: number, times: number) =>
  `sent you the most money: ${naira(amount)}. ` +
  (times >= 10
    ? pick(["Na your person be that. Keep them close!", "Your personal sponsor! Protect them at all costs!", "Consistent! Nobody shows up like them.", "They understood the assignment!"])
    : pick(["Remember them at Christmas!", "Send them a thank-you voice note!", "Add them to your prayer list!"]));

export const biggestDay = (amount: number) =>
  `You spent ${naira(amount)} in one day. ` +
  (amount >= 1_000_000
    ? by({
        honest: ["Whatever happened, we hope it was worth it!", () => `That's ${inThings(amount, "big")} in 24 hours!`, "Caught in 4K by your bank statement."],
        soft: ["Big days happen. We hope it was a good one!"],
        roast: ["Your bank app needed a minute to recover.", "Who hurt you that day?", "Minus 1000 aura for that day.", "Chat, is this real?"],
        pidgin: ["Wetin happen that day sef?", "That day, money no get brake!"],
      })
    : by({
        honest: ["Big day, small damage.", () => `That's ${inThings(amount, "food")} in one day!`],
        soft: ["Even your biggest day was gentle."],
        roast: ["Your 'big day' is cute.", "That's it? We expected chaos.", "It's giving… mid."],
        pidgin: ["Na enjoyment you take am, abi?"],
      }));

export const biggestMonth = (month: string, amount: number) =>
  `was your most expensive month: ${naira(amount)}. ` +
  by({
    honest: [`${month} did not come to play!`, () => `That's ${inThings(amount, "big")} in one month!`, `${month} was giving main character.`],
    soft: [`${month} was a big month, and you got through it!`],
    roast: [`${month}, why?!`, `${month} took your money and didn't say thank you.`, `${month} said 'let him cook', and you cooked your account.`],
    pidgin: [`${month} carry your money go!`, `${month} no dey play at all!`],
  });

export const food = (amount: number) =>
  `went on food. That's ${inThings(amount, "food")}! ` +
  by({
    honest: ["Your stomach ran this economy.", "Mama Put should name a dish after you.", "You ate good. Literally!", "Your belle ate and left no crumbs.", "Foodie era: activated. Clock it!"],
    soft: ["You fed yourself well. That's self-care!"],
    roast: ["Your kitchen is just for decoration.", "Cooking is free, you know.", "Touch a pot, bestie.", "Delulu if you think you cook."],
    pidgin: ["Your belle is fully sponsored!", "Mama Put go miss you if you comot Lagos."],
  });

export const charges = (amount: number, interest: number, accounts: number) =>
  `quietly went to your ${accounts === 1 ? "bank" : "banks"}: stamp duty, VAT, SMS alerts, transfer fees. ` +
  (amount >= 100
    ? `That's ${inThings(amount, "small")} ` + pick(["you'll never see again!", "gone, just like that!", "the bank quietly ate!", "the bank ate and left no crumbs!"])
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
  "Correct! Your bank should hire you.", "You ate. No crumbs.", "Clock it! You knew all along.",
];
const TOO_LOW_BY: Partial<Record<Tone, string[]>> = {
  soft: ["It's a bit more, and that's okay.", "A little higher, but you're fine!"],
  roast: ["Delusional. It's way more.", "Delulu is not the solulu. It's higher!", "You've been lying to yourself.", "Not even close. It's higher!"],
  pidgin: ["E pass that one o!", "Hold body, e high pass am!"],
};
const TOO_HIGH_BY: Partial<Record<Tone, string[]>> = {
  soft: ["Less than you thought. Lovely!"],
  roast: ["You expected disaster. It was only mild chaos."],
  pidgin: ["E no reach like that. Breathe!"],
};
const TOO_LOW = [
  "Reality hit harder.", "Ehn, sit down for this one.", "Your bank app has been keeping secrets.", "Oh dear. It's more!",
  "Hold your chest. It's higher!", "Who has been spending your money?!", "Chat, it's higher.",
];
const TOO_HIGH = ["Not that deep, bestie. It's less!", "Not as bad as you feared!", "Relax, it's less. Small win!", "You expected worse. Breathe!", "Better than you thought. Enjoy it!"];
const WRONG_PERSON = ["took the crown.", "collected more. Surprise!", "quietly beat them to it.", "was the real winner!"];
const one = (lines: string[], n: number) => lines[n % lines.length];
const first = (name: string) => name.split(" ")[0];

export const guessResult = (picked: number, answer: number, n: number) =>
  picked === roughly(answer)
    ? one(SPOT_ON, n)
    : `You guessed ${compact(picked)}.${sixSeven(picked / 10 ** Math.floor(Math.log10(Math.max(picked, 1)) - 1))} ${one(picked < answer ? (TOO_LOW_BY[tone] ?? TOO_LOW) : (TOO_HIGH_BY[tone] ?? TOO_HIGH), n)}`;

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
  Electricity: (amount) =>
    "went on electricity. " +
    pick(["NEPA, you're welcome!", "Your meter ate well this year!", () => `You could have bought ${inThings(amount, "food")} with that!`]),
  "Airtime & data": (amount) =>
    "went on airtime and data. " +
    pick([() => `That's ${inThings(amount, "data")}! Scrolling isn't free.`, "Your network provider loves you!", "Staying online is a lifestyle!", "Chronically online, and paying for it."]),
  "TV & subscriptions": () =>
    "went on TV and subscriptions. " +
    pick(["Netflix, DStv, Spotify… they all ate!", "Your remote control is fully funded!", "Auto-renew said thank you!", "Binge era never ended, fr."]),
  Transport: (amount) =>
    "went on getting around. " + pick([() => `That's ${inThings(amount, "rides")}!`, "Lagos traffic charged you rent!", "Shuttlers or Uber, the office still called you in!", "Your feet thank you!", "Uber lives rent-free in your head."]),
  "Online shopping": () =>
    "went on online shopping. " +
    pick(["Dispatch riders know your gate by now!", "Add to cart, checkout, repeat!", "Your doorbell works overtime!", "Add-to-cart is your love language. Clock it!"]),
  "Cash withdrawal": () =>
    "came out as cash. " + pick(["Where did it go? Only you know!", "Cash no dey tell story!", "The ATM was your best friend!"]),
  Gifts: () =>
    "went on gifts. " + pick(["Everybody's birthday was your business!", "Generous! People are lucky to know you.", "Santa who?"]),
  "Church & giving": () =>
    "went to church and giving. " + pick(["Heaven has your receipts!", "Your blessings are loading!", "Cheerful giver of the year!", "Blessings on God, no cap."]),
  Family: () => "went to family. " + pick(["That's love!", "Family first, always!", "Upkeep: delivered!"]),
  "Looking good": () =>
    "went on looking good. " + pick(["The drip wasn't free!", "Owambe-ready all year!", "Looking expensive, because it was!", "Slay budget: unlimited. Periodt!"]),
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
    `went to Bokku Mart in ${plural(times, "trip")}. ` + pick(["Cheap cheap adds up!", "Bokku! is your second home.", "Discount warrior!", "Bokku era. Clock it!"]),
  Glovo: (times) => `went to Glovo in ${plural(times, "order")}. ` + pick(["Who needs a kitchen?", "Glovo riders know your name!"]),
  Konga: (times) => `went to Konga in ${plural(times, "order")}. ` + pick(["Your doorbell is tired!", "Konga came through, again and again!"]),
  Jumia: (times) =>
    `went to Jumia in ${plural(times, "order")}. ` + pick(["Jumia dispatch riders know you by name!", "Black Friday was every Friday!"]),
  Temu: (times) =>
    `went to Temu in ${plural(times, "order")}. ` +
    pick(["Shop like a billionaire, wait like a pensioner!", "Your package is still somewhere in China. Clock it!", "Free gift? Nothing is free, bestie."]),
  AliExpress: (times) =>
    `went to AliExpress in ${plural(times, "order")}. ` +
    pick(["Expectation vs delivery: a whole saga.", "Six weeks of waiting, zero regrets!", "Customs officers know your name by now!"]),
  "Spar Market": (times) =>
    `went to Spar in ${plural(times, "trip")}. ` +
    pick(["You came for bread, left with a full trolley!", "Spar trolley pusher of the year!"]),
  "Domino's": (times) => `went to Domino's in ${plural(times, "order")}. ` + pick(["Pizza is a food group now!", "Extra cheese, extra spending!", "Pizza rent-free in your head."]),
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
  "The Place": (times) =>
    `went to The Place in ${plural(times, "order")}. ` + pick(["Your favourite place is literally The Place!", "Ofada rice and you: a love story."]),
  Yakoyo: (times) => `went to Yakoyo in ${plural(times, "visit")}. ` + pick(["Amala lover, certified!", "Ewedu, gbegiri, and no regrets."]),
  "Bukka Hut": (times) => `went to Bukka Hut in ${plural(times, "order")}. ` + pick(["Bukka vibes, restaurant prices!", "Swallow is your love language."]),
  "Ofada Boy": (times) => `went to Ofada Boy in ${plural(times, "order")}. ` + pick(["Ayamase is your personality now.", "That green pepper sauce has your heart!"]),
  "Amala Shitta": (times) => `went to Amala Shitta in ${plural(times, "visit")}. ` + pick(["Surulere's finest amala!", "You queue for amala like it's a concert."]),
  Filmhouse: cinema("Filmhouse"),
  "Genesis Cinemas": cinema("Genesis"),
  Silverbird: cinema("Silverbird"),
  NNPC: (times) => `went to NNPC ${plural(times, "time")}. ` + pick(["Fuel price no fit stop you!", "Your car drinks better than you!"]),
};

// ---- Insight slides (backend/wrapped.py finds the facts; frontend/app/insights.tsx lays them out).
// Each line follows the slide's big text.

export const payday = (days: number) =>
  "is how long your pay lasts: from payday until 90% of it is spent." + sixSeven(days) + " " +
  (days <= 10
    ? by({
        honest: ["Payday to broke-day in record time!", "Your salary has commitment issues.", "Salary said 'it's giving goodbye'."],
        soft: ["It goes fast, but it goes to things that matter."],
        roast: ["Your salary enters and exits like a guest at an owambe.", "Your account is basically a waiting room.", "Broke by the weekend. Clock it!", "Your salary ghosted you, bestie."],
        pidgin: ["Salary land, salary japa!", "Money enter, money waka."],
      })
    : by({
        honest: ["Your pay stretches. Budget boss!", "Budget slay. No notes."],
        soft: ["You make it last. That's discipline!"],
        roast: ["Okay, budget police. Relax small."],
        pidgin: ["You sabi manage money o!"],
      }));

export const nightOwl = (times: number) =>
  `${plural(times, "payment")} between midnight and 4am. ` +
  by({
    honest: ["What are you buying at that hour?", "The night is young, and so is your spending."],
    soft: ["Late nights happen. We get it."],
    roast: ["Nothing good is bought after midnight.", "Insomnia, but make it expensive.", "Midnight checkout? That's a red flag, bestie.", "Sleep is free. Just saying."],
    pidgin: ["Na night you dey do your shopping?", "Night crawler with alert!"],
  });

export const earlyBird = (times: number) =>
  `${plural(times, "payment")} between 5 and 8am. ` +
  by({
    honest: ["Up before the sun, spending before the traffic."],
    soft: ["Early riser! Productive and organised."],
    roast: ["Your money wakes up before you do."],
    pidgin: ["You dey wake before cock crow to spend money!"],
  });

export const peakHour = (times: number) =>
  `is when your money moves most: ${plural(times, "payment")} at that hour. ` +
  by({
    honest: ["Your wallet's rush hour.", "Set an alarm. Or don't."],
    soft: ["Everyone has their rhythm."],
    roast: ["Predictable. We could set our watches by you."],
    pidgin: ["That time na your spending o'clock!"],
  });

export const noSpend = (days: number, accounts: number) =>
  `without spending from your ${accountWord(accounts)}.${sixSeven(days)} ` +
  by({
    honest: ["Discipline! Or were you travelling?", "Your wallet had a holiday."],
    soft: ["A quiet stretch. Your wallet thanks you!"],
    roast: ["Were you broke, or just hiding?", "Even your bank was worried.", "Hibernation arc. We clock it."],
    pidgin: ["You hold your money tight like say na sweet!", "Your wallet rest small."],
  });

export const airtimeStreak = (days: number) =>
  `in a row buying airtime or data.${sixSeven(days)} ` +
  by({
    honest: ["Recharge, repeat.", "Ever considered a monthly plan?"],
    soft: ["Staying connected matters!"],
    roast: ["Have you heard of a monthly plan?", "₦200 at a time, like it's a lifestyle.", "Chronically online on a ₦200 budget. It's giving survival."],
    pidgin: ["Data finish, buy am again. Every day!", "Na small small you dey recharge."],
  });

export const favouriteDay = (day: string, amount: number) =>
  `are when your money moves most: ${naira(amount)} this year. ` +
  by({
    honest: [`${day} said: let's spend!`, `${day}s hit different. So does the debit alert.`, `${day}s are your whole personality. Clock it!`],
    soft: [`${day}s are your treat days.`],
    roast: [`${day} is your wallet's worst enemy.`],
    pidgin: [`Every ${day}, money must comot!`],
  });

export const holiday = (name: string, ratio: number) =>
  `You spent ${ratio}× your usual daily amount around ${name}. ` +
  by({
    honest: name === "Detty December" ? ["Detty December is undefeated.", "December said: enjoy, January will handle it."] : ["The holidays hit your account.", "Season of celebrating. And spending."],
    soft: ["Celebrations deserve it!"],
    roast: ["Festive season? More like festive bleeding.", "Your account did not celebrate.", "Your account said 'not the vibe'."],
    pidgin: ["Enjoyment no get budget!", "Owambe spirit catch your account."],
  });

export const circle = () =>
  "got money from you this year. " +
  by({
    honest: ["That's a whole community.", "You're basically a mini bank.", "Main character with a whole cast."],
    soft: ["You show up for a lot of people. That's beautiful."],
    roast: ["Everyone has your account number, apparently.", "Are you running for office?"],
    pidgin: ["Na you be the people's bank!", "Everybody don collect from you."],
  });

export const smallOften = (times: number, amount: number) =>
  `got ${plural(times, "small transfer")} from you, ${naira(amount)} altogether. ` +
  by({
    honest: ["Little drops make an ocean.", "Small amounts, big loyalty."],
    soft: ["Little gestures add up!"],
    roast: ["₦2k at a time, all year. They have you on subscription.", "They know exactly when to message.", "They clocked you as the soft touch. Clock it back!"],
    pidgin: ["Small small, e don turn big money!", "Them know say you no dey say no."],
  });

export const backAndForth = (sent: number, received: number) =>
  `You sent ${naira(sent)}, they sent ${naira(received)}. ` +
  (sent > received ? `On paper, they owe you ${naira(sent - received)}. ` : `You're ${naira(received - sent)} up. `) +
  by({
    honest: ["Money ping-pong champions!"],
    soft: ["That's what friends are for."],
    roast: ["Just open a joint account already."],
    pidgin: ["Una two dey run am like ajo!"],
  });

export const everyMonth = (months: number, of: number, amount: number, reason: string) =>
  `got money from you in ${months} of ${of} months: ${naira(amount)}. ` +
  (reason ? `Mostly for ${reason.toLowerCase()}. ` : "") +
  by({
    honest: ["Consistent. Like rent. Maybe it is rent."],
    soft: ["Reliable love, every month."],
    roast: ["They have you on direct debit. Emotionally."],
    pidgin: ["Every month, alert must land for them!"],
  });

export const betting = (staked: number, won: number) =>
  won >= staked
    ? `staked, and ${naira(won)} came back. You're actually up ${naira(won - staked)}! ` +
      by({ honest: ["Don't tell your bookie."], soft: ["Lucky year!"], roast: ["Enjoy it. It won't last."], pidgin: ["Odds whisperer! E dey happen!"] })
    : `staked. Only ${naira(won)} came back. ` +
      by({
        honest: [() => `That's ${inThings(staked - won, "food")} lost to "sure odds"!`, "Your bookie says thank you!"],
        soft: ["It's entertainment, as long as it stays fun."],
        roast: ["The house always wins. You are not the house.", "Sure odds, unsure money."],
        pidgin: ["OGBAFIA! Money don go.", "Na tomorrow you go win, abi?"],
      });

export const smallChange = (times: number, amount: number, fees: number) =>
  `payments under ₦500, ${naira(amount)} altogether.${sixSeven(times)} ` +
  (fees > 0 ? `Stamp duty and SMS alerts quietly took another ${naira(fees)}. ` : "") +
  by({
    honest: ["Small change, big habit."],
    soft: ["Every little thing counts!"],
    roast: ["The pure water economy, fully funded by you."],
    pidgin: ["Na small small money dey finish person!"],
  });

export const firstsLasts = () =>
  by({
    honest: ["From the first naira to the last, what a year."],
    soft: ["What a journey!"],
    roast: ["And it all went downhill from there."],
    pidgin: ["From start to finish, money no rest."],
  });

export const oneOff = () =>
  "was your biggest one-time payment: somewhere you paid just once all year. " +
  by({
    honest: ["What was that about?", "A one-time thing. Or was it?"],
    soft: ["Treat yourself, once."],
    roast: ["We have questions.", "Impulse buy of the year."],
    pidgin: ["Wetin you buy sef?", "Once and never again!"],
  });
