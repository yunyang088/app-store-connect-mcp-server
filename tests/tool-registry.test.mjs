import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

// The regex scrape below IS the declaration contract: tools declared via
// `name: "..."` inline or `tool('...')` in src/tools must equal tools/list.
async function expectedToolNames() {
  const names = new Set();
  const index = await readFile(new URL('../src/index.ts', import.meta.url), 'utf8');
  for (const match of index.matchAll(/name:\s*"([a-z0-9_]+)"/g)) names.add(match[1]);
  const toolsDir = new URL('../src/tools/', import.meta.url);
  for (const file of (await readdir(toolsDir)).filter((name) => name.endsWith('.ts'))) {
    const source = await readFile(new URL(file, toolsDir), 'utf8');
    for (const match of source.matchAll(/tool\('([a-z0-9_]+)'/g)) names.add(match[1]);
  }
  return names;
}

test('every declared tool is registered, routable, and has safe schema hints', async () => {
  const client = new Client({ name: 'tool-registry-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/src/index.js', import.meta.url))],
    env: {},
    stderr: 'pipe'
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const listed = new Set(tools.map((tool) => tool.name));
    assert.equal(listed.size, tools.length, 'tool names must be unique');

    const declared = await expectedToolNames();
    assert.deepEqual([...listed].sort(), [...declared].sort());

    for (const tool of tools) {
      assert.equal(tool.inputSchema.type, 'object', `${tool.name} schema must be an object`);
      assert.equal(tool.inputSchema.additionalProperties, false, `${tool.name} must reject unknown fields`);
      assert.ok(tool.annotations, `${tool.name} needs readOnly/destructive hints`);
      try {
        await client.callTool({ name: tool.name, arguments: {} });
      } catch (error) {
        assert.doesNotMatch(
          String(error.message),
          /Unknown tool|Method not found/,
          `${tool.name} is listed but not dispatchable`
        );
      }
    }
  } finally {
    await client.close();
  }
});

test('exactly-one tool schemas reject mutually exclusive combinations up front', async () => {
  const client = new Client({ name: 'one-of-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/src/index.js', import.meta.url))],
    env: {},
    stderr: 'pipe'
  });
  const cases = [
    ['delete_asset_library_media', { imageId: 'img', videoId: 'vid' }],
    ['list_asset_placements', { appStoreVersionLocalizationId: 'v', appCustomProductPageLocalizationId: 'p' }],
    ['list_in_app_purchase_localizations', { inAppPurchaseVersionId: 'v', inAppPurchaseId: 'i' }],
    ['list_product_page_optimizations', { appId: 'app', appStoreVersionId: 'version' }],
    ['create_asset_placement', { placementType: 'APP_SCREENSHOT', imageId: 'img', videoId: 'vid', appStoreVersionLocalizationId: 'loc' }],
    ['create_asset_placement', { placementType: 'APP_SCREENSHOT', imageId: 'img', appStoreVersionLocalizationId: 'loc', appEventLocalizationId: 'event' }]
  ];
  try {
    await client.connect(transport);
    for (const [name, args] of cases) {
      await assert.rejects(
        client.callTool({ name, arguments: args }),
        (error) => error.code === -32602,
        `${name} must reject ${JSON.stringify(args)}`
      );
    }
  } finally {
    await client.close();
  }
});

test('handler-side argument validation returns InvalidParams, not InternalError', async () => {
  const client = new Client({ name: 'tool-errors-test', version: '1.0.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('../dist/src/index.js', import.meta.url))],
    env: {},
    stderr: 'pipe'
  });
  try {
    await client.connect(transport);
    // Tightened schema: one of appId/bundleId is required.
    await assert.rejects(
      client.callTool({ name: 'list_beta_feedback_screenshots', arguments: {} }),
      (error) => error.code === -32602
    );
    // Schema is satisfied, but the handler validates the version string.
    await assert.rejects(
      client.callTool({
        name: 'create_app_store_version',
        arguments: { appId: '123', platform: 'IOS', versionString: 'not-a-version' }
      }),
      (error) => error.code === -32602 && /Version string/.test(error.message)
    );
  } finally {
    await client.close();
  }
});
