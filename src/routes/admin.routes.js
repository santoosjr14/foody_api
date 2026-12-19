const express = require('express');
const {
  DATA_DIR,
  readDb,
  writeDb,
  resetDb,
  nextId,
  hashPassword,
  sanitizeUser,
  resolveLineItems,
  sendSuccess,
  sendError,
} = require('../store');
const {
  getAdminConfig,
  verifyAdminCredentials,
  issueAdminToken,
  requireAdminAuth,
} = require('../middleware/adminAuth');
const { upload, UPLOADS_DIR, buildImageUrl } = require('../middleware/upload');

const router = express.Router();

const ORDER_STATUSES = ['pending', 'confirmed', 'preparing', 'on_the_way', 'delivered', 'cancelled'];
const DB_COLLECTIONS = [
  'users',
  'tokens',
  'categories',
  'products',
  'toppings',
  'side_options',
  'favorites',
  'cart_items',
  'orders',
];

function formatPriceString(val, fallback = '0.00') {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num.toFixed(2) : fallback;
}

/**
 * Register uniform POST/PUT/DELETE handlers for a catalog collection.
 */
function registerCatalogCrud(routePath, collectionKey, buildFields, beforeDelete) {
  router.post(routePath, (req, res) => {
    const db = readDb();
    const result = buildFields(req.body || {}, null, db);
    if (result.error) {
      return sendError(res, result.error, 422);
    }

    const record = { id: nextId(db[collectionKey]), ...result.data };
    db[collectionKey].push(record);
    writeDb(db);
    return sendSuccess(res, 'Created successfully', record, 201);
  });

  router.put(`${routePath}/:id`, (req, res) => {
    const id = Number(req.params.id);
    const db = readDb();
    const idx = db[collectionKey].findIndex((item) => item.id === id);
    if (idx === -1) {
      return sendError(res, 'Record not found', 404);
    }

    const result = buildFields(req.body || {}, db[collectionKey][idx], db);
    if (result.error) {
      return sendError(res, result.error, 422);
    }

    db[collectionKey][idx] = { ...db[collectionKey][idx], ...result.data, id };
    writeDb(db);
    return sendSuccess(res, 'Updated successfully', db[collectionKey][idx]);
  });

  router.delete(`${routePath}/:id`, (req, res) => {
    const id = Number(req.params.id);
    const db = readDb();
    const idx = db[collectionKey].findIndex((item) => item.id === id);
    if (idx === -1) {
      return sendError(res, 'Record not found', 404);
    }

    const [removed] = db[collectionKey].splice(idx, 1);
    if (beforeDelete) beforeDelete(id, db);
    writeDb(db);
    return sendSuccess(res, 'Deleted successfully', removed);
  });
}

/**
 * POST /api/admin/login
 */
router.post('/login', (req, res) => {
  const { username = 'admin', password = '' } = req.body || {};
  if (!verifyAdminCredentials(username, password)) {
    return sendError(res, 'Invalid admin credentials', 401);
  }
  const cfg = getAdminConfig();
  const token = issueAdminToken(cfg.username);
  return sendSuccess(res, 'Admin login successful', {
    token,
    username: cfg.username,
    using_default_password: cfg.usingDefaultPassword,
  });
});

// Protect all remaining admin routes
router.use(requireAdminAuth);

/**
 * GET /api/admin/stats
 */
router.get('/stats', (_req, res) => {
  const db = readDb();
  const cfg = getAdminConfig();
  const totalRevenue = db.orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (parseFloat(o.total_price) || 0), 0);

  return sendSuccess(res, 'Stats retrieved', {
    users_count: db.users.length,
    categories_count: db.categories.length,
    products_count: db.products.length,
    toppings_count: db.toppings.length,
    side_options_count: db.side_options.length,
    orders_count: db.orders.length,
    active_tokens_count: db.tokens.length,
    total_revenue: totalRevenue.toFixed(2),
    using_default_password: cfg.usingDefaultPassword,
    storage: {
      data_dir: DATA_DIR,
      uploads_dir: UPLOADS_DIR,
      railway_volume: process.env.RAILWAY_VOLUME_MOUNT_PATH || null,
    },
  });
});

/**
 * GET /api/admin/data
 */
router.get('/data', (_req, res) => {
  const db = readDb();
  const cfg = getAdminConfig();
  const userMap = new Map(db.users.map((u) => [u.id, sanitizeUser(u)]));

  const orders = db.orders
    .slice()
    .sort((a, b) => Number(b.id) - Number(a.id))
    .map((order) => {
      const { resolved } = resolveLineItems(order.items, db);
      const user = userMap.get(order.user_id) || null;
      return {
        ...order,
        user: user ? { id: user.id, name: user.name, email: user.email, phone: user.phone } : null,
        items: resolved || [],
      };
    });

  const tokenCounts = new Map();
  for (const t of db.tokens) {
    tokenCounts.set(t.user_id, (tokenCounts.get(t.user_id) || 0) + 1);
  }

  const users = db.users.map((u) => ({
    ...sanitizeUser(u),
    active_tokens: tokenCounts.get(u.id) || 0,
  }));

  return sendSuccess(res, 'Admin snapshot retrieved', {
    using_default_password: cfg.usingDefaultPassword,
    order_statuses: ORDER_STATUSES,
    categories: db.categories,
    products: db.products,
    toppings: db.toppings,
    side_options: db.side_options,
    orders,
    users,
  });
});

/**
 * POST /api/admin/upload
 */
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return sendError(res, 'image file is required', 422);
  }
  return sendSuccess(res, 'Image uploaded', { url: buildImageUrl(req, req.file) }, 201);
});

// Catalog CRUD routes
registerCatalogCrud('/categories', 'categories', (body, existing) => {
  const name = body.name !== undefined ? String(body.name).trim() : existing?.name;
  if (!name) return { error: 'Category name is required' };
  const image = body.image !== undefined ? String(body.image).trim() || null : existing?.image ?? null;
  return { data: { name, image } };
});

registerCatalogCrud('/products', 'products', (body, existing, db) => {
  const name = body.name !== undefined ? String(body.name).trim() : existing?.name;
  if (!name) return { error: 'Product name is required' };

  const categoryId = body.category_id !== undefined ? Number(body.category_id) : existing?.category_id;
  if (!db.categories.some((c) => c.id === categoryId)) {
    return { error: 'Valid category_id is required' };
  }

  const description =
    body.description !== undefined ? String(body.description).trim() : existing?.description || '';
  const price =
    body.price !== undefined ? formatPriceString(body.price) : existing?.price || '0.00';
  const rating =
    body.rating !== undefined
      ? String(Number(body.rating).toFixed(1))
      : existing?.rating || '4.5';
  const image = body.image !== undefined ? String(body.image).trim() || null : existing?.image ?? null;

  return {
    data: { name, description, price, rating, image, category_id: categoryId },
  };
}, (productId, db) => {
  db.favorites = db.favorites.filter((f) => f.product_id !== productId);
  db.cart_items = db.cart_items.filter((c) => c.product_id !== productId);
});

const buildOptionFields = (body, existing) => {
  const name = body.name !== undefined ? String(body.name).trim() : existing?.name;
  if (!name) return { error: 'Name is required' };
  const price = body.price !== undefined ? formatPriceString(body.price) : existing?.price || '0.00';
  const image = body.image !== undefined ? String(body.image).trim() || null : existing?.image ?? null;
  return { data: { name, price, image } };
};

registerCatalogCrud('/toppings', 'toppings', buildOptionFields);
registerCatalogCrud('/side-options', 'side_options', buildOptionFields);

/**
 * PUT /api/admin/orders/:id
 */
router.put('/orders/:id', (req, res) => {
  const orderId = Number(req.params.id);
  const { status } = req.body || {};
  if (!ORDER_STATUSES.includes(status)) {
    return sendError(res, `Invalid status. Allowed: ${ORDER_STATUSES.join(', ')}`, 422);
  }

  const db = readDb();
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return sendError(res, 'Order not found', 404);

  order.status = status;
  writeDb(db);
  return sendSuccess(res, 'Order status updated', order);
});

/**
 * DELETE /api/admin/orders/:id
 */
router.delete('/orders/:id', (req, res) => {
  const orderId = Number(req.params.id);
  const db = readDb();
  const idx = db.orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return sendError(res, 'Order not found', 404);

  const [removed] = db.orders.splice(idx, 1);
  writeDb(db);
  return sendSuccess(res, 'Order deleted', removed);
});

/**
 * POST /api/admin/users
 */
router.post('/users', (req, res) => {
  const { name, email, phone, address, visa, image, password } = req.body || {};
  if (!name || !email || !password) {
    return sendError(res, 'name, email, and password are required', 422);
  }
  if (String(password).length < 6) {
    return sendError(res, 'password must be at least 6 characters', 422);
  }

  const db = readDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    return sendError(res, 'Email is already registered', 422);
  }

  const user = {
    id: nextId(db.users),
    name: String(name).trim(),
    email: normalizedEmail,
    phone: phone ? String(phone).trim() : null,
    address: address ? String(address).trim() : null,
    visa: visa ? String(visa).trim() : null,
    image: image ? String(image).trim() : null,
    password_hash: hashPassword(password),
    created_at: new Date().toISOString(),
  };

  db.users.push(user);
  writeDb(db);
  return sendSuccess(res, 'User created', sanitizeUser(user), 201);
});

/**
 * PUT /api/admin/users/:id
 */
router.put('/users/:id', (req, res) => {
  const userId = Number(req.params.id);
  const { name, email, phone, address, visa, image, password } = req.body || {};
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return sendError(res, 'User not found', 404);

  const user = db.users[idx];
  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (db.users.some((u) => u.id !== userId && u.email.toLowerCase() === normalizedEmail)) {
      return sendError(res, 'Email is already taken', 422);
    }
    user.email = normalizedEmail;
  }

  if (name !== undefined) user.name = String(name).trim();
  if (phone !== undefined) user.phone = String(phone).trim() || null;
  if (address !== undefined) user.address = String(address).trim() || null;
  if (visa !== undefined) user.visa = String(visa).trim() || null;
  if (image !== undefined) user.image = String(image).trim() || null;
  if (password !== undefined && String(password).length > 0) {
    if (String(password).length < 6) {
      return sendError(res, 'password must be at least 6 characters', 422);
    }
    user.password_hash = hashPassword(password);
  }

  db.users[idx] = user;
  writeDb(db);
  return sendSuccess(res, 'User updated', sanitizeUser(user));
});

/**
 * DELETE /api/admin/users/:id/tokens
 */
router.delete('/users/:id/tokens', (req, res) => {
  const userId = Number(req.params.id);
  const db = readDb();
  const before = db.tokens.length;
  db.tokens = db.tokens.filter((t) => t.user_id !== userId);
  writeDb(db);
  return sendSuccess(res, 'User tokens revoked', { revoked: before - db.tokens.length });
});

/**
 * DELETE /api/admin/users/:id
 */
router.delete('/users/:id', (req, res) => {
  const userId = Number(req.params.id);
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return sendError(res, 'User not found', 404);

  const [removed] = db.users.splice(idx, 1);
  db.tokens = db.tokens.filter((t) => t.user_id !== userId);
  db.favorites = db.favorites.filter((f) => f.user_id !== userId);
  db.cart_items = db.cart_items.filter((c) => c.user_id !== userId);
  writeDb(db);
  return sendSuccess(res, 'User deleted', sanitizeUser(removed));
});

/**
 * GET /api/admin/export
 */
router.get('/export', (_req, res) => {
  const db = readDb();
  res.setHeader('Content-Disposition', 'attachment; filename="foody_db_backup.json"');
  return res.json(db);
});

/**
 * POST /api/admin/import
 */
router.post('/import', (req, res) => {
  const incoming = req.body;
  if (!incoming || typeof incoming !== 'object') {
    return sendError(res, 'Invalid JSON backup payload', 422);
  }
  for (const key of DB_COLLECTIONS) {
    if (!Array.isArray(incoming[key])) {
      return sendError(res, `Backup missing array "${key}"`, 422);
    }
  }
  writeDb(incoming);
  return sendSuccess(res, 'Database backup imported successfully');
});

/**
 * POST /api/admin/reset
 */
router.post('/reset', (_req, res) => {
  resetDb();
  return sendSuccess(res, 'Database reset to default seed data');
});

module.exports = router;
