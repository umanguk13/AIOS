import test from 'node:test';
import assert from 'node:assert/strict';

import { AppError } from './app-error.js';

test('AppError preserves the stable API error contract', () => {
  const error = AppError.validation('Invalid payload', [{ field: 'name' }]);

  assert.equal(error.statusCode, 400);
  assert.equal(error.code, 'VALIDATION_ERROR');
  assert.equal(error.message, 'Invalid payload');
  assert.deepEqual(error.details, [{ field: 'name' }]);
});
