const mongoose = require('mongoose');
const { Schema } = mongoose;

const addressSchema = new Schema(
  {
    name: String,
    phone: String,
    line1: String,
    line2: String,
    city: String,
    state: String,
    pin: String,
    country: { type: String, default: 'India' },
  },
  { _id: true },
);
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    googleId: { type: String, unique: true, sparse: true },
    passwordHash: { type: String, select: false },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    addresses: [addressSchema],
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
    refreshTokens: { type: [{ hash: String, expiresAt: Date }], select: false },
    cart: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product' },
        sku: String,
        quantity: { type: Number, min: 1, max: 99 },
      },
    ],
  },
  { timestamps: true },
);
const productSchema = new Schema(
  {
    name: { type: String, required: true, index: 'text' },
    slug: { type: String, required: true, unique: true },
    description: String,
    brand: { type: String, index: true },
    category: { type: String, index: true },
    price: { type: Number, required: true, min: 0 },
    mrp: { type: Number, min: 0 },
    images: [String],
    tags: [String],
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    stock: { type: Number, default: 0, min: 0 },
    sku: { type: String, required: true, unique: true },
    active: { type: Boolean, default: true, index: true },
    specs: Schema.Types.Mixed,
  },
  { timestamps: true },
);
productSchema.index({ name: 'text', brand: 'text', description: 'text', tags: 'text' });
const orderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product' },
        name: String,
        sku: String,
        quantity: Number,
        unitPrice: Number,
      },
    ],
    address: addressSchema,
    subtotal: Number,
    discount: Number,
    shipping: Number,
    tax: Number,
    total: Number,
    coupon: String,
    status: {
      type: String,
      enum: ['created', 'paid', 'packed', 'shipped', 'delivered', 'cancelled', 'refunded'],
      default: 'created',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded'],
      default: 'pending',
    },
    paymentProvider: { type: String, enum: ['razorpay', 'demo'], default: 'razorpay' },
    providerOrderId: String,
    providerPaymentId: String,
    idempotencyKey: { type: String, required: true },
    timeline: [{ status: String, at: { type: Date, default: Date.now }, note: String }],
  },
  { timestamps: true },
);
orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ providerOrderId: 1 }, { sparse: true });
const webhookSchema = new Schema({
  eventId: { type: String, unique: true },
  receivedAt: { type: Date, default: Date.now },
});
const reviewSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    title: { type: String, maxlength: 120 },
    body: { type: String, maxlength: 2000 },
    verifiedPurchase: { type: Boolean, default: true },
  },
  { timestamps: true },
);
reviewSchema.index({ user: 1, product: 1, order: 1 }, { unique: true });
module.exports = {
  User: mongoose.model('User', userSchema),
  Product: mongoose.model('Product', productSchema),
  Order: mongoose.model('Order', orderSchema),
  Webhook: mongoose.model('Webhook', webhookSchema),
  Review: mongoose.model('Review', reviewSchema),
};
