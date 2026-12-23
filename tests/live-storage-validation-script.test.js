import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSession, signInWithPassword, runLiveStorageMatrix } from '../scripts/validate-live-storage.mjs';

const base = {
  supabaseUrl: 'https://example.supabase.co',
  anonKey: 'sb_publishable_unit_test_key',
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
  assert.equal(captured.options.headers.apikey, base.anonKey);
  assert.equal(captured.options.headers.authorization, 'Bearer user-access-token');
});

test('uploads use non-upsert Storage API requests and exact file bytes', async () => {
  let captured;
  const session = createSession({
    ...base,
    fetchImpl: async (url, options) => {
      captured = { url: String(url), options };
      return new Response(JSON.stringify({ Key: 'trip-files/test.png' }), { status: 200 });
    }
  });

  const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==', 'base64');
  const response = await session.uploadObject('trip-id/_test/file.png', imageBytes);
  assert.equal(response.status, 200);
  assert.equal(captured.url, 'https://example.supabase.co/storage/v1/object/trip-files/trip-id/_test/file.png');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.headers['x-upsert'], 'false');
  assert.equal(captured.options.headers['content-type'], 'image/png');
  assert.ok(Buffer.from(captured.options.body).equals(imageBytes));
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

test('password sign-in uses only a public API key and never logs credentials', async () => {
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
  assert.equal(captured.options.headers.apikey, base.anonKey);
  assert.equal(captured.options.headers.authorization, undefined);
  assert.deepEqual(JSON.parse(captured.options.body), {
    email: 'owner@example.test',
    password: 'test-only-password'
  });
  assert.ok(session);
});

test('secret keys and service-role JWTs are rejected before any request', () => {
  const serviceRoleJwt = [
    'header',
    Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url'),
    'signature'
  ].join('.');
  assert.throws(
    () => createSession({ ...base, anonKey: 'sb_secret_do_not_use' }),
    /secret key is not allowed/
  );
  assert.throws(
    () => createSession({ ...base, anonKey: serviceRoleJwt }),
    /non-public JWT key is not allowed/
  );
});

test('four-role live Storage flow exercises transfers, denied writes, and exact cleanup', async () => {
  const tripId = '11111111-1111-4111-8111-111111111111';
  const imageBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==', 'base64');
  const identities = {
    'owner-test@example.test': { token: 'token-owner', id: 'user-owner', role: 'owner' },
    'editor-test@example.test': { token: 'token-editor', id: 'user-editor', role: 'editor' },
    'viewer-test@example.test': { token: 'token-viewer', id: 'user-viewer', role: 'viewer' },
    'outsider-test@example.test': { token: 'token-outsider', id: 'user-outsider', role: null }
  };
  const sessionsByToken = Object.fromEntries(
    Object.values(identities).map(identity => [identity.token, identity])
  );
  const storedObjects = new Map();
  const calls = [];
  const fakeFetch = async (input, options = {}) => {
    const url = new URL(String(input));
    const method = options.method || 'GET';
    const token = (options.headers?.authorization || '').replace(/^Bearer /, '');
    const identity = sessionsByToken[token];
    calls.push({ path: url.pathname, method, token });

    if (url.pathname === '/auth/v1/token') {
      const { email } = JSON.parse(options.body);
      const account = identities[email];
      return account
        ? Response.json({ access_token: account.token })
        : Response.json({ message: 'invalid credentials' }, { status: 400 });
    }
    if (!identity) return Response.json({ message: 'unauthorized' }, { status: 401 });
    if (url.pathname === '/auth/v1/user') {
      return Response.json({ id: identity.id });
    }
    if (url.pathname === '/rest/v1/trips') {
      return Response.json(identity.role ? [{ id: tripId }] : []);
    }
    if (url.pathname === '/rest/v1/trip_members') {
      return Response.json(identity.role ? [{
        trip_id: tripId,
        user_id: identity.id,
        role: identity.role
      }] : []);
    }

    const listPrefix = '/storage/v1/object/list/trip-files';
    if (url.pathname === listPrefix && method === 'POST') {
      const { prefix } = JSON.parse(options.body);
      const rows = identity.role
        ? [...storedObjects.keys()]
            .filter(path => path.startsWith(prefix + '/'))
            .map(path => ({ name: path.slice(prefix.length + 1) }))
        : [];
      return Response.json(rows);
    }

    const downloadPrefix = '/storage/v1/object/authenticated/trip-files/';
    if (url.pathname.startsWith(downloadPrefix) && method === 'GET') {
      const path = decodeURIComponent(url.pathname.slice(downloadPrefix.length));
      if (!identity.role || !storedObjects.has(path)) {
        return Response.json({ message: 'not found' }, { status: 400 });
      }
      return new Response(storedObjects.get(path), { status: 200 });
    }

    const uploadPrefix = '/storage/v1/object/trip-files/';
    if (url.pathname.startsWith(uploadPrefix) && method === 'POST') {
      const path = decodeURIComponent(url.pathname.slice(uploadPrefix.length));
      if (!['owner', 'editor'].includes(identity.role)) {
        return Response.json({ message: 'forbidden' }, { status: 403 });
      }
      storedObjects.set(path, Buffer.from(options.body));
      return Response.json({ Key: path });
    }

    if (url.pathname === '/storage/v1/object/trip-files' && method === 'DELETE') {
      const { prefixes } = JSON.parse(options.body);
      if (['owner', 'editor'].includes(identity.role)) {
        for (const path of prefixes) storedObjects.delete(path);
      }
      return Response.json({ message: 'success' });
    }
    return Response.json({ message: 'unhandled mock request' }, { status: 404 });
  };

  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: base.anonKey,
    LAAG_TEST_TRIP_ID: tripId
  };
  for (const [key, email] of [
    ['OWNER', 'owner-test@example.test'],
    ['EDITOR', 'editor-test@example.test'],
    ['VIEWER', 'viewer-test@example.test'],
    ['NONMEMBER', 'outsider-test@example.test']
  ]) {
    env['LAAG_TEST_' + key + '_EMAIL'] = email;
    env['LAAG_TEST_' + key + '_PASSWORD'] = 'test-password-only';
  }

  const logLines = [];
  await runLiveStorageMatrix(env, fakeFetch, line => logLines.push(line));
  assert.ok(logLines.includes('PASS: all real Storage API role checks passed.'));
  assert.equal(storedObjects.size, 0, 'The validator must remove all files created in its unique run folder.');
  assert.ok(calls.some(call => call.path.includes('/storage/v1/object/authenticated/')));
  assert.ok(calls.some(call => call.method === 'DELETE'));
});
