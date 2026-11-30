import test from 'node:test';
import assert from 'node:assert/strict';
import { CustomProductPageHandlers } from '../dist/src/handlers/customProductPages.js';
import { customProductPageTools, validateCustomProductPageToolArguments } from '../dist/src/tools/customProductPages.js';

function fakeClient(respond) {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch', 'delete']) {
    client[method] = async (url, bodyOrParams) => {
      const body = method === 'get' ? undefined : bodyOrParams;
      const params = method === 'get' ? bodyOrParams : undefined;
      calls.push({ method, url, body, params });
      const result = respond?.(method, url, body, params);
      if (result !== undefined) return result;
      if (method === 'get') return { data: [] };
      return { data: { type: body.data.type, id: body.data.id ?? 'created', attributes: body.data.attributes ?? {} } };
    };
  }
  return { calls, client, handlers: new CustomProductPageHandlers(client) };
}

test('custom product page lifecycle uses version-scoped localizations and non-deprecated placements', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.createCustomProductPage({ appId: 'app', name: 'Holiday', locale: 'en-US', promotionalText: 'Holiday', deepLink: 'myapp://holiday' });
  await handlers.createCustomProductPageVersion({ customProductPageId: 'page', deepLink: 'myapp://holiday' });
  await handlers.createCustomProductPageLocalization({ customProductPageVersionId: 'version', locale: 'en-US', promotionalText: 'Holiday' });
  await handlers.listCustomProductPageLocalizations({ customProductPageVersionId: 'version' });
  await handlers.listCustomProductPagePlacements({ customProductPageLocalizationId: 'localization' });
  assert.deepEqual(calls.slice(0, 5).map(call => [call.method, call.url]), [
    ['post', '/appCustomProductPages'],
    ['post', '/appCustomProductPageVersions'],
    ['post', '/appCustomProductPageLocalizations'],
    ['get', '/appCustomProductPageVersions/version/appCustomProductPageLocalizations'],
    ['get', '/appCustomProductPageLocalizations/localization/placements']
  ]);
  assert.deepEqual(calls[2].body.data.relationships.appCustomProductPageVersion.data, {
    type: 'appCustomProductPageVersions', id: 'version'
  });
});

test('custom product page creation includes the initial version relationship and inline localization', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.createCustomProductPage({ appId: 'app', name: 'Holiday', locale: 'en-US' });
  const request = calls[0].body;
  assert.deepEqual(request.data.relationships.appCustomProductPageVersions.data, [
    { type: 'appCustomProductPageVersions', id: '${custom-product-page-version}' }
  ]);
  assert.deepEqual(request.included, [
    {
      type: 'appCustomProductPageVersions',
      id: '${custom-product-page-version}',
      relationships: {
        appCustomProductPageLocalizations: {
          data: [{ type: 'appCustomProductPageLocalizations', id: '${custom-product-page-localization}' }]
        }
      }
    },
    {
      type: 'appCustomProductPageLocalizations',
      id: '${custom-product-page-localization}',
      attributes: { locale: 'en-US' }
    }
  ]);
});

test('custom product page keyword relationships use appKeywords linkage', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.setCustomProductPageSearchKeywords({ customProductPageLocalizationId: 'localization', keywordIds: ['keyword-1', 'keyword-2'] });
  await handlers.removeCustomProductPageSearchKeywords({ customProductPageLocalizationId: 'localization', keywordIds: ['keyword-1'] });
  assert.deepEqual(calls.map(call => [call.method, call.url]), [
    ['post', '/appCustomProductPageLocalizations/localization/relationships/searchKeywords'],
    ['delete', '/appCustomProductPageLocalizations/localization/relationships/searchKeywords']
  ]);
  assert.deepEqual(calls[0].body, {
    data: [
      { type: 'appKeywords', id: 'keyword-1' },
      { type: 'appKeywords', id: 'keyword-2' }
    ]
  });
});

test('custom product page tool validation rejects unknown fields', () => {
  validateCustomProductPageToolArguments('create_custom_product_page', { appId: 'app', name: 'Holiday', locale: 'en-US' });
  assert.throws(() => validateCustomProductPageToolArguments('create_custom_product_page', {
    appId: 'app', name: 'Holiday', locale: 'en-US', unexpected: true
  }));
});
