import test from 'node:test';
import assert from 'node:assert/strict';
import { AppEventHandlers } from '../dist/src/handlers/appEvents.js';
import { validateAppEventToolArguments } from '../dist/src/tools/appEvents.js';

function fakeClient() {
  const calls = [];
  const client = {};
  for (const method of ['get', 'post', 'patch', 'delete']) {
    client[method] = async (url, bodyOrParams) => {
      calls.push({ method, url, body: method === 'get' ? undefined : bodyOrParams, params: method === 'get' ? bodyOrParams : undefined });
      if (method === 'get') return { data: [] };
      return { data: { type: bodyOrParams.data.type, id: bodyOrParams.data.id ?? 'created', attributes: bodyOrParams.data.attributes ?? {} } };
    };
  }
  return { calls, handlers: new AppEventHandlers(client) };
}

test('In-App Event lifecycle uses Apple resource paths and placement-compatible localizations', async () => {
  const { calls, handlers } = fakeClient();
  await handlers.createAppEvent({ appId: 'app', referenceName: 'Holiday', badge: 'SPECIAL_EVENT', deepLink: 'myapp://holiday', territorySchedules: [] });
  await handlers.updateAppEvent({ appEventId: 'event', priority: 'HIGH' });
  await handlers.createAppEventLocalization({ appEventId: 'event', locale: 'en-US', name: 'Holiday', shortDescription: 'Short', longDescription: 'Long' });
  await handlers.updateAppEventLocalization({ appEventLocalizationId: 'localization', shortDescription: null });
  await handlers.listAppEventPlacements({ appEventLocalizationId: 'localization' });
  assert.deepEqual(calls.map(call => [call.method, call.url]), [
    ['post', '/appEvents'],
    ['patch', '/appEvents/event'],
    ['post', '/appEventLocalizations'],
    ['patch', '/appEventLocalizations/localization'],
    ['get', '/appEventLocalizations/localization/placements']
  ]);
  assert.deepEqual(calls[2].body.data.relationships.appEvent.data, { type: 'appEvents', id: 'event' });
});

test('In-App Event schemas reject unknown fields and invalid state values', () => {
  validateAppEventToolArguments('create_app_event', { appId: 'app', referenceName: 'Holiday', badge: 'SPECIAL_EVENT' });
  assert.throws(() => validateAppEventToolArguments('create_app_event', { appId: 'app', referenceName: 'Holiday', badge: 'INVALID' }));
  assert.throws(() => validateAppEventToolArguments('list_app_events', { appId: 'app', unexpected: true }));
});
