import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { ReviewWorkflowHandlers } from '../dist/src/handlers/reviewWorkflow.js';
import { ListingHandlers } from '../dist/src/handlers/listing.js';
import { LocalizationHandlers } from '../dist/src/handlers/localizations.js';

test('review attachment upload reserves the detail relationship, sends the bytes, and commits the MD5', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-review-attachment-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'notes.txt');
  await writeFile(filePath, 'abc');
  const operations = [
    { method: 'PUT', url: 'https://api.appstoreconnect.apple.com/part-1', offset: 0, length: 1, requestHeaders: [] },
    { method: 'PUT', url: 'https://api.appstoreconnect.apple.com/part-2', offset: 1, length: 2, requestHeaders: [] }
  ];
  const transfer = t.mock.method(axios, 'request', async () => ({}));
  const client = {
    post: async (url, body) => {
      assert.equal(url, '/appStoreReviewAttachments');
      assert.deepEqual(body.data, {
        type: 'appStoreReviewAttachments',
        attributes: { fileName: 'notes.txt', fileSize: 3 },
        relationships: { appStoreReviewDetail: { data: { type: 'appStoreReviewDetails', id: 'detail' } } }
      });
      return { data: { id: 'attachment', attributes: { uploadOperations: operations } } };
    },
    patch: async (url, body) => {
      assert.equal(url, '/appStoreReviewAttachments/attachment');
      assert.deepEqual(transfer.mock.calls.map(call => call.arguments[0].data.toString()), ['a', 'bc']);
      assert.deepEqual(body.data, {
        type: 'appStoreReviewAttachments', id: 'attachment',
        attributes: { uploaded: true, sourceFileChecksum: '900150983cd24fb0d6963f7d28e17f72' }
      });
      return { data: { id: 'attachment', attributes: { assetDeliveryState: { state: 'UPLOAD_COMPLETE' }, uploadOperations: operations } } };
    }
  };
  const result = await new ReviewWorkflowHandlers(client).uploadAppStoreReviewAttachment({ appStoreReviewDetailId: 'detail', filePath });
  assert.deepEqual(result.data.attributes, { assetDeliveryState: { state: 'UPLOAD_COMPLETE' } });
});

test('an attachment reservation without upload instructions cannot be committed', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-review-attachment-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'notes.txt');
  await writeFile(filePath, 'abc');
  const client = {
    post: async () => ({ data: { id: 'attachment', attributes: {} } }),
    patch: async () => assert.fail('Cannot commit an attachment before sending the bytes')
  };
  await assert.rejects(new ReviewWorkflowHandlers(client).uploadAppStoreReviewAttachment({ appStoreReviewDetailId: 'detail', filePath }),
    /Attachment attachment was reserved without upload operations/);
});

test('a rejected attachment commit reports the reservation ID and Apple error detail', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-review-attachment-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const filePath = join(directory, 'notes.txt');
  await writeFile(filePath, 'abc');
  t.mock.method(axios, 'request', async () => ({}));
  const client = {
    post: async () => ({
      data: {
        id: 'reserved-attachment',
        attributes: {
          uploadOperations: [{ method: 'PUT', url: 'https://api.appstoreconnect.apple.com/part', offset: 0, length: 3 }]
        }
      }
    }),
    patch: async () => {
      throw Object.assign(new Error('Request failed with status code 409'), {
        isAxiosError: true,
        response: { data: { errors: [{ detail: 'Attachment checksum did not match.' }] } }
      });
    }
  };
  await assert.rejects(
    new ReviewWorkflowHandlers(client).uploadAppStoreReviewAttachment({ appStoreReviewDetailId: 'detail', filePath }),
    /Commit failed for attachment reserved-attachment\. Check its state before retrying\. Attachment checksum did not match\./
  );
});

test('TestFlight preparation, submission, and App Store release use their respective resources', async () => {
  const calls = [];
  const client = {
    post: async (url, body) => calls.push([url, body.data]),
    patch: async (url, body) => calls.push([url, body.data])
  };
  const handlers = new ReviewWorkflowHandlers(client);
  await handlers.createBetaBuildLocalization({ buildId: 'build', locale: 'en-US', whatsNew: 'Test purchases.' });
  await handlers.addBuildToBetaGroups({ buildId: 'build', groupIds: ['group'] });
  await handlers.submitBuildForBetaReview({ buildId: 'build' });
  await handlers.releaseAppStoreVersion({ appStoreVersionId: 'version' });
  await handlers.updateAppStoreVersionPhasedRelease({ phasedReleaseId: 'phase', state: 'PAUSED' });
  assert.deepEqual(calls, [
    ['/betaBuildLocalizations', {
      type: 'betaBuildLocalizations',
      attributes: { locale: 'en-US', whatsNew: 'Test purchases.' },
      relationships: { build: { data: { type: 'builds', id: 'build' } } }
    }],
    ['/builds/build/relationships/betaGroups', [{ type: 'betaGroups', id: 'group' }]],
    ['/betaAppReviewSubmissions', {
      type: 'betaAppReviewSubmissions',
      relationships: { build: { data: { type: 'builds', id: 'build' } } }
    }],
    ['/appStoreVersionReleaseRequests', {
      type: 'appStoreVersionReleaseRequests',
      relationships: { appStoreVersion: { data: { type: 'appStoreVersions', id: 'version' } } }
    }],
    ['/appStoreVersionPhasedReleases/phase', {
      type: 'appStoreVersionPhasedReleases', id: 'phase', attributes: { phasedReleaseState: 'PAUSED' }
    }]
  ]);
});

test('version creation and updates pass through explicit review types', async () => {
  const calls = [];
  const client = {
    post: async (_url, body) => calls.push(body.data.attributes),
    patch: async (_url, body) => calls.push(body.data.attributes)
  };
  await new LocalizationHandlers(client).createAppStoreVersion({
    appId: 'app', versionString: '2.0', platform: 'IOS', reviewType: 'NOTARIZATION'
  });
  await new ListingHandlers(client).updateAppStoreVersion({ appStoreVersionId: 'version', reviewType: 'APP_STORE' });
  assert.deepEqual(calls, [
    { versionString: '2.0', platform: 'IOS', reviewType: 'NOTARIZATION' },
    { reviewType: 'APP_STORE' }
  ]);
});
