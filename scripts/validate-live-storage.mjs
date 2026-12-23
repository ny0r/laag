import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BUCKET = 'trip-files';
const TEST_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==', 'base64');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertPublicApiKey(anonKey) {
  if (typeof anonKey !== 'string' || !anonKey.trim()) {
    throw new Error('SUPABASE_ANON_KEY must contain the public anon/publishable key.');
  }
  const key = anonKey.trim();
  if (key.startsWith('sb_secret_')) {
    throw new Error('A Supabase secret key is not allowed. Use the public anon/publishable key.');
  }
  if (key.startsWith('sb_publishable_')) return;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (claims.role === 'anon') return;
      throw new Error('A Supabase service-role or non-public JWT key is not allowed. Use the public anon/publishable key.');
    } catch (error) {
      if (error.message.includes('not allowed')) throw error;
      throw new Error('SUPABASE_ANON_KEY is not a recognized public anon/publishable key.');
    }
  }
  throw new Error('SUPABASE_ANON_KEY must be a public anon/publishable key, not a secret/service-role key.');
}

function apiUrl(baseUrl, path) {
  return new URL(path, baseUrl.replace(/\/+$/, '') + '/').toString();
}

function encodedStoragePath(path) {
  return path.split('/').map(segment => encodeURIComponent(segment)).join('/');
}

async function jsonOrThrow(response, label) {
  if (!response.ok) throw new Error(label + ' failed (HTTP ' + response.status + ').');
  try {
    return await response.json();
  } catch {
    throw new Error(label + ' returned an invalid JSON response.');
  }
}

export function createSession({ supabaseUrl, anonKey, accessToken, fetchImpl = globalThis.fetch }) {
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  assertPublicApiKey(anonKey);
  const baseUrl = new URL(supabaseUrl);
  if (!['https:', 'http:'].includes(baseUrl.protocol)) throw new Error('SUPABASE_URL must use HTTP or HTTPS.');

  async function request(path, options = {}) {
    return fetchImpl(apiUrl(baseUrl.toString(), path), {
      ...options,
      headers: {
        apikey: anonKey,
        authorization: 'Bearer ' + accessToken,
        ...(options.headers || {})
      }
    });
  }

  return {
    getUser() {
      return request('/auth/v1/user');
    },
    getTrip(tripId) {
      const query = new URLSearchParams({ select: 'id', id: 'eq.' + tripId });
      return request('/rest/v1/trips?' + query.toString());
    },
    getMembership(tripId, userId) {
      const query = new URLSearchParams({
        select: 'trip_id,user_id,role',
        trip_id: 'eq.' + tripId,
        user_id: 'eq.' + userId
      });
      return request('/rest/v1/trip_members?' + query.toString());
    },
    listObjects(prefix) {
      return request('/storage/v1/object/list/' + BUCKET, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prefix,
          limit: 100,
          offset: 0,
          sortBy: { column: 'name', order: 'asc' }
        })
      });
    },
    uploadObject(path, body, contentType = 'image/png') {
      return request('/storage/v1/object/' + BUCKET + '/' + encodedStoragePath(path), {
        method: 'POST',
        headers: {
          'content-type': contentType,
          'cache-control': '60',
          'x-upsert': 'false'
        },
        body
      });
    },
    downloadObject(path) {
      return request('/storage/v1/object/authenticated/' + BUCKET + '/' + encodedStoragePath(path));
    },
    removeObjects(paths) {
      return request('/storage/v1/object/' + BUCKET, {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ prefixes: paths })
      });
    }
  };
}

export async function signInWithPassword({ supabaseUrl, anonKey, email, password, fetchImpl = globalThis.fetch, label = 'Account' }) {
  if (!email || !password) throw new Error(label + ' email/password environment variables are missing.');
  assertPublicApiKey(anonKey);
  const url = new URL('/auth/v1/token', supabaseUrl);
  url.searchParams.set('grant_type', 'password');
  const response = await fetchImpl(url.toString(), {
    method: 'POST',
    headers: {
      apikey: anonKey,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ email, password })
  });
  const payload = await jsonOrThrow(response, label + ' sign-in');
  if (typeof payload.access_token !== 'string' || !payload.access_token) {
    throw new Error(label + ' sign-in response did not include an access token.');
  }
  return createSession({
    supabaseUrl,
    anonKey,
    accessToken: payload.access_token,
    fetchImpl
  });
}

function required(env, name) {
  const value = env[name];
  if (typeof value !== 'string' || !value.trim()) throw new Error('Missing required environment variable: ' + name);
  return value.trim();
}

async function expectOk(response, label) {
  if (!response.ok) throw new Error(label + ' was rejected (HTTP ' + response.status + ').');
}

async function expectDenied(response, label) {
  if (response.ok) throw new Error(label + ' unexpectedly succeeded.');
}

async function readBytes(response, label) {
  await expectOk(response, label);
  return Buffer.from(await response.arrayBuffer());
}

async function readArray(response, label) {
  const value = await jsonOrThrow(response, label);
  if (!Array.isArray(value)) throw new Error(label + ' did not return an array.');
  return value;
}

function storagePath(prefix, fileName) {
  return prefix + '/' + fileName;
}

export async function runLiveStorageMatrix(env = process.env, fetchImpl = globalThis.fetch, log = console.log) {
  const supabaseUrl = required(env, 'SUPABASE_URL');
  const anonKey = required(env, 'SUPABASE_ANON_KEY');
  const tripId = required(env, 'LAAG_TEST_TRIP_ID');
  if (!UUID.test(tripId)) throw new Error('LAAG_TEST_TRIP_ID must be a UUID for a disposable test trip.');
  const parsedUrl = new URL(supabaseUrl);
  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
    throw new Error('Use an HTTPS Supabase project URL (HTTP is allowed only for local development).');
  }

  const definitions = [
    ['owner', 'LAAG_TEST_OWNER_EMAIL', 'LAAG_TEST_OWNER_PASSWORD', 'owner'],
    ['editor', 'LAAG_TEST_EDITOR_EMAIL', 'LAAG_TEST_EDITOR_PASSWORD', 'editor'],
    ['viewer', 'LAAG_TEST_VIEWER_EMAIL', 'LAAG_TEST_VIEWER_PASSWORD', 'viewer'],
    ['non-member', 'LAAG_TEST_NONMEMBER_EMAIL', 'LAAG_TEST_NONMEMBER_PASSWORD', null]
  ];
  const accounts = {};
  for (const [key, emailName, passwordName, expectedRole] of definitions) {
    accounts[key] = {
      expectedRole,
      session: await signInWithPassword({
        supabaseUrl,
        anonKey,
        email: required(env, emailName),
        password: required(env, passwordName),
        fetchImpl,
        label: key
      })
    };
    accounts[key].user = await jsonOrThrow(await accounts[key].session.getUser(), key + ' identity lookup');
    if (!accounts[key].user.id) throw new Error(key + ' identity lookup did not return a user ID.');
  }

  const createdPaths = [];
  const runId = randomUUID();
  const prefix = tripId + '/_laag-v22-storage-check/' + runId;
  const ownerPath = storagePath(prefix, 'owner-upload.png');
  const editorPath = storagePath(prefix, 'editor-upload.png');
  const viewerPath = storagePath(prefix, 'viewer-must-not-upload.png');
  const nonMemberPath = storagePath(prefix, 'nonmember-must-not-upload.png');
  let testError = null;
  let cleanupError = null;

  try {
    for (const key of ['owner', 'editor', 'viewer']) {
      const account = accounts[key];
      const tripRows = await readArray(await account.session.getTrip(tripId), key + ' trip visibility');
      assert.equal(tripRows.length, 1, key + ' should see the disposable trip.');
      const memberships = await readArray(
        await account.session.getMembership(tripId, account.user.id),
        key + ' membership lookup'
      );
      assert.equal(memberships.length, 1, key + ' should have one membership row.');
      assert.equal(memberships[0].role, account.expectedRole, key + ' should have the expected role.');
      log('PASS: ' + key + ' authenticated session and trip membership.');
    }

    const outsiderTripRows = await readArray(
      await accounts['non-member'].session.getTrip(tripId),
      'non-member trip visibility'
    );
    assert.equal(outsiderTripRows.length, 0, 'A non-member must not see the disposable trip.');
    const outsiderMemberships = await readArray(
      await accounts['non-member'].session.getMembership(tripId, accounts['non-member'].user.id),
      'non-member membership lookup'
    );
    assert.equal(outsiderMemberships.length, 0, 'A non-member must not have a membership row.');
    log('PASS: non-member cannot see the trip or membership.');

    const ownerUpload = await accounts.owner.session.uploadObject(ownerPath, TEST_PNG);
    if (ownerUpload.ok) createdPaths.push(ownerPath);
    await expectOk(ownerUpload, 'Owner file upload');

    const editorUpload = await accounts.editor.session.uploadObject(editorPath, TEST_PNG);
    if (editorUpload.ok) createdPaths.push(editorPath);
    await expectOk(editorUpload, 'Editor file upload');

    const viewerUpload = await accounts.viewer.session.uploadObject(viewerPath, TEST_PNG);
    if (viewerUpload.ok) createdPaths.push(viewerPath);
    await expectDenied(viewerUpload, 'Viewer file upload');

    const outsiderUpload = await accounts['non-member'].session.uploadObject(nonMemberPath, TEST_PNG);
    if (outsiderUpload.ok) createdPaths.push(nonMemberPath);
    await expectDenied(outsiderUpload, 'Non-member file upload');
    log('PASS: owner/editor can upload; viewer/non-member uploads are denied.');

    for (const key of ['owner', 'editor', 'viewer']) {
      const visible = await readArray(await accounts[key].session.listObjects(prefix), key + ' Storage listing');
      const names = visible.map(item => item.name);
      assert.ok(names.includes('owner-upload.png'), key + ' should list the owner file.');
      assert.ok(names.includes('editor-upload.png'), key + ' should list the editor file.');
      for (const path of [ownerPath, editorPath]) {
        const actual = await readBytes(await accounts[key].session.downloadObject(path), key + ' download ' + path);
        assert.ok(actual.equals(TEST_PNG), key + ' should download the exact PNG bytes.');
      }
    }
    log('PASS: owner/editor/viewer can list and download member files through the private Storage API.');

    const outsiderListResponse = await accounts['non-member'].session.listObjects(prefix);
    if (outsiderListResponse.ok) {
      const outsiderList = await readArray(outsiderListResponse, 'non-member Storage listing');
      assert.equal(outsiderList.length, 0, 'A non-member must not list test files.');
    }
    await expectDenied(await accounts['non-member'].session.downloadObject(ownerPath), 'Non-member private-file download');
    log('PASS: non-member cannot list or download private trip files.');

    // Storage delete endpoints can return success when RLS filters every target row.
    // Verify the object is still downloadable instead of relying only on the HTTP status.
    await accounts.viewer.session.removeObjects([ownerPath]);
    await accounts['non-member'].session.removeObjects([ownerPath]);
    const stillPresent = await readBytes(await accounts.owner.session.downloadObject(ownerPath), 'Owner file after denied delete attempts');
    assert.ok(stillPresent.equals(TEST_PNG), 'The owner file should survive viewer/non-member delete attempts.');
    log('PASS: viewer and non-member cannot delete a member file.');

    await expectOk(await accounts.editor.session.removeObjects([ownerPath]), 'Editor delete');
    await expectDenied(await accounts.owner.session.downloadObject(ownerPath), 'Owner download after editor delete');
    createdPaths.splice(createdPaths.indexOf(ownerPath), 1);
    await expectOk(await accounts.owner.session.removeObjects([editorPath]), 'Owner delete');
    await expectDenied(await accounts.owner.session.downloadObject(editorPath), 'Editor download after owner delete');
    createdPaths.splice(createdPaths.indexOf(editorPath), 1);
    log('PASS: owner/editor can delete shared files through the Storage API.');
  } catch (error) {
    testError = error;
  } finally {
    if (createdPaths.length && accounts.owner) {
      try {
        await expectOk(
          await accounts.owner.session.removeObjects([...new Set(createdPaths)]),
          'Temporary Storage cleanup'
        );
        const remainingResponse = await accounts.owner.session.listObjects(prefix);
        await expectOk(remainingResponse, 'Storage cleanup listing');
        const remaining = await readArray(remainingResponse, 'Storage cleanup verification');
        if (remaining.length) throw new Error('Temporary Storage cleanup left ' + remaining.length + ' object(s).');
        log('PASS: temporary Storage objects removed and cleanup verified.');
      } catch (error) {
        cleanupError = error;
      }
    }
  }

  if (testError && cleanupError) {
    throw new Error(testError.message + ' Cleanup also failed: ' + cleanupError.message);
  }
  if (cleanupError) throw cleanupError;
  if (testError) throw testError;
  log('PASS: all real Storage API role checks passed.');
}

const invokedPath = process.argv[1] ? pathToFileURL(resolve(process.argv[1])).href : null;
if (invokedPath === import.meta.url) {
  runLiveStorageMatrix().catch(error => {
    console.error('Laag live Storage validation failed: ' + error.message);
    process.exitCode = 1;
  });
}
