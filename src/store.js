const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.RAILWAY_VOLUME_MOUNT_PATH
    ? path.resolve(process.env.RAILWAY_VOLUME_MOUNT_PATH)
    : path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');

/**
 * Hash a plaintext password using scrypt with a random 16-byte salt.
 */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

/**
 * Verify a plaintext password against a stored salt:hash value.
 */
function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

/**
 * Generate an opaque bearer token.
 */
function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Build default seeded database matching the Sonic Postman collection.
 */
function createSeedData() {
  const now = new Date().toISOString();
  return {
    users: [
      {
        id: 1,
        name: 'Santos',
        email: 'santos@example.com',
        phone: '01000000000',
        address: '123 Main St, Cairo',
        visa: null,
        image: null,
        password_hash: hashPassword('12345678'),
        created_at: now,
      },
    ],
    tokens: [],
    categories: [
      { id: 1, name: 'Burgers', image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=400' },
      { id: 2, name: 'Chicken', image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=400' },
      { id: 3, name: 'Drinks', image: 'https://images.unsplash.com/photo-1544145945-f90425340c7e?w=400' },
      { id: 4, name: 'Desserts', image: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=400' },
    ],
    products: [
      {
        id: 1,
        name: 'Classic Smash Burger',
        description: 'Double beef patty, melted cheddar, pickles, and Sonic house sauce.',
        price: '120.00',
        rating: '4.8',
        image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=600',
        category_id: 1,
      },
      {
        id: 2,
        name: 'Double Cheese Burger',
        description: 'Two grilled beef patties layered with aged cheddar and caramelized onions.',
        price: '155.00',
        rating: '4.9',
        image: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?w=600',
        category_id: 1,
      },
      {
        id: 3,
        name: 'Crispy Chicken Sandwich',
        description: 'Golden fried chicken breast, crunchy lettuce, and garlic mayo.',
        price: '110.00',
        rating: '4.7',
        image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=600',
        category_id: 2,
      },
      {
        id: 4,
        name: 'Spicy Chicken Burger',
        description: 'Fiery seasoned chicken fillet with jalapeno slaw and spicy mayo.',
        price: '115.00',
        rating: '4.6',
        image: 'https://images.unsplash.com/photo-1606755962773-d324e0a13086?w=600',
        category_id: 2,
      },
      {
        id: 5,
        name: 'Classic Cola',
        description: 'Chilled sparkling cola served with ice.',
        price: '30.00',
        rating: '4.5',
        image: 'https://images.unsplash.com/photo-1581636625402-29b2a704ef13?w=600',
        category_id: 3,
      },
      {
        id: 6,
        name: 'Chocolate Shake',
        description: 'Thick Belgian chocolate milkshake topped with whipped cream.',
        price: '65.00',
        rating: '4.8',
        image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?w=600',
        category_id: 4,
      },
    ],
    toppings: [
      { id: 1, name: 'Extra Cheddar', price: '15.00', image: 'https://images.unsplash.com/photo-1618164436241-4473940d1f5c?w=300' },
      { id: 2, name: 'Caramelized Onions', price: '10.00', image: 'https://images.unsplash.com/photo-1580201092675-a0a6a6cafbb1?w=300' },
      { id: 3, name: 'Jalapeno', price: '10.00', image: 'https://images.unsplash.com/photo-1583119022894-919a68a3d0e3?w=300' },
      { id: 4, name: 'Beef Bacon', price: '25.00', image: 'https://images.unsplash.com/photo-1606851094291-6efae152bb87?w=300' },
    ],
    side_options: [
      { id: 1, name: 'French Fries', price: '35.00', image: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=300' },
      { id: 2, name: 'Onion Rings', price: '40.00', image: 'https://images.unsplash.com/photo-1639024471283-03518883512d?w=300' },
      { id: 3, name: 'Coleslaw', price: '25.00', image: 'https://images.unsplash.com/photo-1625938145744-e380515399bf?w=300' },
      { id: 4, name: 'Mozzarella Sticks', price: '50.00', image: 'https://images.unsplash.com/photo-1548340748-6d2b7d7da280?w=300' },
    ],
    favorites: [
      { id: 1, user_id: 1, product_id: 1 },
    ],
    cart_items: [
      {
        id: 24,
        user_id: 1,
        product_id: 1,
        quantity: 1,
        spicy: 0.1,
        toppings: [1],
        side_options: [1],
      },
    ],
    orders: [
      {
        id: 4,
        user_id: 1,
        status: 'confirmed',
        total_price: '460.00',
        created_at: now,
        items: [
          {
            product_id: 1,
            quantity: 2,
            spicy: 0.1,
            toppings: [1, 2, 3],
            side_options: [1, 2, 3],
          },
          {
            product_id: 3,
            quantity: 1,
            spicy: 0,
            toppings: [],
            side_options: [],
          },
        ],
      },
    ],
  };
}

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_PATH)) {
    const seed = createSeedData();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(raw);
}

function writeDb(db) {
  ensureDb();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

function resetDb() {
  const seed = createSeedData();
  writeDb(seed);
  return seed;
}

function nextId(items) {
  if (!Array.isArray(items) || items.length === 0) return 1;
  return Math.max(...items.map((item) => Number(item.id) || 0)) + 1;
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  return { visa: null, ...safe };
}

function formatProduct(product, userId, favorites) {
  const isFavorite = userId
    ? favorites.some((f) => f.user_id === userId && f.product_id === product.id)
    : false;
  return {
    ...product,
    is_favorite: isFavorite,
  };
}

/**
 * Validate and resolve an incoming cart/order item against catalog tables.
 */
function resolveLineItems(rawItems, db) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { error: 'items must be a non-empty array' };
  }

  const resolved = [];
  let grandTotal = 0;

  for (const raw of rawItems) {
    const productId = Number(raw.product_id);
    const quantity = Number(raw.quantity ?? 1);
    const product = db.products.find((p) => p.id === productId);
    if (!product) {
      return { error: `Product ${raw.product_id} not found` };
    }
    if (!Number.isFinite(quantity) || quantity < 1) {
      return { error: `Invalid quantity for product ${productId}` };
    }

    const toppingIds = Array.isArray(raw.toppings) ? raw.toppings.map(Number) : [];
    const sideIds = Array.isArray(raw.side_options) ? raw.side_options.map(Number) : [];

    const toppings = toppingIds
      .map((id) => db.toppings.find((t) => t.id === id))
      .filter(Boolean);
    const sideOptions = sideIds
      .map((id) => db.side_options.find((s) => s.id === id))
      .filter(Boolean);

    const unitPrice =
      parseFloat(product.price) +
      toppings.reduce((sum, t) => sum + parseFloat(t.price), 0) +
      sideOptions.reduce((sum, s) => sum + parseFloat(s.price), 0);

    const lineTotal = unitPrice * quantity;
    grandTotal += lineTotal;

    resolved.push({
      product_id: product.id,
      name: product.name,
      image: product.image,
      price: product.price,
      quantity,
      spicy: raw.spicy !== undefined ? Number(raw.spicy) : 0,
      toppings,
      side_options: sideOptions,
      topping_ids: toppings.map((t) => t.id),
      side_option_ids: sideOptions.map((s) => s.id),
      line_total: lineTotal.toFixed(2),
    });
  }

  return { resolved, grandTotal: grandTotal.toFixed(2) };
}

function sendSuccess(res, message, data = null, status = 200) {
  return res.status(status).json({
    code: status,
    message,
    data,
  });
}

function sendError(res, message, status = 400) {
  return res.status(status).json({
    code: status,
    message,
    data: null,
  });
}

module.exports = {
  DATA_DIR,
  DB_PATH,
  hashPassword,
  verifyPassword,
  generateToken,
  createSeedData,
  readDb,
  writeDb,
  resetDb,
  ensureDb,
  nextId,
  sanitizeUser,
  formatProduct,
  resolveLineItems,
  sendSuccess,
  sendError,
};
