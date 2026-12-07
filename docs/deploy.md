# Deploy for free

The app runs on two hosts, both built straight from GitHub. Each `git push` to
`main` updates the live app. You don't need Docker or a newer Node.js on your
computer, because the hosts do the building.

- **Frontend on Cloudflare:** every page is static, so `next build` writes
  plain files to `frontend/out/`. Cloudflare serves them from a Worker named
  `cashwrapped`. Serving files is free and unlimited.
- **Backend on Google Cloud Run:** the FastAPI server runs from
  `backend/Dockerfile`, as a service named `cashwrapped-api`. It starts when a
  request arrives and stops when there are none, so you pay only while it
  reads statements. Cloud Run's monthly free allowance covers that for a
  side project.

## Before you deploy the backend

- **A Google Cloud account.** Google asks for a card at signup, and new
  accounts get $300 of credit for 90 days. The monthly free allowance
  continues after that, but only on a paid account, and anything past it is
  charged to the card.
- **A budget alert.** In the Google Cloud console, go to **Billing > Budgets &
  alerts**, and create a budget of $1 that emails you at 50% and 100%. An
  alert warns you; it doesn't stop spending. The service's maximum of 2
  instances, set in the next steps, is what keeps the cost small.

## Deploy the backend on Cloud Run

1. In the Google Cloud console, go to **Cloud Run** and click **Deploy
   container**.
2. Choose **Continuously deploy from a repository**, then **Set up with Cloud
   Build**. Connect GitHub and pick the `cashwrapped` repository.
3. Set the build:
   - **Branch:** `^main$`
   - **Build type:** Dockerfile
   - **Source location:** `/backend/Dockerfile`
4. Set the service:

   | Setting | Value |
   | --- | --- |
   | Service name | `cashwrapped-api` |
   | Region | `europe-west1` (Belgium) |
   | Authentication | Allow public access |
   | Billing | Request-based |
   | Minimum instances | `0` (it sleeps when nobody uses it, so it costs nothing) |
   | Maximum instances | `2` (caps the cost if traffic spikes) |
   | Memory | 1 GiB |
   | CPU | 1 |
   | Request timeout | 300 seconds |

5. Under **Variables & secrets**, add `FRONTEND_URL` with the value
   `https://cashwrapped.<subdomain>.workers.dev`, where `<subdomain>` is your
   Cloudflare `workers.dev` subdomain. To find it, open the Cloudflare
   dashboard and go to **Workers & Pages**.
6. Click **Create**. The first build takes a few minutes.
7. Copy the service's address from the top of its page, such as
   `https://cashwrapped-api-123456.europe-west1.run.app`.
8. To check the backend, open that address with `/ping` at the end. The page
   shows `{"ok":true}`.

## Deploy the frontend on Cloudflare

1. In the Cloudflare dashboard, go to **Workers & Pages > Create application**,
   and connect the `cashwrapped` repository from GitHub.
2. Set these build settings:

   | Setting | Value |
   | --- | --- |
   | Project name | `cashwrapped` (it must match `name` in `frontend/wrangler.jsonc`) |
   | Root directory | `frontend` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |

3. Under **Build variables**, add these two:

   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_API_URL` | The Cloud Run address from step 7, without a slash at the end |
   | `NEXT_PUBLIC_SITE_URL` | `https://cashwrapped.<subdomain>.workers.dev` |

4. Click **Save and Deploy**.
5. Open `https://cashwrapped.<subdomain>.workers.dev`. Try the made-up year,
   then upload a real statement.

## Watch the logs

In the Google Cloud console, open the `cashwrapped-api` service in Cloud Run
and click **Logs**. Lines like `bank-request: Zenith` show which banks people
want.

## Use your own domain

When you have a domain on Cloudflare, add it to the `cashwrapped` Worker under
**Settings > Domains & Routes**. Then:

1. In Cloudflare, change the `NEXT_PUBLIC_SITE_URL` build variable to the new
   address, and deploy again.
2. In Cloud Run, add the new address to `FRONTEND_URL`, after a comma:
   `https://cashwrapped.<subdomain>.workers.dev,https://yourdomain.com`.
