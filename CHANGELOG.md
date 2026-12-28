# Changelog

## [Unreleased] — Web security hardening

- A Content Security Policy limits which scripts run and which hosts the app can contact.
- Other sites can no longer load the app inside a frame.
- Escaped the one unescaped database value on the Reservations tab (the database already limited what it could hold).

## [Unreleased] — Back button, discard check and field messages

- Each tab has its own address, so refresh and the browser Back button stay in the app.
- Closing a changed form asks before discarding.
- Field errors use the site's own messages.

## [Unreleased] — Walkthrough fixes

- The calendar's Add activity button works and fills in the selected day.
- The calendar opens on the trip's dates.
- Saving an activity outside the trip dates asks first.
- Titles made only of spaces are refused.
- The phone header stays on one line.

## [Unreleased] — Photo move and zoom

- Profile photos can be dragged and zoomed before saving, and the current photo can be adjusted.
- The theme block is gone from the profile menu; the top bar switch is the only theme control.

## [Unreleased] — Theme switch and logo shortcut

- Dark mode on/off switch in the top bar.
- The logo opens the Overview.
- Fixed light mode on devices set to dark: the profile name was invisible and some fields were dark.

## [Unreleased] — Dark theme

- Light, Dark and Auto (follow the device) themes, chosen from the profile menu and remembered on each device.
- The dark styles are generated from the light ones at build time (`scripts/dark-theme.mjs`).

## [Unreleased] — Banners, remove buttons, in-site popups

- Owners can pick a built-in trip banner or upload a photo (migration `v2_6_trip_cover`).
- Expenses, polls and calendar entries can be removed.
- Confirmations appear inside the site instead of browser popups.

## [Unreleased] — Even form height

- Add and edit forms are the same height as Edit trip details.

## [Unreleased] — Consistent type and dropdowns

- Text sizes across the app follow one scale, with nothing under 11px.
- Dropdown lists and the desktop date picker match the site style.

## [Unreleased] — Expense receipts

- Attach an optional receipt photo or PDF to an expense; everyone on the trip can view it.
- Requires migration `v2_5_expense_receipts` before the app is deployed (applied to production).

## [Unreleased] — Link preview

- Shared Laag links show a preview image with the logo.

## [Unreleased] — Install and share

- Laag can be added to a phone home screen with its own icon.
- Invite links have a Share button where the browser supports it.

## [Unreleased] — Google sign-in

- Add a privacy policy page (`/privacy.html`), linked from the sign-in page.
- "Continue with Google" appears on the sign-in page once the Google provider is enabled in Supabase.
- New Google accounts use the Google name (migration `v2_4_google_display_name`).

## [Unreleased] — Profile settings

- Add a profile photo, phone and home city from the account menu. People who share a trip can see them.
- Requires migration `20261224233159_v2_3_profile_settings.sql` before the app is deployed (applied to production).

## [Unreleased] — V2.2.0 draft

### Security
- Restrict trip-comment creation, editing and deletion and poll voting to owners and editors; viewers retain read access to comments and poll results.
- Move the privileged trip-deletion implementation into the private schema behind a public `SECURITY INVOKER` wrapper.
- Remove unnecessary anonymous privileges from public application tables, sequences and functions, and revoke authenticated privileges that bypass RLS or are not needed by the app.
- Restrict authenticated UPDATE access to approved mutable columns so trip IDs, creator identities and relationship keys cannot be changed through ordinary editor updates.
- Add a private Storage policy regression test for member reads and editor-only file uploads/deletes.
- Add a local-only live Storage API validator for four independently signed-in roles. It performs scoped PNG file-byte upload/download/delete checks using user JWTs and the public project key; unit tests also simulate the complete four-role workflow and cleanup in CI.

### Reliability
- Add workspace load retry and offline/reconnect handling.
- Protect comment and poll submissions from duplicate clicks.
- Preserve account- and trip-scoped local drafts across workspace changes and sign-out.
- Add indexes for three foreign keys reported by the live Supabase performance advisor.

### Validation
- The latest tested PR commit passed 116 Node security/policy tests (including seven validator tests with a full mocked four-role run) and all 8 Playwright Chromium tests. The live Storage validator itself remains opt-in and has not been run against the user accounts.
- Rollback-only database tests passed the owner/editor/viewer/non-member RLS matrix and the private Storage matrix. Synthetic fixtures and Storage metadata objects were rolled back.
- The three V2.2 migrations were applied to production on 2026-12-24. The real four-account browser sign-in matrix and the opt-in live Storage API run have not been performed.

### Notes
- V2.2 remains a draft; this entry does not represent a production release.
- No paid Supabase/Vercel plan upgrade or production migration was performed.

## [2.1.0] - 2026-12-23

### Added
- Device-local IndexedDB draft recovery for trip notes, shared-file uploads, Memories captions, and selected photo/file blobs.
- Draft restoration after page reloads, browser restarts, and Laag in-app rerenders, scoped to the signed-in user and trip.
- Fourteen-day draft expiry, cleanup for inaccessible/deleted trips, and best-effort save on tab hide/page exit.
- Per-photo upload checkpoints so successfully uploaded memories are removed from the pending draft.

### Improved
- Browser storage failures now show a clear warning; text drafts are retained where possible when selected-file storage reaches a quota.
- Successful note/file/photo submissions clear their corresponding local draft.

### Notes
- Drafts remain on the current browser/device and do not sync through Supabase.
- No database migration, new runtime dependency, paid service, or plan upgrade is required.

## [2.0.0]

- Trip ownership transfer and crew role management.
