import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordResetToken, hashPasswordResetToken, isPasswordResetToken } from './passwordReset.js';

test('creates a random reset token, stores only its hash, and expires it after 15 minutes', () => {
  const now = 1_800_000_000_000;
  const first = createPasswordResetToken(now);
  const second = createPasswordResetToken(now);

  assert.equal(isPasswordResetToken(first.token), true);
  assert.equal(first.token.length, 64);
  assert.notEqual(first.token, first.tokenHash);
  assert.equal(first.tokenHash, hashPasswordResetToken(first.token));
  assert.equal(first.expiresAt.getTime(), now + 15 * 60 * 1000);
  assert.notEqual(first.token, second.token);
});

test('rejects malformed or non-string reset tokens', () => {
  assert.equal(isPasswordResetToken('a'.repeat(63)), false);
  assert.equal(isPasswordResetToken('g'.repeat(64)), false);
  assert.equal(isPasswordResetToken(null), false);
});
