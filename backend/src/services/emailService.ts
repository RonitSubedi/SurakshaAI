import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';

const testEmailOtps = new Map<string, string>();

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPassword);
}

export function getTestEmailOtp(email: string): string | undefined {
  if (!env.isTest) return undefined;
  return testEmailOtps.get(email.trim().toLowerCase());
}

function rememberTestEmailOtp(email: string, code: string): void {
  if (!env.isTest) return;
  testEmailOtps.set(email.trim().toLowerCase(), code);
}

function transport() {
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpPort === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPassword,
    },
    // Stay below the app's 20 second request timeout.
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  });
}

function logMailFailure(err: unknown): void {
  if (env.isTest) return;
  const { code, responseCode } = (err || {}) as { code?: string; responseCode?: number };
  if (code === 'EAUTH') {
    console.error(
      '[email] The mail server rejected SMTP_USER / SMTP_PASSWORD. For Gmail, create a new App Password and update SMTP_PASSWORD in backend/.env, then restart the backend.'
    );
  } else {
    console.error(`[email] Could not deliver email (${code || 'unknown'} ${responseCode || ''}).`);
  }
}

export async function checkEmailConnection(): Promise<void> {
  if (!isSmtpConfigured()) {
    console.error('[email] SMTP is not configured. Set SMTP_HOST, SMTP_USER and SMTP_PASSWORD in backend/.env.');
    return;
  }
  try {
    await transport().verify();
    console.log('[email] Mail server connected. Verification codes will be sent by email.');
  } catch (err) {
    logMailFailure(err);
  }
}

async function sendMail(to: string, subject: string, text: string, html: string): Promise<void> {
  if (!isSmtpConfigured()) return;
  try {
    await transport().sendMail({
      from: env.emailFrom,
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    logMailFailure(err);
    throw err;
  }
}

export async function sendEmailVerificationOtp(to: string, code: string): Promise<void> {
  rememberTestEmailOtp(to, code);
  if (env.isTest) return;

  if (!isSmtpConfigured()) {
    throw new AppError(
      'Email delivery is not configured. Please try again later.',
      503
    );
  }

  const text = `Your SurakshaAI email verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`;
  const html = `
    <div style="font-family: Georgia, serif; color: #1c1917; max-width: 480px;">
      <p style="font-size: 13px; letter-spacing: 0.08em; color: #1d4ed8; margin-bottom: 4px;">SURAKSHAAI</p>
      <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">Email verification code</h1>
      <p style="font-size: 15px; line-height: 1.5;">Use this code to verify your email address. It expires in 10 minutes and can be used once.</p>
      <p style="font-size: 28px; letter-spacing: 0.3em; font-weight: 700; margin: 20px 0;">${code}</p>
      <p style="font-size: 14px; color: #57534e;">If you did not request this code, you can ignore this email.</p>
    </div>
  `;

  try {
    await sendMail(to, 'Your SurakshaAI email verification code', text, html);
  } catch {
    throw new AppError(
      'Could not send the verification email. Please try again.',
      502
    );
  }
}

export async function sendPasswordResetOtp(to: string, code: string): Promise<void> {
  const text = `Your SurakshaAI password reset code is ${code}. It expires in 5 minutes. If you did not ask for this, you can ignore this email.`;
  const html = `
    <div style="font-family: Georgia, serif; color: #1c1917; max-width: 480px;">
      <p style="font-size: 13px; letter-spacing: 0.08em; color: #1d4ed8; margin-bottom: 4px;">SURAKSHAAI</p>
      <h1 style="font-size: 22px; font-weight: 600; margin: 0 0 12px;">Password reset code</h1>
      <p style="font-size: 15px; line-height: 1.5;">Use this code to reset your password. It expires in 5 minutes and can be used once.</p>
      <p style="font-size: 28px; letter-spacing: 0.3em; font-weight: 700; margin: 20px 0;">${code}</p>
      <p style="font-size: 14px; color: #57534e;">If you did not ask to reset your password, you can ignore this email. Your password will stay the same.</p>
    </div>
  `;
  await sendMail(to, 'Your SurakshaAI password reset code', text, html);
}

export async function sendPasswordChangedNotice(to: string): Promise<void> {
  const text = 'Your SurakshaAI password was changed. If this was not you, contact support and reset your password again.';
  const html = `
    <div style="font-family: Georgia, serif; color: #1c1917; max-width: 480px;">
      <p style="font-size: 13px; letter-spacing: 0.08em; color: #1d4ed8;">SURAKSHAAI</p>
      <h1 style="font-size: 22px; font-weight: 600;">Your password was changed</h1>
      <p style="font-size: 15px; line-height: 1.5;">This confirms that the password for your SurakshaAI account was just updated. You will need to sign in again on your devices.</p>
      <p style="font-size: 14px; color: #57534e;">If you did not make this change, reset your password again and contact your administrator.</p>
    </div>
  `;
  await sendMail(to, 'Your SurakshaAI password was changed', text, html);
}
