# Swipe to Support

Next.js 15 + TypeScript + Supabase (database, email login, photo storage). Fans rate creators
1–10 for support or dislike; the leaderboard adds up the points. The popup also shows the
company's UPI QR for optional payments, which the website does not check.

## Supabase setup (once)
1. In Supabase > SQL Editor, run `supabase/schema.sql` (one file: tables, security rules, photo storage).
2. Authentication > URL Configuration: Site URL `http://localhost:3000`, and add
   `http://localhost:3000/**` (plus your live domain later) to Redirect URLs.
3. Put the keys in `.env.local` (see `.env.example`), then restart `npm run dev`.

## Run it
Install Node.js 20+ and VS Code, then:
```bash
npm install
npm run dev        # http://localhost:3000
```

## What works now
- **Swipe** (`/`): animated card stack, drag or use the buttons. Right = support: rate 1–10.
  Left = skip free, or dislike: rate 1–10. The popup shows the company UPI QR (optional payment).
  One rating per creator per device.
- **Leaderboard** (`/leaderboard`): ranked by support points; each card also shows dislike points and the money paid.
- **Login** (`/login`): creators sign in with an emailed link or code. Fans need no account.
- **Join as creator** (`/join`): photo (Supabase Storage), name, Instagram handle, UPI ID, bank
  name (Supabase `creators` table), then a dashboard with both ranks, points and recent ratings.
  New profiles start as `pending`; approve them in the Supabase Table Editor (`status = 'approved'`).
- **Reports:** fans can report a fake/scam profile (once per device). Three reports from different devices hide it (`status = 'hidden'`) until you review it. The review query is in `supabase/schema.sql`.
- You never see your own card in the deck; open the site in a private window to see it.

## Where to plug things in later
| Later task | Where |
|---|---|
| Company QR | `src/lib/config.ts` (`PLATFORM_UPI`, or `PLATFORM_QR_IMAGE` for your own QR image in `public/`) |
| Instant-approval demo mode | set `MOCK_AUTO_APPROVE = true` in `src/lib/config.ts` and change the insert policy as noted in `supabase/schema.sql` |
| Change the rating scale | `src/lib/config.ts` (`MIN_POINTS`, `MAX_POINTS`) and the checks in `supabase/schema.sql` |

## Before a real launch
Payment gateway and payouts, a wallet for micro-payments, real 18+ and identity checks,
Instagram verification, rate limiting, privacy policy, and GST/TDS advice from a CA.
