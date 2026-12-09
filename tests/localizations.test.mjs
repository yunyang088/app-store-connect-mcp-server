import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalizationHandlers } from '../dist/src/handlers/localizations.js';
import { AppHandlers } from '../dist/src/handlers/apps.js';

const resource = (type, id, attributes = {}, relationships = {}) => ({ type, id, attributes, relationships });

function fakeClient() {
  const calls = [];
  const client = {
    get: async (url, params) => {
      calls.push({ method: 'get', url, params });
      if (url === '/apps/app/appInfos') {
        return { data: [
          resource('appInfos', 'live', { state: 'READY_FOR_DISTRIBUTION' }),
          resource('appInfos', 'draft', { state: 'READY_FOR_REVIEW' })
        ] };
      }
      if (url === '/appInfos/draft/appInfoLocalizations') {
        return { data: [resource('appInfoLocalizations', 'draft-zh', { locale: 'zh-Hans' })] };
      }
      throw new Error(`Unexpected GET ${url}`);
    },
    patch: async (url, body) => {
      calls.push({ method: 'patch', url, body });
      return { data: resource('appInfoLocalizations', body.data.id, body.data.attributes) };
    }
  };
  return { calls, handlers: new LocalizationHandlers(client) };
}

test('updateAppInfoLocalization resolves the editable localization from appId and locale', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.updateAppInfoLocalization({
    appId: 'app',
    locale: 'zh-Hans',
    field: 'subtitle',
    value: 'New subtitle'
  });

  const patch = calls.find(call => call.method === 'patch');
  assert.equal(patch.url, '/appInfoLocalizations/draft-zh');
  assert.deepEqual(patch.body.data.attributes, { subtitle: 'New subtitle' });
});

test('updateAppInfoLocalization keeps direct localization ID compatibility', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.updateAppInfoLocalization({
    appInfoLocalizationId: 'direct-id',
    field: 'name',
    value: 'New name'
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, '/appInfoLocalizations/direct-id');
});

test('updateAppInfoLocalization can clear a field with an empty value', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.updateAppInfoLocalization({
    appInfoLocalizationId: 'direct-id',
    field: 'subtitle',
    value: ''
  });

  assert.deepEqual(calls[0].body.data.attributes, { subtitle: '' });
});

test('listAppSearchKeywords uses the app searchKeywords collection', async () => {
  const calls = [];
  const handlers = new AppHandlers({
    get: async (url, params) => {
      calls.push({ url, params });
      return { data: [{ type: 'appKeywords', id: 'keyword', attributes: { keyword: 'summer', locale: 'en-US' } }] };
    }
  });
  const result = await handlers.listAppSearchKeywords({ appId: 'app', locale: 'en-US', limit: 50 });
  assert.equal(result.data[0].id, 'keyword');
  assert.deepEqual(calls, [{
    url: '/apps/app/searchKeywords',
    params: { limit: 50, 'filter[locale]': 'en-US', 'filter[platform]': 'IOS' }
  }]);
});
