import test from 'node:test';
import assert from 'node:assert/strict';
import { getPublicOrigin, redirectUrl } from '../src/lib/auth/origin.js';

function makeReq(url, headers = {}) {
  return {
    url,
    headers: new Headers(headers),
  };
}

test('prefers non-local APP_BASE_URL over spoofed X-Forwarded-Host', () => {
  const prev = process.env.APP_BASE_URL;
  process.env.APP_BASE_URL = 'https://devportal.optimiqconsultus.com';
  try {
    const req = makeReq('http://localhost:3001/', {
      'x-forwarded-host': 'evil.example',
      'x-forwarded-proto': 'http',
    });
    assert.equal(getPublicOrigin(req), 'https://devportal.optimiqconsultus.com');
    assert.equal(
      redirectUrl(req, '/home').toString(),
      'https://devportal.optimiqconsultus.com/home'
    );
  } finally {
    if (prev === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prev;
  }
});

test('uses X-Forwarded-Host and X-Forwarded-Proto when APP_BASE_URL is unset or localhost', () => {
  const prevUrl = process.env.APP_BASE_URL;
  const prevEnv = process.env.APP_ENV;
  process.env.APP_BASE_URL = 'http://localhost:3001';
  process.env.APP_ENV = 'development';
  try {
    const req = makeReq('http://localhost:3001/', {
      'x-forwarded-host': 'devportal.optimiqconsultus.com, proxy.internal',
      'x-forwarded-proto': 'https',
    });
    assert.equal(
      redirectUrl(req, '/login').toString(),
      'https://devportal.optimiqconsultus.com/login'
    );
  } finally {
    if (prevUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevUrl;
    if (prevEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = prevEnv;
  }
});

test('blocks protocol-relative open redirects', () => {
  const prev = process.env.APP_BASE_URL;
  process.env.APP_BASE_URL = 'https://portal.optimiqconsultus.com';
  try {
    const req = makeReq('http://localhost:3001/');
    assert.equal(
      redirectUrl(req, '//evil.example/phish').toString(),
      'https://portal.optimiqconsultus.com/home'
    );
  } finally {
    if (prev === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prev;
  }
});

test('falls back to localhost on local dev', () => {
  const prevUrl = process.env.APP_BASE_URL;
  const prevEnv = process.env.APP_ENV;
  process.env.APP_BASE_URL = 'http://localhost:3001';
  process.env.APP_ENV = 'local';
  try {
    const req = makeReq('http://localhost:3001/', { host: 'localhost:3001' });
    assert.equal(redirectUrl(req, '/home').toString(), 'http://localhost:3001/home');
  } finally {
    if (prevUrl === undefined) delete process.env.APP_BASE_URL;
    else process.env.APP_BASE_URL = prevUrl;
    if (prevEnv === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = prevEnv;
  }
});
