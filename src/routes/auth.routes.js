const express = require('express');
const {
  readDb,
  writeDb,
  nextId,
  hashPassword,
  verifyPassword,
  generateToken,
  sanitizeUser,
  sendSuccess,
  sendError,
} = require('../store');
const { requireAuth } = require('../middleware/auth');
const { upload, buildImageUrl } = require('../middleware/upload');

const router = express.Router();

/**
 * POST /api/register (multipart/form-data)
 */
router.post('/register', upload.single('image'), (req, res) => {
  const { name, email, phone, password, address } = req.body || {};

  if (!name || !email || !password) {
    return sendError(res, 'name, email, and password are required', 422);
  }
  if (String(password).length < 6) {
    return sendError(res, 'password must be at least 6 characters', 422);
  }

  const db = readDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const exists = db.users.some((u) => u.email.toLowerCase() === normalizedEmail);
  if (exists) {
    return sendError(res, 'Email is already registered', 422);
  }

  const user = {
    id: nextId(db.users),
    name: String(name).trim(),
    email: normalizedEmail,
    phone: phone ? String(phone).trim() : null,
    address: address ? String(address).trim() : null,
    image: buildImageUrl(req, req.file),
    password_hash: hashPassword(password),
    created_at: new Date().toISOString(),
  };

  const token = generateToken();
  db.users.push(user);
  db.tokens.push({ token, user_id: user.id, created_at: new Date().toISOString() });
  writeDb(db);

  return sendSuccess(
    res,
    'Registered successfully',
    { ...sanitizeUser(user), token },
    201
  );
});

/**
 * POST /api/login (application/json)
 */
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return sendError(res, 'email and password are required', 422);
  }

  const db = readDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return sendError(res, 'Invalid email or password', 401);
  }

  const token = generateToken();
  db.tokens.push({ token, user_id: user.id, created_at: new Date().toISOString() });
  writeDb(db);

  return sendSuccess(res, 'Login successful', { ...sanitizeUser(user), token });
});

/**
 * POST /api/logout
 */
router.post('/logout', requireAuth, (req, res) => {
  const db = readDb();
  db.tokens = db.tokens.filter((t) => t.token !== req.token);
  writeDb(db);
  return sendSuccess(res, 'Logged out successfully', null);
});

/**
 * GET /api/profile
 */
router.get('/profile', requireAuth, (req, res) => {
  const db = readDb();
  const paymentMethods = (db.payment_methods || [])
    .filter((method) => method.user_id === req.user.id)
    .map(({ user_id, ...method }) => method);

  return sendSuccess(res, 'Profile retrieved', {
    ...sanitizeUser(req.user),
    payment_methods: paymentMethods,
  });
});

/**
 * POST /api/update-profile (multipart/form-data)
 */
router.post('/update-profile', requireAuth, upload.single('image'), (req, res) => {
  const { name, email, phone, address } = req.body || {};
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === req.user.id);
  if (idx === -1) {
    return sendError(res, 'User not found', 404);
  }

  const current = db.users[idx];
  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    const conflict = db.users.some(
      (u) => u.id !== current.id && u.email.toLowerCase() === normalizedEmail
    );
    if (conflict) {
      return sendError(res, 'Email is already taken', 422);
    }
    current.email = normalizedEmail;
  }

  if (name !== undefined) current.name = String(name).trim();
  if (phone !== undefined) current.phone = String(phone).trim();
  if (address !== undefined) current.address = String(address).trim();
  if (req.file) {
    current.image = buildImageUrl(req, req.file);
  }

  db.users[idx] = current;
  writeDb(db);

  return sendSuccess(res, 'Profile updated successfully', sanitizeUser(current));
});

module.exports = router;
