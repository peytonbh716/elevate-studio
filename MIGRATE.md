# Moving from HoneyBook, Dubsado or another CRM

This file is for Claude (or any assistant) helping a studio owner move into this CRM. The owner is usually not technical.
Use plain words, say what you are about to do, and go one step at a time.

## The short version

1. **Spreadsheets first.** Most of the move is two downloads the owner makes in their old CRM and drops into
   **Setup, Settings, Data, Import** in this CRM. The import matches the columns by itself.
   - HoneyBook: Reports, Download, Custom dates from their first year to a few years ahead. Download three reports, one at
     a time: "Booked projects per client", "Payments completed" and "Leads". Import them in any order. The second fills in
     the real payment dates, the third when people inquired and how they found the studio.
     A project that is not a client (one the owner uses to log their own income) is asked about before anything is saved.
   - Dubsado: Projects, pick a status, Export current view (tick client and invoice details). Repeat per status.
   - Anything else: export clients or projects as a CSV file.
2. **A migration file for what spreadsheets leave out.** Payments per project, email templates, contract templates and
   packages. You write this file (format below) and the owner imports it the same way, choosing
   "A migration file from Claude".
3. **Contracts and other files** are downloaded from the old CRM and uploaded on each project under
   Documents and payments, Files.
4. **Workflows and forms** are rebuilt by hand in this CRM (Tools, Workflows and Tools, Forms). Offer to help.

## Rules while you work in the old CRM

- The owner signs in themselves. Never ask for, type or store their password.
- Read only. Do not send, edit, archive or delete anything in the old CRM.
- Check that automated access is allowed for their account before you browse it for them. If you are unsure, have the
  owner export the data instead.
- Work in small batches (20 projects at a time) and show the owner a short summary of each batch before moving on.
- Never invent a value. If a date, amount or email is missing, leave it out.

## The migration file

One JSON file. Everything except `format` is optional.

```json
{
  "format": "wedding-crm-import",
  "version": 1,
  "source": "HoneyBook",
  "projects": [
    {
      "client": { "name": "Maya Chen", "partnerName": "Daniel Ortiz", "email": "maya@example.com", "phone": "423-555-0110", "address": "", "tags": ["2027"] },
      "projectName": "Maya & Daniel Wedding",
      "type": "Wedding",
      "eventDate": "2027-10-20",
      "venue": "Cedar Hollow Farm",
      "services": "photo",
      "source": "Instagram",
      "owner": "Sam Okafor",
      "stage": "booked",
      "created": "2026-11-02",
      "notes": "Sunset ceremony. Planner is Jo.",
      "total": 5400,
      "payments": [ { "amount": 1620, "date": "2026-11-10", "method": "Card", "label": "Retainer" } ],
      "upcoming": [ { "amount": 3780, "due": "2027-09-20", "label": "Balance" } ]
    }
  ],
  "contacts": [ { "name": "Jo Rivera", "email": "jo@planner.example", "phone": "", "tags": ["planner"] } ],
  "emailTemplates": [ { "name": "Inquiry reply", "subject": "Thanks for reaching out", "body": "Hi {{client.firstName}}, ..." } ],
  "contractTemplates": [ { "name": "Wedding contract", "body": "# 1. Services\n..." } ],
  "packages": [ { "name": "Full day", "price": 5400, "desc": "10 hours, two photographers" } ]
}
```

- `stage` is one of: `new`, `replied`, `call`, `proposal`, `signed`, `booked`, `editing`, `delivered`, `lost`.
  The old CRM's own status words usually work too.
- `services` is `photo`, `video` or `both`.
- `owner` is optional: the person the lead belongs to, by name or email. Someone already on the team is matched; anyone
  else is added to the team list by name (nobody needs a login for that). A task can carry `"who"` the same way.
- Dates are `YYYY-MM-DD`. Amounts are plain numbers in the studio's currency.
- `payments` are payments already made. `upcoming` are payments still owed. If `total` is more than both together,
  the rest is added as a balance with no due date.
- In templates, use this CRM's smart fields: `{{client.firstName}}`, `{{client.name}}`, `{{partner.firstName}}`,
  `{{client.names}}`, `{{event.date}}`, `{{event.venue}}`, `{{studio.name}}`, `{{studio.owner}}`, `{{portal.link}}`.
  Replace the old CRM's own placeholders with these.
- Up to 5,000 projects per file. Split larger moves into several files.

## Moving a sales pipeline, not weddings (Close and similar)

- **Close**: the owner exports once (Leads, the three dots, Export, Type: Leads, Format: JSON, All fields) and picks
  "Close" in the import. Each lead becomes one project, its first contact is the client, its lead status is the stage,
  its custom fields become the owner's own fields, and the deal value shows as an estimate. No invoices are made.
  If you have API access to Close instead, `GET /api/v1/lead/` with `_limit=100` and `_skip` returns the same shape
  (contacts and opportunities nested), 100 leads a call. Save the pages to files; do not read them into the chat.
- A migration file can carry the same things for any CRM. These are optional:

```json
{
  "pipeline": { "name": "Sales", "stages": [ { "name": "Applied" }, { "name": "Call booked" }, { "name": "Closed", "kind": "booked" } ] },
  "projects": [ { "client": { "name": "Sam Lee", "email": "sam@example.com" }, "projectName": "Lee Films", "type": "Other",
    "stage": "Call booked", "lost": false, "value": 5800, "booked": "2026-09-01",
    "fields": { "Business level": "Full time", "Instagram": "@leefilms" } } ]
}
```

- `pipeline` makes a pipeline of its own with those stages, in that order. A project whose `stage` is one of those names
  lands in it. `kind: "booked"` marks a stage that means they are a client. Leave Main alone.
- `lost: true` marks the project lost instead of giving it a stage.
- `value` is what the deal is worth. It shows as an estimate and makes no invoice. Use `total` and `payments` only for
  money you can see was actually billed or paid.
- `forms` rebuilds an inquiry or application form: `{ "name": "Application", "toPipeline": true, "questions": [ { "label":
  "Your Instagram", "type": "text", "required": true, "help": "So I can message you", "saveTo": "Instagram" } ] }`. Types are
  `text`, `long`, `email`, `phone`, `choice` (with `options`), `dropdown`, `multiple`, `date`, `number`. `saveTo` is `name`,
  `email`, `phone`, `notes`, `source`, or the name of one of the owner's own fields. A form that already exists by name is left alone.
- `callTypes` adds kinds of call to the scheduler: `{ "name": "Discovery call", "minutes": 30, "buffer": 15, "location": "Zoom" }`.
  Booking stays paused until the owner sets their hours.
- In a pipeline of its own, the automatic moves still work: a booked call goes to the stage whose name mentions a call, a missed
  one to the stage that mentions no-show or canceled, and a first payment to the first `booked` stage.
- `fields` are the owner's own fields by name. Missing ones are made (up to 30), and they can be shown on pipeline cards.
- `ref` is the record's id in the old CRM (for Close, the lead id). Always include it. It is how a second file finds the same
  project, even when two leads share a name or an email.
- `history` is what happened on the lead, newest first, up to 80 lines: `{ "date": "2025-03-04T15:00:00+00:00", "kind": "call",
  "text": "Outgoing call, answered, 12 min (Sam)" }`. Use `note`, `call`, `meeting`, `email` or the old CRM's own name for the
  kind. For an email give the subject only, never the body. Leave out calendar notices that only repeat a meeting.
- `tasks` are the open tasks on the lead: `{ "title": "Follow up", "due": "2025-03-10", "notes": "Assigned to Sam" }`.

### Bringing the rest in a second file

Large CRMs are easier in two passes: people and stages first, then history and tasks. A record about a project that is already
here **adds to it and never changes it**: blank phone, address, estimated value and own fields are filled, new lines of notes,
history and tasks are added, and anything the owner has typed since stays. The check screen shows how many projects get
something new before anything is saved, and the same file can be imported again without doubling anything.

For Close through its API, the leads list does not carry history. Read `/activity/note/`, `/activity/call/`,
`/activity/meeting/`, `/activity/email/` (subject and direction only), `/activity/custom/` and `/task/?is_complete=false`,
100 at a time, and put each lead's rows on it as `activities` and `tasks` before `impFromClose`. Pass `users` (id to name) so
Lead Owner comes across as a name, and `activityTypes` (id to name and field labels) for custom activities.

## What the import does

- Never makes a duplicate. Someone already in the CRM (matched by the old CRM's id, then by email, then by wedding date or
  project name) is added to, not added again, so a file can be imported twice.
- Adds each project in the right pipeline stage. A booked project whose date has passed goes to Delivered.
- Records payments on an invoice titled "Imported from ...", so totals and reports are right.
- **Sends nothing.** Imported projects do not get the automatic reply, workflows or payment reminders. Each one shows a
  "Turn them on" button on its page for when the owner is ready.
- Can be undone in one press: Setup, Settings, Data lists every past import with its own Undo. Undoing a second-pass file
  takes away the history and tasks it added and leaves the projects.

## After the import

Walk the owner through: a spot check of five projects against the old CRM, uploading signed contracts for upcoming
weddings, rebuilding their inquiry form (Tools, Forms) and pointing their website at it, then turning automation on for
active projects.

## Keeping clients safe during the move

- Prefer the import file over adding people one at a time. If you add someone with `create_lead`, set `already_known` to true, or they get the first reply a new inquiry gets.
- Give each project its `total`. Without it Elevate cannot know what is still owed, and asks the owner.
- Booked clients who still owe money go on paying in the old CRM until the owner moves them in Elevate (Finish your switch). Do not send them payment links before that.
- They already signed their contracts. Do not send contracts again.

