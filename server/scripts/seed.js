require('dotenv').config();

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const { Product, User } = require('../src/models');
const { connectDatabase } = require('../src/database');

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required');
  }

  const source =
    fs.readFileSync(path.resolve(__dirname, '../catalog-data.js'), 'utf8') +
    '\nglobalThis.__seed={products:P,categories:CT};';

  const sandbox = { console };
  vm.runInNewContext(source, sandbox, { timeout: 3000 });

  await connectDatabase();

  const { products, categories } = sandbox.__seed;

  for (const p of products) {
    const sku = `SN-${String(p.id).padStart(4, '0')}`;
    const slug = p.name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    await Product.updateOne(
      { sku },
      {
        $set: {
          name: p.name,
          slug,
          description: p.desc,
          brand: p.brand,
          category: categories[p.cat][0],
          price: p.price,
          mrp: p.orig,
          images: [],
          tags: p.tags,
          rating: p.rating,
          reviewCount: p.rev,
          stock: p.stock,
          sku,
          active: true,
          specs: p.specs,
        },
      },
      { upsert: true },
    );
  }

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    await User.updateOne(
      { email: process.env.ADMIN_EMAIL.toLowerCase() },
      {
        $setOnInsert: {
          name: process.env.ADMIN_NAME || 'ShopNest Admin',
          email: process.env.ADMIN_EMAIL.toLowerCase(),
          passwordHash: await bcrypt.hash(process.env.ADMIN_PASSWORD, 12),
          role: 'admin',
        },
      },
      { upsert: true },
    );
  }

  console.log(
    `Seeded ${products.length} products${
      process.env.ADMIN_EMAIL ? ' and ensured admin account' : ''
    }`,
  );

  await mongoose.disconnect();
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
