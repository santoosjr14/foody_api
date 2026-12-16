const express = require('express');
const { readDb, formatProduct, sendSuccess, sendError } = require('../store');
const { requireAuth, optionalAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/categories
 */
router.get('/categories', (_req, res) => {
  const db = readDb();
  return sendSuccess(res, 'Categories retrieved', db.categories);
});

/**
 * GET /api/products?name=...&category_id=...
 */
router.get('/products', optionalAuth, (req, res) => {
  const db = readDb();
  const { name, category_id } = req.query;
  const userId = req.user ? req.user.id : null;

  let products = db.products;

  if (category_id !== undefined && category_id !== '') {
    const catId = Number(category_id);
    products = products.filter((p) => p.category_id === catId);
  }

  if (name !== undefined && String(name).trim() !== '') {
    const q = String(name).trim().toLowerCase();
    products = products.filter((p) => p.name.toLowerCase().includes(q));
  }

  const data = products.map((p) => formatProduct(p, userId, db.favorites));
  return sendSuccess(res, 'Products retrieved', data);
});

/**
 * GET /api/products/:id
 */
router.get('/products/:id', optionalAuth, (req, res) => {
  const db = readDb();
  const id = Number(req.params.id);
  const product = db.products.find((p) => p.id === id);
  if (!product) {
    return sendError(res, 'Product not found', 404);
  }
  const userId = req.user ? req.user.id : null;
  return sendSuccess(res, 'Product retrieved', formatProduct(product, userId, db.favorites));
});

/**
 * GET /api/toppings
 */
router.get('/toppings', requireAuth, (_req, res) => {
  const db = readDb();
  return sendSuccess(res, 'Toppings retrieved', db.toppings);
});

/**
 * GET /api/side-options
 */
router.get('/side-options', requireAuth, (_req, res) => {
  const db = readDb();
  return sendSuccess(res, 'Side options retrieved', db.side_options);
});

module.exports = router;
