# Yother Realty CRM and client portal

Your CRM as its own web app, with texting and client deal pages. Blueprint: Matt Cronin's Nov 25, 2026 proposal (Core), built in house.

## What's here
- `supabase/migrations/0001_crm_schema.sql`: the database. Contacts, touches, listings, deals, offers, texts. Only you can see CRM data; a client sees only their own deal.
- `src/app/console`: your command center (Today, Contacts so far).
- `src/app/deal`: the page a client opens from a text link.
- `src/app/login`: sign in with a code texted to your phone.
- `src/app/api/texts/send`: sends a text to one opted-in contact (RCS when the phone supports it, plain text otherwise, through a Twilio Messaging Service).
- `src/app/api/twilio/inbound`: records replies, STOP and START.
- `scripts/import-claude-crm.mjs`: copies your Claude CRM data in.

## Accounts (all in your name)
1. GitHub: holds this code.
2. Supabase: database and phone sign-in. Run the migration, then add your own phone as the 'agent' profile.
3. Vercel: runs the site. Add the values from `.env.example`.
4. Twilio: number, A2P 10DLC registration, Messaging Service with Advanced Opt-Out. RCS sender added later.

## Rules built in
- No text goes to anyone who hasn't opted in, or who texted STOP.
- Every send needs you to press Send.
- Capstone Realty appears on client pages.
