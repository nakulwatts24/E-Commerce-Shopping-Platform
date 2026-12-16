# ShopNest

ShopNest is a full-stack online store with a 240-item catalogue, customer accounts, Google sign-in, cart and checkout, Razorpay payment verification, an admin console, and optional email and SMS order confirmations.

## Run locally

1. Install Node.js 20.19+ and Docker Desktop.
2. Open a terminal in `server/` and start MongoDB:

   ```sh
   docker compose up -d
   ```

   Wait for `docker compose ps` to show MongoDB as healthy.

3. Create the local environment file and edit it:

   ```sh
   cp .env.example .env
   ```

   Set two different random JWT secrets and a strong admin password. The compose file starts a single-node replica set, required for transactional stock reservations.

4. Install, seed, and start the backend from `server/`:

   ```sh
   npm install
   npm run seed
   npm start
   ```

5. Open `http://localhost:4000`. The admin console is at `http://localhost:4000/admin.html`.

Google, Razorpay, SMTP email, and Twilio SMS settings are optional locally. Google sign-in needs a Google OAuth web client ID. Email and SMS confirmations are sent only after a payment is verified. A 10-digit Indian delivery phone number is sent to Twilio in `+91` format.

## Google sign-in setup

Create a Google OAuth client with application type **Web application**. Add `http://localhost:4000` and your Vercel site origin to its authorized JavaScript origins. Put the same client ID in `server/.env` as `GOOGLE_CLIENT_ID` and in `public/config.js` as `googleClientId`. The backend verifies the Google ID token against that audience before creating or signing in a customer. No client secret is used in this Google Identity Services flow.

## Email and SMS setup

For email, configure the SMTP host, port, security setting, username, password, and sender address in `server/.env` (or the Render environment settings).

For SMS, create a Twilio account and configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_FROM_NUMBER`. Twilio trial accounts may require the recipient number to be verified. Keep all credentials in backend environment variables; never put them in `public/config.js`.

## Deploy the backend to Render

1. Push this project to a Git repository.
2. Create a MongoDB Atlas database and allow network access from the Render service. Use its Atlas connection string for `MONGODB_URI`; do not use the local Docker URI in production.
3. In Render, create a Blueprint from the repository using `render.yaml`, or create a Node web service with root directory `server`, build command `npm install`, start command `npm start`, and health check path `/api/health`.
4. Set `MONGODB_URI`, `CORS_ORIGINS`, and `GOOGLE_CLIENT_ID` in the Render service environment. Add the SMTP, Twilio, and Razorpay variables if you use those services. Render generates the two JWT secrets from the Blueprint.
5. Set `CORS_ORIGINS` to the exact Vercel origin, for example `https://your-shopnest.vercel.app`.
6. Seed the deployed database once using the Render shell (`npm run seed` from the service root), with `ADMIN_EMAIL` and `ADMIN_PASSWORD` set in the Render environment.

Render reads environment values from the service settings and redeploys when you apply changes. See [Render environment variables](https://render.com/docs/configure-environment-variables).

## Deploy the storefront to Vercel

1. Create a Vercel project from the same repository. Use the repository root as the project root, choose the **Other** framework preset, and set the output directory to `public`. `vercel.json` contains this output directory.
2. Before deploying, edit `public/config.js`:

   ```js
   window.SHOPNEST_CONFIG = {
     apiBase: 'https://YOUR-RENDER-SERVICE.onrender.com',
     googleClientId: 'YOUR-GOOGLE-WEB-CLIENT-ID'
   };
   ```

3. Add the deployed Vercel origin to the Google OAuth client's authorized JavaScript origins and to Render's `CORS_ORIGINS`, then redeploy both services if needed.

Vercel serves only the `public/` storefront directory; the backend source and `.env` are not part of the static output. See [Vercel build output settings](https://vercel.com/docs/builds/configure-a-build).

## Razorpay webhook

Configure the Razorpay webhook URL as `https://YOUR-RENDER-SERVICE.onrender.com/api/payments/webhook`, subscribe to `payment.captured`, `payment.failed`, and `order.paid`, and put its webhook secret in Render as `RAZORPAY_WEBHOOK_SECRET`. Use test keys until the end-to-end test flow is verified.

## Project layout

- `public/` — Vercel storefront and admin UI
- `server/src/` — Express API, MongoDB models, authentication, payments, and notifications
- `server/scripts/seed.js` — seeds the catalogue and admin account
- `server/catalog-data.js` — catalogue data used by the seed script
- `server/docker-compose.yml` — local MongoDB replica set
