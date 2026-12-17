import nodemailer from 'nodemailer';
import { env } from '../config/env';

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPassword);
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
  });
}

async function sendMail(to: string, subject: string, text: string, html: string): Promise<void> {
  if (!isSmtpConfigured()) return;
  await transport().sendMail({
    from: env.emailFrom,
    to,
    subject,
    text,
    html,
  });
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
