
const express = require('express');
const {
  readDb,
  writeDb,
  nextId,
  resolveLineItems,
  sendSuccess,
  sendError,
} = require('../store');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function buildCartResponse(userId, db) {
  const userItems = db.cart_items.filter((c) => c.user_id === userId);

  if (userItems.length === 0) {
    return { id: userId, total_price: '0.00', items: [] };
  }

  const { resolved, grandTotal } = resolveLineItems(userItems, db);

  const items = (resolved || []).map((item, idx) => ({
    item_id: userItems[idx].id,
    ...item,
  }));

  return {
    id: userId,
    total_price: grandTotal || '0.00',
    items,
  };
}

/**
 * POST /api/cart/calculate
 * Calculate cart prices without saving anything.
 */
router.post('/cart/calculate', requireAuth, (req, res) => {
  const db = readDb();

  const { resolved, error, grandTotal } = resolveLineItems(
    req.body?.items,
    db
  );

  if (error) {
    return sendError(res, error, 422);
  }

  return sendSuccess(res, 'Cart price calculated', {
    items: resolved,
    total_price: grandTotal,
  });
});

/**
 * POST /api/cart/add
 */
router.post('/cart/add', requireAuth, (req, res) => {
  const db = readDb();

  const { resolved, error } = resolveLineItems(req.body?.items, db);

  if (error) {
    return sendError(res, error, 422);
  }

  for (const item of resolved) {
    db.cart_items.push({
      id: nextId(db.cart_items),
      user_id: req.user.id,
      product_id: item.product_id,
      quantity: item.quantity,
      spicy: item.spicy,
      toppings: item.topping_ids,
      side_options: item.side_option_ids,
    });
  }

  writeDb(db);

  return sendSuccess(
    res,
    'Items added to cart',
    buildCartResponse(req.user.id, db)
  );
});

/**
 * GET /api/cart
 */
router.get('/cart', requireAuth, (req, res) => {
  const db = readDb();

  return sendSuccess(
    res,
    'Cart retrieved',
    buildCartResponse(req.user.id, db)
  );
});

/**
 * DELETE /api/cart/remove/:id
 */
router.delete('/cart/remove/:id', requireAuth, (req, res) => {
  const itemId = Number(req.params.id);
  const db = readDb();

  const idx = db.cart_items.findIndex(
    (c) => c.id === itemId && c.user_id === req.user.id
  );

  if (idx === -1) {
    return sendError(res, 'Cart item not found', 404);
  }

  db.cart_items.splice(idx, 1);
  writeDb(db);

  return sendSuccess(
    res,
    'Item removed from cart',
    buildCartResponse(req.user.id, db)
  );
});

module.exports = router;
