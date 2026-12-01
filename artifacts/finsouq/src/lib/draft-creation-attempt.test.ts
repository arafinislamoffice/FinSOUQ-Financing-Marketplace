import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DraftCreationAttempt } from './draft-creation-attempt.ts';

test('a rejected first payload can be corrected without reloading or losing edits', () => {
  const attempts = new DraftCreationAttempt<{ companyName: string }>();
  const invalid = { companyName: 'A'.repeat(201) };
  const rejected = attempts.get(invalid);
  attempts.reject(400);

  const corrected = { companyName: 'Corrected company' };
  const retry = attempts.get(corrected);
  assert.equal(retry.data, corrected);
  assert.notEqual(retry.key, rejected.key);
  // Repeated callers still share exactly one corrected create attempt.
  assert.equal(attempts.get({ companyName: 'Later edit' }), retry);
});

for (const status of [undefined, 408, 500, 502, 503]) {
  test(`an ambiguous failure (${status ?? 'lost response'}) retains its key and payload`, () => {
    const attempts = new DraftCreationAttempt<{ companyName: string }>();
    const original = { companyName: 'Original company' };
    const first = attempts.get(original);
    attempts.reject(status);
    const retry = attempts.get({ companyName: 'Newer unsaved edit' });
    assert.equal(retry, first);
    assert.equal(retry.key, first.key);
    assert.equal(retry.data, original);
  });
}

test('a correction followed by a lost response retains the corrected attempt', () => {
  const attempts = new DraftCreationAttempt<string>();
  attempts.get('invalid');
  attempts.reject(400);
  const corrected = attempts.get('corrected');
  attempts.reject(undefined);
  assert.equal(attempts.get('typed during retry'), corrected);
});
