# Laag — Group trips, together

Laag is a responsive group-trip planner for friends and family. It brings private trip workspaces, itineraries, expenses and repayments, checklists, reservations, polls, shared files, and member permissions into one website.

## Live website

Production: https://laag-tana.vercel.app

## V1.2 improvements

- Expense records and equal member splits are written atomically through an authenticated, RLS-preserving Postgres function.
- Owner-only invitation management includes pending-link listing and revocation; copying a link does not create another invitation.
- Users can request a password reset and set a new password from the recovery email.
- Workspace loading ignores stale responses when switching trips, and sign-out clears user-scoped data.
- The sync indicator reflects connection status, and modal forms improve label associations and keyboard focus handling.

## Workspace editing

Owners and editors can reopen existing itinerary activities, expenses, checklist items, reservations, and polls to update their details. Viewers remain read-only. Expense edits recalculate equal member shares atomically; an expense with settled shares must be corrected with a new expense instead. Poll edits preserve votes on retained options and block removal of any option that already has votes.

## V1.3 workspace management

- Repayment history shows who paid whom, when, and how much. Editors can correct their own repayments; owners and editors can remove erroneous records.
- Trip authors can edit or delete their own notes, and owners can moderate notes while preserving author identity.
- The overview includes upcoming reservations and a recent activity feed.
- A database audit trail records creates, edits, and removals for trip details, itinerary activities, expenses, checklists, reservations, polls, repayments, and comments. Only trip members can read it, and clients cannot alter history directly.

## V1.4 smart calendar and routes

- Added month, week and day calendar views for dated itinerary activities and non-cancelled reservations, with day-by-day details.
- Owners and editors can drag itinerary activities to a different date. Laag checks the target day for time overlaps with other activities and reservations and asks before proceeding.
- Reservation dates remain editable in the existing reservation editor; viewers can browse the calendar but cannot move or edit events.
- Added day-route links to Google Maps with multi-stop waypoints using ordinary map URLs, without a paid Maps API key.
- Added an RFC 5545 `.ics` export containing dated activities and non-cancelled reservations for import into calendar apps.
- Calendar data comes from existing trip-scoped tables and RLS policies; V1.4 adds no database migration or paid backend dependency.

Calendar times are exported as floating local times because trips do not yet store a destination time zone. Confirm the time zone in your calendar app when importing schedules for trips across time zones.

## V1.5 smart notifications and reminders

- Added a notification bell and persistent in-app inbox with unread count, per-item read state, mark-all-as-read, and live refresh for the signed-in recipient.
- Activity notifications are generated from the existing workspace audit events and sent to other trip members, never to the person who made the change.
- Members can mute a trip or choose which plan, reservation, expense, checklist, poll, note, and repayment updates they receive.
- Added configurable in-app reminders for trip start dates, itinerary activities, and bookings. Reminder records are deduplicated per member and per scheduled item.
- Rescheduling or removing an itinerary activity or reservation clears its stale reminder; changing the trip start date clears the previous trip-start reminder.
- Notification and preference rows are tied to the composite trip-membership key. Removing a member automatically removes their notification and preference rows. Clients cannot create activity notifications or edit notification content/read another member's inbox.
- No email/SMS/push provider, Edge Function schedule, or paid service is required.

Reminder checks scan the member's trips when a workspace loads, when the user returns to the tab, and periodically while Laag remains open. They do not run while the app is fully closed, so V1.5 reminders are in-app only and are not guaranteed email or browser-push alerts.

## V1.6 trip photos, memories and interface design

- Added a shared Memories timeline grouped by month, with private photo previews, optional captions, uploader/date details, and photo removal.
- Owners and editors can upload JPG, PNG and WebP photos up to the existing 15 MB Storage bucket limit. Trip members can browse; viewers cannot upload, edit captions or delete.
- Photo metadata is stored in `public.trip_photos` with RLS. Photo objects live under `{trip_id}/photos/` in the existing private `trip-files` bucket and are displayed using one-hour signed URLs.
- Added Realtime photo updates and recursive Storage cleanup so permanent trip deletion also removes photos in nested folders.
- Refreshed the wider app with an Apple Human Interface Guidelines-inspired web design: system-font typography, calm neutral surfaces, clearer hierarchy, adaptive spacing, larger touch targets, visible keyboard focus, and reduced-motion support. This is a web implementation inspired by HIG principles, not a native Apple app.
- No new Storage bucket, paid image service, external font download, or paid backend dependency was introduced.

## V1.7 trip budget dashboard and PDF reports

- Added an expenses dashboard with budget utilization, remaining / over-budget totals, category spending bars, and member paid / net-balance summaries.
- Added a printable trip report covering budget, category totals, itinerary, expense ledger, member balances, reservations, and repayment history.
- Use **Export PDF** in the Itinerary or Shared expenses view. Laag opens a print-ready A4 report; choose **Save as PDF** in the browser's print destination to create the PDF file.
- Report content is assembled from the current trip workspace, with dynamic text HTML-escaped before rendering.
- Uses the browser's built-in print-to-PDF flow. No PDF vendor, external chart library, new database table, migration, or paid service is required.

## V1.8 repayment guidance and expense CSV export

- Added cent-accurate suggested repayments based on current member net balances. Selecting **Record** opens a prefilled repayment form; it never saves automatically.
- Added an expense CSV export in **Shared expenses**, with UTF-8 BOM, quoted fields, and spreadsheet-formula neutralization for text beginning with `=`, `+`, `-`, or `@`.
- Kept export in the browser with no runtime package or paid provider.

## V1.9 trip archive and restore

- Owners can archive a trip after confirming its exact name. Archive is reversible and does not delete trip details, members, activity, expenses, reservations, photos, or private files.
- Archived trips appear in a dedicated **Archived trips** view. Members can reopen an archived workspace in read-only mode; only the trip owner can restore it.
- PostgreSQL Row Level Security disables content writes, membership changes, invite creation/removal, voting, and comment changes while a trip is archived. Existing private files remain readable to trip members.
- Archive/restore are owner-checked database functions. Ordinary trip insert/update grants exclude archive lifecycle columns, and trip deletion preparation remains protected by its owner-checked RPC.
- Existing invite links cannot be accepted while a trip is archived. After restoration, an unused invite remains subject to its original single-use and expiry rules.
- No storage bucket, external service, paid provider, or runtime dependency is added.

## V2.0 trip ownership and member management

- Added an owner-confirmed **Make owner** action in the travel crew view. Ownership transfers atomically to an existing editor or viewer; the previous owner becomes an editor.
- Kept trip ownership and the single owner membership synchronized in one database transaction. The transfer function locks the trip and both member rows, and refuses archived, deleting, non-member, self, and non-owner transfers.
- Hardened member permissions so direct role edits can only set another member to **Editor** or **Viewer**. The browser can update only the role column; member identity, trip association, and join date remain protected.
- Added a unique database index to prevent more than one owner membership per trip. Ownership transfer is available only to the current owner and requires explicit confirmation.
- No email notification is sent by this action, and no new dependency, paid service, or plan upgrade is required.

## V2.2 multi-user security and reliability

- Enforced strict read-only access for viewers. Viewers can browse trip comments and poll results, but cannot post or edit trip notes, cast or change poll votes, or modify shared trip content.
- Applied owner/editor checks in PostgreSQL Row Level Security so bypassing browser controls does not grant write access. Owners retain crew, invite, archive, deletion and ownership-transfer controls; editors can manage trip content without owner-only access. The public trip-deletion RPC is an invoker wrapper around an owner-checked private function, avoiding an exposed `SECURITY DEFINER` endpoint.
- Removed anonymous-role privileges from public application tables, sequences and functions, removed authenticated `TRUNCATE`, `REFERENCES` and `TRIGGER` privileges that are not needed by the browser app, and tightened future default grants for objects created by the migration role. The connected database role cannot alter platform-owned `supabase_admin` default privileges, so those defaults are documented as a remaining platform-level limitation.
- Restricted authenticated `UPDATE` privileges to the specific mutable columns used by the app and its invoker RPCs. Trip IDs, creator/author identities, poll-option relationships, expense-split ownership, and other row identity fields are no longer writable through ordinary update requests. The read-state and memory-caption features retain their existing narrow column grants.
- Added indexes for the `trip_notifications.activity_event_id`, `(trip_id, recipient_id)`, and `trips.archived_by` foreign keys identified by the live Supabase performance advisor.
- Added duplicate-submit protection for notes and poll votes, a retry state for failed workspace loads, and offline/reconnect sync status. Existing IndexedDB drafts remain scoped by account and trip and are checkpointed before trip changes and sign-out.
- Added V2.2 permission and reliability regression contracts to the existing GitHub Actions security suite. A local-only `scripts/validate-live-storage.mjs` can sign in as four test accounts and verify real private Storage API transfers without a service-role key; its request-safety unit tests run in CI, while the credentialed live test remains opt-in. No runtime dependency, paid Supabase branch, or plan upgrade is required.



### Final real-session gate

See [V2.2 real multi-user validation](docs/V2.2-REAL-SESSION-VALIDATION.md) for the owner, editor, viewer, and non-member sign-in checklist. It uses a disposable test trip and keeps production migration application as a separate approval.

**Automated validation:** the latest V2.2 PR workflow on commit `3776f8e5661ad5d0d9052639fc0d288e6ff40d8a` passed 116 Node security/policy regression tests (including seven validator tests and a complete mocked four-role Storage run) and all 8 Playwright tests. The browser journey switches between distinct mocked owner, editor, viewer and non-member identities; these are not separate authenticated Supabase sessions. A rollback-only database matrix passed 20 RLS scenarios, and a separate Storage RLS matrix verified owner/editor upload and delete, member read, viewer write denial, and non-member isolation. Synthetic users, trip rows, policy changes and metadata-only Storage objects were rolled back and verified absent. These database checks exercise PostgreSQL policies but do not replace real sign-in sessions. The opt-in live Storage validator performs HTTP file-byte transfers, but it has not yet been run because it requires four real test-account credentials and a disposable trip. Its key guard rejects secret/service-role keys before network requests.

**Live validation boundary:** the production Supabase project currently has only one real trip member. Owner, editor, viewer and non-member real sign-in sessions remain a pre-merge gate. The live Storage API validator is documented in the runbook and is still awaiting those local test-account credentials. None of the V2.2 migrations has been applied to production; the existing production delete RPC and performance-advisor findings remain until their separately approved migration is applied.

## V2.1 device-local draft recovery

- Automatically saves unfinished trip notes, shared-file selections, Memories captions, and selected photos in the browser's IndexedDB store.
- Restores matching drafts after a page reload or browser restart, scoped to the signed-in user and trip. Selected files are restored to the original file inputs where the browser supports the File and DataTransfer APIs.
- Keeps drafts on the current device only; drafts do not sync to another browser or device and are never uploaded to Supabase as draft data.
- Retains drafts for up to 14 days, clears them after successful submission/upload, and removes drafts for trips that are no longer available to the signed-in user.
- During multi-photo uploads, removes completed photos from the pending draft after each successful photo so a later retry does not re-upload completed items.
- If browser storage is unavailable or full, Laag displays a warning. When possible it preserves text fields even if selected files cannot be stored.
- No database migration, runtime dependency, paid storage service, or plan upgrade is required.

## Trip deletion

Trip owners can permanently delete a trip from **Edit trip**. The owner must type the exact trip name to confirm. Laag first marks the trip as pending deletion (which blocks new file uploads), removes its private Storage files through the Storage API in batches, and then invokes an owner-only database function. Related trip records are removed by foreign-key cascades. If cleanup is interrupted, the trip remains available to the owner so deletion can be retried.

## Stack

- Static HTML/CSS/JavaScript frontend
- Supabase Auth, Postgres, Row Level Security, Realtime, and private Storage
- Vercel hosting, connected to this GitHub repository
- GitHub `main` is the Vercel production branch; pushes to `main` trigger deployments.

## Build

The human-readable `index.html` is the source of truth. Vercel runs `npm run build` to validate it and copy it to `dist/index.html`. Playwright end-to-end checks and SQL RLS policy regression-contract tests run in GitHub Actions for pull requests and pushes to `main`. The policy tests guard the hardened migration predicates; they do not replace live multi-user authorization tests.

## Supabase

Project reference: `wjddstgvwjixzpeywjzd` (Singapore region). The browser uses only the project's publishable key. Never place a Supabase secret/service-role key in browser code or GitHub.

The schema includes profiles, trips, trip members and invites, itinerary items, expenses and splits, settlements, checklist items, reservations, polls/options/votes, comments, memories, notifications, and the private `trip-files` Storage bucket. All 18 public application tables have RLS enabled. The V2.2 draft adds indexes for three foreign keys reported by the live performance advisor, but those indexes are not present in production until the V2.2 migration is separately approved and applied. The current production security advisor still reports the existing `public.delete_trip(uuid)` SECURITY DEFINER function and the disabled leaked-password protection feature (available only on a paid plan). The performance advisor also lists 19 unused indexes; these are not being removed based on the current low-traffic signal. The proposed V2.2 migration moves the privileged delete implementation into the private schema and leaves an invoker wrapper in the public API schema. The app's private-schema helpers use an empty search path.

Before first sign-up and invite links are used in production, configure `https://laag-tana.vercel.app` in Supabase Authentication → URL Configuration as the Site URL and an allowed Redirect URL. Supabase's leaked-password protection requires the Pro plan or above; enable it in Authentication → Settings → Password Security when the project plan supports it.

## Privacy

Trips are private by default. Only members can read trip details. Owners manage access, editors manage trip content, and viewers have read-only access. Invite links are random, stored as SHA-256 hashes, single-use, and expire after seven days. Trip files are stored privately and downloads use short-lived signed URLs.
