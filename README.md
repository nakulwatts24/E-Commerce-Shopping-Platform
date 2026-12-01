# ShopNest

A responsive, no-install storefront demo with a broad product catalogue.

## Run it

Open `index.html` in a modern browser. No build step or package installation is needed.

## Included

- 240 catalogue items across 12 categories, with search, category/brand/price/rating/stock/sale filters, sorting and pagination
- Product detail pages, wishlist, cart quantity controls, coupon codes, address form and order history
- Browser-persisted cart, wishlist, orders and inventory; inventory is checked before checkout and restored when an order is cancelled
- Responsive layout for mobile and desktop

Coupon codes: `SAVE10`, `FLAT200` (minimum ₹1,500), and `WELCOME50` (minimum ₹300).

## Demo boundary

This archive is a frontend-only project. Checkout simulates placing an order and does not charge a payment method. It has no server, database, real payment gateway, webhook verification, customer accounts, transactional email or admin panel. Those features require backend services and payment-provider credentials; the browser demo does not pretend to provide them.

## Full-stack backend

The `server/` folder contains the Express/MongoDB API. It serves the storefront at `http://localhost:4000` and exposes `/api` routes for registration/login with short-lived JWT access tokens and rotating refresh tokens, product search and filtering, authenticated carts, checkout, customer order history, verified-purchase reviews, PDF invoices, wishlists, admin product/order management, refunds, and sales reports. The included seed script loads the same 240 catalogue items into MongoDB. Sign in or create an account from the Account link to sync the browser cart to the server and use API-backed checkout; guest checkout remains a local demo. The admin console at `http://localhost:4000/admin.html` is connected to the API. Configure SMTP settings in `.env` to send order confirmation email after signature-verified payment.

### Start locally

1. Install Node.js 20 or newer and Docker Desktop.
2. In a terminal, run `cd server && docker compose up -d` to start MongoDB as a single-node replica set (transactions require a replica set). The app uses a direct client connection for the one endpoint exposed by Docker, while MongoDB still runs as a replica set for transactions.
3. Copy `.env.example` to `.env`; replace both JWT secrets with different random values. Set a strong admin password. To use real test payments, add Razorpay test keys and a webhook secret.
4. Run `npm install`, then `npm run seed`, then `npm start` from `server/`.
5. Open `http://localhost:4000`. API health is at `/api/health`.

Create the Razorpay webhook in its dashboard at `https://YOUR_PUBLIC_API/api/payments/webhook` and subscribe to `payment.captured`, `payment.failed`, and `order.paid`. Only a valid HMAC signature can move an order to paid. Checkout requires an `Idempotency-Key` header. Inventory is reserved with conditional MongoDB updates inside a transaction, and returned on cancellation or failed payment.

### API outline

- Public: `GET /api/products`, `GET /api/products/:slug`, `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`
- Customer (Bearer access token): `/api/cart`, `POST /api/checkout`, `/api/orders`, `/api/wishlist`, `/api/products/:id/reviews`, `GET /api/orders/:id/invoice`, `POST /api/auth/logout`
- Admin (admin Bearer token): `POST/PATCH/DELETE /api/admin/products`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/status`, `GET /api/admin/reports/sales`

The API and admin console are implemented and can be run locally, but they are not connected to a live MongoDB or payment account from this workspace. Without Razorpay credentials, checkout creates a reserved pending order in webhook-ready demo mode; it does not mark the order paid. Never use test credentials in production. Use HTTPS, rotate secrets, and configure the gateway webhook with the exact deployed public API URL before accepting payments.
