# Laag product plan

## First release

A responsive, private-by-default group trip workspace with email accounts, invitation links, role permissions, itinerary, shared expenses and repayment tracking, checklists, reservations, group polls, private file storage, and trip comments. PHP is the default currency; each trip can select another currency.

## Delivered V1.3 — complete workspace management

- Added repayment history with safe edit and removal controls, keeping original creator and trip membership rules intact.
- Added trip-note editing for the author and moderation by the trip owner.
- Added upcoming reservations and a recent activity feed to the trip overview.
- Added a member-readable, client-read-only activity audit trail for trip detail, itinerary, expenses, checklists, reservations, polls, repayments, and comments.
- Expanded contract and browser tests for repayment editing, comment moderation, dashboard history, and read-only viewer behavior.
- Validated owner, editor, viewer, and non-member behavior against live PostgreSQL Row Level Security in a rolled-back test transaction.

## Delivered V1.4 — smart calendar and routes

- Combined month, week and day calendar views for itinerary activities and non-cancelled reservations.
- Drag-and-drop date changes for owners and editors, with overlap warnings against other activities and bookings.
- Day-by-day Google Maps directions with multi-stop waypoints and no paid map SDK.
- Calendar export as RFC 5545 `.ics` with dated activities and non-cancelled reservations.
- Reused existing trip-scoped records and RLS policies; no schema migration or paid backend service was required.
- Added calendar contract and browser coverage for export, mapping, rescheduling, overlap warnings, and viewer restrictions.

## Delivered V1.5 — smart notifications and reminders

- Added a persistent in-app notification inbox with unread state, mark-read controls, and recipient-filtered Realtime updates.
- Created activity notifications for other trip members from the existing audit stream, with the actor excluded.
- Added per-trip mute and category preferences for plan, reservation, expense, checklist, poll, note, and repayment updates.
- Added deduplicated in-app reminders for trip start, upcoming itinerary activities, and bookings, with a configurable 0–14 day lead time.
- Tied notifications and preferences to trip membership so membership removal cascades their rows; enabled RLS and restricted clients to their own records.
- Kept reminders client-checked while Laag is open or on return; no paid provider or scheduled-job service was added.

## Delivered V1.6 — trip photos, memories and HIG-inspired design

- Added a shared photo timeline grouped by month, with private signed previews and optional captions.
- Reused the existing private `trip-files` Storage bucket. Photo uploads are limited to JPG, PNG and WebP, up to the bucket's existing 15 MB per-file limit.
- Trip members can view photos. Owners and editors can add photos, edit captions, and remove photos; viewers remain read-only.
- Added a private `trip_photos` metadata table with membership-scoped RLS and Storage object paths under each trip's `photos/` folder.
- Enabled Realtime for photo metadata and expanded trip deletion cleanup to recursively remove nested Storage objects.
- Refreshed the app with Apple Human Interface Guidelines-inspired typography, hierarchy, spacing, system-style controls, keyboard focus, reduced-motion support, and responsive layouts.
- No new bucket, paid image provider, native font download, external photo CDN, or paid service was added.

## Delivered V1.7 — budget dashboard and PDF trip reports

- Added a live trip-budget dashboard with spend-to-budget progress, remaining / over-budget state, category totals, and member contributions / net balances.
- Added print-ready A4 trip reports with itinerary, expense ledger, budget summary, category breakdown, member balances, active reservations, and repayment history.
- Export uses the browser's built-in print dialog; travelers can choose Save as PDF without a paid PDF provider or runtime dependency.
- Reports use the current RLS-filtered trip state and escape dynamic text before placing it into the report document.
- No schema migration, new database permission, storage bucket, paid API, or runtime package was added.

## Next milestones

1. Expense settlement suggestions and data export controls.
2. Invite revocation, member transfer, and trip archive.
3. Authenticated multi-user end-to-end coverage for notifications, photo privacy, invite joins, private file access, and realtime updates.
4. Accessibility and performance audit using real authenticated production journeys.

## Security requirements

- Keep trips private and enforce membership/role checks in Row Level Security.
- Never expose secret/service-role keys in browser code.
- Store hashed invitation tokens only; keep links single-use and expiring.
- Keep files in private Storage and use short-lived signed URLs.
- Verify viewers cannot write and non-members cannot read trip records or files.
