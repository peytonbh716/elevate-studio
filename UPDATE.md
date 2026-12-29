# Updating to a new version

Installed with the one-click button? Then there is no folder, and none of this page applies: the copy on the owner's
GitHub updates itself every night once the owner has pressed "Turn on automatic updates" under Setup, then Status.

These steps are for an AI that can run commands (or anyone comfortable with a terminal). The owner's clients, projects, settings and
connections all live in their Cloudflare database. Updating replaces the program, not the data.

The owner knows a new version exists because the CRM tells them: a line across the top, and Setup, then Status.

## Before you start

- You need two folders: the **old folder** (the version that is online now) and the **new folder** (the new zip,
  unzipped somewhere else). Do not unzip the new version on top of the old folder.
- If the old folder is gone, that is fine. You only lose settings that were written into its `wrangler.jsonc`.
  See "If the old folder is gone" below.

## Steps

1. Ask the owner to open the CRM, go to Setup, then Status, and press **Back up now**. (The CRM also makes its own
   backup the moment the new version starts, and Cloudflare keeps its own history of the database.)
2. In the **new folder**: `npm install`
3. In the **new folder**: `node scripts/carry-over.mjs "/path/to/the/old/folder"`
   This copies the Worker's name, the database, any custom web address and any settings the owner added into the new
   folder, so the new version goes to the same place and uses the same data. Read what it prints.
4. If it says `CUSTOM.md` was copied: that file lists changes someone made to the old code. Read it, and make the same
   changes in the new folder. If a change no longer fits, tell the owner instead of forcing it.
5. `npm run check`. Every line must say ok.
6. `npx wrangler deploy --dry-run` and read the list of bindings it prints. The D1 database must be the same one as
   before (the `database_name` in the old folder's `wrangler.jsonc`: `wedding-studio-crm` on older installs, `elevate` on newer ones). If it offers to create a **new** database, stop: step 3
   was skipped or pointed at the wrong folder.
7. `npx wrangler deploy`
8. `node scripts/after-update.mjs https://their-crm-address`
   Both lines must say ok. If it says the CRM online has **no studio in it**, the new version is connected to an
   empty database. Do not create a studio. Nothing is lost: fix the `d1_databases` line in `wrangler.jsonc` so it
   names the original database and deploy again.
9. Ask the owner to open the CRM and look at Setup, then Status. It shows the new version number. They may need to
   reload the page once.
10. Keep the new folder. It is now the "old folder" for next time. The previous one can be deleted.

## What happens by itself

- The first time the new version starts, it adds any new database tables it needs. Nothing is removed.
- Just before that, it saves a copy of every studio's data, labelled "Before an update", on the Status page.
- Saved connections (Stripe, Gmail and so on), logins and passwords carry over untouched.

## If something goes wrong after an update

- **A screen is broken but the data looks right.** Deploy the old folder again (`npx wrangler deploy` in it). New
  tables added by the new version do no harm to the old one.
- **Data looks wrong.** In the CRM: Setup, then Status, then Restore next to the backup labelled "Before an update".
- **The CRM will not open at all.** Cloudflare keeps a minute-by-minute history of the database (7 days on the free
  plan, 30 days on the paid plan). `npx wrangler d1 time-travel info DATABASE_NAME` shows where it stands (the name is in `wrangler.jsonc`), and
  `npx wrangler d1 time-travel restore DATABASE_NAME --timestamp=UNIX_TIME` puts it back. Tell the owner before
  you do this: it undoes everything since that time.

## If the old folder is gone

Skip step 3. Open `wrangler.jsonc` in the new folder and make sure `"name"` is the name of their existing Worker (it
is in their Cloudflare dashboard under Workers) and the `d1_databases` line names their existing database. Then carry
on from step 5. Steps 6 and 8 will catch a mistake before any harm is done.
