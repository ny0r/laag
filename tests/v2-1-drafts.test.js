import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const app = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, 'Missing section: ' + startMarker);
  return source.slice(start, end);
}

test('V2.1 uses IndexedDB for browser-local drafts without a remote draft table', () => {
  assert.match(app, /const LOCAL_DRAFT_DB='laag-local-drafts'/);
  assert.match(app, /indexedDB\.open\(LOCAL_DRAFT_DB,LOCAL_DRAFT_VERSION\)/);
  assert.match(app, /createObjectStore\('drafts',\{keyPath:'id'\}\)/);
  assert.match(app, /localDraftId\(userId,tripId,formId\)/);
  assert.match(app, /record\.userId===userId/);
  assert.match(app, /record\.tripId===tripId/);
  assert.doesNotMatch(app, /from\(['"]local_drafts['"]\)/);
});

test('notes, file selections and photo captions are auto-saved and restored by matching account and trip', () => {
  assert.match(app, /LOCAL_DRAFT_SELECTOR='#commentForm,#fileUploadForm,#memoriesUploadForm'/);
  assert.match(app, /form\.addEventListener\('input',\(\)=>scheduleLocalDraftSave\(form\)\)/);
  assert.match(app, /form\.addEventListener\('change',\(\)=>scheduleLocalDraftSave\(form\)\)/);
  assert.match(app, /form\.elements\.namedItem\(name\)/);
  assert.match(app, /new File\(\[item\.blob\],item\.name/);
  assert.match(app, /setLocalFileInput\(input,files\)/);
  assert.match(app, /form\.dataset\.draftRevision/);
  assert.match(app, /restoreLocalDraftForm\(form\)/);
});

test('drafts expire after 14 days and are cleaned up for expired, unavailable or deleted trips', () => {
  assert.match(app, /LOCAL_DRAFT_TTL=14\*24\*60\*60\*1000/);
  assert.match(app, /pruneExpiredLocalDrafts\(state\.user\.id\)/);
  assert.match(app, /pruneUnavailableTripDrafts\(state\.user\.id,state\.trips\.map/);
  assert.match(app, /deleteLocalDraftsForTrip\(state\.user\.id,tripId\)/);
});

test('successful comments and files clear drafts while failed submissions retain them', () => {
  const comment = section(app, 'async function submitComment(event)', 'async function deleteRow');
  assert.match(comment, /await clearLocalDraftForm\(event\.currentTarget\)/);
  const fileUpload = section(app, 'function renderFiles()', 'function memoryMonthLabel');
  assert.match(fileUpload, /await clearLocalDraftForm\(form\)/);
  assert.match(fileUpload, /catch\(error\)\{showError\(error,'File upload failed\.'\);\}/);
  assert.match(app, /window\.addEventListener\('pagehide'/);
  assert.match(app, /document\.visibilityState==='hidden'/);
});

test('workspace navigation and account/trip transitions flush pending drafts before replacing forms', () => {
  const flush = section(app, 'async function savePendingLocalDrafts()', 'async function deleteLocalDraftsForTrip');
  assert.match(flush, /clearTimeout\(timer\)/);
  assert.match(flush, /localDraftTimers\.delete\(form\)/);
  assert.match(flush, /return saveLocalDraftForm\(form\)/);
  const navigation = section(app, 'async function navigate(view)', " $('notificationToggle')");
  assert.match(navigation, /await savePendingLocalDrafts\(\)/);
  const tripList = section(app, 'function renderTripList()', 'function stopRealtime()');
  assert.match(tripList, /await savePendingLocalDrafts\(\)/);
  const signOut = section(app, "$('signOut').addEventListener", 'function render()');
  assert.match(signOut, /await savePendingLocalDrafts\(\)/);
  assert.match(app, /await savePendingLocalDrafts\(\);closeModal\(\);state\.trip=data/);
  assert.match(app, /await savePendingLocalDrafts\(\);\s+const \{error\}=await db\.rpc\('archive_trip'/);
});

test('multi-photo upload checkpoints only the remaining files after each successful photo', () => {
  const upload = section(app, 'async function uploadMemoryPhotos(form)', 'function openMemoryPhoto(photoId)');
  assert.match(upload, /const remainingFiles=files\.slice\(index\+1\)/);
  assert.match(upload, /setLocalFileInput\(form\.elements\.photos,remainingFiles\)/);
  assert.match(upload, /await saveLocalDraftForm\(form,remainingFiles\)/);
  assert.match(upload, /await clearLocalDraftForm\(form\)/);
});

test('the inline application script parses as valid JavaScript', () => {
  const scripts = [...app.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, 'The application should include its inline runtime script.');
  for (const script of scripts) assert.doesNotThrow(() => new Function(script[1]));
});

test('the release is versioned and its draft regression test is part of CI', () => {
  assert.equal(packageJson.version, '2.1.0');
  assert.match(packageJson.scripts['test:security'], /tests\/v2-1-drafts\.test\.js/);
});
