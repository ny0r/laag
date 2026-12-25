import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [app, sql] = await Promise.all([
  readFile(new URL('../index.html', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/migrations/20261224233159_v2_3_profile_settings.sql', import.meta.url), 'utf8')
]);

test('avatar storage is private and writable only by its owner', () => {
  assert.match(sql, /values \('avatars', 'avatars', false,/);
  assert.match(sql, /avatars_insert_own[\s\S]*auth\.uid\(\)\)::text/);
  assert.match(sql, /avatars_delete_own[\s\S]*auth\.uid\(\)\)::text/);
  assert.match(sql, /profiles_avatar_own_folder/);
});

test('profile settings are reachable and escape saved details', () => {
  assert.ok(app.includes('id="profileSettings"'));
  assert.ok(app.includes("esc(p.phone||'')"));
  assert.ok(app.includes("esc(p.home_city||'')"));
});
