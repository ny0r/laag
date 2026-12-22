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

## Next milestones

1. Notifications and reminders when the crew changes a plan.
2. Photo album and trip memories timeline with image limits and private storage.
3. Exportable PDF itinerary, expense and budget summaries.
4. Expense settlement suggestions and data export controls.
5. Invite revocation, member transfer, and trip archive.
6. Expand authenticated end-to-end coverage for invite joins, private file access, realtime updates, and multi-user behavior.

## Security requirements

- Keep trips private and enforce membership/role checks in Row Level Security.
- Never expose secret/service-role keys in browser code.
- Store hashed invitation tokens only; keep links single-use and expiring.
- Keep files in private Storage and use short-lived signed URLs.
- Verify viewers cannot write and non-members cannot read trip records or files.
