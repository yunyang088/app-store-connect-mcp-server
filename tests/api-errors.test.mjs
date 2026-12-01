import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApiErrorResponse } from '../dist/src/utils/api-errors.js';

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
