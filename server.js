
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const { ensureDb, sendError } = require('./src/store');
const { UPLOADS_DIR } = require('./src/middleware/upload');

const authRoutes = require('./src/routes/auth.routes');
const catalogRoutes = require('./src/routes/catalog.routes');
const favoriteRoutes = require('./src/routes/favorite.routes');
const cartRoutes = require('./src/routes/cart.routes');
const orderRoutes = require('./src/routes/order.routes');
const adminRoutes = require('./src/routes/admin.routes');

const PORT = Number(process.env.PORT) || 8000;

ensureDb();

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use('/admin', express.static(path.join(__dirname, 'public', 'admin')));

app.get('/', (_req, res) => {
  res.json({ status: 'ok', service: 'foody_api', api_base: '/api', admin_panel: '/admin' });
});

app.use('/api/admin', adminRoutes);
app.use('/api', authRoutes);
app.use('/api', catalogRoutes);
app.use('/api', favoriteRoutes);
app.use('/api', cartRoutes);
app.use('/api', orderRoutes);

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
