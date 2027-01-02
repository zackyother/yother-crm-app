# Handoff (Dec 18, 2026)

## Built so far
- Database layout: `supabase/migrations/0001_crm_schema.sql` (contacts, touch history, buyer homes, listings, sellers, listing activity, reports, deals, deal clients, deal steps, offers, texts, settings). Row level security: only the agent profile sees CRM data; a client sees only their own deal, steps and offers.
- Sign-in with a texted code (`/login`), for Zack and clients.
- Console: Today, Contacts (filters, card, Send text), Deals (create and update what clients see), Listings, Buyers, Messages. Reports tab not built yet.
- Client deal page (`/deal`): steps, next deadline, latest update, checklist, offers side by side with net to seller.
- Texting: `/api/texts/send` sends only to opted-in contacts, after Zack confirms. `/api/twilio/inbound` checks Twilio's signature, records replies and delivery status, handles STOP and START.
- Import script: `scripts/import-claude-crm.mjs` copies contacts.json, properties.json and meta.json exported from the Claude CRM. Safe to run twice (matches on legacy_id).
- Builds clean with `next build`.

## Database (done Dec 18)
- Supabase project `yother-crm` (ref rjppyyfdebkpqafaxukn), free plan, org "Yother Realty", region us-east-1. URL https://rjppyyfdebkpqafaxukn.supabase.co. Keys live in the Supabase dashboard only.
- Migrations 0001 to 0003 applied (0002 = real data shapes, 0003 = rules for signed-in users only + foreign key indexes).
- Imported from the Claude CRM: 1,098 contacts, 93 touches, 1 buyer home, 98 message drafts, 8 weekly report drafts, 3 meta rows (changelog, two Ninja days). Checked row by row against the original with an md5 over names, phones, emails, notes, tags, drafts and touch notes. The Claude CRM had 0 listings and no separate reports collection.
- No contact is opted in to texts (sms_opted_in_at is empty for all).
- Not imported: the old CRM stays untouched as a backup. The sandbox can't reach supabase.co, so the import ran through SQL, not the script; the script is kept for a re-run from a normal computer.

## Hosting and texting (Dec 18)
- Vercel Pro (his pick; Hobby is personal use only). Project yother-crm-app, team zack-yothers-projects, live at yother-crm-app.vercel.app. Env vars set: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (holds the sb_publishable key). SUPABASE_SERVICE_ROLE_KEY not set yet; only the Twilio inbound route needs it. Add it at Twilio time.
- Twilio: Zack files under his SSN, so 10DLC Sole Proprietor (brand $4, campaign vetting $15, $2/mo; number $1.15/mo; about 1.3 cents per SMS incl. carrier fees, per twilio.com Dec 18).
- Opt-in: public /text-signup page (exact consent words in src/lib/consent.ts), /privacy and /terms. Migration 0004 adds sms_signups; a sign-up whose phone matches a contact marks it opted in ('web form'). Nothing sends automatically. Sign-ups show on Console > Messages.
- RCS: Zack wants it soon after SMS works. Sends already go through the Messaging Service, so adding an approved RCS sender gives RCS-first with automatic SMS fallback (twilio.com/docs/rcs/send-an-rcs-message). RCS sender approval costs money (Matt estimated about $500): needs Zack's yes first.

## Test first, then go live (Zack's rule, Dec 18)
Zack asked for an owner-only view so every change is checked before clients see it. Every session follows this:
- Work on the `staging` branch, never straight on `main`. Push to `staging`; Vercel builds a preview.
- The staging preview uses a separate free Supabase project, `yother-crm-staging` (ref ztdniqebvwxnfcplvcch), filled with sample clients named "Sample: ..." and 256-555-01xx numbers. Real contacts live only in `yother-crm` (ref rjppyyfdebkpqafaxukn).
- Staging-only Vercel env vars (preview, branch `staging`): NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY for the staging project, NEXT_PUBLIC_STAGING=1, STAGING_OWNER_PASSWORD and STAGING_CLIENT_PASSWORD (sensitive; sample accounts owner@staging.invalid and client@staging.invalid). Never set these for production.
- On staging, /login shows "Open my CRM" and "View as a client" buttons that skip the texted code. `src/lib/staging.ts` refuses this on production or on any build pointed at the real database.
- Preview links require Zack's Vercel login (Vercel Authentication, all except custom domains). The live site stays yother-crm-app.vercel.app.
- Apply each new migration to staging first, then to production when the change goes live.
- Go live only after Zack says the staging copy looks right: merge `staging` into `main`, which deploys production.
- Staging link that always shows the newest staging build: https://yother-crm-app-git-staging-zack-yothers-projects.vercel.app

## Scheduled texts (Dec 18, on staging)
- Contact page has "Send later" (Central time). Saved as messages.status = 'scheduled'; Messages tab lists them with Cancel.
- /api/cron/send-scheduled runs every 5 min on production only (vercel.json), guarded by CRON_SECRET (set in Vercel production env). It claims each row (scheduled -> sending), re-checks opt-in, then sends via src/lib/outbound.ts. Until Twilio env vars and SUPABASE_SERVICE_ROLE_KEY are set it does nothing and texts wait.
- On staging, sending only records status 'test'; nothing ever reaches Twilio.

## Client portal look and Market tab (Dec 18, on staging)
- Zack asked for the client side to look like the Seller Portal Prototype (design artifact da7439d7-6ce2-44e1-9c75-7dc1634e4109): navy #16324F, Inter + Space Grotesk, phone-width page, bottom tabs.
- /deal has tabs: Home (progress header, next deadline, latest update, step checklist, agent card), Offers (sell deals; offer picker + terms table + net), Market (recent sales for the deal's market_area with middle price and $/sq ft, Zack's published market notes, Huntsville Business Journal real estate headlines via RSS, cached 1 hour, headline + link only).
- Migration 0005_portal_market.sql: offers.earnest_money/inspection_days/close_on, deals.market_area, market_notes, area_sales. Applied to STAGING only. Apply to production before merging staging -> main.
- CRM Market screen (/console/market): write notes (publish toggle, optional area), add sales one at a time or paste rows from a spreadsheet/MLS export.
- Automatic sold data would need a ValleyMLS data license (via the SourceRE marketplace; ValleyMLS sets the price) or a paid data API such as ATTOM. Zack decides; nothing paid is set up. Check ValleyMLS rules on showing sold data to clients.

## Next
1. Turn on phone sign-in in Supabase (Twilio as SMS provider once Twilio exists).
2. (done) Import.
3. Make Zack's own phone the only `agent` profile. Confirm the number with him in his own words.
4. Vercel: Zack imports this repo on vercel.com and enters the values from `.env.example` himself. Never ask him to paste keys into chat.
5. Twilio: Zack opens the account; A2P 10DLC registration, a Messaging Service with Advanced Opt-Out, webhook at `/api/twilio/inbound`. Test on Zack's own phone first. RCS sender later.
6. Still to build: Reports tab, content hub (local guide, moving checklist, market note), scheduled sends, deal steps editor. (Opt-in page done.)
7. RCS sender approval right after SMS works, on Zack's yes to its cost.

## Open decisions (Zack's)
- Paying for Twilio (about $20 setup, $2 to $11 a month, about 1.3 cents a text, 3 cents with a picture) and a branded RCS sender (carrier fee not published; the Nov 25 proposal estimated about $500, then $200 a year).
- When to move off the Claude CRM; it stays as a backup until he's happy.
- How contacts opt in to texts before any send (TCPA).
- Branding: Capstone Realty on client pages (Alabama rules, per the proposal) alongside Yother Realty.

## Dec 18: text sign-up now needs a YES reply (staging only)
- Web form posts to /api/text-signup, which saves the sign-up and texts "reply YES to confirm" once (live site only, after Twilio is connected).
- The form alone never opts anyone in and never clears a STOP. Only a YES/START reply from that phone opts in (Twilio webhook), and it marks the sign-up confirmed.
- Max 3 sign-ups per number per day (trigger), so the form can't be used to text-bomb a stranger.
- Migration 0006_signup_confirm applied to STAGING ONLY. Apply 0005 and 0006 to production before merging staging -> main.

## Dec 19: client texts polished, MLS listings layer ready (staging only)
- Texts: templates in `src/lib/sms.ts` (welcome, update, step done, deadline, new offer, new homes, closing), filled from the client's deal (`src/lib/text-context.ts`). Composer shows text parts and characters; curly quotes/long dashes are sent as plain ones; the first text to anyone gets "Reply STOP to opt out." added.
- Link preview card (`opengraph-image.tsx`), ZY icon, better sign-in (code autofill, resend, change number, returns to the page they came from).
- MLS: migration 0007 (listings, listing_media, open_houses, mls_settings, listing_reactions, saved_searches) and 0008 (deal MLS number / photo, deal_homes tour list, auto-link trigger). Applied to STAGING ONLY. Apply both to production before merging staging -> main.
- Feed plug-in: Vercel env `MLS_API_TOKEN` (or `MLS_TOKEN_URL`, `MLS_CLIENT_ID`, `MLS_CLIENT_SECRET`), feed address on Console > MLS feed, flip the switch. Hourly cron `/api/cron/mls-sync` (RESO Web API, incremental by ModificationTimestamp, Media expanded, OpenHouse). Brokerage credit + disclaimer are settings.
- Client Homes tab (`/homes`, `/homes/[key]`): list + map (Leaflet, OpenStreetMap tiles), filters, like/pass, saved searches, listing credit, disclaimer, last updated. Sold homes hidden unless `show_sold` is on. A client always sees the listing tied to their own deal or tour list.
- 18 sample listings on staging (`supabase/seed/staging_sample_listings.sql` + the two deal homes); remove with Console > MLS feed > Remove sample homes.
- AI assistant hooks: replaced Dec 24 by `src/lib/assistant/` (see "Page assistant").
- Saved-search alert texts are not sent yet (needs Twilio approval and Zack's yes).

## Dec 19: private document folder per deal (staging only)
- Migration 0009_deal_documents.sql: `deal_documents` (deal, category Contract/Disclosures/Inspection/Appraisal/Survey/Closing/Other, label, file name, size, storage_path `<deal>/<doc>/<file>`, visible_to_client, status uploading/processing/ready/failed/deleting) and `deal_document_chunks` (base64 pieces, no access rules = owner/service key only). Private Storage bucket `deal-documents` (25 MB per file; PDF, pictures, Word, Excel, text).
- Access: agent reads/writes everything. A client reads a row and its file only when they're on that deal, the file is shared (visible_to_client) and ready. Closed deals keep access; cancelled deals are hidden in the hub. Anonymous: nothing.
- Opening a file: `/api/documents/<id>` checks the signed-in user through those rules and redirects to a 60-second signed link. No public URLs. `?download` saves instead of opening.
- Client hub: Documents tab (all of the client's deals, grouped by deal when more than one, then by category). The hub now falls back to the latest closed deal when nothing is active, so documents stay reachable after closing. Offers tab hides on closed deals.
- Console > Deals: Documents section in each deal. Upload goes straight from Zack's browser into the bucket (his sign-in), Share/Hide, Delete (removes the file too).
- CRM page (claude.ai artifact) and chat: they reach the database only through the Supabase connector's SQL, which can't write Storage. So they send the file as base64 pieces into `deal_document_chunks`, then call `finish_document_upload(id, pieces, bytes)`. A trigger (pg_net) wakes the Edge Function `deal-docs` (supabase/functions/deal-docs, verify_jwt off; it only acts on rows marked processing/deleting), which joins the pieces into the bucket and deletes them. Setting a row's status to `deleting` makes the worker remove the file and the row.
- `scripts/document-sql.mjs <file> --deal <uuid> --category Inspection --label "..."` prints that SQL. Only practical for small files from chat, since every byte travels in the SQL text; this sandbox can't reach supabase.co directly.
- Per project setup (done on staging): enable pg_net (in the migration), deploy `deal-docs` with verify_jwt false, then `insert into private.settings(key,value) values ('docs_worker_url','https://<ref>.supabase.co/functions/v1/deal-docs')`.
- Going live (only on Zack's yes): apply 0009 to the real DB, deploy deal-docs there, set docs_worker_url for rjppyyfdebkpqafaxukn, then merge staging -> main. Migrations 0005 and 0006 status: see sections above.
- Dec 19, 17:05 UTC (Zack's yes): 0009 applied to the REAL DB (rjppyyfdebkpqafaxukn), deal-docs deployed there, docs_worker_url set. Checked with a throwaway cancelled deal + 5-byte file (filed, stored, deleted; deal removed). Pinned CRM page f8df220e now has Documents (version 1797699916-4999). Don't re-apply 0009 when promoting the site.
- The client hub Documents tab and console Documents are NOT on main yet: they sit on top of staging-only work (portal look 8872ce2, deals editor/reports f855b5a, scheduled texts ff12461) that main doesn't have. Promoting the site also needs 0005, 0007, 0008 on the real DB.

## Dec 19: went live
- Zack said "Put all of it live". Real DB got 0005, 0007, 0008 (0006 and 0009 were already there). staging merged into main.

## Dec 19: listing reach for sellers + Dotloop signature log (staging only)
- Migration 0012_listing_reach.sql (applied to STAGING only): `listing_stats` (one row per listing, site, day: views, saves, shares; origin manual/email/connector/sample; source_ref = Gmail message id), `deals.show_reach` (Zack can hide it per deal), `street_key()` address matcher ("112 Fawn Forest Drive, New Market" = "112 Fawn Forest Dr New Market, AL"), `record_listing_stat()` (upsert, safe to run twice; unmatched rows wait and link when the sell deal is added), `deal_steps.done_at/done_note`, `deal_signatures`, `dotloop_step_rules`, `record_dotloop_signature()`.
- Client: Home tab of a sell deal shows "Your listing's reach" (week's views, week-over-week, bar per site, totals since start). Clients see only their own deal's rows and only when show_reach is on. Done steps show "Done <date>" when done_at is set.
- Console: reach table on each sell deal (Deals) and each listing (Listings), with a hand-entry row (Instagram until a social connector exists) and Show/Hide for the seller.
- Text template "Weekly listing views" (sell deals) in src/lib/sms.ts, filled from the last 7 days. Nothing sends on its own.
- Importer = a nightly Claude routine (not created; needs Zack's yes). It reads Zillow "Your Daily Listing Report: <address>" emails from my-listing@mail.zillow.com ("<Weekday> you had N Views / N Saves" = the day before the email) and calls `record_listing_stat(address,'Zillow',day,views,saves,null,'email',gmail_id)`. Realtor.com and Homes.com send no per-listing reports to his Gmail today (only marketing), so they stay empty until he turns those reports on or enters them by hand.
- Dotloop: emails from hit-reply@dotloop.com, subject "<Signer> has signed <Document> in <loop address>", one email per signer per document, no "everyone signed" email. `record_dotloop_signature()` logs each one on every active deal at that address and ticks a step only when every client on the deal has signed a document matching `dotloop_step_rules` (listing agreement, buyer agency agreement, final walk-through form). Sales contracts are logged but never tick a step (the other side signs in their own agent's loop). PDFs are not pulled; they go in a deal's folder only after Zack reviews who can see them.
- Going live (only on Zack's yes): apply 0012 to the real DB before merging (the client page now selects deal_steps.done_at and listing_stats).

## Dec 19: Let's connect, deal invites, households, two sides of one home, contract flow (staging only)
- Migrations 0010 (connect_requests + submit_connect_request, client_invites, find_auth_user, deal_links) and 0011 (contract flow: buyer_homes 'Under contract'/'Bought', deals.source_buyer_home_id, start_deal_from_listing/start_deal_from_buyer_home, triggers on properties/buyer_homes/deals status). Applied to STAGING ONLY. Apply both to the real DB before merging staging -> main.
- Sign-in (/login): phone or email. /api/sign-in/start asks Supabase for a code only for existing logins (shouldCreateUser false) and always answers the same, padded to ~0.9 s, so the page never says who is a client. /auth/confirm handles the link in a sign-in email.
- Let's connect (login page): name, mobile, email, Buying/Selling/Something else, optional note, unticked text opt-in (uses sms_signups + the YES text + 3/day cap). /api/connect: honeypot field, 2.5 s minimum on the form, hashed-IP caps; the RPC adds a Lead (type Lead, tags Lead+Website, source "Client page form", next touch today) or a note on the existing contact (never changes their phone/email/name). Console Today lists open requests with Done.
- Invite (Console > Deals, each deal): inviteDealClients makes each client's own login (service key, live only; src/lib/client-logins.ts) and texts their own link if opted in, else gives a mailto email Zack sends from his mail app. Skips and explains: no phone/email, shared phone/email, not opted in with no email, texted STOP. Rows saved in client_invites. On staging: no logins, nothing sent.
- Household: contacts.household text, same name = same household. Contact card edits it; a deal offers "Same household: ... Add them".
- Two sides: deal_links (agent only). Deal card offers "Link the two sides"; linked deals show the other side and a shared-dates form (inspection, appraisal, walk-through, closing) that updates both. supabase/tests/deal_sides_rls.sql proves clients can't read the other side (passes on staging; rolls back).
- Contract flow: Listings "Mark under contract" / Buyers "Offer accepted" start the deal (or open the existing one; a second deal needs a deliberate tap). Closing -> listing Sold / home Bought / clients Past client (other types get a Past client tag; buyers get home_anniv). Cancelling -> listing Active / home Passed with note / buyer stage Searching.
- Email codes only reach clients once a sending service (custom SMTP) is set up in Supabase; texted codes once Twilio is approved.
- Sample data on staging: 7 Cotton Gin Ct (Talbot sellers, Rayburn buyers, linked), 15 Hollow Oak Ln (Active, seller Alicia Grant).

## Dec 19 (18:45 UTC): second go-live
- Zack said "Put it all live". Real DB got 0010, 0011 (with the relink and Past client tag fixes folded in) and 0012. staging merged into main. Pinned CRM page f8df220e rebuilt from the test copy's sources in live mode.

## Vault inbox filing (Dec 19, live)
Zack shares documents from Dotloop to his vault Gmail (yotherrealtyvault@gmail.com). The site files them into deal folders by itself.
- `/api/cron/vault-mail` every 15 min (production only, CRON_SECRET). Reads the vault inbox with read-only Google access, only mail from hit-reply@dotloop.com that passes Gmail's DKIM/DMARC/SPF check for dotloop.com.
- The loop address comes from the subject ("... documents for <address>") and matches a deal by house number + first street word. Cancelled deals never get files; closed deals still do.
- Dual agency (a sell and a buy deal at one address): seller papers (net sheet/ECS, listing agreement, listing disclosure) go to the sell deal, buyer papers to the buy deal, shared ones (contract, addenda, dual agency, office policy) to both. Rules in `src/lib/vault-rules.ts`.
- Every file goes in as "only you" (visible_to_client = false, status ready). Zack shares each one himself.
- `vault_mail_items` records every attachment (filed / no_deal / skipped / failed). no_deal and failed are retried on every check, so a loop files itself once its deal exists. Nothing is filed twice.
- Migration 0013_vault_mail.sql. `vault_mail_settings` has no access for signed-in users; only the server key reads the Google sign-in.
- One-time setup: Google Cloud project under the vault account, Gmail API on, OAuth client (Web) with redirect URIs `<site>/api/vault/callback`, consent screen published (Testing mode sign-ins stop after 7 days). Vercel env GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Then open `/api/vault/connect?t=<one-time code>` (code made by inserting its sha256 into vault_mail_settings.setup_token_hash with an expiry) or `/api/vault/connect` signed in as the agent. Only the vault address is accepted. The first check runs right after connecting.
- Live Dec 19 on Zack's "Put it live": 0013 applied to the real DB.

## Dec 19: client hub as cards + recommended vendors (staging only)
- /deal Home opens on a greeting ("Good afternoon, Jordan", via `my_first_name()`), then one deal card: photo or a drawn placeholder (`HomeArt`), street + town + price, step bar, current step in plain words (`src/lib/stages.ts`), "Up next" date tile, and Text / Call / Documents (buyers before contract: Browse homes). Then Latest from Zack (message bubble), Key dates (swipe tiles), checklist as a timeline, "How your sale/purchase works" (all steps explained), Documents preview, Homes to see, People Zack trusts, agent card.
- Buy deals that still carry the seller's default step names show buyer names (Pre-approval, Touring, ...). Display only; data unchanged.
- Clients on more than one deal get a switcher at the top (`?deal=<id>`, kept across tabs).
- Offers: one card with price, "You'd net about" panel and four term tiles. Market sales as rows. Dark mode follows the phone; `?theme=dark|light` previews it.
- Migration 0014_client_cards_vendors.sql (STAGING ONLY): `my_first_name()`, `recommended_vendors` (contact, category, blurb, active), `deal_vendors` (shows first as "On your deal"), `vendor_taps`, `client_vendors(deal)` and `log_vendor_tap(vendor, action, deal)`. Clients never read contacts directly; Zack's own taps aren't counted; repeats within a minute are dropped.
- Console: /console/vendors (recommended list with 90-day taps, candidates from Lender / Title / Business contacts), "Recommend to clients" on each contact card, "Vendors on this deal" on each deal. CRM page test copy (artifact 4da0ae49) has the same (vendors.js).
- Staging sample data: 6 "Sample:" vendor contacts, Morgan Price on 123 Maple Ridge; Jordan Ellis also on 7 Cotton Gin Ct (buy) and a sparse 215 Sample Pines Ln (buy, step 1) to show the switcher and an empty-ish deal.
- Dec 19 ~19:55 UTC (Zack: "Put it live"): 0014 applied to the REAL DB, staging merged into main, live.html rebuilt with vendors.js for pinned f8df220e. No real contacts marked as vendors.

## Dec 19 (evening): first-client readiness (staging only until Zack's yes)
- Backups: migration 0015 (backup_runs; backup_tables() and backup_rows() return every public table, auth.users without secrets, storage.objects list; only the service key or the agent may call them; vault_mail_settings loses refresh_token/setup_token_hash; deal_document_chunks skipped). Private Vercel Blob store `yother-crm-backups` (store_7WZM2rE5z7wsA87Q, iad1) connected to the project: BLOB_READ_WRITE_TOKEN in all environments. `src/lib/backup.ts` writes `backups/<live|staging|preview>/<YYYY-MM>/yother-crm-<stamp>Z.json.gz`, keeps 35 days + first of each month for 13 months. Cron `/api/cron/backup` 09:10 UTC (live only). Console > Backups (Back up now, downloads via `/api/backups/download`, agent only). Today shows a note only when a backup failed or is >30 h old. Tested on staging: 154 rows / 40 tables, 12 KB.
- Sign-in emails via Resend: `src/lib/sign-in-email.ts`, switched on by RESEND_API_KEY + EMAIL_FROM (+ service key), live only. Sends only to existing logins (find_auth_user), after the response (`after()`), max 5/hour/address (migration 0016 sign_in_emails, hashed). Code + link from `auth.admin.generateLink({type:'magiclink'})`; link = /auth/confirm?token_hash=...&type=email. Without the env vars Supabase's mailer is used as before. Preview: /dev/email (staging). Option B (Gmail SMTP in Supabase) template: docs/supabase-magic-link-email.html.
- Client polish: sign-in code step ("Check your texts", big code box, plain errors for expired / wrong / too many, 30 s resend wait), invite email prefills /login?email=, welcome note from Zack when a deal has no update yet, one-time "add to home screen" tip + web app manifest (/manifest.webmanifest, /app-icon), empty states for Documents and vendors, friendly error.tsx / not-found.tsx, "You're signed out" note.
- Plain-English guide: README-GUIDE.md.
- Going live (on Zack's yes): apply 0015 and 0016 to the real DB, merge staging -> main.
- Dec 19 23:30 UTC LIVE (Zack: "Put it live"): 0015 + 0016 applied to the REAL DB (checked: anon and non-agent denied, server key reads 40 tables / 1,100 contacts, vault token left out). staging merged into main (5993537), production deploy READY, /dev/email 404 on live, /api/cron/backup 403 without the secret. First live backup: 3:10 AM CT Dec 20 (or Back up now).

## Dec 19: Zillow-style home search for everyone + self sign-up (staging only)
- Zack (23:25 UTC): buyers, sellers and prospects can always search homes in a Zillow-style view. (23:31): anyone who finds the page must be able to make an account with a code.
- /homes is a client component (`src/app/homes/search.tsx`): search box (city/neighborhood/ZIP), chips for Price, Beds & baths, Home type, More (status, listed in last N days, sq ft, lot, year, open houses, price cuts), sort, ♥ Saved, Save search, saved-search sheet with "N new" counts. Phone: list or map with a floating switch. 900px+: map left, two columns of cards right, tabs at top. Results come 24 at a time from `/api/homes/search` (infinite scroll, `content-visibility`, lazy photos). Map: Leaflet + leaflet.markercluster, price pins, clusters, tap a pin for a card, moving the map limits the list to that area ("N in this area · Show all"). Tiles: OpenStreetMap (free, credit shown, best effort); swap with Vercel env NEXT_PUBLIC_MAP_TILES / NEXT_PUBLIC_MAP_CREDIT.
- Every search change goes in the address bar and, 1.5 s later, on the client's account (`home_search_state`), so they reopen the same search on any device. Hearts/passes (`listing_reactions`) and saved searches never expire. Passed homes are hidden from searches. A trigger copies hearts/passes into Zack's Buyers list (`buyer_homes`, from_search = true; never moves a Toured/Offer home backwards).
- /homes/[key]: gallery (swipe on phone, 1+4 grid on computers, full-screen viewer), facts, open houses, payment estimate (principal and interest only, example rate the client can change), mini map, similar homes in the same city ±20%, "Ask Zack about this home" / "Request a tour" (saved to `home_questions`, shown on Console > Today with Done; 15 a day per client), "Not for me".
- Sellers and past clients get a "See what's for sale near you" card in their hub (deal's market_area). A seller with no saved search opens home search on their area.
- Self sign-up: /login "New here?" > Create a free account (`create-account.tsx`): name, email (default) or US mobile, Buying/Selling/Just looking. `/api/sign-up/start`: honeypot + 2.5 s minimum, US numbers only (`src/lib/us-phone.ts` turns away Canada/Caribbean +1 codes, the usual SMS-pumping targets), `signup_gate()` caps (texts: 3/hour and 5/day per number, 5/hour per sender, 20/hour total; email 4/hour per address, 8/hour per sender, 60/hour total), same answer whether or not they already have an account. Code by Supabase (Resend when set up). After the code: /welcome calls `claim_self_signup()` (no service key needed): links to a matching contact with no login and no deal, else makes a Lead (source "Client page sign-up", tags Lead/Website/Portal account, next touch today) and a connect_requests row so it shows on Today. A match who is on a deal gets a separate Lead card and sees home search only; Zack's deal Invite then moves the login over (`moveSelfSignup` in client-logins.ts).
- Migrations 0017_home_search and 0018_self_signup applied to STAGING ONLY. Live needs both on the real DB, then merge staging -> main. Supabase Auth must allow new sign-ups (it's the default). Suggested for Twilio: Messaging > Settings > Geo permissions = United States only.
- Sample homes: `supabase/seed/staging_sample_listings_v2.sql` (86 sample listings, Unsplash stock photos, fixed seed). STAGING ONLY.

### Dec 19 evening: home search went live; self sign-up held back (Zack: "Live, sign-up later")
- Real DB got 0017_home_search and only the rate-limit half of 0018 (signup_attempts + signup_gate, recorded as 0018_self_signup_gate_only). claim_self_signup is NOT on the real DB yet, on purpose, so nobody can make their own account there.
- The app switch is signupOpen() in src/lib/staging.ts: on for the test site, off live unless Vercel production has SIGNUP_OPEN=1. When off: no Create account button, /api/sign-up/start answers 404, /welcome and / send no-profile logins to /deal, /homes doesn't claim.
- To open sign-up later (after the ValleyMLS feed and Resend emails work, and only on Zack's yes): apply the claim_self_signup part of supabase/migrations/0018_self_signup.sql to rjppyyfdebkpqafaxukn, set SIGNUP_OPEN=1 in Vercel production, redeploy.

## Dec 21: Ask Zack anything + offer "i" explanations (staging only)
- Zack (main chat): "Build them here", for two pieces from his paused nightly routine. Not approved and not built: an AI chat box on the answers page, a public landing page with a move-plan quiz.
- `/answers` (signed-in clients, like /deal): 36 plain answers in 5 topics (Buying, Selling, Offers, Closing, After you move in), instant search (every word must match, prefix match, question words weigh more), topic chips on phones / sticky topic list on computers (900px+), deep links (`/answers?topic=offers#earnest-money` opens that answer), "Ask Zack about this" pre-filled text on each answer, "Text Zack" card, general-information note top and bottom. Their own topics come first (seller: Selling, Offers; buyer: Buying, Offers; closed deals: After you move in).
- Wording lives in one file: `src/lib/answers.ts` (`a` = full answer, `short` = Offers sheet version). Readable copy for review: /mnt/project-files/client-hub/ask-zack-answers-wording.md. Alabama facts checked Dec 21: Madison County homestead (own and live there Oct 1, apply by Dec 31, madisoncountyal.gov), property taxes due Oct 1 / late after Dec 31 (revenue.alabama.gov), caveat emptor exceptions (nolo.com summary of Ala. Code 6-5-102). Re-check yearly.
- Offers screen: "i" on You'd net about, Earnest money, Toward their costs, Inspection period, Closing date (`src/app/deal/info-tip.tsx`, native <dialog>, bottom sheet on phones, centered card on computers, drawn into the .p-shell so dark mode works and the offer card's styles don't leak in). "How to compare offers" card under each offer and on the empty Offers screen.
- Entry points: "Ask Zack anything" card on Home (after "How your sale works"), on the no-deal page, and an Answers tab only for accounts with no deal (the tab bar stays at five tabs at most).
- No database change. Going live (on Zack's yes): merge staging -> main.

## Dec 22: Home Hub after closing (staging only, nightly catch-up)
- Prototype's "Home Hub" screen. On a closed deal the client's Home tab becomes the hub: "Your home" badge, Welcome home / Sold, Latest from Zack, then for purchases: Coming up reminders (homestead, property taxes, first payment, Form 1098, HVAC filter, smoke alarms; worked out from closing_on and today in `src/lib/hub.ts`), first-year checklist, seasonal upkeep. Everyone closed: neighborhood market snapshot (area_sales, last 90 days), "Your home file" (documents), homes near you, what's next, Share Zack with a friend (phone share sheet; site sends nothing). The deal checklist and key dates hide on closed deals.
- Mark done / Remind me later and seasonal ticks live in the client's own browser (localStorage), no database change.
- Facts follow src/lib/answers.ts (homestead: own and live there Oct 1, apply by Dec 31; taxes due Oct 1, late after Dec 31).
- Sample: 214 Sample Creek Ln (closed Dec 17) on Sample: Jordan Ellis, staging only (supabase/seed/staging_home_hub_sample.sql).
- Gap list: PROTOTYPE_GAPS.md. Going live (on Zack's yes): merge staging -> main; no migration.

## Dec 22: Home Hub renamed
- Zack: "Let's not call it Home Hub - let's call it something like [clients name] RE Dashboard". The closed-deal Home tab now opens with "<first name>'s RE Dashboard" (my_first_name of the signed-in person; "Your RE Dashboard" if none) in place of the greeting. "Home Hub" appears nowhere a client can see; it's only the prototype's name in code comments. No text or email template used the name. Staging only.
- Dec 22 (Zack: "Every client page"): the RE Dashboard name now shows on every client page, not only closed homes. Home tab: big title "<first name>'s RE Dashboard", then "Good morning. <where things stand>" (closed: "Welcome home."). Offers, Documents, Market and vendor tabs: small line above the tab title. Ask Zack anything: small line above its title. Homes: a small line above the search on phones, and beside the ZY mark on computers; hidden for Zack's own login. Helper: dashboardName() in src/app/deal/card-bits.tsx. The single-home page has no header, so it has no name line. Staging only.
- Dec 22: Text Zack / Call Zack buttons all use Zack's own cell, 256-783-5077 (sms:/tel: +12567835077), on live and test; the Twilio number is never on a client button. On computers (hover + fine pointer) a CSS rule at the end of globals.css prints the number under or beside every Text/Call Zack button, since sms: and tel: links often do nothing there. Staging only.
## Dec 22: live (Zack: "Put it live")
- Only two changes went live: the "<first name>'s RE Dashboard" name on every client page, and Zack's number shown under Text/Call Zack buttons on computers. The after-closing RE Dashboard screen (reminders, first year, seasonal upkeep, src/app/deal/home-hub.tsx etc.) stays on staging only; it was not approved for live. No database change.

## Dec 22: Homes near yours on a seller's dashboard (staging only)
- Zack: "For active listings ... active homes for sale / recently closed around you <90 days". Home tab of an active sell deal: "Homes near yours" card (src/app/deal/near-you.tsx, near.css). For sale now (Active/Coming Soon) and sold in the last 90 days, within about 3 miles of the client's listing (lat/long box) or the deal's town, similar type and within 25% of their price (widened if fewer than 3). Each home: price, sold date or status, price cut, beds/baths/sq ft, $/sq ft, sold-to-list %, days on market, distance, address (respects address-withheld), listing office. A plain line compares their $/sq ft with the middle asking and sold $/sq ft. Sold half only when mls_settings.show_sold is on (turned on in STAGING only, sample data). Replaces the "See what's for sale near you" link for active sellers. MLS rule checks listed in PROTOTYPE_GAPS.md. No migration.
- Dec 22 (Zack: "the files should be broken out based on the house they apply to"): Documents tab now shows one card per home, always with its heading (Selling / Buying / Your home / Sold, street, town, file count), the home the client was viewing first, other active homes next, closed homes last. Staging only. Sample: SAMPLE Closing statement on 214 Sample Creek Ln.
- Dec 22 formatting pass (staging): link cards (How to compare offers, Homes for sale near you, Find a trusted pro, Ask Zack anything) now one row at every width; .p-card is a column by default, which stacked the offers card. Icons/arrows no longer squeeze on small phones. Market header no longer says "Huntsville and around Huntsville". Tablet (600-899px) home search shows two homes per row. Live (main) still has the old offers-card layout until Zack says go.
- Dec 22 (Zack: "take everything in the queue live"): main d1f557a = after-closing RE Dashboard, Homes near yours (hidden on live until listings exist; the plain "See what's for sale near you" link stays meanwhile), Share Zack privacy line. Live DB: 0 listings, show_sold off, 0 area_sales.
- Dec 22 "Save Zack's contact" (/zack.vcf, agent card button, text sign-up confirmation): test site only, gated by contactCardOn() (NEXT_PUBLIC_STAGING or NEXT_PUBLIC_CONTACT_CARD=1). Zack wants to look first. Live /zack.vcf returns 404. No email on the card (none confirmed).
- Inbound texts to the Twilio number: logged in messages (matched to a contact by phone), shown in console Messages; STOP/YES handled; nothing forwarded to Zack's cell.
- Dec 22 suggested replies (test site only): table reply_drafts (migration 0019, applied to staging DB only), /api/replies (GET waiting client texts + thread, POST {messageId, body}; CRON_SECRET bearer), console Messages "Replies to approve" with Approve and send / Edit / Dismiss; Sunday asks first; sends through deliver() with opt-in check. Live needs: migration 0019 on the real DB + merge, on Zack's go.
- Dec 22 fix (staging 844c158): Ask Zack anything card icon stretched (link-card CSS caught .c-journey-ic) and bottom menu under checklist dots (.p-tabs z-index). The stretch is also on LIVE since the link-card CSS went live; pushing the fix to main was blocked by auto mode, waiting on Zack's yes.

## Dec 23: client page for people with no deal yet (staging only)
- Zack: "we should plan on having more than just pages for clients w/ an active deal", "Make sure it shows some teasers as if they'd get more if they were signed on as a client", "if a prospective client goes to active and then to under contract it should all look pretty similar, maybe just some different tabs/tools".
- One dashboard that grows: a signed-in contact with no deal gets the same RE Dashboard in its "not started" state (src/app/deal/no-deal.tsx): the same big card with an empty step bar ("Step 1, when you're ready"), a "What are you thinking about?" picker (Selling/Buying/Both/Just curious + note) that lands on Zack's Today list as a home_questions row, "What's your home worth?" (asks Zack for a market analysis; no estimate number is shown, there's no address or value data), Huntsville market snapshot (hidden while area_sales is empty, as on live), labeled sample previews of deal tools ("What unlocks when you start with Zack"), refer a friend, Ask Zack, agent card. Past clients also get Seasonal upkeep, and their page leads with the home value request, market and upkeep; the next-move card and previews sit lower (Zack: "I'm not trying to push them in to a move. I want it there but not at top").
- Kind: migration 0026 `my_page_kind()` (applied to STAGING only) returns past / prospect / sphere and buy/sell/both from the contact's type and tags; src/lib/page-kind.ts mirrors it for View as client. Order of cards differs by kind.
- Tabs: everyone now has Home and Market (no-deal: Home, Homes, Market, Answers). /deal?tab=market works with no deal (Huntsville).
- View as client strips "Sample:" from the first name; the picker and value button are read only there.
- To go live: apply 0026 to the real database, then merge to main.

## Dec 23: everyone who texts YES gets a page (staging only)
- Zack: "If someone texts the page, they should absolutely get a page lol."
- autoInviteOnOptIn (src/lib/auto-invite.ts) no longer needs an active deal. No-deal contacts get pageInviteText() (src/lib/sms.ts), filed in client_invites with deal_id null, purpose "homes". Still once per person, any day (it answers their YES).
- Twilio inbound: a YES from a number on no contact calls contact_from_text_signup() (migration 0027, staging only): if that number signed up on the website in the last 30 days, it becomes a Lead contact (tags Lead, Text sign-up; next touch today, Monday if Sunday; opted in), linked to the sign-up, then gets the link. Never a second contact for a known number; a bare YES with no sign-up stays an unknown number.
- To go live: apply 0027 to the real database, then merge to main.

## Dec 23: public front door at the site root (staging only)
- Zack: "do we need a landing page for prospective clients? Something that I could put in my IG bio ... Once they sign up it would take them to their other page?"
- "/" signed out now shows the front door (src/app/landing.tsx, landing-form.tsx, landing.css) instead of redirecting to /login. Signed-in people still go to /console or /deal. Works on any domain, so yotherrealty.com can point straight at it.
- One sign-up box (name, mobile, the exact CONSENT_TEXT) posts to the existing /api/text-signup. Their YES reply makes them a Lead (contact_from_text_signup, 0027) and auto-invite texts the link to their no-deal page. No migration.
- "Client sign-in" in the header and "Already a client? Sign in" in the hero go to /login. Home Screen app: manifest start_url is now "/?app=1", which sends signed-out people to /login; icons saved before this (start_url "/") are caught client-side (standalone mode -> /login).
- The front door is the only indexable page, live only (robots index on production, noindex on staging; every other page keeps the layout's noindex).
- Owner preview: /?preview=landing (also "Your public page" in the console menu), shows the front door while signed in.
- To go live: merge to main. Nothing on the database.
## Dec 23 nightly catch-up (staging only)
- Buyer "Your home search" tiles and seller "Zack's launch plan" on the client Home tab (src/app/deal/stage-cards.tsx, stage-cards.css). No migration. Staging sample rows: supabase/seed/staging_stage_cards_sample.sql. Details in PROTOTYPE_GAPS.md.

## Dec 24 nightly catch-up: client questionnaires (live)
- /deal/questionnaire?deal=<id> (src/app/deal/questionnaire): seller property questionnaire or buyer wish list, picked by the deal's kind. Questions, checks and console labels all come from src/lib/forms.ts. Home card: src/app/deal/form-card.tsx. Console: src/app/console/deals/form-answers.tsx. Zack's own sign-in sees it read only.
- Migration 0029_client_forms.sql (STAGING ONLY): client_forms (one per deal and kind) and save_client_form(), the only way a client can write. It merges each page of answers, checks they're on an active deal of that kind, and on send adds one line to home_questions (Today). Nothing texts or emails.
- Home search accepts several places joined with "or" (src/lib/mls.ts).
- To go live, on Zack's yes: apply 0029 to the real database, then merge staging -> main. The code is safe on main without 0029 (cards stay hidden).
- Dec 24, 03:45 UTC LIVE (Zack: "Both live"): 0029 applied to the REAL DB and these commits cherry-picked onto main. Nothing else from staging went along (contact card and suggested replies stay test-only). His broker has not reviewed the "Condition and known issues" page as far as we know; that was suggested to him.

## Dec 24: papers that don't come from Dotloop (live)
- Zack, about a VA contract signed in DocuSign: "I'd like to get those documents in her client portal without manually doing it."
- He emails or forwards the PDF from his own Gmail to the vault address with the property address in the subject (or the text). The same 15-minute check files it. Rules in src/lib/vault-rules.ts, second half.
- Sender check (`ownSenderVerified`) is stricter than Dotloop's because anyone can have a gmail.com address: one From line with only his address, the vault in To or Cc, and Google's newest Authentication-Results showing DKIM and DMARC pass for gmail.com. Bcc to the vault is refused on purpose.
- Matching (`matchOwnMail`): house number plus the whole street name, subject first, then the text. No match, two properties, or two deals on one side = it waits (status no_deal). With a buyer and a seller deal at one address, papers that don't say what they are wait too; "buyer" or "seller" in the subject settles it.
- PDFs only. A signed or executed contract takes the place of the one sale contract the client sees, whatever the file is called, and keeps that name plus "(signed)". If two sale contracts are showing, neither is hidden.
- Console > Today lists papers that couldn't be filed ("Papers not filed yet"), Dotloop ones included, with Done to clear.
- Migration 0030_vault_own_mail.sql adds vault_mail_settings.own_sender. Null = off, so the code is safe before the switch is on.
- Checks: `node scripts/check-vault-mail.mjs` (pretend inbox and database, no network).
- The test site has no vault inbox connected, so the first real email is the first full proof.
- Dec 24 LIVE (Zack: "Put it live and file it"): 0030 on the real database, merged to main, own_sender set to his Gmail address. Donna's signed VA contract is the first paper through.

## Dec 24: Client activity (live)
- Zack: "I need a view of people who have activated their accounts.. do i get to see who is interacting with what and when they are?"
- Migration 0031_client_activity.sql (real and staging): `client_activity` (one row per screen, document, home or answer a signed-in client opens, plus Text/Call Zack taps), `log_client_activity()` (the only way in; person comes from the sign-in, agent ignored, 5-minute repeats dropped, 400 a day cap, rows cleared after a year) and `client_activity_report()` (agent sign-in or the owner's own database connection only). Clients can't read any of it. Sign-ins, vendor taps, hearts, saved searches, questions and sent forms come from the tables that already held them.
- Screens are counted in the browser (`src/components/track.tsx`), so links loaded ahead of time and "View as client" don't count. Documents are counted in /api/documents/[id].
- Where someone stands: Signed in (has opened a session) > Signed up (replied YES or has a login) > Invited (invite sent, sign-up form filled, or their personal sign-up link was made) > Not invited. A visit = activity with no gap over 30 minutes.
- Console > Client activity (`src/app/console/activity`). The CRM page in Claude has the same view (Deals tab > Client activity) and "View as client" by each client's name: activity.js + activity.css in /mnt/project-files/yother-crm-page.
- /deal?as=<id> while signed out now comes back to that client after signing in.
- Privacy page: two new lines (what's collected, why) + date. They go live with the rest.
- Dec 24, 18:58 UTC LIVE (Zack: "Put it live"): 0031 on the real database, merged to main, pinned CRM page updated. Counting starts from then; sign-ins, vendor taps and questions before it still show because they were already kept.
- Staging sample rows: supabase/seed/staging_client_activity_sample.sql.

## Dec 24: Page assistant (test site only)
- Zack: "Can we have some type of chatbot pwered by Claude in the portal for clients?", "They should be able to tweak filters", "clean and not clunky... something they see they ahve but not forced to use", "Maybe even a bot for their page in general". And: "I'd also like to sell a packaged version to brokerages / agents".
- One optional assistant. Homes: a "Describe what you want" chip in the filter row. Dashboard and answers: an "Ask" button. Home page: a card. It never opens by itself. It sets the same search and filters the screen uses (`toCriteria` in `tools.ts` -> `Criteria`), so a filter changed by hand is what the next message starts from.
- `src/lib/assistant/`: `settings.ts` (who it works for, limits), `wording.ts` (every fixed line a client can read), `prompt.ts` (standing instructions), `tools.ts` (what it can look up), `rules.ts` (checks that don't rely on the AI), `run.ts` (one message from start to finish), `model.ts` (Claude, prices), `practice.ts` (stand-in replies, test site without a key only). API: `/api/assistant`. Screen: `src/components/assistant.tsx`. Agent's page: Console > Page assistant.
- What it can reach: everything goes through the signed-in client's own database access, so hidden papers, other clients and Zack's notes aren't there to find. The agent's own sign-in gets home search only (it could otherwise read every client).
- Fair housing: `areaTopics` spots questions about people, safety, schools and worship and the app adds one standard line, the same for everyone. `steers` pulls any reply that starts rating an area. No tool can filter by any of it. Listing descriptions are cleaned of such lines before the AI sees them.
- Contract meaning, price advice, legal and lending: it prepares a note to Zack that the client edits and sends (`askZack`). Nothing sends by itself.
- Chats aren't saved. They sit in the browser tab (sessionStorage). `assistant_usage` keeps counts, tokens, cost and which check stepped in, per client, never words.
- Dec 25 (Zack: "twinkle, sparkle or something... maybe a note pointing to it the first time they come to the home search?", "make sure they have one on their home page"): `useTwinkle` runs about 7 seconds per spot per visit and stops for good after the first question (off for reduced motion). `AssistantTip` is a one-time note under the Homes filters, in the page so it covers nothing. "Shown" and "used" sit on the client's own sign-in, so once per person, not per phone, and no table was needed. Test site only: `?assistant=new` on /homes or /deal shows both again.
- Later Dec 24 (Zack: "I don't see it in the home page...I'd like for it to be similar to the home search... up top and sparkling"). Why he missed it: he was signed in as himself, and /deal hid it from the agent; it also sat under the deal card, near the bottom of a phone screen. Now `AssistantTop` sits right under the greeting on every home page (any deal, closed, no deal): the dark button, then questions from `starters.ts` picked from what's really on the page (`factsOf` in `info.ts`), and its own one-time note.
- Zack's own look (signed in as himself, or "View as client") shows it as a new client sees it, every time. There `Ctx.dealIds` holds every page and paper lookup to the client or the one deal on his screen, because his sign-in can read everyone. Notes can't be sent from his look.
- Remembered per person: `assistant_used`, `assistant_tip_homes`, `assistant_tip_deal` in `user_metadata`. On the test site, each tap of a sign-in button clears them.
- Showings in `my_page` come from `sellerShowings`, so only feedback Zack has shared, never an agent's name. The reply never says or hints that other feedback exists.
- Limits: 8 messages a minute and 40 a day per client, 2,000 messages and $25 a month for the site. All in `assistant_settings`.
- Two switches, off by default: `read_documents` (paper wording may go to the AI) and `share_listings` (MLS listing details may go to the AI; sample homes always can). Confirm with ValleyMLS/Bridge in writing before the second. Coming Soon homes: check that too.
- Needs `ANTHROPIC_API_KEY` in Vercel (Preview, branch staging, for the test site). Without it the test site shows clearly labeled practice replies and the live site shows no assistant at all.
- Migration 0033_page_assistant.sql: staging only.
- Checks: `node --experimental-strip-types scripts/check-assistant.mjs` (pretend database and scripted replies, no network). It has never been run against the real AI: do that first once the key is in.
- Privacy page: two lines drafted. They go live with the rest, after Zack reads them.
- Going live (only on Zack's yes): 0033 on the real DB, merge to main, key in Vercel Production, then turn it on in Console > Page assistant.

## Dec 24: showings and feedback for sellers (live)
- Zack: "Our seller pages need some tab or something showing feedback they've received on their showings... we should be able to see how many times it's been shown and the feedback that was submitted if you were linked to ShowingTime." Homes for now: 2315 Gallatin, 112 Fawn Forest, 106 Birch Falls. 2207 La Salle stays off on his word.
- ShowingTime has no link an outside site can switch on, so this reads its emails. They can sign a person in to his account, so nothing keeps the email text or its links: only the appointment, the agent's name and office, and the answers are saved.
- Migration 0032_showings.sql (real and staging): listing_showings, showing_feedback, showing_mail (read log), deals.show_showings, vault_mail_settings.showing_sender (null = off). record_showing_event() is the only way in, one row per ShowingTime appointment number, so repeats and late emails change nothing. seller_showings() is all a seller can read: days, times and shared feedback, never the agent or the original comment.
- src/lib/showing-rules.ts reads the emails, src/lib/showing-mail.ts runs inside the 15-minute vault inbox check. A home is matched by MLS number, then address, to an active sell deal. No match = nothing kept but the address and MLS number, and nothing is created.
- Counted = confirmed, not cancelled, not marked "Didn't happen". A changed piece of feedback goes back to waiting.
- Every comment waits for Zack: Today, the deal, or the CRM page in Claude (showings.js, showings.css). A comment that may hold something private starts with an empty box.
- Client side: Showings tab takes the Homes place in the bottom bar while a home is Listed; Homes stays reachable from Home. Once under contract, the Home card leads to it.
- No update text goes out for a showing or feedback.
- Checks: node scripts/check-showing-mail.mjs and supabase/tests/showings_rls.sql (rolls back). Sample rows: supabase/seed/staging_showings_sample.sql.
- Dec 25, 00:24 UTC LIVE (Zack: "Yes"): 0032 on the real database (as 0032_showings and 0032_showings_activity), merged to main, pinned CRM page updated, past showings loaded (Gallatin 6, Birch Falls 3, Fawn Forest 3; all feedback unread).
- How it stays current: a daily Claude check of the ShowingTime emails in his own Gmail, his choice over sending them to the vault inbox. So showing_sender stays empty and the 15-minute reader stays off. If showing-rules.ts changes, the daily check's copy of the reader has to be rebuilt too.

## Dec 24: Snap a home + Start an offer (test site only)
- Zack: "Could we have a camera option for active buyers up there in front of a house that is actively listed? Could they take a picture? ... pull the MLS listing for them? Can give them facts and even say submit an offer something like that". He agreed (thumbs-up): location narrows it down, the picture picks among them, the buyer picks when the two don't agree.
- Screen: /homes/snap (src/app/homes/snap). Doors: the camera in the Homes search box, and a row in "Your home search" on a buyer's home page before contract. Hidden, and /homes/snap goes back to /homes, while there are no listings (live site before the feed).
- How it decides: src/lib/snap.ts, plain functions. The phone sends only its grid square (cellOf, about half a mile); homesAround returns the listed homes in and around it; the phone ranks them (rank) and compares the house number in the picture (compare). It never opens a home by itself. More than 250 m off = asks for the address. Homes whose seller keeps the address off the internet are left out, since a match would give the address away.
- Picture reading is NOT built. On the test site "Try it from your desk" (practice.ts) stands in for the location and for what the reader would say, and labels it. To build it: read the house number (and compare with the photos of the homes in reach) and pass { number } to compare(). It needs the AI key, its own on/off switch, a daily limit, the MLS okay before listing photos go to the AI, and a line on /privacy that pictures go to Anthropic.
- Pictures: stay on the phone unless the client taps "Keep my picture". Then /api/homes/picture cuts out hidden details (cleanJpeg) and saves it in the private bucket home-pictures, one per home, and hearts the home. Client sees it on the home's page and on the Snap start page and can delete it; Zack sees "Their picture" on Console > Buyers. Deleting a contact removes the rows but not the files: clear the bucket folder named with their contact id.
- Start an offer (src/app/homes/offer-sheet.tsx), also on every home's page: a home_questions row, kind 'offer', on Today. Never an offer, and no price box on purpose: the price is private until agency has been explained, and Zack may be the seller's agent. src/lib/snap-context.ts adds the lines that fit: his own listing, his company's listing, already under contract elsewhere, another agent, the written agreement. Pending homes say "Backup offer". No button on the client's own sale or the home they already have under contract.
- Rules checked Dec 24: Ala. Code 34-27-82 as changed by HB 230 (2025): a written agreement is needed before a licensee submits an offer for pay, and a buyer can't be required to sign one just to be shown a home. ValleyMLS's own display rules could not be read: check them for location matching and for keeping a client's picture beside a listing.
- Wording: src/lib/snap-wording.ts (all of it, with {agent}, {brokerage}, {mls}, {phone} from settings). /privacy has two new lines.
- Migration 0034_snap_home.sql: staging only (there as 0034_snap_home and 0034_snap_home_activity). Sample row: supabase/seed/staging_snap_sample.sql.
- Checks: node --experimental-strip-types scripts/check-snap.mjs.
- Not tested: a real phone outdoors (camera, the Allow question, how close the location is on a real street).
- Going live, only on Zack's yes and after the feed: 0034 on the real database, then merge.

## Dec 25 nightly catch-up: listing description and listing approval (test site only)
- Screens /deal/description and /deal/approve (src/app/deal/description, approve; shared shell copy-head.tsx, reads in listing-copy-data.ts, writes in listing-copy-actions.ts). Zack's side: ListingCopyPanel on Console > Deals.
- Migration 0035_listing_copy.sql: deals.listing_copy (one record per deal) plus save_listing_copy() for clients and send_listing_copy() for the agent, which keep the order: agent's version, client's okay, agent asks, client approves the listing at the current price. Staging only. Main is safe without it (the cards and panel hide).
- Wording and rules: src/lib/listing-copy.ts ({agent}, {mls}, {phone} from settings). lookTwice() flags words to check before the MLS; it's a prompt, not a ruling.
- Zack's unsent wording stays in his browser (localStorage), since clients on the deal can read the record.
- Not counted by name in Client activity: a new action name means changing that table's check. It counts as opening the dashboard; approvals show in full.
- Checks: node --experimental-strip-types scripts/check-listing-copy.mjs, supabase/tests/listing_copy_rls.sql (rolls back).
- Going live, only on Zack's yes: 0035 on the real database, then merge.

## Dec 26 nightly catch-up: buyers' Tours and Your offers (test site only)
- Screens: `?tab=tours` and `?tab=offers` on an active purchase (src/app/deal/buying.tsx, buying.css). Words in src/lib/buying-wording.ts, rules in src/lib/buying.ts. No migration.
- A buyer's offer uses the same `offers` rows as a seller's. On a purchase the label is the home's address. A label that doesn't read like an address is taken as the agent's own note and isn't shown (homeOnOffer), though the client's sign-in could still read it, as before.
- A home's photo goes on an offer only when the address matches exactly (sameHome).
- `deal_homes.note` ("Note for the client" in the console) was collected but never shown. Tours shows it. **Before going live, look through the notes already on the real database**, since clients will start seeing them.
- Client activity counts Tours as opening the dashboard: a new action name means changing that table's check.
- Checks: node --experimental-strip-types scripts/check-buying.mjs. verify/walk.mjs and seed.sql cover both screens, but `verify/run.mjs` was NOT run (installs aren't allowed in unattended runs) and nobody has looked at these screens in a browser yet. Do both before going live.
- Going live, only on Zack's yes: read the notes, then merge. Nothing to run on the database.

## Dec 27 nightly catch-up: price report, and Tours in the bottom bar (test site only)
- Price report: /deal/price (src/app/deal/price, read in price-report-data.ts). Zack's side: PriceReportPanel on Console > Deals. Rules and every client line: src/lib/price-report.ts ({agent}, {phone} from settings).
- Migration 0038_price_report.sql: deals.price_report (one record per deal) plus save_price_report() for clients (pick one of the prices offered, or ask for an update) and send_price_report() for the agent (send, take back, use their pick). A pick has to match the newest report, and never changes deals.price: the agent sets it. Staging only. Main is safe without it (card, link and panel hide).
- Costs are one dollar total per price, typed by Zack. No percentage is stored or shown. With no costs there's no net, only a line that he'll go over it.
- Setting a new price after the listing was approved asks the client to approve the listing again (0035 works that way).
- Zack's unsent numbers stay in his browser (localStorage), since clients on the deal can read the record.
- Tours tab: toursInBar (src/lib/buying.ts) decides, toursDeal (src/lib/tours-tab.ts) finds which purchase for Homes and Answers, one more question asked alongside the others. "Before going live, read the notes" from Dec 26 matters more now, since Tours is one tap away.
- Checks run: node --experimental-strip-types scripts/check-price-report.mjs, supabase/tests/price_report_rls.sql on staging (rolls back). Every state of the screen, card, plan, bar and panel was rendered in code with pretend data.
- NOT done: verify/run.mjs (installs aren't allowed in unattended runs) and nobody has looked at it in a browser. verify/seed.sql has a new unlisted sale for Al so /deal/price, /deal/description and /deal/approve open for real in the walk (Ann's sale is past them and was only testing the redirect). That addition hasn't been run either.
- Going live, only on Zack's yes: 0038 on the real database, then merge.

## Dec 28 nightly catch-up: a seller's listing at a glance (test site only)
- Home, while a sale is in its second step (Listed): src/app/deal/seller-glance.tsx, numbers and words in src/lib/glance.ts. Views and saves come from listing_stats, showings from seller_showings(), offers from the same rows as the Offers tab. No migration.
- A number we don't have is left out. Showings follow showingsInBar, so a home nobody is tracking never says it had none. With one number left, nothing shows.
- The reach card (reach.tsx) draws the week day by day once three days are in (weekByDay in src/lib/reach.ts). A day nobody reported shows a dash, not a zero. Its rows are now read in pages: past 1,000 the newest days were the ones that went missing.
- Checks run: node --experimental-strip-types scripts/check-glance.mjs, and every state of the card rendered in code with pretend data. verify/walk.mjs opens it (Ann's sale is Listed).
- Going live, only on Zack's yes: merge. Sellers with a listed home would see showings and offers right away; views wait for the first site report (none on the real database as of Dec 28).

## Dec 28: every screen added since Dec 24, looked at in a browser (test site only)
- Zack: "Yes, install and check." The checker (package.json and verify/package.json) was installed on the builder's own computer and the whole check run. Looked at, phone and computer, light and dark: price report, listing description, approve your listing, Tours, Your offers, listing at a glance, page assistant (practice replies), Snap a home and Start an offer (practice location), and Zack's panels on Deals.
- Fixed: a seller getting ready could see three "Your next step" cards with three big buttons. Now the first thing waiting has the button and the rest are rows under it (NextRow in stage-cards.tsx); the final okay comes first, then the launch plan's order. Dark mode: green and rust words, the week's bars and empty photo boxes were hard to see or too bright. An offer with one term in no longer leaves half a row empty. Centered the empty photo in Snap a home.
- New for good: verify/ready.mjs taps through getting a home ready from both sides (pick a price, Zack sets it, approve the words, the final okay, a price that moves), Tours and offers, and the glance with numbers missing.
- Two checks had gone stale when the samples grew on Dec 26 and 27 (a fixed row count in isolation.mjs, and Al's second sale in client.mjs, which stopped the run early). Neither was a hole in the portal.
- Still not checked: a real iPhone, the camera and location outdoors, the real AI.

## Dec 29 nightly catch-up: earlier updates, and the wiring warning (test site only)
- Earlier updates: src/app/deal/updates.tsx under the newest one on Home; which ones and every word in src/lib/updates.ts. Zack's side: an "Earlier updates" fold on each deal in Console > Deals, with Remove.
- Migration 0039_deal_updates.sql: a deal_updates table filled by a trigger on deals.latest_update, so the CRM page in Claude needs no change. Within 30 minutes of the last one it's a fix (replaced); cleared means taken down (deleted). Clients read their own, change nothing. It starts from the update each deal shows today; older ones were never kept. Staging only. Main is safe without it.
- Texting is untouched: page_alert_on_update (0028) still decides.
- Wiring warning: WireWarning on Home for an active deal from its third step on. {agent} from settings.
- Checks run: node --experimental-strip-types scripts/check-updates.mjs; all 39 migrations, verify/seed.sql and supabase/tests/deal_updates_rls.sql on a throwaway Postgres on the builder's computer (each made-up person reads only their own); every state rendered in code.
- NOT done: supabase/tests/deal_updates_rls.sql on the staging database and supabase/seed/staging_updates_sample.sql (that tool stopped for an approval nobody answered), verify/run.mjs (installs aren't allowed in unattended runs; the new part of verify/ready.mjs has never run), and nobody has looked at it in a browser.
- Going live, only on Zack's yes: 0039 on the real database, then merge.

## Dec 30: first weekly upkeep (test site only)
- Zack: "Yes, install them" (the packages this code already lists, for this run). `verify/run.mjs`: 1,167 of 1,167 before the speed step, 1,170 of 1,170 after it (three new checks on the code screen), and no check changed its answer between runs.
- Speed: /login opens with 110 kB of code instead of 180. Supabase's library now comes right after the page is up (src/lib/sign-in-code.ts). Other pages unchanged; heaviest are /console/deals 187 kB, then /homes 126.
- Updates: @vercel/blob 3.0.0 to 3.0.1 (six fewer packages under it; its nightly backup hasn't run for real on this version). `npm audit` shows only the known postcss warnings, now rated high, still build-time only and still waiting for Next.js 16. Left alone: supabase-js 2.121 (no security reason, and it's the sign-in library), unpdf 3.1.1 (one day old), and the big jumps: Next.js 16, React 19.3, TypeScript 7, ESLint 10.
- Going live, only on Zack's yes: merge. Nothing to run on the database. The sign-in fixes below are worth having live soon.
- Safety, reading only: no errors on the live site in 7 days, nightly backups all ran, no stuck texts, one agent login, no public file folders. Supabase's notices are the known ones (functions that check who is asking, tables only the server reads, pg_net's place, leaked-password check, and nobody uses passwords).
- Both databases match their files: all 39 migrations on a throwaway Postgres against staging, and main's against the real one (functions apart from comments, access rules, triggers, tables, columns, constraints, indexes). The one difference is `claim_self_signup`, off on the real one on purpose. supabase/tests all pass on that copy, deal_updates_rls.sql included.
- Sign-in, reviewed by reading (all of this is on the live site too, none of it a hole a stranger can use):
  - A mistyped code said "That code has expired". Supabase answers both the same way, so the words now cover both (src/lib/sign-in-code.ts).
  - A code pasted as "123 456", the way our own email shows it, lost its last digit. Fixed on both code screens.
  - `ensureClientLogin` took a failed profile read for "nobody's sign-in yet". At a bad moment an invite could have moved someone else's sign-in, or Zack's own, to that client. It now stops and says try again. Same for moving a self-made account.
  - An expired email link keeps the page they were headed to. A failed lookup before a sign-in email is logged.
- Vault: a failed read of the deals stops the run and is tried again, where before every new paper would have landed on Today as having no home.
- Removed: messages/drafts.tsx and its two actions (replaced by the reply box on Dec 22), two unused names, five starter pictures, and 94 style rules nothing uses. globals.css 65.3 to 57.6 kB.
- Left for later: some mail scanners open every link in an email, which would use up a sign-in link and its code before the client taps it. A page with a button in between would fix that. Two people who share an email can't both be invited by it (they get a plain message); use their own numbers.

## Dec 30 nightly catch-up: everything that's happened, and comparing saved homes (test site only)
- Both come from a newer copy of the prototype that nobody had compared before (see "There are two prototypes" in PROTOTYPE_GAPS.md).
- History: `/deal?tab=activity` (src/app/deal/happened.tsx), every rule and word in src/lib/happened.ts. It reads only what the client can already see elsewhere: shared papers, showings and shared feedback, offers that aren't declined on a sale, updates, ticked steps. Something with no known day is left out. A card on Home leads to it once there's something to show.
- Migration 0040_history_dates.sql: offers.added_at (fills itself) and deal_steps.checked_at (a trigger, on ticking). Rows from before have neither. done_at still means the day it really happened, so "Done Dec 22" on Home is untouched. Staging only. Main is safe without it.
- Compare: `/homes/compare?h=key,key` (src/app/homes/compare), rules in src/lib/compare.ts. Which homes are compared lives in the address. Only the client's own hearts can be asked for. Sold homes stay out. No migration.
- Client activity counts the history as opening the dashboard and the comparison as opening Homes: a new action name means changing that table's check.
- Checks run: scripts/check-happened.mjs and check-compare.mjs; all 40 migrations, verify/seed.sql and supabase/tests/history_dates.sql on a throwaway Postgres on the builder's computer; every state of both screens rendered in code, failed reads included.
- NOT done: verify/run.mjs (installs aren't allowed in unattended runs). verify/walk.mjs has the new screens on its list, not run yet, and nobody has looked at either in a browser.
- Going live, only on Zack's yes: 0040 on the real database, then merge. The comparison stays off there until the MLS feed is in.

## Dec 30 evening catch-up: the seller's wrap-up, and what market numbers mean (test site only)
- Wrap-up: `/deal?tab=sold` (src/app/deal/sold.tsx, sold-client.tsx), every rule and word in src/lib/sold.ts. Open for a sale from its third step on and after closing (wrapOpen). No migration.
- The closing company's name comes from `offers.closing_agent` on the accepted offer; without one it says "the closing company". The statement is the newest shared paper called a closing or settlement statement, never one marked estimated, draft or buyer's. No net, proceeds or fee is shown.
- **No new-address box.** The prototype has one, and it was on the test site for a night. Zack took it off Dec 31 ("Take it off"). Don't build it again. Nothing of it was ever live.
- Moving checklist ticks stay on the phone (the same store as the after-closing reminders).
- Market numbers: one "i" on each market card (MarketTip in home-hub.tsx), answer "market-numbers".
- Five new answers in src/lib/answers.ts. Two facts were looked up Dec 30: post office forwarding lasts 12 months for letters, and a lender has 20 business days to return escrow money after a payoff (Regulation X, 1024.34).
- Checks run: scripts/check-sold.mjs; all 40 migrations, verify/seed.sql and the new sample on a throwaway Postgres; every state rendered in code, failed reads included.
- NOT done: verify/run.mjs (installs aren't allowed in unattended runs). verify/seed.sql gives Al a sale that closed, walk.mjs opens it, and ready.mjs taps through it, none of it run yet. Nobody has looked at it in a browser, nor at the Dec 29 and earlier Dec 30 screens.
- Going live, only on Zack's yes and after he reads the five answers: merge. Nothing to run on the database. His sellers under contract would see the look-ahead card right away.

## Dec 24: vault inbox, two locks (LIVE, Zack: "Put the fix live")
- Problem on the live site: anyone with a Dotloop account who knew the vault address and a property address could share a paper to the vault, and that client saw it within 15 minutes. No sign that anyone did: all 28 Dotloop emails so far carried Zack's name and matched his deals.
- Lock 1 (dotloopProblem): only Google's own newest result proves Dotloop sent it, it's addressed to the vault, and Zack's name is on the share. Lock 2 (loopKey): papers from a Dotloop deal the vault hasn't seen wait on Today for his OK, once per Dotloop deal. Undo stays for a week.
- His answers are rows in vault_mail_items with item_key "loop:<number>" (no migration). 23 deals that were already filing were remembered on the first run.
- Going back to older code would file every paper still waiting for his OK: answer those first.

## Dec 25: the Claude Code tips, a full review and a speed pass (fixes live, new features test site only)
- Zack asked to apply the advice from the creator of Claude Code. Added: CLAUDE.md, docs/PRODUCT.md, DESIGN.md and SECURITY.md, the verify and review skills, and verify/ (one command that builds the portal and tries every screen, table and job with made-up people: 1,011 checks).
- Client pages: a failed read shows "Try again" and never "no papers yet"; Up next goes by date and never shows a passed one; a net with no closing costs says "Not in yet"; home search paging, Back and Saved fixed; land wording after closing; open houses show their date.
- Zack's side: Today asks Seller, Buyer or Both when a paper could belong to either; contacts and deals no longer stop at 1,000; a refused text says so; a new deal starts with its own buyer or sellers only, and offers others in the household by name.
- Vault: oldest email first so the newest copy shows, whole street and direction have to match, numbered papers in one email all stay.
- Privacy and sign-in (0036): agent-only listing notes and withheld addresses can't reach a client (this has to be on the real database before the MLS feed is); an old password on a login is cleared when it's linked to a client; limits on codes and sign-up texts; STOP covers the phone number; safeNext for every redirect; security headers.
- Speed, median with 25 ms per database question: /deal 589 to 304 ms and 190 to 119 kB; /homes 437 to 286 ms and 196 to 126 kB; a home's page 365 to 284 ms and 203 to 123 kB. src/app/api/track now keeps clients signed in, since supabase-js left their pages and there is no middleware.
- Migrations 0036 and 0037: on staging, checked identical to the files. 0036 has to be on a database before this code is, or texted YES and STOP fail.
- Dec 24, 11 PM CT: Zack said "Put the fixes live", fixes only. The live code is a copy of main with this review's fixes and none of the new features waiting on staging (page assistant, snap a home and start an offer, listing description and approval, suggested replies, save contact card). 0036 and 0037 are on the real database; 0019, 0033, 0034 and 0035 are not. 0037 skips its assistant part where 0033 isn't there, and 0033 now ends with the same lock, so they can run in any order.
- To undo on live: in Vercel, promote the deployment for main 9dad9ac again (Instant Rollback). The database can stay as it is: the older code works with 0036 and 0037 in place. Before going back past 9dad9ac, answer any papers waiting for an OK.
- The go-live copy was first passed with one test lost by accident ("every database question gets an answer", 92 checks). Put back afterwards and run on the exact live code: all 927 pass. The corrected `verify/walk.mjs` is on staging and reaches main with the next go-live. `claim_self_signup` is still off on the real database, on purpose.
- Left for later: move a sign-in the moment a phone number changes on a card (today: at the next Invite or YES); a text can stay on "Sending…" if Twilio answers before the row is saved (send our message id in the callback address); a client with an email-only sign-in who texts YES gets a second one (auto-invite.ts); postcss warning, with the next big Next.js update.

## Dec 31: Add to calendar (LIVE, Zack: "Put it live")
- Zack: "Is there a way to put 'add to calendar' from their portal." A button on each showing still ahead, one for a whole day of two or more, one under each key date and one for all key dates.
- Two ways out: /api/calendar makes a calendar file (iPhone, iPad, Mac, Outlook) and Google Calendar gets its own link, because not every Android phone opens a file into Google Calendar. Google and Outlook take a day as one entry listing every home: Google's link holds one entry, and Outlook on a computer files a several-entry file under a separate calendar.
- The file is read with the client's own sign-in, made on each tap and never stored. It holds the home, the time, the agent's name and number and a link to their page. Never a showing agent, access details or the agent's note.
- Times are in UTC, so they land right in any time zone. A date at midnight Central is an all-day entry that doesn't mark them busy.
- A showing gets 30 minutes, or less when the next starts sooner (TOUR_MINUTES in src/lib/calendar-wording.ts). A key date with a time gets an hour.
- "(time not confirmed yet)" at the end of a home's address makes the entry start "Not confirmed yet" and count as tentative. "(showing cancelled)" and "(that time isn't available)" get no button. readHome() reads those endings: if a real confirmed field is added, change it there.
- A saved entry doesn't follow a change. The sheet says so. Adding the file again carries the same id and a higher number, but an iPhone may skip an entry it already has and the Google link always makes a second one, so the sheet says to delete the old one first.
- From an iPhone Home Screen icon, opening a file leaves no way back to the page (WebKit bug 290847, still open in 2025), so there the file goes to the share sheet.
- The dates under Key dates now come from src/lib/key-dates.ts, so the page and the file can't disagree.
- The review before going live also fixed: a closing saved with no time was stored as 9:00 AM (now a whole day; no real deal had one), and a checklist closing left on an old day no longer beats the deal's own closing date under Key dates.
- Checks: node --experimental-strip-types scripts/check-calendar.mjs, and the calendar part of verify/client.mjs. Not tested on a real iPhone, or from a page saved to the Home Screen.
- Went live Dec 31, about 11:40 AM CT, alone: nothing else from staging, no database change. To undo: in Vercel, promote the deployment for main 7df3a31 again (Instant Rollback).

## Dec 31 nightly catch-up: getting pre-approved, and a small "i" where they'd wonder how (test site only)
- Getting pre-approved: `/deal?tab=loan` (src/app/deal/loan.tsx), every rule and word in src/lib/loan.ts. Open for a purchase until a home is under contract (loanOpen). The card on Home shows only while the step is called "Pre-approval" (loanCard) and goes away when a checklist step with pre-approval or proof of funds in its name is ticked. It reads their own answer to "Are you pre-approved?" on the wish list (FormState.pre). No migration.
- It takes no papers and no amount. "Tell Zack" opens a text from their own phone and asks them to keep account numbers out of it. Lenders come from People Zack trusts, so one hidden on a deal stays hidden.
- Small "i"s: seasonal upkeep (SEASON_TASKS now carries an answer id), reminders, first year, vendors, and the listing's reach. HUB_TIPS names every answer the after-closing screen opens. Seasonal ticks are kept by place in the list, so add lines only at the end.
- InfoTip takes `name` (what a screen reader says) and `fine` (the small print), since "Your contract has the final word" doesn't fit a dryer vent.
- Thirteen new answers in src/lib/answers.ts. Looked up Dec 31: a Loan Estimate is due in 3 business days and needs no signed contract, and mortgage credit checks within 45 days count as one (consumerfinance.gov); test smoke alarms monthly and replace them at 10 years (usfa.fema.gov). The rest follows the prototype's wording, shortened.
- Checks run: scripts/check-loan.mjs and every other scripts/check-*.mjs that needs no packages; every state of the page, the card and the "i"s rendered in code. verify/walk.mjs and ready.mjs open and tap the new parts.
- NOT done: verify/run.mjs (installs aren't allowed in unattended runs), so nobody has looked at these in a browser.
- Going live, only on Zack's yes and after he reads the answers: merge. Nothing to run on the database. A real buyer in Pre-approval would see the card right away.

## Jan 1 nightly catch-up: a small "i" on each checklist step, and while a home gets ready (test site only)
- Checklist: src/lib/checklist.ts turns a step's own words into an answer, first match wins. Put a narrower rule above a wider one ("inspection period" before "inspection"). Open steps only. House answers stay off a land deal.
- AnswerTip (src/app/deal/answer-tip.tsx) is the short way to add an "i": give it an answer's id. Draw it on the server and hand it to a client component, as the price and description pages do, or the whole answers list lands in that page's code.
- Questionnaire "i"s are the `tip` on a field in src/lib/forms.ts. Their name for a screen reader is now the question itself ("What is a termite bond?").
- Home asked for the settings twice; now once, for every open deal.
- Twenty new answers in src/lib/answers.ts, shortened from the prototype. Looked up Jan 1: a buyer is entitled to a copy of the appraisal before closing, and to go easy on credit until then (consumerfinance.gov); some termite contracts don't cover repairs (alabamarealtors.com); Huntsville wants a permit for work over $250, not for painting, fencing or floor covering (huntsvilleal.gov). FEMA's page wouldn't open, so the flood zone answer isn't checked against it.
- Checks run: scripts/check-checklist.mjs and every other scripts/check-*.mjs that needs no packages; every state rendered in code. verify/ready.mjs taps the new part.
- NOT done: verify/run.mjs (installs aren't allowed in unattended runs), so nobody has looked at these in a browser.
- Going live, only on Zack's yes and after he reads the answers: merge. Nothing to run on the database. Real clients under contract would see the "i"s right away.
