<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/6c07d15e-9e6d-49d0-9c29-f8e8b0ccebb7

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY`.
3. Set `GEMINI_API_KEY` only if the optional Gemini features are used.
4. Run the app:
   `npm run dev`

## Install on a phone

GOODMINTON is an installable Progressive Web App (PWA). Deploy the production build over HTTPS, then open it on the phone:

- Android / Chrome: tap the in-app **安裝 App** button, or use the browser menu and choose **Install app**.
- iPhone / Safari: tap **Share**, then **Add to Home Screen**.

The installed app opens in a standalone window and keeps the latest loaded app shell available when the network drops. Supabase authentication and live data synchronization still require an internet connection.

## Web Push notifications

GOODMINTON includes opt-in Web Push for new or changed events, next-day reminders, membership applications, announcements, bills, and published match lineup/result updates. The bell in the top navigation controls each device's subscription and can send a test notification. Android uses unread notifications for its launcher badge; platforms with the Badging API receive the unread count directly.

Complete the following production setup once:

1. Run `supabase_push_notifications.sql` in the Supabase SQL Editor after the main schema and announcement migration.
2. Generate one VAPID key pair with `npm run generate:vapid`. Keep the private key secret.
3. Add the public key to the GitHub Actions repository secret `VITE_WEB_PUSH_PUBLIC_KEY`.
4. Configure and deploy the Edge Function:

   ```sh
   supabase secrets set VAPID_PUBLIC_KEY="..." VAPID_PRIVATE_KEY="..." VAPID_SUBJECT="mailto:your-address@example.com"
   supabase functions deploy send-push-notification
   ```

5. In Supabase **Database Webhooks**, create an `INSERT` webhook for `public.push_notifications` targeting the `send-push-notification` Edge Function. Add the service-role authorization header using the Dashboard's service-key option.
6. In Supabase **Cron**, schedule this SQL at `0 11 * * *` (19:00 Asia/Taipei) for next-day reminders:

   ```sql
   select public.goodminton_enqueue_event_reminders();
   ```

The service-role key and VAPID private key must only exist in Supabase. Never add either value to Vite variables, GitHub Pages output, or committed files.

## Supabase database

- The login screen uses a team username and password. Usernames are mapped to an internal hashed Auth email; `profiles` never stores passwords or Auth emails.
- Follow `SUPABASE_AUTH_MIGRATION.md` first so at least one approved administrator is linked to Supabase Auth.
- Run `supabase_diagnostics.sql` to inspect the remote schema, Auth links, RLS, policies, grants, foreign keys, and duplicate logical keys.
- Run `supabase_schema.sql` for the idempotent Auth schema and secure RLS repair.
- Run `supabase_announcements.sql` after the main schema to enable one shared free-text announcement. Admins replace or clear its text; approved members read it on their dashboard. The migration adds only the announcement table and its access/sync settings. No calendar, pinning, or announcement history is involved.
- Deploy `supabase/functions/admin-reset-password` and the public-entry `supabase/functions/login-with-account`; the first handles approved administrator account management, while the second resolves usernames to the linked Auth identity on the server without exposing the service-role key.
- Run `supabase_write_probe.sql` to verify anon denial, admin CRUD, member ownership and deadline locks in a transaction that is rolled back.
- If Auth registration reports `Database error saving new user`, run `supabase_auth_signup_repair.sql`, then retry with a non-empty unique username.
- See `SUPABASE_TROUBLESHOOTING.md` for the Dashboard, Network, and Logs checklist.

### Pet gacha and fragments

After the game results and cosmetics migrations, apply the current
`supabase_game_pets_migration.sql` to the Goodminton database (it can be
reapplied safely). The server charges 10 game coins for one draw and 90
for ten; rarity odds are unchanged. The collection screen uses one shared
fragment balance for all unowned pets.

| Rarity | Duplicate reward | Redemption cost |
| --- | ---: | ---: |
| N | 1 | 8 |
| R | 2 | 16 |
| SR | 4 | 32 |
| SSR | 8 | 64 |

Existing extra copies are converted once. The first copy and equipped
companion are preserved, and original conversion counts are retained in
the private audit table. Pre-fragment draws also receive a one-time full\nrefund to the original player’s game-coin wallet, without removing pets.\nRun `tests/pet-gacha.sql` in a test database
with the auth, results and cosmetics setup. The test rolls back.

### Goodminton pet bond (V2.0)
Apply the `goodminton_pet_bond.sql` file under `supabase/migrations/` **after**
the existing game-results and pet-gacha migrations, before deploying the UI.
This feature does not change wallet balances, gacha, rarity or match stats.
Saved matches, the free snack and catch can each award once per Taipei
calendar day across the account; points go only to the equipped companion.
The visibility toggle only hides the art and does not unequip the pet.
After 180 points the player may equip either appearance at will. The
clubhouse has three display slots and free decorative options, independent
of the equipped companion. The trophy unlocks after a recorded win.

- Run `tests/pet-bond.sql` in a disposable database after the migration.
- Run `node --import tsx --test tests/pet-motion.test.ts` to check assets.
- Rebuild alternate sprites with `python -B scripts/build_pet_animations.py --awakened`.
