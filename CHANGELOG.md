# Changelog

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
