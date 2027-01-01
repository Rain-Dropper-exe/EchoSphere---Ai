// Lightweight SMTP mailer built on nodemailer (delivers to Mailpit in local dev).
// Keeps email sending isolated so password resets and email verification can be
// swapped to any production SMTP provider (SES, Postmark, etc.) via env vars.

import nodemailer from 'nodemailer';
import { env } from './env.js';
import { logger } from './logger.js';

const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: false,
});

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendMail(input: SendMailInput): Promise<void> {
  if (env.NODE_ENV === 'test') {
    logger.info({ to: input.to, subject: input.subject }, 'Skipping SMTP send in test mode');
    return;
  }

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
  } catch (err) {
    logger.warn({ err, to: input.to, subject: input.subject }, 'SMTP email send failed');
  }
}
