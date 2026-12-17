import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordResetEmailSender } from './passwordResetEmail.js';

test('sends password reset email through Resend over HTTPS', async () => {
  let request;
  const send = createPasswordResetEmailSender({
    resendApiKey: 'test-key',
    resendFrom: 'CampusPath <auth@example.com>',
    fetchImpl: async (url, options) => {
      request = { url, options };
      return { ok: true, status: 200 };
    },
  });

  await send('student@example.com', 'https://campuspath.example/#reset-token=token');

  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, 'Bearer test-key');
  const message = JSON.parse(request.options.body);
  assert.equal(message.from, 'CampusPath <auth@example.com>');
  assert.deepEqual(message.to, ['student@example.com']);
  assert.match(message.text, /https:\/\/campuspath\.example\/#reset-token=token/);
  assert.match(message.html, /https:\/\/campuspath\.example\/#reset-token=token/);
});

test('reports non-successful Resend API responses', async () => {
  const send = createPasswordResetEmailSender({
    resendApiKey: 'test-key',
    resendFrom: 'CampusPath <auth@example.com>',
    fetchImpl: async () => ({ ok: false, status: 401 }),
  });

  await assert.rejects(
    send('student@example.com', 'https://campuspath.example/#reset-token=token'),
    /Resend API request failed with status 401/,
  );
});

test('retains SMTP delivery when Resend is not configured', async () => {
  let message;
  const send = createPasswordResetEmailSender({
    mailer: { sendMail: async (value) => { message = value; } },
    smtpFrom: 'auth@example.com',
  });

  await send('student@example.com', 'https://campuspath.example/#reset-token=token');

  assert.equal(message.from, 'auth@example.com');
  assert.equal(message.to, 'student@example.com');
});

test('falls back to SMTP when Resend delivery fails', async () => {
  let message;
  const send = createPasswordResetEmailSender({
    resendApiKey: 'test-key',
    resendFrom: 'CampusPath <auth@example.com>',
    mailer: { sendMail: async (value) => { message = value; } },
    smtpFrom: 'auth@example.com',
    fetchImpl: async () => ({ ok: false, status: 401 }),
  });

  await send('student@example.com', 'https://campuspath.example/#reset-token=token');

  assert.equal(message.from, 'auth@example.com');
  assert.equal(message.to, 'student@example.com');
});
