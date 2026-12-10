import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { BuildUploadHandlers } from '../dist/src/handlers/buildUploads.js';

const resource = (type, id, attributes = {}, relationships = {}) => ({ type, id, attributes, relationships });

function fakeClient(respond) {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch']) {
    client[method] = async (url, bodyOrParams) => {
      const body = method === 'get' ? undefined : bodyOrParams;
      const params = method === 'get' ? bodyOrParams : undefined;
      calls.push({ method, url, body, params });
      const result = respond?.(method, url, body, params);
      if (result !== undefined) return result;
      if (method === 'post' && url === '/buildUploads') {
        return { data: resource('buildUploads', 'upload', { state: { state: 'AWAITING_UPLOAD' } }) };
      }
      if (method === 'post' && url === '/buildUploadFiles') {
        return { data: resource('buildUploadFiles', 'file', { uploadOperations: [{ method: 'PUT', url: 'https://api.appstoreconnect.apple.com/part', offset: 0, length: body.data.attributes.fileSize }] }) };
      }
      if (method === 'patch') {
        return { data: resource('buildUploadFiles', 'file', { uploaded: true }) };
      }
      throw new Error(`Unexpected call ${method} ${url}`);
    };
  }
  return { calls, handlers: new BuildUploadHandlers(client) };
}

test('uploadBuild reserves, uploads, commits, and returns without polling', async t => {
  t.mock.method(axios, 'request', async () => ({}));
  const directory = await mkdtemp(join(tmpdir(), 'asc-build-upload-'));
  try {
    const filePath = join(directory, 'Example.ipa');
    await writeFile(filePath, Buffer.from('ipa fixture'));
    const { handlers, calls } = fakeClient();
    const result = await handlers.uploadBuild({
      appId: 'app',
      filePath,
      cfBundleShortVersionString: '2.0.0',
      cfBundleVersion: '42'
    });

    assert.equal(result.success, true);
    assert.equal(result.uploadAccepted, true);
    assert.equal(result.uploaded, true);
    assert.equal(result.processingState, 'PENDING_APPLE_PROCESSING');
    assert.equal(calls.some(call => call.method === 'get'), false);
    assert.equal(calls[0].url, '/buildUploads');
    assert.deepEqual(calls[0].body.data.attributes, {
      cfBundleShortVersionString: '2.0.0',
      cfBundleVersion: '42',
      platform: 'IOS'
    });
    assert.equal(calls[1].url, '/buildUploadFiles');
    assert.deepEqual(calls[1].body.data.attributes, {
      assetType: 'ASSET',
      fileName: 'Example.ipa',
      fileSize: 11,
      uti: 'com.apple.ipa'
    });
    const commit = calls.find(call => call.method === 'patch');
    assert.equal(commit.body.data.attributes.uploaded, true);
    assert.equal(commit.body.data.attributes.sourceFileChecksums.file.algorithm, 'MD5');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('uploadBuild validates local file and platform before making API calls', async () => {
  const { handlers, calls } = fakeClient();
  await assert.rejects(
    handlers.uploadBuild({
      appId: 'app',
      filePath: 'relative.ipa',
      cfBundleShortVersionString: '1.0',
      cfBundleVersion: '1'
    }),
    /absolute path/
  );
  await assert.rejects(
    handlers.uploadBuild({
      appId: 'app',
      filePath: '/tmp/Example.ipa',
      cfBundleShortVersionString: '1.0',
      cfBundleVersion: '1',
      platform: 'MAC_OS'
    }),
    /MAC_OS builds must use a \.pkg/
  );
  assert.equal(calls.length, 0);
});
