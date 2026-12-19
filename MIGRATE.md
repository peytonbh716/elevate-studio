# Moving from HoneyBook, Dubsado or another CRM

This file is for Claude (or any assistant) helping a studio owner move into this CRM. The owner is usually not technical.
Use plain words, say what you are about to do, and go one step at a time.

## The short version

1. **Spreadsheets first.** Most of the move is two downloads the owner makes in their old CRM and drops into
   **Setup, Settings, Data, Import** in this CRM. The import matches the columns by itself.
   - HoneyBook: Clients, Contacts, three dots, Download spreadsheet.
   - Dubsado: Projects, pick a status, Export current view (tick client and invoice details). Repeat per status.
   - Anything else: export clients or projects as a CSV file.
2. **A migration file for what spreadsheets leave out.** Payments per project, email templates, contract templates and
   packages. You write this file (format below) and the owner imports it the same way, choosing
   "A migration file from Claude".
3. **Contracts and other files** are downloaded from the old CRM and uploaded on each project under
   Documents and payments, Files.
4. **Workflows and forms** are rebuilt by hand in this CRM (Setup, Workflows and Setup, Forms). Offer to help.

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
- Dates are `YYYY-MM-DD`. Amounts are plain numbers in the studio's currency.
- `payments` are payments already made. `upcoming` are payments still owed. If `total` is more than both together,
  the rest is added as a balance with no due date.
- In templates, use this CRM's smart fields: `{{client.firstName}}`, `{{client.name}}`, `{{partner.firstName}}`,
  `{{client.names}}`, `{{event.date}}`, `{{event.venue}}`, `{{studio.name}}`, `{{studio.owner}}`, `{{portal.link}}`.
  Replace the old CRM's own placeholders with these.
- Up to 5,000 projects per file. Split larger moves into several files.

## What the import does

- Skips anyone already in the CRM (matched by email, then by wedding date or project name), so a file can be imported
  twice without making duplicates.
- Adds each project in the right pipeline stage. A booked project whose date has passed goes to Delivered.
- Records payments on an invoice titled "Imported from ...", so totals and reports are right.
- **Sends nothing.** Imported projects do not get the automatic reply, workflows or payment reminders. Each one shows a
  "Turn them on" button on its page for when the owner is ready.
- Can be undone in one press: Setup, Settings, Data, "Undo the last import".

## After the import

Walk the owner through: a spot check of five projects against the old CRM, uploading signed contracts for upcoming
weddings, rebuilding their inquiry form (Setup, Forms) and pointing their website at it, then turning automation on for
active projects.
