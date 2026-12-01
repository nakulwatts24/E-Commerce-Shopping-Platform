const mongoose = require('mongoose');

function connectDatabase() {
  return mongoose.connect(process.env.MONGODB_URI);
}

module.exports = { connectDatabase };
