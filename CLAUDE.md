# Yother Realty portal and CRM

A private page for each of Zack Yother's real estate clients, and the console he runs his business from. Next.js 15, Supabase, Vercel, Twilio. Zack isn't technical: explain in plain English what changed for him or his clients.

## Read before you change something
- What it's for and what good looks like: @docs/PRODUCT.md
- How it should look, feel and read: docs/DESIGN.md (any screen or wording)
- Who may see and do what, and what could go wrong: docs/SECURITY.md (data, sign-in, texts, mail, files)
- Why things are the way they are, newest last: HANDOFF.md (search it for the area you're in)

## How work gets done
1. **Test site first.** Branch from `staging`, merge back to `staging`. `main` is live, with real clients: merge to it, change its database or its settings only on Zack's own yes for that change.
2. **Two databases.** Staging has sample people only. Never copy real client data into staging, a test, a picture or a doc.
3. **Pull before you push.** Other builders work on `staging`, some at night. Don't undo their work.
4. **Verify every change** with the `verify` skill, then the `review` skill, and say what you ran and what it showed. A build that passes proves nothing about a screen.
5. **Database changes** are one new numbered file in `supabase/migrations`, safe on the data already there. Prefer adding and `create or replace`: a drop or delete can stop for an approval card that Zack may not see.
6. **Leave a trail:** a short HANDOFF.md entry (what, why, what going live needs), and the docs above if a rule changed.

## Commands
- `npm run dev`, `npm run build`, `npx eslint`, `npx tsc --noEmit`
- `node verify/run.mjs` tries everything (about 8 minutes). `--quick` is phone size only. Set it up once with `npm install` in `verify/`.
- `node scripts/check-<area>.mjs` for one area's rules

## Lessons
When something goes wrong, ask what you were missing, and add one line here so the next builder has it.
- A database read that fails is not an empty list. Check `error`, or clients are told they have no papers.
- Supabase stops at 1,000 rows without saying so, and the CRM has more contacts than that. Page through, or count in the database.
- An address isn't its house number and first word: 106 Birch Falls and 106 Birch Hollow are two homes.
- Anyone can open an account at Dotloop, or here, under any name. A name on a message proves nothing.
- supabase-js in a client component adds about 70 kB to that page. Read on the server.
- `supabaseAdmin()` skips every access rule. Check who is asking first, in the same function.
- The samples in `verify/seed.sql` are counted and opened by other checks. After adding to them, run the whole check, not only yours.
- A check that vanishes looks like a pass. If `verify` counts fewer checks than last time and no screen was removed, find out why first.
- Supabase calls a mistyped sign-in code "expired" too. Never tell someone their code ran out on its word alone.
