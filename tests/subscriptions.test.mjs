import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import axios from 'axios';
import { SubscriptionHandlers } from '../dist/src/handlers/subscriptions.js';
import { subscriptionTools, validateSubscriptionToolArguments } from '../dist/src/tools/subscriptions.js';
import { reviewSubmissionTools, validateReviewSubmissionToolArguments } from '../dist/src/tools/reviewSubmissions.js';
import { reviewWorkflowTools } from '../dist/src/tools/reviewWorkflow.js';
import { versionImageTools, validateVersionImageToolArguments } from '../dist/src/tools/versionImages.js';
import { customProductPageTools } from '../dist/src/tools/customProductPages.js';
import { appEventTools } from '../dist/src/tools/appEvents.js';
import { productPageOptimizationTools } from '../dist/src/tools/productPageOptimization.js';

// Independent request contracts extracted from Apple's 4.5.1 OpenAPI specification.
function jsonSchema(value) {
  if (Array.isArray(value)) return value.map(jsonSchema);
  if (!value || typeof value !== 'object') return value;
  const { nullable, ...rest } = value;
  const normalized = Object.fromEntries(Object.entries(rest).map(([key, child]) => [key, jsonSchema(child)]));
  // OpenAPI 3.0 permits nullable references; JSON Schema expresses them as a union.
  return nullable ? { anyOf: [normalized, { type: 'null' }] } : normalized;
}
const contract = jsonSchema(JSON.parse(await readFile(new URL('./fixtures/subscription-api.json', import.meta.url), 'utf8')));
const validator = new AjvJsonSchemaValidator();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aN6UAAAAASUVORK5CYII=', 'base64');
const resource = (type, id, attributes = {}, relationships = {}) => ({ type, id, attributes, relationships });
const single = (type = 'subscriptions', id = 'resource', attributes = {}, relationships = {}) => ({ data: resource(type, id, attributes, relationships) });

function assertContract(method, url, body, params) {
  const parsed = new URL(url, 'https://api.appstoreconnect.apple.com/v1/');
  const pathname = url.startsWith('https:') ? parsed.pathname : `/v1${url}`;
  const path = Object.keys(contract.paths).find(path => new RegExp(`^${path.replaceAll('{id}', '[^/]+')}$`).test(pathname));
  // Territory lookup is shared by all availability handlers.
  if (pathname === '/v1/territories') return;
  assert.ok(path, `Endpoint is in Apple's specification: ${method} ${pathname}`);
  const operation = contract.paths[path][method];
  assert.ok(operation, `${method} is supported on ${path}`);
  if (operation.body) {
    const validate = validator.getValidator({ ...operation.body, components: contract.components });
    const result = validate(body);
    assert.equal(result.valid, true, `${method} ${path}: ${result.errorMessage}`);
  } else {
    assert.equal(body, undefined, `${method} ${path} has no request body`);
  }
  for (const [name, value] of Object.entries(params ?? {})) {
    const definition = operation.parameters.find(parameter => parameter.name === name);
    assert.ok(definition, `${name} is supported on ${path}`);
    const actual = definition.schema.type === 'array' && typeof value === 'string' ? value.split(',') : value;
    const result = validator.getValidator(definition.schema)(actual);
    assert.equal(result.valid, true, `${path} ${name}: ${result.errorMessage}`);
  }
}

function fakeClient(respond) {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch', 'delete']) {
    client[method] = async (url, bodyOrParams) => {
      const body = method === 'get' ? undefined : bodyOrParams;
      const params = method === 'get' ? bodyOrParams : undefined;
      calls.push({ method, url, body, params });
      assertContract(method, url, body, params);
      const custom = respond?.(method, url, body, params);
      if (custom !== undefined) return custom;
      if (url === '/territories') return { data: ['USA', 'CAN', 'CHN'].map(id => resource('territories', id)) };
      // Equalizations are a list endpoint; the price-point branch below
      // returns a single resource and must not swallow this path.
      if (method === 'get' && /equalizations/i.test(url)) return { data: [] };
      if (method === 'get' && /^\/subscriptionPricePoints\//.test(url)) return single('subscriptionPricePoints', 'point', {}, { territory: { data: { type: 'territories', id: url.includes('can-point') ? 'CAN' : 'USA' } } });
      if (method === 'get' && url === '/subscriptionPromotionalOffers/promo') return single('subscriptionPromotionalOffers', 'promo', { offerMode: 'PAY_AS_YOU_GO' });
      if (method === 'get' && /\/(?:subscriptionGroups|subscriptions|subscriptionGracePeriods)\/[^/]+$/.test(url)) return single();
      if (method === 'get') return { data: [] };
      if (method === 'delete') return undefined;
      if (body.data.type === 'subscriptionAppStoreReviewScreenshots') {
        const attrs = body.data.attributes ?? {};
        return single(body.data.type, 'created', { ...attrs, uploadOperations: [{ method: 'PUT', url: 'https://api.appstoreconnect.apple.com/part', offset: 0, length: attrs.fileSize }] });
      }
      return single(body.data.type, body.data.id ?? 'created', body.data.attributes ?? {});
    };
  }
  return { calls, client, handlers: new SubscriptionHandlers(client) };
}

const offer = { duration: 'ONE_WEEK', numberOfPeriods: 1, offerMode: 'FREE_TRIAL' };
const cases = {
  list_subscription_groups: { appId: 'app', referenceName: 'Pro', limit: 200 },
  get_subscription_group: { subscriptionGroupId: 'group' },
  create_subscription_group: { appId: 'app', referenceName: 'Pro' },
  update_subscription_group: { subscriptionGroupId: 'group', referenceName: 'Premium' },
  delete_subscription_group: { subscriptionGroupId: 'group' },
  list_subscription_group_versions: { subscriptionGroupId: 'group', state: 'PREPARE_FOR_SUBMISSION' },
  create_subscription_group_version: { subscriptionGroupId: 'group' },
  list_subscription_group_localizations: { subscriptionGroupVersionId: 'group-version' },
  create_subscription_group_localization: { subscriptionGroupVersionId: 'group-version', locale: 'en-US', name: 'Pro', customAppName: null },
  update_subscription_group_localization: { localizationId: 'localization', customAppName: null },
  delete_subscription_group_localization: { localizationId: 'localization' },
  list_subscriptions: { subscriptionGroupId: 'group', productId: 'com.example.monthly', name: 'Monthly', state: 'APPROVED', limit: 100 },
  get_subscription: { subscriptionId: 'subscription' },
  create_subscription: { subscriptionGroupId: 'group', name: 'Monthly', productId: 'com.example.monthly', subscriptionPeriod: 'ONE_MONTH', familySharable: false, groupLevel: 1 },
  update_subscription: { subscriptionId: 'subscription', name: 'Annual', subscriptionPeriod: 'ONE_YEAR', familySharable: false, groupLevel: 2, reviewNote: null },
  delete_subscription: { subscriptionId: 'subscription' },
  list_subscription_versions: { subscriptionId: 'subscription', state: 'PREPARE_FOR_SUBMISSION' },
  create_subscription_version: { subscriptionId: 'subscription' },
  list_subscription_localizations: { subscriptionVersionId: 'version' },
  create_subscription_localization: { subscriptionVersionId: 'version', name: 'Monthly', locale: 'en-US', description: 'Monthly access' },
  update_subscription_localization: { localizationId: 'localization', description: null },
  delete_subscription_localization: { localizationId: 'localization' },
  list_subscription_price_points: { subscriptionId: 'subscription', territory: 'USA', customerPrice: '4.99', planType: 'UPFRONT' },
  list_subscription_price_equalizations: { pricePointId: 'point', territory: 'CAN', planType: 'MONTHLY', upfrontPricePointId: 'upfront-point' },
  list_subscription_prices: { subscriptionId: 'subscription', territory: 'USA', planType: 'UPFRONT' },
  set_subscription_price: { subscriptionId: 'subscription', pricePointId: 'point', territoryId: 'USA', preserveCurrentPrice: false, startDate: null, planType: 'UPFRONT' },
  delete_subscription_price: { subscriptionPriceId: 'price' },
  get_subscription_availability: { subscriptionId: 'subscription' },
  set_subscription_availability: { subscriptionId: 'subscription', planType: 'UPFRONT', availableInNewTerritories: false, excludeTerritoryIds: ['CHN'] },
  list_subscription_introductory_offers: { subscriptionId: 'subscription', territory: 'USA' },
  create_subscription_introductory_offer: { subscriptionId: 'subscription', territoryId: 'USA', ...offer, startDate: '2026-11-01', endDate: '2026-12-31', targetSubscriptionPlanType: 'UPFRONT' },
  update_subscription_introductory_offer: { introductoryOfferId: 'offer', endDate: null },
  delete_subscription_introductory_offer: { introductoryOfferId: 'offer' },
  list_subscription_promotional_offers: { subscriptionId: 'subscription' },
  get_subscription_promotional_offer: { promotionalOfferId: 'promo' },
  list_subscription_promotional_offer_prices: { promotionalOfferId: 'promo' },
  create_subscription_promotional_offer: { subscriptionId: 'subscription', ...offer, name: 'Welcome back', offerCode: 'welcome_back', prices: [{ territoryId: 'USA' }, { territoryId: 'CAN' }] },
  update_subscription_promotional_offer: { promotionalOfferId: 'promo', prices: [{ territoryId: 'USA', pricePointId: 'point' }, { territoryId: 'CAN', pricePointId: 'can-point' }] },
  delete_subscription_promotional_offer: { promotionalOfferId: 'promo' },
  get_subscription_review_screenshot: { subscriptionId: 'subscription' },
  upload_subscription_review_screenshot: { subscriptionId: 'subscription', filePath: '/unused/test.png', waitForProcessing: false },
  delete_subscription_review_screenshot: { screenshotId: 'screenshot' },
  get_subscription_grace_period: { appId: 'app' },
  update_subscription_grace_period: { gracePeriodId: 'grace', optIn: false, sandboxOptIn: true, duration: 'SIXTEEN_DAYS', renewalType: 'ALL_RENEWALS' },
  submit_subscription_for_review: { subscriptionId: 'subscription', appId: 'app', subscriptionVersionId: 'version' },
  submit_subscription_group_for_review: { subscriptionGroupId: 'group', appId: 'app', subscriptionGroupVersionId: 'group-version' }
};

test('every subscription tool accepts its example and uses an Apple-defined API contract', async t => {
  t.mock.method(axios, 'request', async () => ({}));
  assert.equal(subscriptionTools.length, Object.keys(cases).length);
  assert.equal(new Set(subscriptionTools.map(tool => tool.name)).size, subscriptionTools.length);
  const directory = await mkdtemp(join(tmpdir(), 'asc-subscription-test-'));
  try {
    const screenshot = join(directory, 'review.png');
    await writeFile(screenshot, png);
    for (const tool of subscriptionTools) {
      await t.test(tool.name, async () => {
        const args = { ...cases[tool.name], ...(tool.name === 'upload_subscription_review_screenshot' ? { filePath: screenshot } : {}) };
        validateSubscriptionToolArguments(tool.name, args);
        const { calls, handlers } = fakeClient();
        await handlers[tool.handler](args);
        assert.ok(calls.length > 0);
      });
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('localizations use the selected metadata version and never the product relationship', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.createSubscriptionLocalization(cases.create_subscription_localization);
  await handlers.createSubscriptionGroupLocalization(cases.create_subscription_group_localization);
  assert.equal(calls[0].url, 'https://api.appstoreconnect.apple.com/v2/subscriptionLocalizations');
  assert.deepEqual(calls[0].body.data.relationships, { version: { data: { type: 'subscriptionVersions', id: 'version' } } });
  assert.deepEqual(calls[1].body.data.relationships, { version: { data: { type: 'subscriptionGroupVersions', id: 'group-version' } } });
});

test('numeric price matching follows all pages and preserves matching price point IDs', async () => {
  const next = 'https://api.appstoreconnect.apple.com/v1/subscriptions/subscription/pricePoints?cursor=2';
  const { handlers } = fakeClient((method, url) => {
    if (url.endsWith('/pricePoints')) return { data: [resource('subscriptionPricePoints', 'other', { customerPrice: '9.99' })], links: { next } };
    if (url === next) return { data: [resource('subscriptionPricePoints', 'match', { customerPrice: '4.990' })] };
  });
  const result = await handlers.listSubscriptionPricePoints(cases.list_subscription_price_points);
  assert.deepEqual(result.data.map(point => point.id), ['match']);
  assert.equal(result.links.next, undefined);
});

test('a pagination link to another origin is rejected before forwarding credentials', async () => {
  const { handlers, calls } = fakeClient(() => ({ data: [], links: { next: 'https://example.invalid/prices' } }));
  await assert.rejects(handlers.listSubscriptionPrices({ subscriptionId: 'subscription' }), /pagination origin/);
  assert.equal(calls.length, 1);
});

test('an existing availability plan is patched, other plan types are preserved, and false is sent', async () => {
  const { handlers, calls } = fakeClient((method, url) => url.endsWith('/planAvailabilities') ? {
    data: [resource('subscriptionPlanAvailabilities', 'upfront', { planType: 'UPFRONT' }), resource('subscriptionPlanAvailabilities', 'monthly', { planType: 'MONTHLY' })]
  } : undefined);
  await handlers.setSubscriptionAvailability(cases.set_subscription_availability);
  const writes = calls.filter(call => call.method !== 'get');
  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'patch');
  assert.equal(writes[0].url, '/subscriptionPlanAvailabilities/upfront');
  assert.deepEqual(writes[0].body.data.attributes, { availableInNewTerritories: false });
  assert.deepEqual(writes[0].body.data.relationships.availableTerritories.data.map(t => t.id), ['USA', 'CAN']);
});

test('availability reads follow every territory page instead of trusting included resources', async () => {
  const next = 'https://api.appstoreconnect.apple.com/v1/subscriptionPlanAvailabilities/plan/availableTerritories?cursor=2';
  const { handlers } = fakeClient((method, url) => {
    if (url.endsWith('/planAvailabilities')) return { data: [resource('subscriptionPlanAvailabilities', 'plan', { planType: 'UPFRONT' })] };
    if (url.endsWith('/availableTerritories')) return { data: [resource('territories', 'USA')], links: { next } };
    if (url === next) return { data: [resource('territories', 'CAN')] };
  });
  const result = await handlers.getSubscriptionAvailability({ subscriptionId: 'subscription' });
  assert.deepEqual(result.data[0].relationships.availableTerritories.data.map(t => t.id), ['USA', 'CAN']);
});

test('bad territories, mismatched prices, and invalid calendar dates cannot perform a write', async () => {
  for (const [method, args, message] of [
    ['setSubscriptionAvailability', { ...cases.set_subscription_availability, excludeTerritoryIds: ['CN'] }, /Unknown territory/],
    ['setSubscriptionPrice', { ...cases.set_subscription_price, territoryId: 'CAN' }, /does not match/],
    ['setSubscriptionPrice', { ...cases.set_subscription_price, startDate: '2026-02-30' }, /valid YYYY-MM-DD/],
    ['createSubscriptionIntroductoryOffer', { ...cases.create_subscription_introductory_offer, startDate: '2026-12-31', endDate: '2026-11-01' }, /before startDate/],
    ['createSubscriptionIntroductoryOffer', { ...cases.create_subscription_introductory_offer, offerMode: 'PAY_UP_FRONT' }, /require pricePointId/],
    ['updateSubscription', { subscriptionId: 'subscription' }, /field to update/]
  ]) {
    const { handlers, calls } = fakeClient();
    await assert.rejects(handlers[method](args), message);
    assert.ok(calls.every(call => call.method === 'get'));
  }
});

test('promotional offer prices use matching inline resource IDs and validate all prices before writing', async () => {
  const { handlers, calls } = fakeClient();
  await handlers.createSubscriptionPromotionalOffer({ ...cases.create_subscription_promotional_offer, offerMode: 'PAY_AS_YOU_GO', prices: cases.update_subscription_promotional_offer.prices });
  const request = calls.find(call => call.method === 'post').body;
  assert.deepEqual(request.data.relationships.prices.data, request.included.map(({ type, id }) => ({ type, id })));
  assert.equal(new Set(request.included.map(price => price.id)).size, 2);
  const bad = fakeClient();
  await assert.rejects(bad.handlers.createSubscriptionPromotionalOffer({ ...cases.create_subscription_promotional_offer, offerMode: 'PAY_AS_YOU_GO', prices: [{ territoryId: 'USA', pricePointId: 'point' }, { territoryId: 'CAN', pricePointId: 'point' }] }), /does not match/);
  assert.ok(bad.calls.every(call => call.method === 'get'));
  await assert.rejects(bad.handlers.createSubscriptionPromotionalOffer({ ...cases.create_subscription_promotional_offer, prices: [{ territoryId: 'USA' }, { territoryId: 'USA' }] }), /unique/);
});

test('MCP input validation rejects unknown fields, invalid enums, empty selections, and wrong types', () => {
  for (const [name, args] of [
    ['create_subscription', { ...cases.create_subscription, subscriptionPeriod: 'MONTHLY' }],
    ['create_subscription', { ...cases.create_subscription, groupLevel: 1.5 }],
    ['update_subscription', { subscriptionId: 'subscription', productId: 'cannot.change' }],
    ['set_subscription_price', { ...cases.set_subscription_price, preserveCurrentPrice: 'false' }],
    ['set_subscription_availability', { ...cases.set_subscription_availability, territoryIds: [] }],
    ['create_subscription_localization', { subscriptionId: 'subscription', name: 'Monthly', locale: 'en-US' }],
    ['update_subscription_introductory_offer', { introductoryOfferId: 'offer' }]
  ]) assert.throws(() => validateSubscriptionToolArguments(name, args));
});

test('screenshot format is checked before deletion; successful upload commits the source MD5', async t => {
  t.mock.method(axios, 'request', async () => ({}));
  const directory = await mkdtemp(join(tmpdir(), 'asc-review-test-'));
  try {
    const filePath = join(directory, 'review.png');
    await writeFile(filePath, 'not a screenshot');
    const invalid = fakeClient();
    await assert.rejects(invalid.handlers.uploadSubscriptionReviewScreenshot({ subscriptionId: 'subscription', filePath, replaceExisting: true }), /PNG or JPEG/);
    assert.equal(invalid.calls.length, 0);
    await writeFile(filePath, png);
    const valid = fakeClient();
    await valid.handlers.uploadSubscriptionReviewScreenshot({ subscriptionId: 'subscription', filePath, waitForProcessing: false });
    const committed = valid.calls.find(call => call.method === 'patch');
    assert.equal(committed.body.data.attributes.sourceFileChecksum, createHash('md5').update(png).digest('hex'));
    assert.equal(committed.body.data.attributes.uploaded, true);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('screenshot replacement failure reports that the old asset was already deleted', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'asc-review-failure-'));
  try {
    const filePath = join(directory, 'review.png');
    await writeFile(filePath, png);
    const { handlers, calls } = fakeClient((method, url) => {
      if (method === 'get' && url.endsWith('/appStoreReviewScreenshot')) return single('subscriptionAppStoreReviewScreenshots', 'old');
      if (method === 'post') throw new Error('Upload failed');
    });
    await assert.rejects(handlers.uploadSubscriptionReviewScreenshot({ subscriptionId: 'subscription', filePath, replaceExisting: true }), /was deleted and replacement failed/);
    assert.equal(calls.find(call => call.method === 'delete').url, '/subscriptionAppStoreReviewScreenshots/old');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('the stdio server registers shipping tools, rejects removed reports, and validates writes before authentication', async () => {
  for (const vendorConfigured of [false, true]) {
    const client = new Client({ name: 'subscription-integration-test', version: '1.0.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../dist/src/index.js', import.meta.url))],
      env: {
        APP_STORE_CONNECT_KEY_ID: 'TEST_KEY',
        APP_STORE_CONNECT_ISSUER_ID: 'TEST_ISSUER',
        APP_STORE_CONNECT_P8_PATH: '/nonexistent/test-only.p8',
        ...(vendorConfigured ? { APP_STORE_CONNECT_VENDOR_NUMBER: 'TEST_VENDOR' } : {})
      },
      stderr: 'pipe'
    });
    try {
      await client.connect(transport);
      const { tools } = await client.listTools();
      assert.equal(tools.length, 76 + subscriptionTools.length + reviewSubmissionTools.length + reviewWorkflowTools.length + versionImageTools.length + customProductPageTools.length + appEventTools.length + productPageOptimizationTools.length + 2);
      assert.equal(tools.some(tool => /analytics|sales_report|finance_report/.test(tool.name)), false);
      assert.ok(tools.some(tool => tool.name === 'list_app_search_keywords'));
      const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
      assert.equal(client.getServerVersion().version, version);
      for (const tool of subscriptionTools) {
        const registered = tools.find(item => item.name === tool.name);
        assert.ok(registered, tool.name);
        assert.equal('handler' in registered, false);
        assert.equal(registered.inputSchema.additionalProperties, false);
      }
      for (const tool of [...reviewSubmissionTools, ...reviewWorkflowTools, ...versionImageTools, ...customProductPageTools, ...appEventTools, ...productPageOptimizationTools]) {
        const registered = tools.find(item => item.name === tool.name);
        assert.ok(registered, tool.name);
        assert.equal('handler' in registered, false);
        assert.equal(registered.inputSchema.additionalProperties, false);
      }
      assert.equal(tools.find(tool => tool.name === 'list_apps').inputSchema.additionalProperties, false);
      await assert.rejects(client.callTool({ name: 'create_subscription', arguments: { ...cases.create_subscription, subscriptionPeriod: 'MONTHLY' } }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'set_subscription_price', arguments: { ...cases.set_subscription_price, preserveCurrentPrice: 'false' } }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'cancel_review_submission', arguments: {} }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'update_review_submission_item', arguments: { reviewSubmissionItemId: 'item', action: 'delete' } }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'release_app_store_version', arguments: { buildId: 'build' } }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'list_apps', arguments: { unknown: true } }), error => error.code === -32602);
      await assert.rejects(client.callTool({ name: 'update_app_info_localization', arguments: { appInfoLocalizationId: 'id', field: 'name' } }), error => error.code === -32602);
      for (const name of ['download_sales_report', 'download_finance_report', 'create_analytics_report_request', 'list_analytics_reports', 'list_analytics_report_requests', 'list_analytics_report_instances', 'list_analytics_report_segments', 'download_analytics_report_segment']) {
        await assert.rejects(client.callTool({ name, arguments: {} }), error => error.code === -32601);
      }
    } finally { await client.close(); }
  }
});
