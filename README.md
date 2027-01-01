# Elevate by Peyton Helm

The all-in-one CRM for wedding photographers and filmmakers. Completely free. It also works for coaches and other service
businesses.

You run your own copy on Cloudflare, so there is no subscription and nobody can switch it off. A free tool from
Full Time Wedding Pro.

- **See what it does:** [elevatecrm.co](https://elevatecrm.co)
- **Get help:** [support.elevatecrm.co](https://support.elevatecrm.co)
- **Free community:** [Wedding Pro Collective](https://www.skool.com/weddingprocollective)

Elevate is in public beta. Everything below works today, and new versions come out often.

## Install it

Use a computer. It takes a few minutes, and there is a video on the [install page](https://peytonbh716.github.io/elevate-studio/).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/peytonbh716/elevate-studio)

1. Make a free Cloudflare account at cloudflare.com and stay signed in.
2. Make a free GitHub account at github.com and stay signed in.
3. Press the button above and connect GitHub when Cloudflare asks. Scroll down to **Database location hint** and pick the
   region closest to you (it cannot be changed later). Then press **Deploy**.
4. When it says Success, open the address Cloudflare shows and choose **Create your account** right away. The first person
   to do that is the owner.
5. In Elevate, go to **Setup**, then **Status**, and press **Turn on automatic updates**. GitHub opens with one small file
   filled in. Press Commit changes twice. New versions then install overnight, once a test group has used them for
   about three days. An update replaces the program, not your data.

If you see an empty page called "Select a repository", that happens once, right after you connect GitHub. Press the button
again and press **Deploy**.

## What it costs

| | |
|---|---|
| Elevate | $0, forever |
| Hosting (Cloudflare) | Free to about 200 leads and clients, then $5 a month |
| Space for films and full galleries (Cloudflare) | First 10 GB free, then about $2 a month per 100 GB |
| Card payments | The normal fees from Stripe, PayPal or Square |
| Texting | Optional, billed by the service you connect |

Full details are on the [terms page](https://elevatecrm.co/terms). How your information is handled is in the [privacy policy](https://elevatecrm.co/privacy).

## What is in it

- **Pipeline and Clients.** Your own stages, as many pipelines as you want, and one page for everything about a client.
- **Forms.** Build one or keep the form already on your website. Rules, a booking calendar at the end, and file uploads.
- **Scheduler.** Booking pages, round robin, Zoom links, and your Google, Outlook or Apple calendar.
- **Proposals, contracts and invoices.** Pick a package, sign and pay in one go. Payment plans, autopay, saved cards and tips.
- **Client portal.** One private link for documents, payments, files and messages.
- **Messages.** Email from your own address, texts, and Instagram messages in one place.
- **Workflows.** Follow-ups, reminders, tasks and stage changes that run by themselves. Nothing emails a client until you
  connect your email and switch a workflow on or press send.
- **Galleries and Website.** Photo and film galleries, a drag-and-drop website builder, blog posts, carousels and reels.
- **Team.** Logins with their own permissions, shared files, and notes on edits.
- **Numbers.** Bookings, cash, expenses, sources, and reports.

## Moving from another CRM

Go to **Setup**, then **Import**, and pick HoneyBook, Dubsado, Sprout Studio, 17hats, GoHighLevel or another. Elevate shows
you which files to download and matches them up. Nobody is emailed, billed or asked to sign again, and the whole import can
be undone. Clients can keep paying in your old CRM until they finish, or save a card and pay the rest here.

Want to look around first? Load made-up clients from **Help**, and clear them when you are done.

## Use the AI you already have

This is optional. Elevate does everything without one.

Go to **Setup**, then **Integrations**, and find **Your AI**. There are steps for ChatGPT, Claude, Gemini, Grok and Muse, and
an address any other assistant with custom connectors (MCP) can use. You choose full control, standard or read only.
Connections with Gemini and Muse are new and have not been tested much yet.

No assistant can take a payment, mark an invoice paid, sign a contract, or see your saved keys.

## Install it from a folder instead

This is for people who want to change the code. You need Node.js 20 or newer.

```
npm install
npm run check
npx wrangler deploy
```

The last command signs you in to Cloudflare, creates the database and prints your address. An AI that works with code on your
computer, such as Claude Code or Codex, can do this for you. Tell it to read `AGENTS.md` first. To update a copy installed
this way, see `UPDATE.md`. To move data with an AI, see `MIGRATE.md`.

## Good to know

- **Backups.** A copy is saved every night and kept for 14 nights, under Setup, then Status. You can make, download or
  restore one any time.
- **Forgot your password?** Press "Forgot your password?" on the login page. Elevate emails you a link that works once, for
  30 minutes. It needs your email connected. If it is not, press "Reset it through Cloudflare" on the same screen.
- **Contracts.** The templates are starting points, not legal advice. Have a lawyer where you live review yours, and ask
  about saving cards before you use automatic payments.
- **Something broken?** Press Report a problem in Elevate, or use the
  [report page](https://peytonbh716.github.io/elevate-studio/report.html). Leave out your clients' details.

## Security and privacy

Your clients trust you with their names, addresses, contracts and payments. This is how the CRM looks after them.

**Where the data is.** In a database in your own Cloudflare account. Nobody else runs a server that holds it: not
Full Time Wedding Pro, not an AI company, not anyone who made this software. There is no shared system to be breached.
Cloudflare encrypts the database on its disks and every connection to it.

**When something breaks.** Elevate keeps a short note in your own database: the kind of error, the place in the code and the version. It holds no
client details. It goes to the Elevate team only if you press Send.

**Who can get in.**
- You, with your password. Turn on **2-step sign-in** (Setup, Settings, Security) so a stolen password is not enough.
- Your team, with their own logins. Crew see only the weddings they are assigned to, and no prices.
- Each client, through their own private link, and only to their own project. If a link reaches the wrong person,
  open the project and press **Replace link**; the old one stops working at once.
- Anyone who can sign in to **your Cloudflare account** can read everything. Turn on 2-step sign-in there too.

**How sign-in is protected.** Passwords are stored as a slow one-way hash, never as text. Repeated wrong passwords are
locked out for 15 minutes. Once email is connected, you get an email when someone signs in from a browser that has
not been used before, and
Settings, then Security, lists recent sign-ins with a button to sign out everywhere else.

**Saved connection keys.** Your Stripe, PayPal, Square, Gmail, Calendly and AI keys are encrypted before they are
stored and are never sent back to a browser. After `npm run lock-keys` (only for copies installed from a folder) the key that
locks them is kept in Cloudflare's secret store, outside the database.

**In the browser.** Every page is served over https. The app refuses to run scripts from anywhere but itself, cannot
be placed inside another site, and never lets a browser keep a copy of client data in its cache. Code you paste into
a form runs in a locked box that cannot reach a logged-in session.

**What leaves your account, and only when you set it up.**
- Emails you send go through Gmail, Outlook or Resend.
- Card payments go through Stripe, PayPal or Square. Card numbers never touch the CRM.
- Google, Zoom, Twilio, Meta and the other services you connect get what is needed to do their part.
- Composio, if you connect it, is sent exactly what you typed into a workflow step (with the client's details filled in
  where you used fields), and sends in the events you switched on. Your app logins are kept by Composio, not here.
- The AI you connect, if any, is sent what it asks for each time you ask it something. Nothing is sent unless you connect
  it, and nothing after you disconnect.
- AI drafting sends that one request, including the client details needed to write the draft, to the AI provider
  whose key you saved. Only when you press the button.
- Webhooks and Zapier receive the events you connected them to.
- Once a day the CRM reads one small public file to see whether a new version exists. It sends nothing about you or
  your studio with that request, and you can switch it off in `wrangler.jsonc`.
- Nothing else. There is no analytics, tracking or advertising code in the CRM.

**Deleting a client's details.** Deleting a project removes its invoices, contracts, proposals, messages, tasks,
uploaded files and saved card. Then delete the person from Clients. Nightly backups that include them
expire after 14 nights.

**Backups.** A downloaded backup file holds everything about your clients and no passwords or keys. Keep it somewhere
private, the way you would keep signed contracts.

**What this does not do.** No software can promise it will never be broken into, and this one has not had an outside
security audit. If you are legally required to meet a specific standard (for example because of where your clients
live), ask a lawyer what applies to you.

## For developers

- `src/worker.js` is the server (Cloudflare Worker). `src/http.js` is a small router. `src/zdate.js` makes dates follow
  each studio's time zone. `src/ctx-extra.js` holds server-only pieces of app logic.
- `public/` is the browser app. `public/js/core.js`, `engine.js` and `seed.js` are shared: the server runs the same
  rules, bundled into `src/engine.gen.js` by `scripts/build.mjs` (wrangler runs it before dev and deploy).
- Data is in Cloudflare D1. Tables are created on first run and updated by numbered steps (`MIGRATIONS`). Each
  studio's data is a set of versioned lists; browsers save one record at a time and the server merges.
- A cron trigger runs every minute for workflows, reminders, autopay, the email queue and calendar sync.
- API: `POST /api/v1/leads`, `GET /api/v1/projects`, `/contacts`, `/payments`, `/me` with `Authorization: Bearer KEY`.
  Webhooks carry `X-CRM-Signature: sha256=...` when a secret is set.
