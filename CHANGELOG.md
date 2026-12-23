# Changelog

## [Unreleased] — V2.2.0 draft

### Security
- Restrict trip-comment creation, editing and deletion and poll voting to owners and editors; viewers retain read access to comments and poll results.
- Move the privileged trip-deletion implementation into the private schema behind a public `SECURITY INVOKER` wrapper.
- Remove unnecessary anonymous privileges from public application tables, sequences and functions, and revoke authenticated privileges that bypass RLS or are not needed by the app.
- Restrict authenticated UPDATE access to approved mutable columns so trip IDs, creator identities and relationship keys cannot be changed through ordinary editor updates.
- Add a private Storage policy regression test for member reads and editor-only file uploads/deletes.

### Reliability
- Add workspace load retry and offline/reconnect handling.
- Protect comment and poll submissions from duplicate clicks.
- Preserve account- and trip-scoped local drafts across workspace changes and sign-out.
- Add indexes for three foreign keys reported by the live Supabase performance advisor.

### Validation
- Latest GitHub push and pull-request workflows each passed 109 Node security/policy tests and all 8 Playwright Chromium tests.
- Rollback-only database tests passed the owner/editor/viewer/non-member RLS matrix and the private Storage matrix. Synthetic fixtures and Storage metadata objects were rolled back.
- The real four-account sign-in matrix and production migration approval remain open release gates. The V2.2 migrations have not been applied to production.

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
