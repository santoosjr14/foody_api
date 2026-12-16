const express = require('express');
const { readDb, writeDb, nextId, formatProduct, sendSuccess, sendError } = require('../store');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

/**
 * POST /api/toggle-favorite
 */
router.post('/toggle-favorite', requireAuth, (req, res) => {
  const productId = Number(req.body?.product_id);
  if (!productId) {
    return sendError(res, 'product_id is required', 422);
  }

  const db = readDb();
  const product = db.products.find((p) => p.id === productId);
  if (!product) {
    return sendError(res, 'Product not found', 404);
  }

  const existingIdx = db.favorites.findIndex(
    (f) => f.user_id === req.user.id && f.product_id === productId
  );

  let isFavorite;
  if (existingIdx !== -1) {
    db.favorites.splice(existingIdx, 1);
    isFavorite = false;
  } else {
    db.favorites.push({
      id: nextId(db.favorites),
      user_id: req.user.id,
      product_id: productId,
    });
    isFavorite = true;
  }

  writeDb(db);
  return sendSuccess(
    res,
    isFavorite ? 'Added to favorites' : 'Removed from favorites',
    { product_id: productId, is_favorite: isFavorite }
  );
});

/**
 * GET /api/favorites
 */
router.get('/favorites', requireAuth, (req, res) => {
  const db = readDb();
  const userFavIds = new Set(
    db.favorites.filter((f) => f.user_id === req.user.id).map((f) => f.product_id)
  );
  const products = db.products
    .filter((p) => userFavIds.has(p.id))
    .map((p) => formatProduct(p, req.user.id, db.favorites));

  return sendSuccess(res, 'Favorites retrieved', products);
});

module.exports = router;
