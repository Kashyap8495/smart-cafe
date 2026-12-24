require('dotenv').config({ quiet: true });

const base = () => ({
  url: process.env.DATABASE_DIRECT_URL || process.env.DATABASE_URL,
  dialect: 'postgres',
  dialectOptions: process.env.DATABASE_SSL === 'true' ? { ssl: { require: true } } : {},
  logging: false,
});

const url = base();
const cfg = { ...url, use_env_variable: process.env.DATABASE_DIRECT_URL ? 'DATABASE_DIRECT_URL' : 'DATABASE_URL' };
module.exports = { development: cfg, test: cfg, production: cfg };
