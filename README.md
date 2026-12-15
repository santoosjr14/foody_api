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
- **Payment Methods:** `GET /api/payment-methods`, `POST /api/payment-methods`, `PATCH /api/payment-methods/:id/default`, `DELETE /api/payment-methods/:id`

## Postman Collection

Import `Sonic.postman_collection.json` directly into Postman — both `{{local}}` and `{{url}}` are preconfigured to `http://127.0.0.1:8000/api`.


## Payment Methods

Payment methods are associated with the authenticated user. The API stores display metadata only:
brand, last four digits, cardholder name, expiry month/year, and default status.

Example `POST /api/payment-methods` JSON body:

```json
{
  "brand": "Visa",
  "last_four": "0505",
  "cardholder_name": "Santos",
  "expiry_month": 12,
  "expiry_year": 2028,
  "is_default": true
}
```

The first saved method automatically becomes the default. Use the PATCH endpoint to select another default and DELETE to remove a method. `GET /api/profile` also includes the authenticated user's `payment_methods` array.

**Security:** Never send or store a full card number or CVV in this API. This feature stores display metadata only; real card payments require a PCI-compliant payment provider that returns a token/reference.
