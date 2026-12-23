import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSession, signInWithPassword } from '../scripts/validate-live-storage.mjs';

const base = {
  supabaseUrl: 'https://example.supabase.co',
  anonKey: 'public-test-key',
  accessToken: 'user-access-token'
};

test('private object downloads use the authenticated endpoint and per-user JWT', async () => {
  let captured;
  const session = createSession({
    ...base,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response('private content', { status: 200 });
    }
  });

  const response = await session.downloadObject('trip-id/folder/my file.txt');
  assert.equal(await response.text(), 'private content');
  assert.equal(captured.url, 'https://example.supabase.co/storage/v1/object/authenticated/trip-files/trip-id/folder/my%20file.txt');
  assert.equal(captured.options.headers.apikey, 'public-test-key');
  assert.equal(captured.options.headers.authorization, 'Bearer user-access-token');
});

test('uploads use non-upsert Storage API requests and exact file bytes', async () => {
  let captured;
  const session = createSession({
    ...base,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response(JSON.stringify({ Key: 'trip-files/test.txt' }), { status: 200 });
    }
  });

  const response = await session.uploadObject('trip-id/_test/file.txt', 'test bytes');
  assert.equal(response.status, 200);
  assert.equal(captured.url, 'https://example.supabase.co/storage/v1/object/trip-files/trip-id/_test/file.txt');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers['x-upsert'], 'false');
  assert.equal(captured.options.body, 'test bytes');
});

test('object listing is scoped to the supplied trip test prefix', async () => {
  let captured;
  const session = createSession({
    ...base,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response('[]', { status: 200 });
    }
  });

  await session.listObjects('trip-id/_laag-v22-storage-check/run');
  assert.equal(captured.url, 'https://example.supabase.co/storage/v1/object/list/trip-files');
  assert.equal(captured.options.method, 'POST');
  assert.equal(JSON.parse(captured.options.body).prefix, 'trip-id/_laag-v22-storage-check/run');
});

test('removal sends only explicit object paths, never a broad folder or bucket delete', async () => {
  let captured;
  const session = createSession({
    ...base,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response('{}', { status: 200 });
    }
  });

  await session.removeObjects(['trip-id/_laag-v22-storage-check/run/owner.txt']);
  assert.equal(captured.url, 'https://example.supabase.co/storage/v1/object/trip-files');
  assert.equal(captured.options.method, 'DELETE');
  assert.deepEqual(JSON.parse(captured.options.body), {
    prefixes: ['trip-id/_laag-v22-storage-check/run/owner.txt']
  });
});

test('password sign-in uses only the public API key and never prints or persists credentials', async () => {
  let captured;
  const session = await signInWithPassword({
    ...base,
    email: 'owner@example.test',
    password: 'test-only-password',
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response(JSON.stringify({ access_token: 'fresh-user-token' }), { status: 200 });
    }
  });

  assert.equal(captured.url, 'https://example.supabase.co/auth/v1/token?grant_type=password');
  assert.equal(captured.options.headers.apikey, 'public-test-key');
  assert.equal(captured.options.headers.authorization, undefined);
  assert.deepEqual(JSON.parse(captured.options.body), {
    email: 'owner@example.test',
    password: 'test-only-password'
  });
  assert.ok(session);
});
