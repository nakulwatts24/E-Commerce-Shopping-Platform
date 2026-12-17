# ShopNest

ShopNest is a full-stack e-commerce demo built with a vanilla JavaScript storefront, an Express API, and MongoDB. It includes a 240-product catalogue, customer accounts, Google sign-in, shopping cart and wishlist, checkout, Razorpay payment support, and an admin console.

**Live storefront:** [e-commerce-shopping-platform-public.vercel.app](https://e-commerce-shopping-platform-public.vercel.app)

**Admin console:** [Open ShopNest Admin](https://e-commerce-shopping-platform-public.vercel.app/admin.html)

> The backend uses MongoDB Atlas in production. Razorpay, Google sign-in, email, and SMS need their own credentials; payment and notifications can be left unconfigured for local development.

## Features

- Browse and search 240 products across 12 categories, with filters and sorting
- Create an account with email and password or sign in with Google
- Save a wishlist and manage a shopping cart
- Apply coupons, enter a delivery address, and place an order
- Pay with Razorpay test mode; the server verifies payment before confirming an order
- Track orders, request cancellations, and download invoices
- Manage products, inventory, orders, and sales from the admin console
- Send optional order confirmation emails and SMS after verified payment

## Tech stack

- **Storefront:** HTML, CSS, and JavaScript, hosted on Vercel
- **API:** Node.js, Express, and Mongoose, hosted on Render
- **Database:** MongoDB replica set locally; MongoDB Atlas in production
- **Integrations:** Google Identity Services, Razorpay, SMTP, and Twilio

## Run locally

### Requirements

- Node.js 20.19 or later
- Docker Desktop

### Start MongoDB and the API

From the project root, run:

```sh
cd server
docker compose up -d
cp .env.example .env
```

Edit `server/.env`. Set two different random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`, and choose a strong `ADMIN_PASSWORD`. The provided Docker Compose file starts MongoDB as a single-node replica set, which the checkout transactions require.

Then install, seed, and start the API from the `server/` directory:

```sh
npm install
npm run seed
npm start
```

The seed command adds the product catalogue and creates or updates the administrator account from the `ADMIN_*` values in `.env`. Open the storefront at [http://localhost:4000](http://localhost:4000) and the admin console at [http://localhost:4000/admin.html](http://localhost:4000/admin.html). Sign in to the admin console with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

Keep the API terminal running while using the local site. To stop MongoDB, run `docker compose down` from `server/`; its named volume keeps the local database between starts.

## Environment variables

The template is [server/.env.example](server/.env.example). Keep real credentials in `server/.env` or the hosting provider's environment settings. Never commit `.env` or put server secrets in `public/config.js`.

| Variable | Purpose |
| --- | --- |
| `PORT` | API port; defaults to `4000` locally. Render supplies this in production. |
| `MONGODB_URI` | MongoDB connection string. Use the local replica-set URI for Docker or an Atlas URI for production. |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Separate secrets used for access and refresh tokens. |
| `CORS_ORIGINS` | Comma-separated list of allowed storefront origins. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Administrator account created by `npm run seed`. |
| `GOOGLE_CLIENT_ID` | Google OAuth Web client ID used by the API to verify sign-in tokens. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay test or live API credentials. Keep the secret on the server. |
| `RAZORPAY_WEBHOOK_SECRET` | Secret used to verify Razorpay webhook signatures. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | Optional SMTP settings for order confirmation emails. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Optional Twilio settings for order confirmation SMS. |

## Google sign-in

1. Create a **Web application** OAuth client in Google Cloud Console.
2. Add the local and deployed storefront origins to **Authorized JavaScript origins**: `http://localhost:4000` and your Vercel origin.
3. Put the client ID in `public/config.js` as `googleClientId` and in the backend environment as `GOOGLE_CLIENT_ID`.
4. For local development, make sure `CORS_ORIGINS` includes `http://localhost:4000`. For production, include the exact Vercel origin in Render's `CORS_ORIGINS`.

This project uses Google Identity Services to return an ID token to the storefront. The API verifies the token with the Web client ID. A Google client secret is not used in this flow.

## Payments and notifications

Without Razorpay credentials, checkout uses the project's demo payment flow. To test Razorpay, add the Razorpay test key ID and secret to the backend environment and restart or redeploy the API. Set up a webhook pointing to:

```text
https://YOUR-RENDER-SERVICE.onrender.com/api/payments/webhook
```

Use the webhook secret from Razorpay in `RAZORPAY_WEBHOOK_SECRET`. Payment success is confirmed by the verified server-side payment flow or webhook, not by the browser redirect alone. Test with Razorpay test credentials before using live keys.

Order confirmation email and SMS are optional. Configure SMTP and/or Twilio credentials in the backend environment. Notifications are sent after payment is verified. A Twilio trial account may require the recipient number to be verified first.

## Deploy

### MongoDB Atlas

Create a MongoDB Atlas database and database user. Allow the Render service to connect through Atlas network access, then use the Atlas connection string for the backend's `MONGODB_URI`. Do not use the local Docker URI in production. The database starts empty; run the seed command once after the backend has access to Atlas.

### Render API

Create a Render Blueprint from this repository using [render.yaml](render.yaml), or create a Node web service with:

- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/health`

Add `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `CORS_ORIGINS`, and the `ADMIN_*` values in the Render service environment. Add Razorpay, SMTP, or Twilio variables if those integrations are enabled. Set `CORS_ORIGINS` to your exact Vercel origin. Generate the production JWT secrets in Render, and keep them different from local values.

After the API is live, seed the Atlas database from the Render service shell:

```sh
npm run seed
```

Render free web services sleep after inactivity, so the first API request after a quiet period may take a little while to respond.

### Vercel storefront

Create a Vercel project from this repository. Use the repository root and the **Other** framework preset; [vercel.json](vercel.json) sets `public` as the output directory. Set the deployed API URL and Google Web client ID in [public/config.js](public/config.js):

```js
window.SHOPNEST_CONFIG = {
  apiBase: 'https://YOUR-RENDER-SERVICE.onrender.com',
  googleClientId: 'YOUR-GOOGLE-WEB-CLIENT-ID',
};
```

The Google client ID is public. Keep API secrets, database credentials, and webhook secrets on the backend. After changing the Vercel URL, update both Google authorized origins and Render's `CORS_ORIGINS` to match it.

## Project structure

```text
public/
  index.html          Storefront page
  app.js              Storefront routing, cart, account, and checkout logic
  styles.css          Storefront and admin styles
  admin.html          Admin console
  admin.js            Admin console logic
  config.js           Public API URL and Google client ID
  data.js             Storefront catalogue data
server/
  src/server.js       Express API routes and integrations
  src/models.js       MongoDB models
  src/database.js     MongoDB connection
  scripts/seed.js     Product and administrator seed script
  catalog-data.js     Seed catalogue data
  docker-compose.yml  Local MongoDB replica set
```

## License

This repository does not currently include a license file. Contact the repository owner before reusing or redistributing the code.
