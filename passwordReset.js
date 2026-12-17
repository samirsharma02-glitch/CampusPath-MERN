import { createHash, randomBytes } from 'node:crypto';

export function createPasswordResetToken(now = Date.now()) {
  const token = randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: hashPasswordResetToken(token),
    expiresAt: new Date(now + 15 * 60 * 1000),
  };
}

export function hashPasswordResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function isPasswordResetToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}
