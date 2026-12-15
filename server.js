
const express = require('express');
const cors = require('cors');
const { ensureDb, sendError } = require('./src/store');
const { UPLOADS_DIR } = require('./src/middleware/upload');

const authRoutes = require('./src/routes/auth.routes');
const catalogRoutes = require('./src/routes/catalog.routes');
const favoriteRoutes = require('./src/routes/favorite.routes');
const cartRoutes = require('./src/routes/cart.routes');
const orderRoutes = require('./src/routes/order.routes');
const paymentRoutes = require('./src/routes/payment.routes');

const PORT = Number(process.env.PORT) || 8000;

ensureDb();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'foody_api', api_base: '/api' });
});

app.use('/api', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api', favoriteRoutes);
app.use('/api', cartRoutes);
app.use('/api', orderRoutes);
app.use('/api', paymentRoutes);

app.use('/api', (_req, res) => {
  return sendError(res, 'Endpoint not found', 404);
});

app.use((err, _req, res, _next) => {
  console.error(err);
  return sendError(res, err.message || 'Internal server error', err.status || 500);
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`foody_api running on port ${PORT}`);
  });
}

module.exports = app;
