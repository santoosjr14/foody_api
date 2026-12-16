const { readDb, sendError } = require('../store');

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function findUserByToken(db, token) {
  const tokenRecord = db.tokens.find((t) => t.token === token);
  if (!tokenRecord) return null;
  return db.users.find((u) => u.id === tokenRecord.user_id) || null;
}

function requireAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    return sendError(res, 'Unauthenticated', 401);
  }
  const db = readDb();
  const user = findUserByToken(db, token);
  if (!user) {
    return sendError(res, 'Invalid or expired token', 401);
  }
  req.user = user;
  req.token = token;
  return next();
}

function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) return next();
  const db = readDb();
  const user = findUserByToken(db, token);
  if (!user) {
    return sendError(res, 'Invalid or expired token', 401);
  }
  req.user = user;
  req.token = token;
  return next();
}

module.exports = {
  requireAuth,
  optionalAuth,
};
