const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../server');
const { ensureDb } = require('../src/store');

const DB_PATH = path.join(__dirname, '..', 'data', 'db.json');

async function run() {
  // Start from clean seeded DB
  if (fs.existsSync(DB_PATH)) {
    fs.unlinkSync(DB_PATH);
  }
  ensureDb();

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;
  const uploadedFiles = [];

  try {
    // 1. POST /login (seeded user santos@example.com)
    let res = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'santos@example.com', password: '12345678' }),
    });
    assert.equal(res.status, 200);
    let body = await res.json();
    const token = body.data?.token;
    assert.ok(token, 'Expected login to return data.token');

    const authHeader = { Authorization: `Bearer ${token}` };

    // 2. GET /profile
    res = await fetch(`${baseUrl}/profile`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.email, 'santos@example.com');
    assert.ok(Array.isArray(body.data.payment_methods));

    // 2b. Payment methods are scoped to the authenticated user.
    res = await fetch(`${baseUrl}/payment-methods`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.deepEqual(body.data, []);

    res = await fetch(`${baseUrl}/payment-methods`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        brand: 'Visa',
        last_four: '0505',
        cardholder_name: 'Santos',
        expiry_month: 12,
        expiry_year: 2028,
      }),
    });
    assert.equal(res.status, 201);
    body = await res.json();
    const paymentMethodId = body.data.id;
    assert.equal(body.data.last_four, '0505');
    assert.equal(body.data.is_default, true);

    res = await fetch(`${baseUrl}/profile`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.payment_methods.length, 1);
    assert.equal(body.data.payment_methods[0].last_four, '0505');

    // 3. POST /update-profile (multipart/form-data + image file)
    const updateForm = new FormData();
    updateForm.append('name', 'Heshmat');
    updateForm.append('phone', '01559333247');
    updateForm.append('address', '123 Main St Apartment 4A, New York, NY');
    updateForm.append('image', new Blob(['fake-image-bytes'], { type: 'image/jpeg' }), 'avatar.jpg');

    res = await fetch(`${baseUrl}/update-profile`, {
      method: 'POST',
      headers: authHeader,
      body: updateForm,
    });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.name, 'Heshmat');
    assert.ok(body.data.image && body.data.image.includes('/uploads/'), 'Expected uploaded image URL');
    uploadedFiles.push(path.basename(body.data.image));

    // 4. GET /categories
    res = await fetch(`${baseUrl}/categories`);
    assert.equal(res.status, 200);
    body = await res.json();
    assert.ok(Array.isArray(body.data) && body.data.length >= 4);

    // 5. GET /products (with & without filters)
    res = await fetch(`${baseUrl}/products?name=Burger&category_id=1`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.length, 2);
    assert.ok(body.data.every((p) => p.category_id === 1 && p.name.includes('Burger')));

    // 6. GET /products/1
    res = await fetch(`${baseUrl}/products/1`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.id, 1);

    // 7. POST /toggle-favorite & GET /favorites
    res = await fetch(`${baseUrl}/toggle-favorite`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: 2 }),
    });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.is_favorite, true);

    res = await fetch(`${baseUrl}/favorites`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.ok(body.data.some((p) => p.id === 2));

    // Toggle off
    res = await fetch(`${baseUrl}/toggle-favorite`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ product_id: 2 }),
    });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.is_favorite, false);

    // 8. GET /toppings & GET /side-options
    res = await fetch(`${baseUrl}/toppings`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.ok(body.data.length >= 3);

    res = await fetch(`${baseUrl}/side-options`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.ok(body.data.length >= 3);

    // 9. Cart: POST /cart/add, GET /cart, DELETE /cart/remove/:id
    res = await fetch(`${baseUrl}/cart/add`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { product_id: 1, quantity: 2, spicy: 0.1, toppings: [1, 2, 3], side_options: [1, 2, 3] },
          { product_id: 3, quantity: 1, toppings: [], side_options: [] },
        ],
      }),
    });
    assert.equal(res.status, 200);

    res = await fetch(`${baseUrl}/cart`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.items.length, 3); // seeded 24 + 2 added

    res = await fetch(`${baseUrl}/cart/remove/24`, {
      method: 'DELETE',
      headers: authHeader,
    });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.items.length, 2);

    // 10. Orders: POST /orders, GET /orders, GET /orders/4
    res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { ...authHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { product_id: 1, quantity: 2, spicy: 0.1, toppings: [1, 2, 3], side_options: [1, 2, 3] },
          { product_id: 3, quantity: 1, toppings: [], side_options: [] },
        ],
      }),
    });
    assert.equal(res.status, 201);
    body = await res.json();
    const createdOrderId = body.data.id;
    assert.equal(body.data.total_price, '620.00');

    res = await fetch(`${baseUrl}/orders`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.ok(body.data.some((o) => o.id === createdOrderId));

    res = await fetch(`${baseUrl}/orders/4`, { headers: authHeader });
    assert.equal(res.status, 200);
    body = await res.json();
    assert.equal(body.data.id, 4);

    // 10b. DELETE payment method
    res = await fetch(`${baseUrl}/payment-methods/${paymentMethodId}`, {
      method: 'DELETE',
      headers: authHeader,
    });
    assert.equal(res.status, 200);

    // 11. POST /logout & verify token is revoked
    res = await fetch(`${baseUrl}/logout`, {
      method: 'POST',
      headers: authHeader,
    });
    assert.equal(res.status, 200);

    res = await fetch(`${baseUrl}/profile`, { headers: authHeader });
    assert.equal(res.status, 401);

    // 12. POST /register (multipart/form-data)
    const regForm = new FormData();
    regForm.append('name', 'Sonic');
    regForm.append('email', 'Sonic@gmail.com');
    regForm.append('phone', '1065758368');
    regForm.append('password', '123456789');

    res = await fetch(`${baseUrl}/register`, {
      method: 'POST',
      body: regForm,
    });
    assert.equal(res.status, 201);
    body = await res.json();
    assert.ok(body.data.token, 'Expected register to return token');
    assert.equal(body.data.email, 'sonic@gmail.com');

    console.log('ALL 16 ENDPOINT CHECKS PASSED');
  } finally {
    server.close();
    for (const fname of uploadedFiles) {
      const fpath = path.join(__dirname, '..', 'uploads', fname);
      if (fs.existsSync(fpath)) fs.unlinkSync(fpath);
    }
    // Restore clean seeded DB for manual Postman testing
    if (fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH);
    }
    ensureDb();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
