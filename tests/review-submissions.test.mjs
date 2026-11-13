import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ReviewSubmissionHandlers } from '../dist/src/handlers/reviewSubmissions.js';
import { VersionImageHandlers } from '../dist/src/handlers/versionImages.js';
import { InAppPurchaseHandlers } from '../dist/src/handlers/inAppPurchases.js';
import { validateReviewSubmissionToolArguments } from '../dist/src/tools/reviewSubmissions.js';
import { validateVersionImageToolArguments } from '../dist/src/tools/versionImages.js';

const resource = (type, id, attributes = {}, relationships = {}) => ({ type, id, attributes, relationships });
const single = (type, id, attributes = {}, relationships = {}) => ({ data: resource(type, id, attributes, relationships) });

function fakeClient(respond) {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch', 'delete']) {
    client[method] = async (url, bodyOrParams) => {
      const body = method === 'get' ? undefined : bodyOrParams;
      const params = method === 'get' ? bodyOrParams : undefined;
      calls.push({ method, url, body, params });
      const custom = respond?.(method, url, body, params);
      if (custom !== undefined) return custom;
      if (method === 'get' && url.includes('/items')) return { data: [] };
      if (method === 'get') return { data: [] };
      if (method === 'delete') return undefined;
      return single(body.data.type, body.data.id ?? 'created', body.data.attributes ?? {});
    };
  }
  return { calls, client };
}

test('review submission helper creates, adds, and submits a version idempotently', async () => {
  const { calls, client } = fakeClient();
  const handlers = new ReviewSubmissionHandlers(client);
  const result = await handlers.submitVersionForReview({ appId: 'app', versionId: 'version', itemType: 'subscriptionVersion' });
  assert.equal(result.reviewSubmissionId, 'created');
  assert.deepEqual(calls.map(call => `${call.method} ${call.url}`), [
    'get /reviewSubmissions',
    'post /reviewSubmissions',
    'get /reviewSubmissions/created/items',
    'post /reviewSubmissionItems',
    'patch /reviewSubmissions/created'
  ]);
  assert.deepEqual(calls[3].body.data.relationships.subscriptionVersion.data, {
    type: 'subscriptionVersions',
    id: 'version'
  });
  assert.equal(calls[4].body.data.attributes.submitted, true);
});

test('review submission tools reject invalid item types and missing ids', () => {
  assert.throws(() => validateReviewSubmissionToolArguments('add_review_submission_item', {
    reviewSubmissionId: 'submission', itemType: 'subscription', itemId: 'version'
  }));
  assert.throws(() => validateReviewSubmissionToolArguments('submit_review_submission', {}));
});

test('version image upload uses v2 reservation and checksum commit', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-version-image-'));
  try {
    const filePath = join(directory, 'promotion.png');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6UAAAAASUVORK5CYII=', 'base64');
    await writeFile(filePath, png);
    const { calls, client } = fakeClient((method, url) => {
      if (method === 'post' && url === 'https://api.appstoreconnect.apple.com/v2/subscriptionImages') {
        return single('subscriptionImages', 'image', { uploadOperations: [] });
      }
      if (method === 'patch') return single('subscriptionImages', 'image', { state: 'UPLOAD_COMPLETE' });
    });
    const handlers = new VersionImageHandlers(client);
    await handlers.uploadVersionImage({ resource: 'subscription', versionId: 'version', filePath, waitForProcessing: false });
    assert.deepEqual(calls[0].body.data.relationships.version.data, { type: 'subscriptionVersions', id: 'version' });
    assert.equal(calls[1].body.data.attributes.uploaded, true);
    assert.equal(calls[1].body.data.attributes.sourceFileChecksum, createHash('md5').update(png).digest('hex'));
    validateVersionImageToolArguments('upload_subscription_version_image', { resource: 'subscription', versionId: 'version', filePath });
    assert.throws(() => validateVersionImageToolArguments('upload_subscription_version_image', { resource: 'subscription', versionId: 'version', filePath, unexpected: true }));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('version image list, read, and delete use version-scoped v2 resources', async () => {
  const { calls, client } = fakeClient((method, url) => {
    if (method === 'get' && url.endsWith('/images')) return { data: [resource('inAppPurchaseImages', 'image')] };
    if (method === 'get') return single('inAppPurchaseImages', 'image');
  });
  const handlers = new VersionImageHandlers(client);
  await handlers.listVersionImages({ resource: 'inAppPurchase', versionId: 'version' });
  await handlers.getVersionImage({ resource: 'inAppPurchase', imageId: 'image' });
  await handlers.deleteVersionImage({ resource: 'inAppPurchase', imageId: 'image' });
  assert.deepEqual(calls.map(call => `${call.method} ${call.url}`), [
    'get /inAppPurchaseVersions/version/images',
    'get https://api.appstoreconnect.apple.com/v2/inAppPurchaseImages/image',
    'delete https://api.appstoreconnect.apple.com/v2/inAppPurchaseImages/image'
  ]);
});

test('in-app purchase localization writes create a draft version instead of using the removed parent endpoint', async () => {
  const { calls, client } = fakeClient((method, url, body) => {
    if (method === 'get' && url.endsWith('/versions')) return { data: [] };
    if (method === 'post' && url === '/inAppPurchaseVersions') return single('inAppPurchaseVersions', 'version');
    if (method === 'post' && url === 'https://api.appstoreconnect.apple.com/v2/inAppPurchaseLocalizations') {
      return single('inAppPurchaseLocalizations', 'localization', body.data.attributes);
    }
  });
  const handlers = new InAppPurchaseHandlers(client);
  await handlers.createInAppPurchaseLocalization({ inAppPurchaseId: 'iap', locale: 'en-US', name: 'Pro' });
  assert.deepEqual(calls.map(call => `${call.method} ${call.url}`), [
    'get https://api.appstoreconnect.apple.com/v2/inAppPurchases/iap/versions',
    'post /inAppPurchaseVersions',
    'post https://api.appstoreconnect.apple.com/v2/inAppPurchaseLocalizations'
  ]);
  assert.equal(calls.some(call => call.url === '/inAppPurchaseLocalizations'), false);
});
