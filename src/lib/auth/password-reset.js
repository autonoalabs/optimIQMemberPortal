import 'server-only';
import nodemailer from 'nodemailer';

function getEmailSubjectPrefix() {
  const raw = (process.env.APP_ENV || '').trim().toLowerCase();
  if (raw === 'local') return '[LOCAL] ';
  if (raw === 'dev' || raw === 'development' || raw === 'staging') return '[DEV] ';
  return '';
}

function requiredMailConfig() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, APP_BASE_URL } = process.env;
  const port = Number(process.env.SMTP_PORT || 587);
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM || !APP_BASE_URL || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Password recovery SMTP and APP_BASE_URL settings must be configured');
  }
  const baseUrl = new URL(APP_BASE_URL);
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  const isProd = appEnv === 'production' || appEnv === 'prod' || process.env.NODE_ENV === 'production';
  if (isProd && baseUrl.protocol !== 'https:') {
    throw new Error('APP_BASE_URL must use HTTPS in production');
  }
  if ((appEnv === 'production' || appEnv === 'prod') && /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(baseUrl.hostname)) {
    throw new Error('APP_BASE_URL cannot point to localhost in production');
  }
  return {
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    requireTLS: process.env.SMTP_SECURE !== 'true',
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    from: SMTP_FROM,
    baseUrl: baseUrl.origin,
  };
}

export function assertPasswordResetConfig() {
  requiredMailConfig();
}

export async function sendPasswordResetEmail({ email, token }) {
  const config = requiredMailConfig();
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: config.requireTLS,
    auth: config.auth,
  });
  const link = new URL('/reset-password', config.baseUrl);
  link.searchParams.set('token', token);
  const prefix = getEmailSubjectPrefix();
  await transport.sendMail({
    from: config.from,
    to: email,
    subject: `${prefix}Reset your OptimIQ Consultus password`,
    text: `Use this link within 30 minutes to reset your password: ${link.toString()}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Use the link below within 30 minutes to reset your password.</p><p><a href="${link.toString()}">Reset password</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}
