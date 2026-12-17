export function createPasswordResetEmailSender({
  resendApiKey,
  resendFrom,
  mailer,
  smtpFrom,
  fetchImpl = fetch,
}) {
  const resendConfigured = Boolean(resendApiKey && resendFrom);

  return async (to, resetUrl) => {
    const subject = 'Reset your CampusPath password';
    const text = `A password reset was requested for your CampusPath account. This link expires in 15 minutes and can only be used once:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`;
    const html = `<p>A password reset was requested for your CampusPath account.</p><p><a href="${resetUrl}">Reset your password</a></p><p>This link expires in 15 minutes and can only be used once. If you did not request this, you can ignore this email.</p>`;

    if (resendConfigured) {
      try {
        const response = await fetchImpl('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ from: resendFrom, to: [to], subject, text, html }),
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          throw Error(`Resend API request failed with status ${response.status}`);
        }
        return;
      } catch (error) {
        if (!mailer) throw error;
        await mailer.sendMail({ from: smtpFrom, to, subject, text, html });
        return;
      }
    }

    if (!mailer) throw Error('Password reset email transport is not configured');
    await mailer.sendMail({ from: smtpFrom, to, subject, text, html });
  };
}
