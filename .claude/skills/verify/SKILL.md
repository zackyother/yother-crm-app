---
name: verify
description: Prove a change to the portal works by building it, running it and trying to break it, on phone and computer sizes. Use before every merge to staging, after any fix, and whenever someone asks whether it works.
---

# Verify

Your job is to find out whether the change is broken, not to show that it works.

1. **Say what should be true now**, in one or two sentences a client would understand, and what must not have changed.
2. **Run the whole check** from the repo root: `node verify/run.mjs`. First time on a computer: `npm install` in `verify/`, and in the root if `node_modules` is missing (ask Zack before installing what the project lists). It needs about 8 minutes, so give it a long time limit, or use `--quick` while you work and the whole thing at the end. It builds the portal, starts it against a pretend Supabase with made-up people, opens every screen on both sizes, tries every table as every kind of person, and runs the vault inbox start to finish. Nothing real is touched.
3. **Look at the pictures** in `verify/out` for each screen you changed, phone and computer. Would it pass docs/DESIGN.md? The check can't see ugly.
4. **Use the change yourself** in a real browser, not only the happy path. `verify/client.mjs` and `verify/vault.mjs` show how. Pick what fits:
   - nothing there yet, one of it, forty of it, a very long name
   - blank, zero, a date in the past, land in place of a house, buying in place of selling
   - tap twice, go Back, reload halfway, a slow or failed database read
   - Zack has both sides of the home; two people share a phone or a last name
   - signed out, signed in as someone else, an old link
5. **Leave a check behind** for anything you found, in `verify/` or `scripts/check-*.mjs`. A new screen goes on the list in `verify/walk.mjs`; the run fails until it does. Break the code once to see your check fail.
6. **Fix and run again** until it's clean. Never skip or loosen a check to get there. If the check is wrong, say why and fix the check.

## Report
- What you ran, and the numbers it printed
- What you tried by hand, and what happened
- What you couldn't check (a real iPhone, real texts, the live data)

If you didn't run it, say you didn't run it.
