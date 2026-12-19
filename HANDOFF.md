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

## Dec 19: text sign-up needs a YES reply (live)
- Web form posts to /api/text-signup, which saves the sign-up and texts "reply YES to confirm" once (only once Twilio's settings are in Vercel).
- The form alone never opts anyone in and never clears a STOP. Only a YES/START reply from that phone opts in (Twilio webhook), and it marks the sign-up confirmed.
- Max 3 sign-ups per number per day (trigger), so the form can't be used to text-bomb a stranger.
- Migration 0006_signup_confirm applied to production on Dec 19. 0005 (portal market) is still staging only; apply it before the rest of staging goes to main.
- Only this fix went to main; the rest of staging (deals editor, reports, market tab, scheduled texts, portal styling) is still waiting for Zack's yes.
