import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const COOKIE_NAME = 'momora_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 30; // 30 days persistent login

export function hashPin(pin) {
  const clean = String(pin || '').trim();
  if (clean.length < 4 || clean.length > 32) {
    throw new Error('PIN must be 4 to 32 characters.');
  }
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(clean, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPin(pin, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  const derived = scryptSync(String(pin || '').trim(), salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function ensureAuthDefaults(shop) {
  const cfg = shop.getConfig();
  const updates = {};
  if (!cfg.session_secret) {
    updates.session_secret = randomBytes(32).toString('hex');
  }
  if (!cfg.shop_pin_hash) {
    updates.shop_pin_hash = hashPin(process.env.SHOP_PIN || '1234');
  }
  if (Object.keys(updates).length) {
    return shop.setConfig(updates);
  }
  return cfg;
}

export function signSession(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySession(token, secret) {
  if (!token || !secret || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

export function sessionCookieHeader(token, maxAgeSec = SESSION_TTL_SEC) {
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

export function clearSessionCookieHeader() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function getSessionFromRequest(req, secret) {
  const cookies = parseCookies(req.headers.cookie || '');
  return verifySession(cookies[COOKIE_NAME], secret);
}
