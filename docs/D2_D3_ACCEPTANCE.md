# D2/D3 live acceptance script (shared Supabase test project)

Run these 14 checks in order. Several later checks reuse the restroom and accounts from earlier ones.
Before you start, these 4 items should already be done: latest changes pulled, D2/D3 migration applied, D2/D3 SQL security test passed, test accounts approved.

**Use only the Taevago *test* Supabase project.** Some steps insert and delete test rows.
Never paste real emails, passwords or keys into chat, screenshots or this file. Use the placeholders below only in your own SQL Editor.

## 0. Setup (once)

**Accounts.** All four need a verified email:

| Name | Purpose | On the tester list? |
|---|---|---|
| A | Adds the test CR | Yes |
| B | Second user: sees, confirms and rates | Yes |
| C | Third user: gives the second confirmation | Yes |
| N | Not approved: rejection test | **No** |
| D | Throwaway account, deleted in step 14 | Yes (approve in step 14) |

Check who is on the tester list. In Supabase, go to Dashboard → SQL Editor:

```sql
select u.email, (t.user_id is not null) as approved
from auth.users u left join taevago_private.contribution_testers t on t.user_id = u.id
where u.email in ('<A email>', '<B email>', '<C email>', '<N email>');
```

To approve an account (A, B or C if missing, and later D):

```sql
insert into taevago_private.contribution_testers (user_id)
select id from auth.users where email = '<email>' and email_confirmed_at is not null
on conflict do nothing;
```

**App.**
1. In the git-ignored `.env.development.local`, set `VITE_APP_MODE=development` and `VITE_DATA_SOURCE=supabase`. `.env.local` must contain the test project URL and publishable key.
2. Run `npm run dev`. Use a **separate browser profile per account**, for example Chrome profile 1 for A and profile 2 for B. Don't just log out and in, except in step 13.
3. **GPS.** Adding, rating and confirming need a fresh location accurate to 50 m or better, within 150 m of the restroom. Shared mode has no mock GPS. If your laptop's location is too inaccurate, set a test location in Chrome DevTools: ⋮ → More tools → Sensors → Location. This is for testing only.

**Handy SQL** (read-only):

```sql
-- Latest places
select id, name, status, source, created_by, created_at from public.places order by created_at desc limit 20;
-- Confirmations and reviews for one place
select user_id, kind, created_at from public.confirmations where place_id = '<place id>';
select user_id, stars, comment, created_at from public.reviews where place_id = '<place id>';
```

Record each result as **Pass** or **Fail**, with what you saw.

---

## 5. Shared database loads without sample records
1. Sign in as A, then open Explore.
2. **Expect:**
   - No sample or demo restrooms: on a fresh test project, the list is empty or shows only restrooms people really added.
   - Profile shows *"Shared database test — points are calculated from accepted contributions."* and not *"Local demo contributions only"*.
3. SQL: `select source, count(*) from public.places group by source;` returns only `user`, or no rows.

## 6. User A can add a CR
1. As A, go to Add CR. Confirm the map pin within 150 m of your location and name it **`TEST CR Alpha`**. Choose Free, then Submit.
2. **Expect:** the *"Thanks, you're a Tae Hero! 🚽 +20 points"* message appears, then the details page opens with an **Unverified** badge saying it *"needs 2 more confirmations"*.
3. SQL: the newest row is `TEST CR Alpha` with `status = pending`, `source = user`, and `created_by` set to A's ID. Copy its `id` as **`<place id>`**.

## 7. User B can see the CR after refreshing
1. In B's browser profile, open Explore and refresh. Use the same area and a radius that covers the pin.
2. **Expect:** `TEST CR Alpha` appears, marked Unverified, and its details page opens. Updates don't arrive live, so you must refresh.

## 8. Unauthorized contributions are rejected
1. Sign in as N, the account that isn't approved, in a third browser profile.
2. **Expect:** N **can see** `TEST CR Alpha`.
3. As N, try to add a CR named `TEST CR Unauthorized`, and try **👍 Yes, still here** on `TEST CR Alpha`.
4. **Expect:** both show *"This account is not approved for shared contribution testing yet."*
5. SQL: no `TEST CR Unauthorized` row, and no confirmation from N.

## 9. 150 m proximity rule is enforced
1. Add CR: as A, try to place the pin more than 150 m from your location.
   **Expect:** the pin can't be confirmed, and the page says to choose a pin within 150 m.
2. Confirm or rate from too far away: as B, set your location more than 150 m from `TEST CR Alpha` (walk away or use the DevTools Sensors override). Refresh your location and tap **👍 Yes, still here**.
   **Expect:** *"You need to be within 150 m of the place to do that."*, or the button is disabled. Nothing new appears in `confirmations`.
3. Set B's location back near the CR before step 11.

The database repeats this 150 m check on its own; the SQL security test already verified that part.

## 10. Duplicate submissions are rejected
1. As A, at the same spot, add **`TEST CR Alpha`** again. Same spaces and capitals don't matter.
   **Expect:** the duplicate suggestions show `TEST CR Alpha`, and submitting fails with *"A similar place already exists nearby…"* even after you tick "not a duplicate". No new row.
2. As A, add **`TEST CR Beta`** within 50 m.
   **Expect:** the app first asks you to acknowledge the nearby `TEST CR Alpha`, and saves only after you do.
   A different name nearby is allowed, because one building can have several CRs.
   *(This uses 2 of A's 5 places for today; step 12 accounts for it.)*

## 11. Two distinct confirmations verify a restroom
1. As **A**, open `TEST CR Alpha` and tap **👍 Yes, still here**.
   **Expect:** *"You cannot rate or confirm a place you added yourself."*, or the button is unavailable.
2. As **B**, tap **👍 Yes, still here**.
   **Expect:** success, and it still shows **Unverified**, needing 1 more.
3. As **B**, tap it again.
   **Expect:** *"You already confirmed this place."*, or the button is unavailable.
4. As **C**, near the place, tap **👍 Yes, still here**.
   **Expect:** after refreshing, the Unverified badge is gone, for A and B too.
5. SQL: 2 confirmation rows, B and C, both `kind = manual`.

## 12. Ratings are shared across accounts
1. As **B**, tap **Rate this CR**, give 4 stars, add the comment "TEST review B" and tick some features. Submit.
2. As **A**, refresh `TEST CR Alpha`.
   **Expect:** B's review and comment appear under *What reviewers say*, and the feature votes are included.
   The average score stays hidden (*"Not enough ratings yet"*) until there are **3** ratings. That's by design.
3. SQL: one review from B. B still has one confirmation row; the review didn't add a second one.

## 13. 30-day review cooldown is enforced
1. As **B**, tap **Rate this CR** on `TEST CR Alpha` again.
2. **Expect:** *"You already reviewed this place. You can review it again after 30 days."*, or rating is unavailable. Still one review row.

## 14. Points and trust levels update correctly
Open **Profile** for each account and refresh:

| Account | Expected so far | Points | Level |
|---|---|---|---|
| A | 2 places (Alpha, Beta) | **40** | Newcomer |
| B | 1 review + 1 confirmation | **13** (10 + 3) | Newcomer |
| C | 1 confirmation | **3** | Newcomer |

The levels are Regular at 5 contributions and Tae Hero at 25. Reaching them would need more real contributions, so only check the counts and points above.

## 15. Daily limits are enforced
Most limits would need dozens of real contributions, so instead you **temporarily fill the quota with SQL**, then try once in the app.

**Places (5 per 24 h).** Insert 5 rows for A at lat 0, lng 0 in the ocean, so they won't show near anyone:

```sql
insert into public.places (name, type, access, lat, lng, created_by)
select 'LIMIT TEST ' || g, 'other', 'free', 0, 0.002 * g, u.id
from auth.users u, generate_series(1, 5) g where u.email = '<A email>';
```

As A, try to add **`TEST CR Gamma`** nearby.
**Expect:** *"You can add up to 5 new places per day."* No `TEST CR Gamma` row.

**Reports (10 per 24 h).** Insert 10 reports for A:

```sql
insert into public.reports (place_id, reason, note, reporter_id)
select '<place id>', 'other', 'LIMIT TEST', u.id
from auth.users u, generate_series(1, 10) where u.email = '<A email>';
```

As A, open `TEST CR Alpha` → **Report a problem**, choose any reason and send.
**Expect:** *"You can send up to 10 reports in 24 hours."*

**Clean up right after:**

```sql
delete from public.places  where name like 'LIMIT TEST %';
delete from public.reports where note = 'LIMIT TEST';
```

The review limit (20) and confirmation limit (30) are covered by the SQL security test.

## 16. Offline contributions are not queued
1. As B, open `TEST CR Beta`. Turn off the network: DevTools → Network → **Offline**, or airplane mode.
2. Tap **👍 Yes, still here**, and try **Rate this CR**.
   **Expect:** *"Connect to the internet before submitting or refreshing shared information."*, or the buttons are disabled.
3. Turn the network back on, wait 30 seconds, then refresh.
   **Expect:** nothing was sent later in the background. SQL shows no confirmation or review from B on Beta.

## 17. Account switching does not leak contributions
1. In **one** browser profile, sign in as A and open Profile (40 points). **Log out** in Settings, then sign in as B on the same browser.
2. **Expect:**
   - Profile shows B's name and **13** points, with no trace of A's numbers, even for a moment.
   - B can open `TEST CR Alpha`, and actions there are judged for **B**, not A. Confirming gives *"You already confirmed this place."* (from step 11), not *"…a place you added yourself."*
3. Switch back to A.
   **Expect:** A's 40 points, and B's private reports aren't visible.

## 18. Account deletion handles shared records correctly
1. Register throwaway account **D**, verify its email and approve it (SQL in Setup). Set a Taevago password if you signed up with Google.
2. As D, near the CRs:
   - Confirm `TEST CR Alpha`. It now has 3 confirmations.
   - Rate `TEST CR Alpha` with 3 stars and the comment "TEST review D".
   - Add **`TEST CR Delta`**.
3. Write down D's user ID: `select id from auth.users where email = '<D email>';`
4. As D, go to Settings → **Delete account**, enter the password and confirm.
5. **Expect:** D is signed out, and signing in as D fails.
6. SQL, using D's old ID:

```sql
select count(*) from public.confirmations where user_id = '<D id>';   -- 0
select count(*) from public.reviews       where user_id = '<D id>';   -- 0
select count(*) from taevago_private.contribution_testers where user_id = '<D id>';  -- 0
select name, status, created_by from public.places where name = 'TEST CR Delta';  -- row kept, created_by NULL
```

7. As A, refresh `TEST CR Alpha`.
   **Expect:** "TEST review D" is gone. Alpha **stays verified**, because B's and C's confirmations remain.

---

## After the run

- Optional cleanup of test restrooms. This also removes their reviews, confirmations and reports:
  ```sql
  delete from public.places where name like 'TEST CR %';
  ```
- Record results in the roadmap: D2/D3 live acceptance, and the unchecked D1 two-account item.
- **Not covered by this script:** truly simultaneous requests from two devices against the rate limits and duplicate check. To try it, tap Submit for `TEST CR Epsilon` on two devices at the same moment, with the same name and spot. **Expect:** only one row.

---

# D5 moderation acceptance (after `20261224000100_moderation.sql`)

Setup:
- Apply the migration and run `supabase/tests/moderation_security.sql` (see `supabase/README.md`, D5).
- Approve **one** moderator account, M. Use a new account or one of A/B/C.

| # | Check | Expect |
|---|---|---|
| M1 | As a non-moderator, open Settings | No *Moderation* section. Going to `/moderation` directly shows *"This account is not a moderator."* |
| M2 | As M, open Settings → **Review reports** | List of open reports, oldest first. No reporter names or IDs anywhere |
| M3 | As B, report `TEST CR Alpha` → *Wrong location* | Appears in M's list after pull-to-refresh |
| M4 | As M, **Hide restroom** on that report, with note "test hide" | Toast *"Moderation action saved."* The report leaves the list. A and B no longer see Alpha (refresh). A's Profile points drop by 20 |
| M5 | As M, scroll to **Hidden or closed restrooms**, find Alpha and tap **Restore** | Alpha is visible again. With B's and C's confirmations still present, it shows as verified, and A's points are back |
| M6 | As B, report D's or B's review with *Something else* and a note. As M, **Remove review** | The review disappears for everyone. The rating count drops |
| M7 | As M, **Dismiss** a report | Only the report closes; the restroom is unchanged |
| M8 | As M, go offline and try an action | Confirm is disabled, or you see *"Connect to the internet…"* Nothing changes |
| M9 | Log check (SQL in README) | One row per action above, with the notes |
| M10 | Open `/privacy` and `/terms` while **logged out**, and via Settings → About and the Register page | Both open and show *"…has not been published yet…"* until you add the text |

Remove M from the moderator list afterwards if M was a temporary account.
