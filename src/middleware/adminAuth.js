const crypto = require('node:crypto');
const { sendError } = require('../store');

const DEFAULT_ADMIN_PASSWORD = 'admin123456';
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getAdminConfig() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
  const secret =
    process.env.ADMIN_SECRET ||
    crypto.createHash('sha256').update(`${username}:${password}:foody-admin`).digest('hex');
  return {
    username,
    password,
    secret,
    usingDefaultPassword: !process.env.ADMIN_PASSWORD,
  };
}

function safeEqualText(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyAdminCredentials(username, password) {
  const cfg = getAdminConfig();
  return safeEqualText(username, cfg.username) && safeEqualText(password, cfg.password);
}

function signPayload(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('hex');
}

function issueAdminToken(username) {
  const cfg = getAdminConfig();
  const payload = {
    sub: username,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = signPayload(payloadB64, cfg.secret);
  return `${payloadB64}.${sig}`;
}

function verifyAdminToken(token) {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const cfg = getAdminConfig();
  const expectedSig = signPayload(payloadB64, cfg.secret);
  if (!safeEqualText(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function requireAdminAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  const payload = verifyAdminToken(token);
  if (!payload) {
    return sendError(res, 'Admin authentication required', 401);
  }
  req.admin = payload;
  return next();
}

module.exports = {
  getAdminConfig,
  verifyAdminCredentials,
  issueAdminToken,
  requireAdminAuth,
};
