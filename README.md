# foody_api

REST API server built with Node.js & Express matching the **Sonic** Postman collection (`http://127.0.0.1:8000/api`).

## Setup & Run

```powershell
cd c:\projects\foody_api
npm.cmd install
node server.js
```

Server runs at: `http://127.0.0.1:8000/api`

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
