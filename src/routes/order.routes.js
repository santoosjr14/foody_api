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

function formatOrderSummary(order) {
  return {
    id: order.id,
    status: order.status,
    total_price: order.total_price,
    created_at: order.created_at,
    items_count: order.items.reduce((sum, i) => sum + Number(i.quantity || 0), 0),
  };
}

function formatOrderDetail(order, db) {
  const { resolved } = resolveLineItems(order.items, db);
  return {
    id: order.id,
    status: order.status,
    total_price: order.total_price,
    created_at: order.created_at,
    items: resolved || [],
  };
}

/**
 * POST /api/orders
 */
router.post('/orders', requireAuth, (req, res) => {
  const db = readDb();
  const { resolved, grandTotal, error } = resolveLineItems(req.body?.items, db);
  if (error) {
    return sendError(res, error, 422);
  }

  const order = {
    id: nextId(db.orders),
    user_id: req.user.id,
    status: 'confirmed',
    total_price: grandTotal,
    created_at: new Date().toISOString(),
    items: resolved.map((item) => ({
      product_id: item.product_id,
      quantity: item.quantity,
      spicy: item.spicy,
      toppings: item.topping_ids,
      side_options: item.side_option_ids,
    })),
  };

  db.orders.push(order);
  writeDb(db);

  return sendSuccess(
    res,
    'Order saved successfully',
    formatOrderDetail(order, db),
    201
  );
});

/**
 * GET /api/orders
 */
router.get('/orders', requireAuth, (req, res) => {
  const db = readDb();
  const orders = db.orders
    .filter((o) => o.user_id === req.user.id)
    .map(formatOrderSummary);
  return sendSuccess(res, 'Orders retrieved', orders);
});

/**
 * GET /api/orders/:id
 */
router.get('/orders/:id', requireAuth, (req, res) => {
  const orderId = Number(req.params.id);
  const db = readDb();
  const order = db.orders.find(
    (o) => o.id === orderId && o.user_id === req.user.id
  );

  if (!order) {
    return sendError(res, 'Order not found', 404);
  }

  return sendSuccess(res, 'Order details retrieved', formatOrderDetail(order, db));
});

module.exports = router;
