# foody_api

REST API server built with Node.js & Express matching the **Sonic** Postman collection (`http://127.0.0.1:8000/api`).

## Setup & Run

```powershell
cd c:\projects\foody_api
npm.cmd install
node server.js
```

Server runs at: `http://127.0.0.1:8000/api`

## Admin Dashboard

Open `/admin` on your server (e.g. `https://<your-app>.up.railway.app/admin` or `http://127.0.0.1:8000/admin`).

### Railway Environment Variables

Set these variables in Railway before exposing publicly:
- `ADMIN_USERNAME` (default: `admin`)
- `ADMIN_PASSWORD` (default: `admin123456` — **change this in Railway!**)
- `ADMIN_SECRET` (optional custom token signing secret)
- `DATA_DIR` / `UPLOADS_DIR` (optional paths if you attach a Railway Persistent Volume)

## Pre-seeded Demo Account

- **Email:** `santos@example.com`
- **Password:** `12345678`

## Implemented Endpoints

- **Auth & Profile:** `POST /api/register`, `POST /api/login`, `POST /api/logout`, `GET /api/profile`, `POST /api/update-profile`
- **Catalog & Options:** `GET /api/categories`, `GET /api/products` (`?name=&category_id=`), `GET /api/products/:id`, `GET /api/toppings`, `GET /api/side-options`
- **Favorites:** `POST /api/toggle-favorite`, `GET /api/favorites`
- **Cart:** `POST /api/cart/add`, `GET /api/cart`, `DELETE /api/cart/remove/:id`
- **Orders:** `POST /api/orders`, `GET /api/orders`, `GET /api/orders/:id`

## Postman Collection

Import `Sonic.postman_collection.json` directly into Postman — both `{{local}}` and `{{url}}` are preconfigured to `http://127.0.0.1:8000/api`.
