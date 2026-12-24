# Elevate by Peyton Helm

A free CRM for wedding photographers and videographers. You run your own copy on Cloudflare, so there is no monthly
subscription to anyone. Your clients get their own portal link to choose a package, sign the contract and pay.

A free tool from Full Time Wedding Pro.

## Put it online in one click

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/peytonbh716/elevate-studio)

1. Make a free Cloudflare account at cloudflare.com and stay signed in.
2. Make a free GitHub account at github.com and stay signed in.
3. Press the button above. Connect GitHub when Cloudflare asks, then press **Deploy**.

If you see an empty page called "Select a repository", that happens once, right after you connect GitHub. Press the
button above again and press **Deploy**.

In a few minutes Cloudflare shows your CRM's address. Open it and choose **Create your account** right away: the first
person to do that becomes the owner.

Then turn on automatic updates, once: in your CRM go to Setup, then Status, and press **Turn on automatic updates**.
GitHub opens with one small file filled in; press Commit changes twice. From then on your copy updates itself once a day.
(Cloudflare cannot copy that file in for you, which is why it is one button and not zero.) Your data is never touched by
an update.

The rest of this page is the other way to install: from a folder on your own computer, with Claude's help. Use it if you
want Claude to change how your copy works.

## What you need

- A **Cloudflare account** (free to open at cloudflare.com).
- **The Claude desktop app** with a paid Claude plan, if you want Claude to put it online and customize it for you.
  You can also do it yourself with three commands (see "Without Claude" below).

## Put it online with Claude

1. Unzip this folder somewhere you will find it again.
2. Open the Claude desktop app and click the **Code** tab. Choose this folder, keep the session on this computer, and say:
   **"Read CLAUDE.md, then put this CRM online on my Cloudflare account."**
3. A Cloudflare sign-in window opens once. Approve it.
4. Claude gives you your CRM's web address. Open it and choose **Create your account**.

It has to be the Code tab, running on your own computer. A regular chat works in a closed-off space that cannot
sign in to Cloudflare for you.

To update later, when the CRM tells you a new version is ready: download the new zip, unzip it into a **new** folder,
open that folder in the Code tab of the Claude desktop app and say **"Read UPDATE.md, then update my CRM. My old folder is at ..."**
Your clients, projects and settings stay where they are.

## Without Claude

You need Node.js 20 or newer (nodejs.org). In this folder, run:

```
npm install
npm run check
npx wrangler deploy
```

The last command signs you in to Cloudflare, creates the database and prints your CRM's web address.

## First steps inside the CRM

The Dashboard has a **Setup checklist**. It walks you through:

1. **Choose a theme.** Neon (dark or light), Cover Story, Trailhead or Black Tie. Setup, then Customize, then Theme. It also applies to the client portal.
2. **Add your first lead.** Or press "Load sample data" to explore first.
3. **Set up payments.** Paste a Stripe key (PayPal and Square also work). Until then, you record payments yourself.
4. **Turn on email.** Connect Gmail (see "Email" below). Until then, emails are saved in the CRM but not sent.
5. **Set your packages and prices.** They appear in proposals and on invoices.
6. **Put your inquiry form on your website.** Tools, then Forms, gives you a link and a one-line snippet.
7. **Turn on 2-step sign-in.** Signing in then needs your password and a code from your phone.

## Finding your way around

Six places down the left side (along the bottom on a phone): **Home** (dashboard and tasks), **Pipeline** (board, leads table, contacts, documents), **Calendar**,
**Messages**, **Money** and **Setup**. Each project page shows its pipeline stage and one suggested next action.

Every page is on from the start. To switch one off or back on, open Setup, then Customize, then Menu.

## Turning things on (Setup, then Settings)

- **Getting paid.** In Stripe, open API keys, press Create secret key, choose Full access (except sensitive permissions),
  and paste the key here. Stripe shows it only once. Money goes straight to your Stripe account. PayPal needs a client ID and secret; Square needs an access
  token and location ID.
- **Autopay.** Needs Stripe. On their first card payment a client can check a box to save the card, and later
  installments are charged on their due dates. They can turn it off from their page at any time.
- **Email: Connect Gmail.** Emails send from your own Gmail, and client replies show up in the CRM. In Settings,
  then Email:
  1. Turn on 2-Step Verification (myaccount.google.com/security). Google requires it.
  2. Create an app password (myaccount.google.com/apppasswords) and copy it.
  3. Paste it into the CRM.

  If Google says the setting is "not available for your account", 2-Step Verification is off. Treat the app
  password like a password. If your account cannot make one, use Resend (resend.com) instead.
- **Notifications.** Get an email, and a notification on your phone or computer, when a lead inquires or a client
  books a call, signs, pays or writes to you. Turn them on per device in Settings, then Email and notifications.
  On an iPhone or iPad, first open the CRM in Safari, tap Share, then Add to Home Screen, and open it from the new
  icon. Notifications are locked before they leave your CRM, so the service that delivers them (Apple, Google,
  Mozilla or Microsoft) cannot read them. Signing out on a device stops its notifications.
- **Email sequences.** Tools, then Workflows, then New email sequence. Pick the stage that starts it, write as many
  emails as you like, and set how long to wait before each one. It stops if the project moves to another stage.
- **Away auto-replies.** On the Workflows page. A different first reply goes out if an inquiry arrives while you
  are asleep, at a wedding, or traveling.
- **Contracts.** More than one person can sign the same contract, each in their own name.
- **Pipeline stages.** Rename stages, add your own, reorder them, and turn off ones you do not use.
- **Tasks and smart reminders.** Home, then Tasks. Add your own to-dos, with a reminder time and a repeat if you want.
  Smart reminders add follow-ups by themselves (a contract not signed after 3 days, a payment coming up or overdue, a
  lead with no reply) and clear them when the reason goes away. You choose which are on and how many days to wait.
  A reminder emails you at its time. To see tasks in Google, Apple or Outlook Calendar, turn on "Tasks" under Setup,
  Settings, Calendar.
- **Social calendar.** Tools, then Social. Plan posts from your galleries. Instagram and Facebook go out by themselves, and
  other apps send you a reminder.
- **Designs.** Tools, then Designs. Drag-and-drop proposals, contracts, pricing guides and brochures. A guide or brochure
  has its own link and can be saved as a PDF.
- **Blog posts.** Open a gallery and press Make a blog post. Choose the photos and films, then paste one line of code into
  your website.
- **Tips.** Settings, Payments, Tips. Choose when they show, by card or as one sentence with your Venmo or Cash App.
- **Form builder.** Tools, then Forms, then Edit form. Add, drag and edit fields with a live preview. The Design tab
  changes every color, the fonts, spacing, logo, background and the submit button; Custom CSS covers anything else.
  "After submit" sets the thank-you message or sends people to another page, adds hidden fields that save utm_source
  and other ad tracking with each lead, and holds custom code. The Share tab has the link and the code to paste into
  your website.
- **Import from another CRM.** Setup, Settings, Data, Import. Drop in a spreadsheet exported from HoneyBook, Dubsado
  or anything else. It matches the columns, shows what it found, skips people you already have, and records the
  payments they have made. Imported projects never send automatic emails until you turn that on for each one, and the
  whole import can be undone. For what a spreadsheet leaves out, see MIGRATE.md: your Claude can write a migration
  file with payments and templates.
- **Files on a project.** Open a project, then Documents and payments. Upload signed contracts, timelines and shot
  lists (up to 10 MB each, about 400 MB in total), or add a link for anything larger. Tick "Client can see it" to show
  a file in that client's portal.
- **Customize.** Setup, then Customize. A page of its own for making the CRM yours:
  your own colors and fonts, your logo in the top corner and on client pages, your own browser tab icon, a menu you can
  rename, reorder and trim, your own words in place of ours ("Event" for "Wedding"), which cards the Dashboard shows,
  what Pipeline cards and the Leads table show, the tabs on a project, your own fields, and a few advanced options.
  The last tab writes a request you can paste to your Claude for anything the page cannot do.
- **Key numbers.** On the Dashboard and the Reports page, for any time frame: new leads, projects booked (by type),
  booking value, cash collected, how many leads you replied to, how many booked a call, your call show-up rate, how
  many booked after a call, and how many leads booked overall. Mark past calls as "Showed up" or "No-show" on the
  Scheduler page so the call numbers are right.
- **Scheduler.** Calendar, then Scheduler. Works like Calendly. Make an event type for each thing clients book: a
  discovery call, an engagement, proposal or boudoir session, mini sessions on dates you pick, or a group session
  with a limit per time. Each event type has its own link (`/book/your-studio/discovery-call`) next to the page that
  lists them all (`/book/your-studio`). "Add to website" gives code that puts the calendar in a page of your site, or
  a button that opens it. Clients pick a day and time on a phone or a computer, answer any extra questions you set,
  and get a confirmation email with a link to move or cancel the booking themselves, plus one reminder before it. A
  price can be shown, and an invoice can go out by itself when someone books. Session types start their own kind of
  project (Engagement, Boudoir, Mini session and so on). A type can be switched off, or hidden so only people with
  its link can book it.
- **Proposal builder.** When you start a proposal, choose how the page looks: plain (a note and the packages), one
  of three designed starting points, or a template you saved. "Design the page" opens the builder: add and reorder
  blocks (cover, heading, text, photo, photo grid, photo beside text, video from YouTube, Vimeo or an MP4 link, kind
  words, questions and answers, button, line, space, and your packages), and change the background, colors, fonts,
  page width, corners and button shape. The preview shows exactly what the client gets, on a computer or a phone.
  Smart fields such as `{{client.firstName}}` work in the text. Upload photos from your computer (they are shrunk and
  kept in your database) or paste links. Save any design as a template under Setup, then
  Templates, then Proposal pages. The client still picks a package, signs and pays in the same place.
- **Integrations.** Setup, then Integrations. One short list; press a row to open it:
  - **Claude:** add Elevate to the Claude app you already use, then ask it things ("who do I need to follow up with?")
    or have it do things ("add this lead and remind me to call tomorrow"). You press Allow once, logged in as the owner.
    Claude can read leads, clients, tasks, calendar, invoices and messages, add leads, tasks and notes, move stages,
    build workflows that start switched off, and email the client on a project from your address (it shows you the
    email first). It cannot take payments, delete anything, or email anyone else. Disconnect
    on the same row. Changing your password also disconnects it.
  - **Composio:** a separate, optional service that links Elevate to 1,000+ other apps (Zoom, Slack, QuickBooks...).
    Paste your Composio key, press Connect beside each app and sign in on Composio's page. Then workflows get a step,
    "Do something in another app": pick the app, pick the action, fill in the fields. Ready-made: "Put Zoom recordings
    on the lead" adds each new Zoom cloud recording (and its transcript link) to the call that started at that time.
    Composio has a free plan and paid plans for heavy use.
  - **Gmail:** a shortcut to the email settings.
  - **Meta ads:** paste your pixel ID and a Conversions API token, then add a "Send event to Meta" step to any
    workflow (Lead, Schedule or Purchase). Emails and phone numbers are scrambled before they leave, as Meta asks.
  - **Calendly:** bookings and cancellations arrive by themselves and move the lead to "Call booked".
    Tick "Use Calendly instead of the Elevate Scheduler" and the booking link in your emails and workflows becomes
    your Calendly link, and the Scheduler page is hidden. Connecting fills in your links for you; with a free Calendly
    account you can paste your link and skip the token.
  - **Calendar** and **Text messages** (texting is not built in yet; the row says how to add it).
- **Bookkeeping.** Money, then Expenses: log a drive by its miles (the rate per mile is yours to set), and add a
  photo of a receipt. Money, then Reports: profit and loss by month, hours logged, and "Download for QuickBooks",
  a file in the three columns QuickBooks asks for when you upload transactions.
- **Pipeline views.** Board, List, Funnel, Journey, By month or Table, from the View menu at the top right of the
  Pipeline page. Your choice is remembered.
- **Pipeline filters and sorting.** Under the pipeline tabs: show a time frame (this month, last 7 days, last
  quarter and so on) by date created, date modified or date closed, and sort every stage (newest first, oldest first,
  wedding date, value or name).
- **Pipelines.** "Main" shows everything and "Booked" shows only booked projects. Add your own with "+ New pipeline":
  pick the stages, the project types and, if you like, a team member.
- **No-show or canceled.** A stage right after "Call booked". Move a lead there when they miss or cancel a call and
  it counts against your show-up rate. Moving a lead on from "Call booked" to a later stage counts the call as held.
- **Leads table.** Pipeline, then Leads. Every lead and client in one sortable table, with search, filters and CSV export.
- **Text messages.** Not built in yet, and it will need your own Twilio account when it is. Setup, then
  Integrations, explains the lowest-cost route for now.
- **Calendar.** Subscribe to your CRM calendar from Google, Apple or Outlook. Paste your own calendar's private iCal
  address to block your busy times in the scheduler and show your events by name on the Calendar page (re-read every 10 minutes).
- **Team.** Manager logins see everything except keys, team and brands. Crew logins see only their assigned weddings.
- **Brands.** Run more than one brand from one login. Each has its own clients, theme, templates and payment settings.
- **Cloudflare.** The free plan covers a typical studio. If you outgrow it, the paid plan is $5 a month.
- **Stripe, PayPal or Square.** Their normal card fees, the same as with any CRM.
- **Email.** Free through your own Gmail. Resend's free tier also covers a typical studio's volume.
- **Claude.** Only needed while installing or customizing.

## Good to know

- **Backups.** A copy of your data is saved every night and kept for 14 nights (Setup, then Status). You can make
  one any time, download one as a file, and restore one with a click. A restore can itself be undone.
- **Is it working?** Setup, then Status, shows whether email, payments and automations are running, which version
  you have, and whether a new one is ready.
- **Forgot your password?** Press "Forgot your password?" on the login page and Elevate emails you a link. It works once, for 30
  minutes, and needs your email connected (Setup checklist). 2-step sign-in stays on.
- **No email connected, or lost your 2-step phone too?** On the same screen press "Reset it through Cloudflare": you add a secret
  named `RESET_CODE` to the CRM in your Cloudflare account, then type it with a new password. It works from a phone, each code
  works once, and it turns 2-step sign-in off. (From this folder, `node scripts/reset-password.mjs you@yourstudio.com "a new
  password"` does the same.)
- **Contracts.** The contract templates are starting points, not legal advice. Have a lawyer in your state review
  yours, and ask about saving cards before turning on autopay.
- **Your own domain.** In Cloudflare, open your Worker, then Settings, then Domains & Routes, to use an address like
  crm.yourstudio.com.

## Security and privacy

Your clients trust you with their names, addresses, contracts and payments. This is how the CRM looks after them.

**Where the data is.** In a database in your own Cloudflare account. Nobody else runs a server that holds it: not
Full Time Wedding Pro, not Claude, not anyone who made this software. There is no shared system to be breached.
Cloudflare encrypts the database on its disks and every connection to it.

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
stored and are never sent back to a browser. After `npm run lock-keys` (Claude runs it during setup) the key that
locks them is kept in Cloudflare's secret store, outside the database.

**In the browser.** Every page is served over https. The app refuses to run scripts from anywhere but itself, cannot
be placed inside another site, and never lets a browser keep a copy of client data in its cache. Code you paste into
a form runs in a locked box that cannot reach a logged-in session.

**What leaves your account, and only when you set it up.**
- Emails you send go through Gmail or Resend.
- Card payments go through Stripe, PayPal or Square. Card numbers never touch the CRM.
- Composio, if you connect it, is sent exactly what you typed into a workflow step (with the client's details filled in
  where you used fields), and sends in the events you switched on. Your app logins are kept by Composio, not here.
- Claude, if you connect it, is sent what it asks for from the list above each time you ask it something. Nothing is
  sent unless you connect it, and nothing after you disconnect.
- AI drafting sends that one request, including the client details needed to write the draft, to the AI provider
  whose key you saved. Only when you press the button.
- Webhooks and Zapier receive the events you connected them to.
- Once a day the CRM reads one small public file to see whether a new version exists. It sends nothing about you or
  your studio with that request, and you can switch it off in `wrangler.jsonc`.
- Nothing else. There is no analytics, tracking or advertising code in the CRM.

**Deleting a client's details.** Deleting a project removes its invoices, contracts, proposals, messages, tasks,
uploaded files and saved card. Then delete the person from Pipeline, Contacts. Nightly backups that include them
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
