# Changelog

## [2.2.0] - 2026-12-24

### Changed
- Viewers are strictly read-only: they can read trip notes and poll results, but cannot post, edit or delete notes, or vote.

### Improved
- A failed workspace load now offers a retry, and the sync indicator shows when the device is offline.
- Trip note and vote buttons are disabled while saving, to prevent repeat submissions.

### Fixed
- A posted trip note's saved draft is now cleared.

### Security
- Database policies enforce owner/editor access for notes and votes.
- Revoked anonymous grants on public tables, sequences and functions.
- `public.delete_trip` now wraps a private, owner-checked function.

### Notes
- Requires migration `20261223000000_v2_2_strict_viewer_read_only.sql`.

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
