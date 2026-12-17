require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const path = require('path');
const Razorpay = require('razorpay');
const PDFDocument = require('pdfkit');
const nodemailer = require('nodemailer');
const { OAuth2Client } = require('google-auth-library');

const { User, Product, Order, Webhook, Review } = require('./models');
const { connectDatabase } = require('./database');

const app = express();
const PORT = process.env.PORT || 4000;
const ACCESS = process.env.JWT_ACCESS_SECRET;
const REFRESH = process.env.JWT_REFRESH_SECRET;
const googleAuth = new OAuth2Client();

if (!process.env.MONGODB_URI || !ACCESS || !REFRESH) {
  console.error('MONGODB_URI, JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in server/.env');
  process.exit(1);
}

app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    contentSecurityPolicy: {
      directives: {
        scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://accounts.google.com'],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrcAttr: ["'unsafe-inline'"],
        frameSrc: [
          "'self'",
          'https://api.razorpay.com',
          'https://checkout.razorpay.com',
          'https://accounts.google.com',
        ],
        connectSrc: [
          "'self'",
          'https://api.razorpay.com',
          'https://accounts.google.com',
          'https://www.googleapis.com',
        ],
      },
    },
  }),
);

app.use(
  cors({
    origin: (
      process.env.CORS_ORIGINS ||
      'http://localhost:4000,http://localhost:5173,http://127.0.0.1:5500'
    )
      .split(',')
      .map((origin) => origin.trim()),
    credentials: true,
  }),
);

app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
app.use(express.json({ limit: '100kb' }));

app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

app.use(
  '/api/checkout',
  rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
  }),
);

const fail = (res, status, message) => res.status(status).json({ error: message });
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const signAccess = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, ACCESS, {
    expiresIn: '15m',
    issuer: 'shopnest',
  });

const hash = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function sendOrderReceipt(order) {
  const jobs = [];

  if (process.env.SMTP_HOST && process.env.MAIL_FROM) {
    jobs.push(
      (async () => {
        try {
          const customer = await User.findById(order.user).select('email name');
          if (!customer) return;
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: +(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true',
            auth: process.env.SMTP_USER
              ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
              : undefined,
          });
          await transporter.sendMail({
            from: process.env.MAIL_FROM,
            to: customer.email,
            subject: `ShopNest order confirmed · ${order.id}`,
            text: `Hi ${customer.name},\n\nYour payment is confirmed and order ${order.id} is being prepared.\n\n${order.items.map((item) => `${item.name} × ${item.quantity}`).join('\n')}\n\nTotal: ₹${order.total}\n\nThank you for shopping with ShopNest.`,
          });
          console.log(`Order confirmation email submitted for ${order.id}`);
        } catch (error) {
          console.error('Order confirmation email failed:', error.message);
        }
      })(),
    );
  } else {
    console.warn('Order confirmation email skipped: configure SMTP_HOST and MAIL_FROM.');
  }

  if (
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM_NUMBER
  ) {
    jobs.push(
      (async () => {
        try {
          const rawPhone = String(order.address?.phone || '').trim();
          const digits = rawPhone.replace(/\D/g, '');
          const to = rawPhone.startsWith('+')
            ? `+${digits}`
            : digits.length === 10
              ? `+91${digits}`
              : `+${digits}`;
          const form = new URLSearchParams({
            To: to,
            From: process.env.TWILIO_FROM_NUMBER,
            Body: `ShopNest: payment confirmed for order ${order.id}. Total ₹${order.total}. We’re preparing your order.`,
          });
          const response = await fetch(
            `https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,
            {
              method: 'POST',
              headers: {
                Authorization: `Basic ${Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form,
            },
          );
          if (!response.ok) {
            const result = await response.json().catch(() => ({}));
            throw new Error(result.message || `Twilio returned ${response.status}`);
          }
          console.log(`Order confirmation SMS submitted for ${order.id}`);
        } catch (error) {
          console.error('Order confirmation SMS failed:', error.message);
        }
      })(),
    );
  } else {
    console.warn(
      'Order confirmation SMS skipped: configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER.',
    );
  }

  await Promise.all(jobs);
}

async function confirmPaidOrder(filter, paymentId, note) {
  return Order.findOneAndUpdate(
    { ...filter, status: 'created' },
    {
      $set: {
        status: 'paid',
        paymentStatus: 'paid',
        providerPaymentId: paymentId,
      },
      $push: { timeline: { status: 'paid', note } },
    },
    { new: true },
  );
}

const auth = asyncRoute(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');

  try {
    const claims = jwt.verify(token, ACCESS, { issuer: 'shopnest' });
    req.user = await User.findById(claims.sub).select('+refreshTokens');

    if (!req.user) return fail(res, 401, 'Account not found');
    next();
  } catch {
    return fail(res, 401, 'Sign in required');
  }
});

const admin = (req, res, next) =>
  req.user?.role === 'admin' ? next() : fail(res, 403, 'Administrator access required');

const session = (user) => ({
  accessToken: signAccess(user),
  user: {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  },
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.post(
  '/api/auth/google',
  asyncRoute(async (req, res) => {
    if (!process.env.GOOGLE_CLIENT_ID) {
      return fail(res, 503, 'Google sign-in is not configured');
    }

    const credential = req.body?.credential;
    if (!credential) return fail(res, 400, 'Google credential is required');

    let payload;
    try {
      const ticket = await googleAuth.verifyIdToken({
        idToken: credential,
        audience: process.env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      return fail(res, 401, 'Google sign-in could not be verified');
    }

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return fail(res, 401, 'Google account must have a verified email');
    }

    const email = payload.email.toLowerCase();
    let user = await User.findOne({ googleId: payload.sub }).select('+refreshTokens');
    let created = false;

    if (!user) {
      user = await User.findOne({ email }).select('+refreshTokens');
      if (user?.googleId && user.googleId !== payload.sub) {
        return fail(res, 409, 'This email is linked to a different Google account');
      }
      if (user) {
        user.googleId = payload.sub;
      } else {
        user = new User({
          name: payload.name || email.split('@')[0],
          email,
          googleId: payload.sub,
          role: 'customer',
        });
        created = true;
      }
    }

    const refreshToken = crypto.randomBytes(48).toString('hex');
    user.refreshTokens.push({
      hash: hash(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });
    await user.save();

    res.status(created ? 201 : 200).json({ ...session(user), refreshToken });
  }),
);

app.post(
  '/api/auth/register',
  asyncRoute(async (req, res) => {
    const { name, email, password } = req.body || {};

    if (
      !name ||
      name.trim().length < 2 ||
      !/^\S+@\S+\.\S+$/.test(email || '') ||
      !password ||
      password.length < 10
    ) {
      return fail(res, 400, 'Name, valid email and password (10+ characters) are required');
    }

    if (await User.exists({ email: email.toLowerCase() })) {
      return fail(res, 409, 'Email already registered');
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase(),
      passwordHash: await bcrypt.hash(password, 12),
    });

    const refreshToken = crypto.randomBytes(48).toString('hex');
    user.refreshTokens.push({
      hash: hash(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });

    await user.save();
    res.status(201).json({ ...session(user), refreshToken });
  }),
);

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const user = await User.findOne({
      email: String(req.body?.email || '').toLowerCase(),
    }).select('+passwordHash +refreshTokens');

    if (
      !user ||
      !user.passwordHash ||
      !(await bcrypt.compare(req.body?.password || '', user.passwordHash))
    ) {
      return fail(res, 401, 'Invalid email or password');
    }

    const refreshToken = crypto.randomBytes(48).toString('hex');
    user.refreshTokens.push({
      hash: hash(refreshToken),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });

    await user.save();
    res.json({ ...session(user), refreshToken });
  }),
);

app.post(
  '/api/auth/refresh',
  asyncRoute(async (req, res) => {
    const token = req.body?.refreshToken;
    if (!token) return fail(res, 401, 'Refresh token required');

    const user = await User.findOne({
      'refreshTokens.hash': hash(token),
      'refreshTokens.expiresAt': { $gt: new Date() },
    }).select('+refreshTokens');

    if (!user) return fail(res, 401, 'Refresh token expired or revoked');

    user.refreshTokens = user.refreshTokens.filter((item) => item.hash !== hash(token));

    const nextToken = crypto.randomBytes(48).toString('hex');
    user.refreshTokens.push({
      hash: hash(nextToken),
      expiresAt: new Date(Date.now() + 30 * 864e5),
    });

    await user.save();
    res.json({ ...session(user), refreshToken: nextToken });
  }),
);

app.post(
  '/api/auth/logout',
  auth,
  asyncRoute(async (req, res) => {
    const token = req.body?.refreshToken;
    req.user.refreshTokens = req.user.refreshTokens.filter(
      (item) => item.hash !== hash(token || ''),
    );
    await req.user.save();
    res.json({ ok: true });
  }),
);

app.get('/api/auth/me', auth, (req, res) =>
  res.json({
    id: req.user.id,
    name: req.user.name,
    email: req.user.email,
    role: req.user.role,
    addresses: req.user.addresses,
  }),
);

app.get(
  '/api/products',
  asyncRoute(async (req, res) => {
    const {
      q,
      category,
      brand,
      minPrice,
      maxPrice,
      minRating,
      sort = 'newest',
      page = 1,
      limit = 24,
    } = req.query;

    const filter = { active: true };

    if (category) filter.category = category;
    if (brand) filter.brand = brand;

    if (minPrice || maxPrice) {
      filter.price = {
        ...(minPrice ? { $gte: +minPrice } : {}),
        ...(maxPrice ? { $lte: +maxPrice } : {}),
      };
    }

    if (minRating) filter.rating = { $gte: +minRating };
    if (req.query.inStock === 'true') filter.stock = { $gt: 0 };
    if (req.query.sale === 'true') {
      filter.$expr = { $gt: ['$mrp', '$price'] };
    }
    if (q) filter.$text = { $search: String(q) };

    const sorts = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      rating: { rating: -1 },
      newest: { createdAt: -1 },
      discount: { mrp: -1 },
      relevance: { $textScore: { $meta: 'textScore' } },
    };

    const currentPage = Math.max(1, +page || 1);
    const pageSize = Math.min(60, Math.max(1, +limit || 24));

    let query = Product.find(filter)
      .select('-__v')
      .sort(sorts[sort] || sorts.newest);

    if (q && sort === 'relevance') {
      query = query.sort({ score: { $meta: 'textScore' } });
    }

    const [items, total] = await Promise.all([
      query.skip((currentPage - 1) * pageSize).limit(pageSize),
      Product.countDocuments(filter),
    ]);

    res.json({
      items,
      total,
      page: currentPage,
      pages: Math.ceil(total / pageSize),
    });
  }),
);

app.get(
  '/api/products/:slug',
  asyncRoute(async (req, res) => {
    const product = await Product.findOne({
      slug: req.params.slug,
      active: true,
    });

    if (!product) return fail(res, 404, 'Product not found');
    res.json(product);
  }),
);

app.post(
  '/api/cart/items',
  auth,
  asyncRoute(async (req, res) => {
    const { productId, sku, quantity = 1 } = req.body || {};
    const product = await Product.findOne({ _id: productId, active: true });

    if (!product) return fail(res, 404, 'Product not found');

    const variant = sku || product.sku;
    if (variant !== product.sku) return fail(res, 404, 'SKU not found');

    const row = req.user.cart.find(
      (item) => String(item.product) === String(product._id) && item.sku === variant,
    );

    const nextQuantity = (row?.quantity || 0) + Number(quantity);

    if (!Number.isInteger(nextQuantity) || nextQuantity < 1 || nextQuantity > 99) {
      return fail(res, 400, 'Quantity must be between 1 and 99');
    }

    if (nextQuantity > product.stock) {
      return fail(res, 409, 'Not enough stock');
    }

    if (row) {
      row.quantity = nextQuantity;
    } else {
      req.user.cart.push({
        product: product._id,
        sku: variant,
        quantity: nextQuantity,
      });
    }

    await req.user.save();
    await req.user.populate('cart.product');
    res.json({ cart: req.user.cart });
  }),
);

app.get(
  '/api/cart',
  auth,
  asyncRoute(async (req, res) => {
    await req.user.populate('cart.product');
    res.json({ cart: req.user.cart });
  }),
);

app.post(
  '/api/cart/merge',
  auth,
  asyncRoute(async (req, res) => {
    const items = req.body?.items;

    if (!Array.isArray(items) || items.length > 100) {
      return fail(res, 400, 'Cart items must be an array of at most 100 products');
    }

    const quantities = new Map();
    for (const item of items) {
      const suppliedSku = String(item?.sku || '');
      const quantity = Number(item?.quantity);

      if (
        !/^SN-\d{1,4}$/.test(suppliedSku) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 99
      ) {
        return fail(res, 400, 'Cart contains an invalid product or quantity');
      }

      const sku = `SN-${suppliedSku.slice(3).padStart(4, '0')}`;
      quantities.set(sku, Math.max(quantities.get(sku) || 0, quantity));
    }

    const products = quantities.size
      ? await Product.find({ sku: { $in: [...quantities.keys()] }, active: true })
      : [];

    if (products.length !== quantities.size) {
      return fail(res, 409, 'A cart product is unavailable');
    }

    for (const product of products) {
      const requested = quantities.get(product.sku);
      const row = req.user.cart.find((item) => item.sku === product.sku);
      const quantity = Math.max(row?.quantity || 0, requested);

      if (quantity > product.stock) {
        return fail(res, 409, `Not enough stock for ${product.name}`);
      }

      if (row) row.quantity = quantity;
      else req.user.cart.push({ product: product._id, sku: product.sku, quantity });
    }

    await req.user.save();
    await req.user.populate('cart.product');
    res.json({ cart: req.user.cart });
  }),
);

app.patch(
  '/api/cart/items/:productId',
  auth,
  asyncRoute(async (req, res) => {
    const row = req.user.cart.find((item) => String(item.product) === req.params.productId);

    if (!row) return fail(res, 404, 'Cart item not found');

    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      return fail(res, 400, 'Invalid quantity');
    }

    if (quantity === 0) {
      req.user.cart.pull(row._id);
    } else {
      const product = await Product.findById(row.product);

      if (!product || product.stock < quantity) {
        return fail(res, 409, 'Not enough stock');
      }

      row.quantity = quantity;
    }

    await req.user.save();
    await req.user.populate('cart.product');
    res.json({ cart: req.user.cart });
  }),
);

app.delete(
  '/api/cart/items/:productId',
  auth,
  asyncRoute(async (req, res) => {
    req.user.cart.pull({ product: req.params.productId });
    await req.user.save();
    await req.user.populate('cart.product');
    res.json({ cart: req.user.cart });
  }),
);

const couponValue = (code, subtotal) => {
  if (!code) return 0;

  const coupon = String(code).toUpperCase();

  if (coupon === 'SAVE10') return Math.round(subtotal * 0.1);
  if (coupon === 'FLAT200' && subtotal >= 1500) return 200;
  if (coupon === 'WELCOME50' && subtotal >= 300) return 50;

  throw Object.assign(new Error('Coupon is invalid or minimum spend was not met'), { status: 400 });
};

app.post(
  '/api/checkout',
  auth,
  asyncRoute(async (req, res) => {
    const key = req.get('Idempotency-Key');

    if (!key || key.length < 8 || key.length > 120) {
      return fail(res, 400, 'A unique Idempotency-Key header is required');
    }

    const prior = await Order.findOne({
      user: req.user._id,
      idempotencyKey: key,
    });

    if (prior) {
      if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
        if (!prior.providerOrderId) {
          return fail(res, 409, 'Payment setup is still processing. Please retry shortly.');
        }

        const razorpay = new Razorpay({
          key_id: process.env.RAZORPAY_KEY_ID,
          key_secret: process.env.RAZORPAY_KEY_SECRET,
        });
        const providerOrder = await razorpay.orders.fetch(prior.providerOrderId);

        return res.json({
          order: prior,
          providerOrder,
          publicKey: process.env.RAZORPAY_KEY_ID,
          reused: true,
        });
      }

      if (prior.providerOrderId) {
        return fail(res, 409, 'Payment setup is still processing. Please retry shortly.');
      }

      return res.json({
        order: prior,
        paymentMode: 'webhook-ready-demo',
        reused: true,
      });
    }

    const address = req.body?.address;

    if (
      !address ||
      !address.name ||
      !address.phone ||
      !address.line1 ||
      !address.city ||
      !/^\d{6}$/.test(address.pin || '')
    ) {
      return fail(res, 400, 'Complete delivery address required');
    }

    if (!req.user.cart.length) return fail(res, 400, 'Cart is empty');

    const dbSession = await mongoose.startSession();
    let order;
    let lines = [];
    let subtotal = 0;
    let discount = 0;
    let shipping = 0;
    let tax = 0;
    let total = 0;

    try {
      await dbSession.withTransaction(async () => {
        lines = [];
        subtotal = 0;

        const freshUser = await User.findById(req.user._id)
          .session(dbSession)
          .populate('cart.product');

        if (!freshUser.cart.length) {
          throw Object.assign(new Error('Cart is empty'), { status: 400 });
        }

        for (const item of freshUser.cart) {
          const product = item.product;

          if (!product || !product.active || product.sku !== item.sku) {
            throw Object.assign(new Error('A cart product is unavailable'), {
              status: 409,
            });
          }

          const reserved = await Product.updateOne(
            {
              _id: product._id,
              active: true,
              stock: { $gte: item.quantity },
            },
            { $inc: { stock: -item.quantity } },
            { session: dbSession },
          );

          if (!reserved.modifiedCount) {
            throw Object.assign(new Error(`Insufficient stock for ${product.name}`), {
              status: 409,
            });
          }

          lines.push({
            product: product._id,
            name: product.name,
            sku: product.sku,
            quantity: item.quantity,
            unitPrice: product.price,
          });

          subtotal += product.price * item.quantity;
        }

        discount = couponValue(req.body?.coupon, subtotal);
        shipping = subtotal - discount >= 499 ? 0 : 49;
        tax = Math.round((subtotal - discount) * 0.05);
        total = subtotal - discount + shipping + tax;

        [order] = await Order.create(
          [
            {
              user: freshUser._id,
              items: lines,
              address,
              subtotal,
              discount,
              shipping,
              tax,
              total,
              coupon: req.body?.coupon?.toUpperCase(),
              idempotencyKey: key,
              timeline: [
                {
                  status: 'created',
                  note: 'Inventory reserved; awaiting verified payment',
                },
              ],
            },
          ],
          { session: dbSession },
        );

        freshUser.cart = [];
        await freshUser.save({ session: dbSession });
      });
    } finally {
      await dbSession.endSession();
    }

    try {
      if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
        const razorpay = new Razorpay({
          key_id: process.env.RAZORPAY_KEY_ID,
          key_secret: process.env.RAZORPAY_KEY_SECRET,
        });

        const providerOrder = await razorpay.orders.create({
          amount: total * 100,
          currency: 'INR',
          receipt: order.id,
          notes: { shopnestOrderId: String(order._id) },
        });

        order.providerOrderId = providerOrder.id;
        await order.save();

        return res.status(201).json({
          order,
          providerOrder,
          publicKey: process.env.RAZORPAY_KEY_ID,
        });
      }

      return res.status(201).json({
        order,
        paymentMode: 'webhook-ready-demo',
        message: 'Set Razorpay credentials to enable gateway checkout',
      });
    } catch (error) {
      await releaseReservation(order._id, 'Gateway order creation failed');
      throw error;
    }
  }),
);

async function releaseReservation(id, note) {
  const dbSession = await mongoose.startSession();

  try {
    await dbSession.withTransaction(async () => {
      const order = await Order.findOne({
        _id: id,
        status: 'created',
      }).session(dbSession);

      if (!order) return;

      for (const item of order.items) {
        await Product.updateOne(
          { _id: item.product },
          { $inc: { stock: item.quantity } },
          { session: dbSession },
        );
      }

      order.status = 'cancelled';
      order.paymentStatus = 'failed';
      order.timeline.push({ status: 'cancelled', note });
      await order.save({ session: dbSession });
    });
  } finally {
    await dbSession.endSession();
  }
}

app.get(
  '/api/orders',
  auth,
  asyncRoute(async (req, res) => {
    res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }));
  }),
);

app.get(
  '/api/orders/:id',
  auth,
  asyncRoute(async (req, res) => {
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id,
    });

    if (!order) return fail(res, 404, 'Order not found');
    res.json(order);
  }),
);

app.patch(
  '/api/orders/:id/cancel',
  auth,
  asyncRoute(async (req, res) => {
    const dbSession = await mongoose.startSession();
    let updatedOrder;

    try {
      await dbSession.withTransaction(async () => {
        const order = await Order.findOne({
          _id: req.params.id,
          user: req.user._id,
        }).session(dbSession);

        if (!order) {
          throw Object.assign(new Error('Order not found'), { status: 404 });
        }

        if (order.status !== 'created') {
          throw Object.assign(new Error('Only unpaid orders can be cancelled'), { status: 409 });
        }

        for (const item of order.items) {
          await Product.updateOne(
            { _id: item.product },
            { $inc: { stock: item.quantity } },
            { session: dbSession },
          );
        }

        order.status = 'cancelled';
        order.paymentStatus = 'failed';
        order.timeline.push({
          status: 'cancelled',
          note: 'Cancelled by customer',
        });
        updatedOrder = await order.save({ session: dbSession });
      });
    } finally {
      await dbSession.endSession();
    }

    res.json(updatedOrder);
  }),
);

app.post(
  '/api/payments/verify',
  auth,
  asyncRoute(async (req, res) => {
    const { orderId, paymentId, signature } = req.body || {};
    const order = await Order.findOne({
      _id: orderId,
      user: req.user._id,
    });

    if (!order || !order.providerOrderId) {
      return fail(res, 404, 'Payment order not found');
    }

    const expected = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET || '')
      .update(`${order.providerOrderId}|${paymentId}`)
      .digest('hex');

    const actualBuffer = Buffer.from(String(signature || ''));
    const expectedBuffer = Buffer.from(expected);

    if (
      !process.env.RAZORPAY_KEY_SECRET ||
      actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      return fail(res, 400, 'Invalid payment signature');
    }

    const paidOrder = await confirmPaidOrder(
      { _id: order._id, user: req.user._id },
      paymentId,
      'Client signature verified; awaiting gateway webhook reconciliation',
    );

    if (paidOrder) await sendOrderReceipt(paidOrder);
    res.json(paidOrder || (await Order.findById(order._id)));
  }),
);

app.post(
  '/api/payments/webhook',
  asyncRoute(async (req, res) => {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) return fail(res, 503, 'Payment webhook is not configured');

    const signature = req.get('x-razorpay-signature') || '';
    const expected = crypto.createHmac('sha256', secret).update(req.body).digest('hex');

    const actualBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (
      actualBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(actualBuffer, expectedBuffer)
    ) {
      return fail(res, 400, 'Invalid webhook signature');
    }

    const body = JSON.parse(req.body.toString('utf8'));
    const eventId = req.get('x-razorpay-event-id');

    if (eventId) {
      try {
        await Webhook.create({ eventId });
      } catch (error) {
        if (error.code === 11000) {
          return res.json({ received: true, duplicate: true });
        }
        throw error;
      }
    }

    if (body.event === 'refund.processed') {
      const refund = body.payload?.refund?.entity;
      const order = refund && (await Order.findOne({ providerPaymentId: refund.payment_id }));

      if (order && order.paymentStatus === 'paid') {
        order.status = 'refunded';
        order.paymentStatus = 'refunded';
        order.timeline.push({
          status: 'refunded',
          note: 'Confirmed by signature-verified Razorpay webhook',
        });
        await order.save();
      }
    } else if (body.event === 'payment.captured' || body.event === 'order.paid') {
      const payment = body.payload?.payment?.entity;
      const providerOrderId = payment?.order_id || body.payload?.order?.entity?.id;

      if (providerOrderId) {
        const paidOrder = await confirmPaidOrder(
          { providerOrderId },
          payment?.id,
          'Confirmed by signature-verified Razorpay webhook',
        );
        if (paidOrder) await sendOrderReceipt(paidOrder);
      }
    } else if (body.event === 'payment.failed') {
      const providerOrderId = body.payload?.payment?.entity?.order_id;
      const order =
        providerOrderId &&
        (await Order.findOne({
          providerOrderId,
          status: 'created',
        }));

      if (order) {
        await releaseReservation(order._id, 'Payment failed; inventory released');
      }
    }

    res.json({ received: true });
  }),
);

app.post(
  '/api/admin/products',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const product = await Product.create(req.body);
    res.status(201).json(product);
  }),
);

app.patch(
  '/api/admin/products/:id',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const product = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    if (!product) return fail(res, 404, 'Product not found');
    res.json(product);
  }),
);

app.delete(
  '/api/admin/products/:id',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const product = await Product.findByIdAndUpdate(
      req.params.id,
      { active: false },
      { new: true },
    );

    if (!product) return fail(res, 404, 'Product not found');
    res.json({ ok: true });
  }),
);

app.get(
  '/api/admin/orders',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }).limit(200));
  }),
);

app.post(
  '/api/admin/orders/:id/refund',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const order = await Order.findById(req.params.id);

    if (!order) return fail(res, 404, 'Order not found');

    if (order.paymentStatus !== 'paid' || !order.providerPaymentId) {
      return fail(res, 409, 'Order has no captured Razorpay payment to refund');
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return fail(res, 503, 'Refund gateway is not configured');
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const refund = await razorpay.payments.refund(order.providerPaymentId, {
      amount: order.total * 100,
      notes: { shopnestOrderId: String(order._id) },
    });

    order.timeline.push({
      status: 'refund_requested',
      note: `Gateway refund ${refund.id} requested`,
    });
    await order.save();

    res.status(202).json({ order, refund });
  }),
);

app.patch(
  '/api/admin/orders/:id/status',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const allowed = ['packed', 'shipped', 'delivered'];

    if (!allowed.includes(req.body?.status)) {
      return fail(res, 400, 'Invalid order status');
    }

    const order = await Order.findById(req.params.id);

    if (!order) return fail(res, 404, 'Order not found');

    if (order.status === 'created' || order.status === 'cancelled') {
      return fail(res, 409, 'Order must be paid before fulfillment');
    }

    order.status = req.body.status;
    order.timeline.push({
      status: order.status,
      note: 'Updated by administrator',
    });
    await order.save();

    res.json(order);
  }),
);

app.get(
  '/api/admin/reports/sales',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const from = new Date(req.query.from || new Date(Date.now() - 30 * 864e5));
    const to = new Date(req.query.to || Date.now());
    const match = {
      paymentStatus: 'paid',
      createdAt: { $gte: from, $lte: to },
    };

    const [summary, daily, units] = await Promise.all([
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            orders: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
      ]),
      Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: {
              $dateToString: { format: '%Y-%m-%d', date: '$createdAt' },
            },
            orders: { $sum: 1 },
            revenue: { $sum: '$total' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([
        { $match: match },
        { $unwind: '$items' },
        {
          $group: {
            _id: null,
            units: { $sum: '$items.quantity' },
          },
        },
      ]),
    ]);

    res.json({
      summary: {
        ...(summary[0] || { orders: 0, revenue: 0 }),
        units: units[0]?.units || 0,
      },
      daily,
    });
  }),
);

app.get(
  '/api/products/:id/reviews',
  asyncRoute(async (req, res) => {
    const page = Math.max(1, +req.query.page || 1);

    const [items, total] = await Promise.all([
      Review.find({ product: req.params.id })
        .populate('user', 'name')
        .sort({ createdAt: -1 })
        .skip((page - 1) * 10)
        .limit(10),
      Review.countDocuments({ product: req.params.id }),
    ]);

    res.json({
      items,
      total,
      page,
      pages: Math.ceil(total / 10),
    });
  }),
);

app.post(
  '/api/products/:id/reviews',
  auth,
  asyncRoute(async (req, res) => {
    const rating = Number(req.body?.rating);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return fail(res, 400, 'Rating must be between 1 and 5');
    }

    const order = await Order.findOne({
      _id: req.body?.orderId,
      user: req.user._id,
      paymentStatus: 'paid',
      'items.product': req.params.id,
    });

    if (!order) {
      return fail(res, 403, 'A paid purchase is required to review this product');
    }

    const review = await Review.create({
      user: req.user._id,
      product: req.params.id,
      order: order._id,
      rating,
      title: req.body?.title,
      body: req.body?.body,
      verifiedPurchase: true,
    });

    const aggregate = await Review.aggregate([
      { $match: { product: new mongoose.Types.ObjectId(req.params.id) } },
      {
        $group: {
          _id: null,
          rating: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]);

    if (aggregate[0]) {
      await Product.findByIdAndUpdate(req.params.id, {
        rating: Math.round(aggregate[0].rating * 10) / 10,
        reviewCount: aggregate[0].count,
      });
    }

    res.status(201).json(review);
  }),
);

app.get(
  '/api/wishlist',
  auth,
  asyncRoute(async (req, res) => {
    await req.user.populate('wishlist');
    res.json(req.user.wishlist);
  }),
);

app.put(
  '/api/wishlist/:productId',
  auth,
  asyncRoute(async (req, res) => {
    const productExists = await Product.exists({
      _id: req.params.productId,
      active: true,
    });

    if (!productExists) return fail(res, 404, 'Product not found');

    if (!req.user.wishlist.some((product) => String(product) === req.params.productId)) {
      req.user.wishlist.push(req.params.productId);
    }

    await req.user.save();
    await req.user.populate('wishlist');
    res.json(req.user.wishlist);
  }),
);

app.delete(
  '/api/wishlist/:productId',
  auth,
  asyncRoute(async (req, res) => {
    req.user.wishlist.pull(req.params.productId);
    await req.user.save();
    await req.user.populate('wishlist');
    res.json(req.user.wishlist);
  }),
);

app.get(
  '/api/orders/:id/invoice',
  auth,
  asyncRoute(async (req, res) => {
    const order = await Order.findOne({
      _id: req.params.id,
      user: req.user._id,
      paymentStatus: 'paid',
    });

    if (!order) return fail(res, 404, 'Paid order not found');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ShopNest-${order.id}.pdf"`);

    const pdf = new PDFDocument({ margin: 48 });
    pdf.pipe(res);

    pdf.fontSize(24).text('ShopNest', { continued: true }).fontSize(12).text('  TAX INVOICE');

    pdf
      .moveDown()
      .text(`Invoice / Order: ${order.id}`)
      .text(`Date: ${order.createdAt.toLocaleDateString('en-IN')}`)
      .text(`Customer: ${order.address.name}`)
      .text(`Delivery: ${order.address.line1}, ${order.address.city} ${order.address.pin}`)
      .moveDown();

    for (const item of order.items) {
      pdf.text(
        `${item.name}  × ${item.quantity}  @ ₹${item.unitPrice}  = ₹${
          item.quantity * item.unitPrice
        }`,
      );
    }

    pdf
      .moveDown()
      .text(`Subtotal ₹${order.subtotal}`)
      .text(`Discount -₹${order.discount}`)
      .text(`Shipping ₹${order.shipping}`)
      .text(`Tax ₹${order.tax}`)
      .fontSize(16)
      .text(`Total ₹${order.total}`);

    pdf.end();
  }),
);

app.use(express.static(path.resolve(__dirname, '../../public')));

app.use((req, res) => fail(res, 404, 'API route not found'));

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);

  const status = error.status || (error.code === 11000 ? 409 : 500);
  const message = error.status
    ? error.message
    : error.code === 11000
      ? 'Duplicate value'
      : 'Internal server error';

  res.status(status).json({ error: message });
});

connectDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`ShopNest API listening on ${PORT}`);
    });
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message);
    process.exit(1);
  });
