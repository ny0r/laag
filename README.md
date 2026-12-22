# Laag — Group trips, together

Laag is a responsive group-trip planner for friends and family. It brings private trip workspaces, itineraries, expenses and repayments, checklists, reservations, polls, shared files, and member permissions into one website.

## Stack
- Static HTML/CSS/JavaScript frontend
- Supabase Auth, Postgres, Row Level Security, Realtime, and private Storage
- Vercel hosting, connected to this GitHub repository

## Build
The repository stores the production HTML as a Brotli-compressed artifact (`index.html.br`). Vercel runs `npm run build`, which expands it into `dist/index.html` before publishing. The readable, uncompressed website source and a ZIP copy are supplied alongside this repository in the project handoff.

## Supabase
Project reference: `wjddstgvwjixzpeywjzd` (Singapore region). The browser uses only the project's publishable key. Never place a Supabase secret/service-role key in browser code or GitHub.

The live schema includes profiles, trips, trip members and invites, itinerary items, expenses and splits, settlements, checklist items, reservations, polls/options/votes, comments, and a private `trip-files` storage bucket. Application tables in the public schema have RLS enabled. Security advisor was checked after setup and returned no findings.

## Privacy
Trips are private by default. Only members can read trip details. Owners manage access, editors manage trip content, and viewers have read-only access. Invite links are random, stored as SHA-256 hashes, single-use, and expire after seven days. Trip files are stored privately and downloads use short-lived signed URLs.

Before production sign-up and invite links are used, configure the deployed Laag URL in Supabase Auth Site URL and Redirect URLs.
