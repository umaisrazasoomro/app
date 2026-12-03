# Only Us — Mumu & Bubuuu

A plain HTML/CSS/JavaScript private two-person chat using Supabase Auth, Postgres, Realtime and private Storage. No framework/build step required.

## Accounts
This app is intentionally restricted to exactly two existing Supabase Auth accounts:
- `mumu@example.com` → Mumu
- `bubuuu@example.com` → Bubuuu

Create these two users manually in Supabase Authentication → Users and disable public sign-ups. Do not add a third account unless you deliberately change the allowlist and database policies.

## Existing database migration

Your original `database.sql` created the `messages` table. Now run **`database-upgrade.sql`** in Supabase SQL Editor. This adds:
- text / image / voice message fields
- emoji reaction storage
- per-account clear-chat marker
- permissions for reactions and delete-chat
- private `chat-media` bucket and policies for uploads

The upgrade SQL uses the two example emails above. If you changed the login emails, replace both occurrences in the SQL before running it.

## Configuration

`config.js` contains the project URL and browser-safe publishable key. Keep only the Supabase publishable/anon key in browser code. Never put a Supabase secret/service-role key in `config.js`.

## Features included

- Two-account email/password login
- Live text messages and message history
- Emoji reactions (❤️ 🥰 😂 😍 😘 💕 👍 ✨)
- Photo attachments with private Storage and signed URLs
- Voice-note recording (HTTPS + browser microphone permission required)
- Delete your own individual messages
- Clear chat for me (hides older messages only for the current account)
- Delete chat for both (permanently deletes all messages)
- Export visible conversation as a text file
- Responsive mobile layout and touch-friendly composer

## Important behavior and limits

- **Clear chat for me** does not delete the other person's copy.
- **Delete chat for both** permanently deletes the shared messages. Confirm carefully.
- Uploaded media files are private; the app displays them using temporary signed URLs.
- This is not end-to-end encrypted. Supabase project owners/privileged administrators can access stored data.
- Voice recording needs HTTPS (Vercel provides HTTPS) and microphone permission. Browser support varies.
- This is a focused two-person chat, not a public WhatsApp clone. There are no public groups or third-party signups.

## Deploy / update

1. Keep `config.js` with your correct project URL, publishable key and the two allowlisted emails.
2. Upload the project files to your private GitHub repository.
3. Import or redeploy the static project on Vercel. Use no build command and serve the project root.
4. In Supabase Authentication → URL Configuration, add your Vercel URL to Site URL / Redirect URLs.
5. Test on HTTPS from both devices.
