import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const migration = await readFile(new URL('../supabase/migrations/20261222071348_v1_6_trip_photos.sql', import.meta.url), 'utf8');
const realtimeMigration = await readFile(new URL('../supabase/migrations/20261222071701_v1_6_trip_photos_realtime.sql', import.meta.url), 'utf8');

test('trip photo metadata is private and member-readable with editor-only mutations', () => {
  assert.ok(migration.includes('create table public.trip_photos'));
  assert.ok(migration.includes('references public.trips(id) on delete cascade'));
  assert.ok(migration.includes('alter table public.trip_photos enable row level security'));
  assert.ok(migration.includes('create policy trip_photos_member_read'));
  assert.ok(migration.includes('private.is_trip_member(trip_id)'));
  assert.ok(migration.includes('create policy trip_photos_editor_insert'));
  assert.ok(migration.includes('private.can_edit_trip(trip_id)'));
  assert.ok(migration.includes('uploaded_by = (select auth.uid())'));
  assert.ok(migration.includes('create policy trip_photos_editor_update_caption'));
  assert.ok(migration.includes('create policy trip_photos_editor_delete'));
  assert.ok(migration.includes('storage_path like (trip_id::text || \'/photos/%\')'));
  assert.ok(migration.includes('grant update (caption) on public.trip_photos to authenticated;'));
});

test('photo timeline uses private signed URLs and the existing private trip-files bucket', () => {
  assert.ok(app.includes("db.from('trip_photos').select('*').eq('trip_id',id)"));
  assert.ok(app.includes("db.storage.from('trip-files').createSignedUrl(photo.storage_path,3600)"));
  assert.ok(app.includes("const file=files[index],path=tripId+'/photos/'+crypto.randomUUID()"));
  assert.ok(app.includes("db.storage.from('trip-files').upload(path,file"));
  assert.ok(app.includes("db.from('trip_photos').insert({trip_id:tripId,uploaded_by:userId,storage_path:path,caption})"));
  assert.ok(app.includes("const allowed={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}"));
  assert.ok(app.includes('file.size>15*1024*1024'));
  assert.ok(app.includes("if(!canEdit())return"));
});

test('photos support captions, lightbox previews, deletion and realtime refresh', () => {
  for (const fragment of [
    'function renderMemories()',
    'function openMemoryPhoto(photoId)',
    'function uploadMemoryPhotos(form)',
    'function deleteMemoryPhoto(photoId)',
    'data-photo-preview=',
    'memoryCaptionForm',
    "db.from('trip_photos').update({caption:nextCaption})",
    "db.from('trip_photos').delete()",
    "'trip_photos'"
  ]) assert.ok(app.includes(fragment), 'Missing V1.6 photo feature: '+fragment);
  assert.ok(realtimeMigration.includes('alter publication supabase_realtime add table public.trip_photos'));
});

test('trip deletion recursively collects files in nested photo folders', () => {
  assert.ok(app.includes('async function collectStorageObjectPaths(bucket,folder)'));
  assert.ok(app.includes("collectStorageObjectPaths('trip-files',tripId)"));
  assert.ok(app.includes("collectStorageObjectPaths(bucket,folder+'/'+entry.name)"));
  assert.ok(app.includes('paths.slice(offset,offset+100)'));
});

test('memories is a first-class workspace view and stays responsive', () => {
  assert.ok(app.includes("'memories'"));
  assert.ok(app.includes('data-view="memories"'));
  assert.ok(app.includes("if (state.view==='memories') renderMemories()"));
  assert.ok(app.includes('.memory-grid{display:grid;grid-template-columns:repeat(3'));
  assert.ok(app.includes('@media(max-width:1050px)'));
  assert.ok(app.includes('@media(max-width:800px)'));
  assert.ok(app.includes('@media(max-width:520px)'));
});

test('app-wide Apple HIG-inspired styling emphasizes system type, hierarchy and accessible controls', () => {
  assert.ok(app.includes('-apple-system,BlinkMacSystemFont,"SF Pro Text"'));
  assert.ok(app.includes('min-height:44px'));
  assert.ok(app.includes(':focus-visible'));
  assert.ok(app.includes('@media(prefers-reduced-motion:reduce)'));
  assert.ok(app.includes('backdrop-filter:blur(18px)'));
  assert.ok(app.includes('id="mobileTabBar"'));
  assert.ok(app.includes('id="mobileMore"'));
  assert.ok(app.includes('env(safe-area-inset-bottom)'));
  assert.ok(app.includes('var(--paper)'));
});
