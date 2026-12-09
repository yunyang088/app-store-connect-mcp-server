import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApiErrorResponse } from '../dist/src/utils/api-errors.js';
import { fetchAllPages } from '../dist/src/utils/pagination.js';
import { validateRequired } from '../dist/src/utils/validation.js';

test('API error formatting preserves Apple code and source location', () => {
  assert.equal(
    formatApiErrorResponse({
      errors: [{
        code: 'ENTITY_ERROR.RELATIONSHIP.REQUIRED',
        detail: "You must provide a value for the relationship 'appCustomProductPageLocalizations' with this request",
        source: { pointer: '/data/relationships/appCustomProductPageLocalizations' }
      }]
    }, 'fallback'),
    "ENTITY_ERROR.RELATIONSHIP.REQUIRED: You must provide a value for the relationship 'appCustomProductPageLocalizations' with this request (pointer /data/relationships/appCustomProductPageLocalizations)"
  );
});

test('API error formatting includes all returned errors', () => {
  assert.equal(
    formatApiErrorResponse({
      errors: [
        { code: 'FIRST', detail: 'First error' },
        { code: 'SECOND', detail: 'Second error', source: { parameter: 'filter[state]' } }
      ]
    }, 'fallback'),
    'FIRST: First error; SECOND: Second error (parameter filter[state])'
  );
});

test('pagination rejects a next link outside the App Store Connect API', async () => {
  const urls = [];
  const client = {
    get: async (url) => {
      urls.push(url);
      return { data: [], links: { next: 'https://attacker.example/collect' } };
    }
  };

  await assert.rejects(
    fetchAllPages(client, '/apps'),
    /Unexpected pagination origin/
  );
  assert.deepEqual(urls, ['/apps']);
});

test('pagination fails instead of returning a silently truncated list', async () => {
  const client = {
    get: async (url) => {
      const page = Number(new URL(url, 'https://api.appstoreconnect.apple.com').searchParams.get('page') ?? 1);
      return {
        data: [`page-${page}`],
        links: { next: `https://api.appstoreconnect.apple.com/v1/apps?page=${page + 1}` }
      };
    }
  };

  await assert.rejects(
    fetchAllPages(client, 'https://api.appstoreconnect.apple.com/v1/apps?page=1', undefined, 3),
    /Pagination exceeded 3 pages/
  );
});

test('required-field validation accepts an empty string so fields can be cleared', () => {
  assert.doesNotThrow(() => validateRequired({ value: '' }, ['value'], ['value']));
  assert.throws(() => validateRequired({}, ['value']), /Missing required parameters: value/);
  assert.throws(() => validateRequired({ appId: '' }, ['appId']), /Missing required parameters: appId/);
});
