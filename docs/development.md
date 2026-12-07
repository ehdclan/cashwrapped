# Development

How the code is laid out, and how to test and change it. To run the app, see the
[README](../README.md#run-the-app-on-your-computer).

## Project layout

```
cashwrapped/
├── backend/                  FastAPI server, Python 3.13, managed with uv
│   ├── api.py                The endpoints, upload limits, rate limit
│   ├── isolate.py            Reads each statement in a child process, with memory and time limits
│   ├── statements.py         One PDF reader for each bank
│   ├── categorize.py         Category rules and own-account filtering
│   ├── wrapped.py            Totals, merchants, and insight checks
│   ├── explore.py            Prints a masked first page of a new statement
│   ├── make_demo.py          Makes the made-up year for the demo button
│   ├── Dockerfile            The server's container image, for Cloud Run
│   ├── test_api.py           API tests
│   ├── test_insights.py      Insight tests with made-up data
│   ├── test_security.py      Upload limits and privacy checks, with made-up PDFs
│   └── samples/              Your own statements for testing (not in git)
└── frontend/                 Next.js 16 app with React 19 and Motion
    ├── app/page.tsx          Homepage, upload form, loading screen
    ├── app/Slides.tsx        Slide building, scoring, and the slide player
    ├── app/insights.tsx      One slide layout for each insight
    ├── app/voice.ts          Every line of copy, in four tones
    ├── app/effects.tsx       Balloons, confetti, money notes, food, rider
    ├── app/share.tsx         Pick slides and share them as images
    ├── app/haptics.tsx       Vibration on Android, switch trick on iPhone
    ├── app/guide.tsx         "How to get your statement", one guide per bank
    ├── app/privacy/page.tsx  The privacy page
    ├── app/demo.json         The made-up year (from backend/make_demo.py)
    ├── app/opengraph-image.png  The picture shown when someone shares the link
    ├── wrangler.jsonc        Cloudflare settings: serve the files in out/
    └── public/               Brand logos, app icons, and guide screenshots
```

## Settings

The app reads these settings from environment variables:

| Variable              | Where              | What it does                                       | Default                 |
| --------------------- | ------------------ | -------------------------------------------------- | ----------------------- |
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | The address of the backend                      | `http://127.0.0.1:8000` |
| `FRONTEND_URL`        | Backend terminal, or Cloud Run's settings | The frontend addresses that may call the backend (CORS), separated by commas | `http://localhost:3000` |
| `NEXT_PUBLIC_SITE_URL` | Cloudflare's build variables | The site's own address, for link previews | `http://localhost:3000` |

Write `NEXT_PUBLIC_API_URL` without a slash at the end.

The browser blocks calls from any page that isn't the address in
`FRONTEND_URL`. This rule is called cross-origin resource sharing (CORS). If
you see "Failed to fetch," check this setting first.

## Test on your phone

To open the app on your phone, you make both servers reachable from the
internet with VS Code port forwarding.

1. Start the backend and the frontend.
2. In VS Code, open the **Ports** panel.
3. Forward port `8000` and port `3000`. Set both to **Public**. The page on
   your phone calls the backend from another address, and a private port
   would ask that call to sign in to GitHub first.
4. Copy the forwarded address of port `8000`. In the
   `frontend/.env.local` file, set `NEXT_PUBLIC_API_URL` to that address.
5. Restart the backend with `FRONTEND_URL` set to the forwarded address of
   port `3000`.
6. Restart the frontend.
7. On your phone, open the forwarded address of port `3000`.
8. When you're done, stop forwarding both ports. While a port is public,
   anyone who has its address can use your development servers.

The development server only accepts the forwarded address of port `3000`
that goes with your `NEXT_PUBLIC_API_URL`. The `frontend/next.config.ts` file
works it out (`allowedDevOrigins`), so other people's tunnels can't use it.

Haptics on iPhone need iOS 18 or later, with **System Haptics** turned on in
**Settings > Sounds & Haptics**.

## Run the tests

To run the backend tests, run this command in the `backend` folder:

```sh
uv run pytest
```

Some tests read real statements from `backend/samples/`. If a sample file is
missing, pytest skips that test. The insight tests use made-up data, so they
always run.

To check the frontend for type errors and lint problems, run these commands in
the `frontend` folder:

```sh
npx tsc --noEmit
npm run lint
```

GitHub runs all of these on every push, and also checks every Python and npm
package against public lists of known vulnerabilities
(`.github/workflows/checks.yml`). To run that check yourself:

```sh
npm audit
uv export --frozen --all-groups --no-emit-project --format requirements-txt > /tmp/requirements.txt
uvx pip-audit -r /tmp/requirements.txt --disable-pip
```

## Privacy rules

Bank statements hold private information, so the app follows these rules:

- The backend reads each PDF in memory and never saves it, not even to a
  temporary file. (`test_security.py` checks this.)
- Error logs record only the type of error, never the statement's content.
  This includes crashes. (`test_security.py` checks this too.)
- Transfer notes are written by whoever sent the money, so the app treats them
  as untrusted text. It shows them as plain text only, picks the bank from page
  1's headers rather than from anywhere in the statement, and
  `export_labels.py` puts a `'` before any note that a spreadsheet would run as
  a formula.
- Share images use first names by default. The other people in your statement
  didn't agree to be posted.
- Real statements live only in `backend/samples/`, which git ignores.
  Never commit a statement, even for a test.

## API

The backend has four endpoints. The three `POST` endpoints take `multipart/form-data` forms.

### `POST /wrapped`

Reads 1 to 5 statements and returns the Wrapped.

Form fields:

- `files`: the PDF files.
- `passwords`: one password for each file, in the same order. Send an empty
  string for a file with no password.

The response has two parts:

- `wrapped`: totals, categories, top people, merchants, the money personality,
  and `insights`.
- `people`: everyone you sent money to or received money from, with totals.

Each insight looks like this (made-up values):

```json
{"kind": "payday", "score": 0.8, "days": 6, "amount": 450000.0, "months": 11}
```

Errors:

- `400`: more than 5 files.
- `411`: the upload didn't say its size (`Content-Length`). Browsers always
  send it.
- `413`: a file is larger than 6 MB, or the whole upload is larger than 30 MB.
- `422`: a file isn't a PDF, the password is wrong, the bank isn't
  supported, or the file needs more memory or time than its limit.
- `429`: more than 20 requests from one IP address (or one IPv6 `/64`
  network) in an hour.
- `500`: something broke on the server. The log records only the error's type.

Each statement is read in its own child process, one at a time, with a memory
limit and a time limit (`isolate.py`, with the limits in `api.py`). A crafted
PDF, such as one that unpacks into gigabytes, fails on its own and doesn't take
the server down.

### `POST /peek`

Reads the first 2 pages of one statement and returns a few real transactions.
The loading screen shows them as bank alerts while `/wrapped` reads the whole
statement.

This endpoint never fails. If it can't read the file, it returns an empty
list, and the loading screen shows sample alerts instead.

### `POST /bank-request`

Records which bank someone wants added, when the app can't read their
statement. The form field `bank` must be one of the names in `WANTED_BANKS` in
`backend/api.py`. The server logs only the bank's name, as a line like
`bank-request: Zenith`.

### `GET /ping`

Returns `{"ok": true}`. The homepage calls it when it opens, to wake a
sleeping server early.

## Common changes

### Add a merchant

1. In the `backend/wrapped.py` file, add the brand name and a pattern to
   `MERCHANTS`. For example: `"Yakoyo": "YAKOYO"`.
2. If the brand sells food, also add the pattern to the `Food` rule in the
   `backend/categorize.py` file.
3. Optional: In the `frontend/app/voice.ts` file, add lines to
   `MERCHANT_LINES`. Without them, the slide says "went to Yakoyo."
4. Optional: Add the logo to `frontend/public/brands/`, and add an entry to
   `BRANDS` in the `frontend/app/Slides.tsx` file. Use logos only with the
   brand's permission.

### Add an insight

1. In the `backend/wrapped.py` file, write a function that returns
   `{"kind": ..., "score": ..., ...}` or `None`.
2. Add the function to the list in `insights()`.
3. In the `frontend/app/insights.tsx` file, add the kind to the `Insight` type
   and a `case` that builds its slide.
4. In the `frontend/app/voice.ts` file, add its lines for each tone.
5. In the `frontend/app/Slides.tsx` file, add the kind to a `found(...)` call
   in `buildSlides`, where it fits in the story.

### Add a bank

1. To see a new statement's layout without showing private details, run this
   command in the `backend` folder:

   ```sh
   uv run explore.py samples/newbank.pdf
   ```

   The script prints the first page with every letter and number masked. Only
   column titles, such as "Date" and "Balance," stay readable.

2. In the `backend/statements.py` file, write a `parse_newbank` function that
   returns the owner's name and a table with `date`, `description`, `debit`,
   `credit`, and `account`.
3. In `parse_statement`, add a check for text that only this bank's
   statements contain.
4. Check your reader: run `uv run statements.py samples/newbank.pdf`, and
   compare its totals with the summary at the top of the statement.

### Add a statement guide

1. Take screenshots of each step in the bank's app. Check that they show no
   names, account numbers, or balances.
2. To convert each screenshot to a JPEG that every browser can show, run this
   command in the bank's folder, such as `frontend/public/guides/kuda/`:

   ```sh
   sips -s format jpeg -s formatOptions 80 -Z 900 1.heic --out 1.jpg
   ```

3. In the `frontend/app/guide.tsx` file, add the steps to the bank's entry in
   `GUIDES`. Each step has one line of text and its screenshot's size.

Git ignores `.heic` files, so only the JPEG copies go online.

### Update the demo

The **Try a made-up year** button plays `frontend/app/demo.json`. After you
change `wrapped.py`, make the demo again so that it matches. To make it, run
this command in the `backend` folder:

```sh
uv run make_demo.py
```

Every name in the demo is made up. Keep it that way.

### Edit the copy

Every line the app says is in the `frontend/app/voice.ts` file. To add a line,
add it to any `honest`, `soft`, `roast`, or `pidgin` list. Lines that a tone
doesn't have fall back to its `honest` list.

## Known limits

- Rate limits are kept in memory. They reset when the server stops, and each
  of the up to 2 copies on Cloud Run counts separately.
- The rate limit takes the visitor's address from the end of
  `X-Forwarded-For`, where Cloud Run puts it. If you ever put another proxy in
  front of Cloud Run, such as Cloudflare, that address becomes the proxy's,
  and everyone shares one limit. Change `visitor_ip` in `backend/api.py` if you
  do.
- Each copy of the server reads one statement at a time, so at busy moments
  people wait their turn. That keeps memory within Cloud Run's 1 GiB.
- Only OPay and PalmPay statements print times, so only their users can get
  the night-owl and early-bird slides.
- The frontend is a static export, which can't use Cache Components, so
  `cacheComponents` is off in `frontend/next.config.ts`. No page needs it.
- To try the built site on your computer, run `npm run build`, then
  `npx serve out`.
- Most statements don't print a balance for every row. So "how long your pay
  lasts" measures spending since payday, not the balance.
- Sallah dates follow the moon, so they're typed into `SALLAH` in the
  `backend/wrapped.py` file. Add each new year's dates.
- Prices in `voice.ts`, such as a bag of rice, are rough Lagos prices from late
  2026. Update them as prices change.
