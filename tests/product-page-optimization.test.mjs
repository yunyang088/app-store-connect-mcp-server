import test from 'node:test';
import assert from 'node:assert/strict';
import { ProductPageOptimizationHandlers } from '../dist/src/handlers/productPageOptimization.js';
import { AssetLibraryHandlers } from '../dist/src/handlers/assets.js';
import { productPageOptimizationTools, validateProductPageOptimizationToolArguments } from '../dist/src/tools/productPageOptimization.js';

function fakeClient() {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch', 'delete']) {
    client[method] = async (url, bodyOrParams) => {
      calls.push({ method, url, body: method === 'get' ? undefined : bodyOrParams, params: method === 'get' ? bodyOrParams : undefined });
      if (method === 'get') return { data: [] };
      return { data: { type: bodyOrParams.data.type, id: bodyOrParams.data.id ?? 'created' } };
    };
  }
  return { calls, client };
}

test('PPO experiment lifecycle uses v2 experiment resources and v1 treatments', async () => {
  const { calls, client } = fakeClient();
  const handlers = new ProductPageOptimizationHandlers(client);
  await handlers.createProductPageOptimization({ appId: 'app', name: 'Icon test', platform: 'IOS', trafficProportion: 50 });
  await handlers.updateProductPageOptimization({ experimentId: 'experiment', trafficProportion: 60, started: true });
  await handlers.createProductPageOptimizationTreatment({ experimentId: 'experiment', name: 'Treatment A', appIconName: 'icon-a' });
  await handlers.createProductPageOptimizationLocalization({ treatmentId: 'treatment', locale: 'en-US' });
  await handlers.promoteProductPageOptimizationTreatment({ appStoreVersionId: 'version', treatmentId: 'treatment' });

  assert.deepEqual(calls.map(call => [call.method, call.url]), [
    ['post', 'https://api.appstoreconnect.apple.com/v2/appStoreVersionExperiments'],
    ['patch', 'https://api.appstoreconnect.apple.com/v2/appStoreVersionExperiments/experiment'],
    ['post', '/appStoreVersionExperimentTreatments'],
    ['post', '/appStoreVersionExperimentTreatmentLocalizations'],
    ['post', '/appStoreVersionPromotions']
  ]);
  assert.deepEqual(calls[0].body.data.relationships.app, { data: { type: 'apps', id: 'app' } });
  assert.deepEqual(calls[2].body.data.relationships.appStoreVersionExperiment, { data: { type: 'appStoreVersionExperiments', id: 'experiment' } });
  assert.deepEqual(calls[4].body.data.relationships, {
    appStoreVersion: { data: { type: 'appStoreVersions', id: 'version' } },
    appStoreVersionExperimentTreatment: { data: { type: 'appStoreVersionExperimentTreatments', id: 'treatment' } }
  });
});

test('PPO tools require one experiment listing target and validate writes', () => {
  validateProductPageOptimizationToolArguments('list_product_page_optimizations', { appId: 'app' });
  validateProductPageOptimizationToolArguments('create_product_page_optimization', {
    appId: 'app', name: 'Test', platform: 'IOS', trafficProportion: 50
  });
  assert.throws(() => validateProductPageOptimizationToolArguments('list_product_page_optimizations', {}));
  assert.throws(() => validateProductPageOptimizationToolArguments('create_product_page_optimization', {
    appId: 'app', name: 'Test', platform: 'IOS', trafficProportion: 101
  }));
  assert.equal(productPageOptimizationTools.length, 15);
});

test('PPO treatment localization placements use the treatment localization relationship', async () => {
  const { calls, client } = fakeClient();
  const handlers = new AssetLibraryHandlers(client);
  await handlers.createAssetPlacement({
    placementType: 'APP_SCREENSHOT',
    imageId: 'image',
    appStoreVersionExperimentTreatmentLocalizationId: 'treatment-localization'
  });
  await handlers.listLocalizationPlacements({ appStoreVersionExperimentTreatmentLocalizationId: 'treatment-localization' });
  assert.deepEqual(calls.map(call => [call.method, call.url]), [
    ['post', '/appAssetLibraryPlacements'],
    ['get', '/appStoreVersionExperimentTreatmentLocalizations/treatment-localization/placements']
  ]);
  assert.deepEqual(calls[0].body.data.relationships.appStoreVersionExperimentTreatmentLocalization, {
    data: { type: 'appStoreVersionExperimentTreatmentLocalizations', id: 'treatment-localization' }
  });
});
