# Laag — Group trips, together

Laag is a responsive group-trip planner for friends and family. It brings private trip workspaces, itineraries, expenses and repayments, checklists, reservations, polls, shared files, and member permissions into one website.

## Live website

Production: https://laag-tana.vercel.app

## Stack

- Static HTML/CSS/JavaScript frontend
- Supabase Auth, Postgres, Row Level Security, Realtime, and private Storage
- Vercel hosting, connected to this GitHub repository
- GitHub `main` is the Vercel production branch; pushes to `main` trigger deployments.

## Build

The human-readable `index.html` is the source of truth. Vercel runs `npm run build` to validate it and copy it to `dist/index.html`. Playwright end-to-end checks and SQL RLS policy regression-contract tests run in GitHub Actions for pull requests and pushes to `main`. The policy tests guard the hardened migration predicates; they do not replace live multi-user authorization tests.

## Supabase

Project reference: `wjddstgvwjixzpeywjzd` (Singapore region). The browser uses only the project's publishable key. Never place a Supabase secret/service-role key in browser code or GitHub.

The schema includes profiles, trips, trip members and invites, itinerary items, expenses and splits, settlements, checklist items, reservations, polls/options/votes, comments, and a private `trip-files` storage bucket. All public application tables have RLS enabled. Supporting indexes cover the previously unindexed foreign-key columns, improving join and referenced-row delete/update performance as trip data grows. The latest security advisor check found no database policy/function lints, but did flag leaked-password protection as disabled in Supabase Auth.

Before first sign-up and invite links are used in production, configure `https://laag-tana.vercel.app` in Supabase Authentication → URL Configuration as the Site URL and an allowed Redirect URL. Supabase's leaked-password protection requires the Pro plan or above; enable it in Authentication → Settings → Password Security when the project plan supports it.

## Privacy

Trips are private by default. Only members can read trip details. Owners manage access, editors manage trip content, and viewers have read-only access. Invite links are random, stored as SHA-256 hashes, single-use, and expire after seven days. Trip files are stored privately and downloads use short-lived signed URLs.
