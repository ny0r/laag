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

## Delivered V1.8 — repayment guidance and expense export

- Added cent-accurate repayment suggestions with a prefilled confirmation form rather than automatic settlement writes.
- Added formula-safe UTF-8 CSV export for expenses in the Shared expenses view.
- Verified the build, security regression suite, and browser journey for suggestions and CSV contents.

## Delivered V1.9 — trip archive and restore

- Added owner-confirmed, reversible archive and restore for trip workspaces.
- Added an Archived trips library and a read-only archived view for existing members.
- Enforced archive restrictions in RLS and owner-checked RPCs, including content writes, invites, membership changes, voting, and comments.
- Narrowed trip lifecycle write permissions so archive metadata can only be changed through the archive/restore functions; preserved secure trip deletion preparation.
- Kept existing private trip files and records intact and readable to members while archived.

## Delivered V2.0 — ownership transfer and member management

- Added atomic owner handover to an existing trip member. The current owner becomes an editor and the selected member becomes the sole owner.
- Locked trip and membership rows during transfer; rejected self-transfer, non-owner callers, non-members, archived trips, and trips pending deletion.
- Added database constraints and RLS/column-grant hardening so ordinary member role changes cannot create another owner or alter member identity.
- Added a crew-page transfer action with explicit confirmation and a post-transfer role refresh.

## Implemented V2.2 — security and reliability (draft; release gate open)

- Restrict comments and poll votes to owners and editors while keeping comments and results readable to trip members, including viewers.
- Move privileged trip deletion behind an unexposed private-schema helper and a public invoker wrapper.
- Revoke unnecessary anonymous API privileges and restrict authenticated UPDATE access to approved mutable columns.
- Add FK indexes for the three live performance-advisor findings, plus retry/offline/reconnect handling and duplicate-submit protection.
- Add CI coverage for Storage access policies and record rollback-only owner/editor/viewer/non-member database checks.
- Automated validation currently passes, but four independent real sign-in sessions and a separate production migration approval are still required before merge/release.

## Next milestones

1. Complete the real authenticated owner/editor/viewer/non-member session matrix, including archive/restore, cross-session updates, reconnect behavior, and real Storage API upload/download.
2. V2.3 offline-first sync reliability: durable pending-write queue, retry/backoff, conflict detection and reconciliation across tabs/devices, with clear per-item sync status. Keep device-local drafts distinct from server-synced changes.
3. Accessibility and performance audit using real authenticated journeys and representative trip data.
4. Export and privacy controls for long-term trip records.

## Security requirements

- Keep trips private and enforce membership/role checks in Row Level Security.
- Never expose secret/service-role keys in browser code.
- Store hashed invitation tokens only; keep links single-use and expiring.
- Keep files in private Storage and use short-lived signed URLs.
- Verify viewers cannot write and non-members cannot read trip records or files.
