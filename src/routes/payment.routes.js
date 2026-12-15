const express = require('express');
const { readDb, writeDb, nextId, sendSuccess, sendError } = require('../store');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/payment-methods
 * Returns only the authenticated user's saved payment display details.
 */
router.get('/payment-methods', requireAuth, (req, res) => {
  const db = readDb();
  const methods = (db.payment_methods || [])
    .filter((method) => method.user_id === req.user.id)
    .map(({ user_id, ...method }) => method);

  return sendSuccess(res, 'Payment methods retrieved', methods);
});

/**
 * POST /api/payment-methods
 * Saves display metadata only. Never accept or store a full card number or CVV.
 *
 * JSON body:
 * {
 *   "brand": "Visa",
 *   "last_four": "0505",
 *   "cardholder_name": "Santos",
 *   "expiry_month": 12,
 *   "expiry_year": 2028,
 *   "is_default": true
 * }
 */
router.post('/payment-methods', requireAuth, (req, res) => {
  const {
    brand,
    last_four: lastFour,
    cardholder_name: cardholderName,
    expiry_month: expiryMonth,
    expiry_year: expiryYear,
    is_default: isDefault,
  } = req.body || {};

  if (!brand || !lastFour) {
    return sendError(res, 'brand and last_four are required', 422);
  }

  if (!/^\d{4}$/.test(String(lastFour))) {
    return sendError(res, 'last_four must contain exactly 4 digits', 422);
  }

  if (expiryMonth !== undefined &&
      (!Number.isInteger(Number(expiryMonth)) || Number(expiryMonth) < 1 || Number(expiryMonth) > 12)) {
    return sendError(res, 'expiry_month must be between 1 and 12', 422);
  }

  if (expiryYear !== undefined &&
      (!Number.isInteger(Number(expiryYear)) || Number(expiryYear) < new Date().getFullYear())) {
    return sendError(res, 'expiry_year is invalid', 422);
  }

  const db = readDb();
  db.payment_methods = db.payment_methods || [];

  const userMethods = db.payment_methods.filter((method) => method.user_id === req.user.id);
  const makeDefault = Boolean(isDefault) || userMethods.length === 0;

  if (makeDefault) {
    db.payment_methods = db.payment_methods.map((method) =>
      method.user_id === req.user.id
        ? { ...method, is_default: false }
        : method
    );
  }

  const paymentMethod = {
    id: nextId(db.payment_methods),
    user_id: req.user.id,
    brand: String(brand).trim(),
    last_four: String(lastFour),
    cardholder_name: cardholderName ? String(cardholderName).trim() : null,
    expiry_month: expiryMonth === undefined ? null : Number(expiryMonth),
    expiry_year: expiryYear === undefined ? null : Number(expiryYear),
    is_default: makeDefault,
    created_at: new Date().toISOString(),
  };

  db.payment_methods.push(paymentMethod);
  writeDb(db);

  const { user_id, ...safeMethod } = paymentMethod;
  return sendSuccess(res, 'Payment method added successfully', safeMethod, 201);
});

/**
 * PATCH /api/payment-methods/:id/default
 */
router.patch('/payment-methods/:id/default', requireAuth, (req, res) => {
  const paymentMethodId = Number(req.params.id);
  const db = readDb();
  db.payment_methods = db.payment_methods || [];

  const method = db.payment_methods.find(
    (item) => item.id === paymentMethodId && item.user_id === req.user.id
  );

  if (!method) {
    return sendError(res, 'Payment method not found', 404);
  }

  db.payment_methods = db.payment_methods.map((item) => ({
    ...item,
    is_default: item.user_id === req.user.id && item.id === paymentMethodId,
  }));

  writeDb(db);

  const updated = db.payment_methods.find((item) => item.id === paymentMethodId);
  const { user_id, ...safeMethod } = updated;
  return sendSuccess(res, 'Default payment method updated', safeMethod);
});

/**
 * DELETE /api/payment-methods/:id
 */
router.delete('/payment-methods/:id', requireAuth, (req, res) => {
  const paymentMethodId = Number(req.params.id);
  const db = readDb();
  db.payment_methods = db.payment_methods || [];

  const method = db.payment_methods.find(
    (item) => item.id === paymentMethodId && item.user_id === req.user.id
  );

  if (!method) {
    return sendError(res, 'Payment method not found', 404);
  }

  db.payment_methods = db.payment_methods.filter((item) => item.id !== paymentMethodId);

  if (method.is_default) {
    const nextDefault = db.payment_methods.find((item) => item.user_id === req.user.id);
    if (nextDefault) nextDefault.is_default = true;
  }

  writeDb(db);
  return sendSuccess(res, 'Payment method deleted successfully', {
    id: paymentMethodId,
  });
});

module.exports = router;
