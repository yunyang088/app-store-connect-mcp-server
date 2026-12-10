import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import axios from 'axios';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { sanitizeApiUrl, AppStoreConnectClient } from '../dist/src/services/appstore-client.js';
import { AuthService } from '../dist/src/services/auth.js';
import { sanitizeLimit } from '../dist/src/utils/validation.js';
import { uploadChunks, isPngOrJpeg } from '../dist/src/utils/upload.js';
import { isAppleHost } from '../dist/src/utils/urls.js';
import { resolveTerritoryIds } from '../dist/src/utils/territories.js';
import { resolveEditableAppInfoId } from '../dist/src/handlers/localizations.js';
import { XcodeHandlers } from '../dist/src/handlers/xcode.js';
import { BetaHandlers } from '../dist/src/handlers/beta.js';

const resource = (type, id, attributes = {}, relationships = {}) => ({ type, id, attributes, relationships });

test('sanitizeApiUrl pins absolute URLs to the App Store Connect origin', () => {
  assert.equal(
    sanitizeApiUrl('https://api.appstoreconnect.apple.com/v2/apps/x?cursor=2'),
    'https://api.appstoreconnect.apple.com/v2/apps/x?cursor=2'
  );
  assert.throws(() => sanitizeApiUrl('https://attacker.example/collect'), /Unexpected API URL origin/);
  assert.throws(() => sanitizeApiUrl('//attacker.example/x'), /Unexpected API URL origin/);
  assert.throws(() => sanitizeApiUrl('http://api.appstoreconnect.apple.com/v1/apps'), /Unexpected API URL origin/);
});

test('sanitizeApiUrl encodes relative path segments and rejects dot segments', () => {
  assert.equal(sanitizeApiUrl('/apps/123'), '/apps/123');
  assert.equal(sanitizeApiUrl('/apps/a b'), '/apps/a%20b');
  assert.equal(sanitizeApiUrl('/apps/%2F'), '/apps/%2F');
  assert.equal(sanitizeApiUrl('/apps?filter[a]=x,y'), '/apps?filter[a]=x,y');
  assert.throws(() => sanitizeApiUrl('/apps/../users'), /path segment/);
  assert.throws(() => sanitizeApiUrl('/apps/%2e%2e/users'), /path segment/);
  assert.throws(() => sanitizeApiUrl(''), /required/);
});

test('sanitizeLimit floors fractions and survives NaN, zero, and negatives', () => {
  assert.equal(sanitizeLimit(undefined), 100);
  assert.equal(sanitizeLimit(50), 50);
  assert.equal(sanitizeLimit(2.9), 2);
  assert.equal(sanitizeLimit(0), 1);
  assert.equal(sanitizeLimit(-5), 1);
  assert.equal(sanitizeLimit(Number.NaN), 100);
  assert.equal(sanitizeLimit(10_000), 200);
  assert.equal(sanitizeLimit(10_000, 8000), 8000);
});

test('AuthService caches the signed token instead of re-reading the key per request', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-auth-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const keyPath = join(directory, 'AuthKey_TEST.p8');
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  await writeFile(keyPath, pem);
  const auth = new AuthService({ keyId: 'TESTKEY', issuerId: 'test-issuer', privateKeyPath: keyPath });
  const first = await auth.generateToken();
  assert.equal(typeof first, 'string');
  await rm(keyPath);
  // A per-request implementation would fail here re-reading the deleted file.
  assert.equal(await auth.generateToken(), first);
});

test('missing credentials fail on first request, not at client construction', async () => {
  const client = new AppStoreConnectClient({});
  await assert.rejects(client.get('/apps'), /Missing required environment variables/);
});

test('uploadChunks rejects reservations that would silently lose bytes', async () => {
  const buf = Buffer.from('hello');
  await assert.rejects(uploadChunks([], buf), /without upload operations/);
  await assert.rejects(
    uploadChunks([{ method: 'PUT', url: 'https://api.appstoreconnect.apple.com/p', offset: 4, length: 2 }], buf),
    /outside the 5-byte file/
  );
  await assert.rejects(
    uploadChunks([{ method: 'PUT', url: 'http://example.invalid/p', offset: 0, length: 5 }], buf),
    /must use https/
  );
  await assert.rejects(
    uploadChunks([{ method: 'DELETE', url: 'https://example.invalid/p', offset: 0, length: 5 }], buf),
    /unexpected method/
  );
  await assert.rejects(
    uploadChunks([{ method: 'PUT', url: 'https://attacker.example/p', offset: 0, length: 5 }], buf),
    /host \(attacker\.example\) is not an Apple host/
  );
});

test('isAppleHost accepts Apple hosts and rejects lookalikes', () => {
  for (const host of ['apple.com', 'APPLE.COM', 'apple.com.', 'api.appstoreconnect.apple.com', 'is1-ssl.mzstatic.com', 'sub.mzstatic.com']) {
    assert.equal(isAppleHost(host), true, host);
  }
  for (const host of ['apple.com.evil.com', 'evilapple.com', 'notapple.com', 'mzstatic.com.evil.com', 'localhost', '127.0.0.1', '']) {
    assert.equal(isAppleHost(host), false, host);
  }
});

test('isPngOrJpeg recognizes PNG and JPEG magic only', () => {
  assert.equal(isPngOrJpeg(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])), true);
  assert.equal(isPngOrJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(isPngOrJpeg(Buffer.from('not an image')), false);
  assert.equal(isPngOrJpeg(Buffer.alloc(0)), false);
});

test('resolveEditableAppInfoId never falls back to a REPLACED app info', async () => {
  const client = {
    get: async () => ({ data: [
      resource('appInfos', 'dead', { state: 'REPLACED' }),
      resource('appInfos', 'live', { state: 'READY_FOR_DISTRIBUTION' })
    ] })
  };
  await assert.rejects(resolveEditableAppInfoId(client, 'app'), /No editable app info/);
});

test('resolveTerritoryIds dedupes the selected territories', async () => {
  const ids = await resolveTerritoryIds({}, ['USA', 'USA', 'CAN'], [], ['USA', 'CAN', 'CHN']);
  assert.deepEqual(ids, ['USA', 'CAN']);
});

test('xcode scheme parsing derives isShared from raw indentation, not the trimmed line', () => {
  const output = [
    'Schemes:',
    '    SharedApp',
    '        PrivateHelper',
    '',
    'Build Configurations:'
  ].join('\n');
  const schemes = new XcodeHandlers().parseXcodebuildOutput(output);
  assert.deepEqual(schemes, [
    { name: 'SharedApp', isShared: true },
    { name: 'PrivateHelper', isShared: false }
  ]);
});

function betaClientWithScreenshot(url) {
  const response = {
    data: resource('betaFeedbackScreenshotSubmissions', 'fb1', {
      comment: 'crash on launch',
      screenshots: [{ url, width: 100, height: 200 }]
    })
  };
  return { response, handlers: new BetaHandlers({ get: async () => response }) };
}

test('beta feedback screenshot returns standard MCP content without a toolResult field', async t => {
  t.mock.method(axios, 'get', async () => ({ data: Buffer.from('png-bytes'), headers: { 'content-type': 'image/png; charset=binary' } }));
  const { handlers } = betaClientWithScreenshot('https://is1-ssl.mzstatic.com/shot.png');
  const result = await handlers.getBetaFeedbackScreenshot({ feedbackId: 'fb1' });
  assert.equal('toolResult' in result, false);
  assert.equal(result.content[0].type, 'text');
  assert.match(result.content[0].text, /crash on launch/);
  assert.match(result.content[0].text, /fb1/);
  assert.deepEqual(result.content[1], {
    type: 'image',
    data: Buffer.from('png-bytes').toString('base64'),
    mimeType: 'image/png'
  });
});

test('beta feedback screenshot refuses non-https and non-Apple URLs, falling back to the plain response', async t => {
  const get = t.mock.method(axios, 'get', async () => assert.fail('must not fetch a non-Apple screenshot URL'));
  for (const url of ['http://127.0.0.1:8500/admin', 'https://attacker.example/shot.png']) {
    const { response, handlers } = betaClientWithScreenshot(url);
    const result = await handlers.getBetaFeedbackScreenshot({ feedbackId: 'fb1' });
    assert.equal(result, response);
  }
  assert.equal(get.mock.calls.length, 0);
});

test('the stdio server lists tools without credentials and only fails API calls', async () => {
  const client = new Client({ name: 'review-fixes-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/src/index.js', import.meta.url))],
    env: {},
    stderr: 'pipe'
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.ok(tools.some(tool => tool.name === 'list_apps'));
    // The handler filters by bundleId, so the schema must declare it;
    // otherwise additionalProperties: false rejects a supported argument.
    assert.ok(tools.find(tool => tool.name === 'list_apps').inputSchema.properties.bundleId);
    await assert.rejects(
      client.callTool({ name: 'list_apps', arguments: {} }),
      /Missing required environment variables/
    );
    await assert.rejects(
      client.callTool({ name: 'list_apps', arguments: { bundleId: 'com.example.app' } }),
      /Missing required environment variables/
    );
    // Argument validation still happens before any credential check.
    await assert.rejects(
      client.callTool({ name: 'list_apps', arguments: { unknown: true } }),
      error => error.code === -32602
    );
  } finally {
    await client.close();
  }
});
