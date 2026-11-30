require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { Sequelize } = require('sequelize');

const dialect = process.env.DB_DIALECT || 'mysql';

const options = {
  logging: process.env.DB_LOGGING === 'true'
    ? console.log
    : false,

  pool: {
    max: Number(process.env.DB_POOL_MAX || 5),
    min: 0,
    acquire: 30000,
    idle: 10000
  }
};

let sequelize;

if (dialect === 'postgres') {
  if (!process.env.DATABASE_URL) {
    throw new Error('Missing DATABASE_URL');
  }

  const caPath = path.resolve(
    __dirname,
    '../../supabase-ca.crt'
  );

  const url = new URL(process.env.DATABASE_URL);

  sequelize = new Sequelize(
    decodeURIComponent(url.pathname.slice(1)),
    decodeURIComponent(url.username),
    decodeURIComponent(url.password),
    {
      ...options,
      dialect: 'postgres',
      host: url.hostname,
      port: Number(url.port || 5432),

      dialectOptions: {
        ssl: {
          ca: fs.readFileSync(caPath, 'utf8'),
          rejectUnauthorized: true
        }
      }
    }
  );

} else if (dialect === 'mysql') {

  sequelize = new Sequelize(
    process.env.DB_NAME || 'pose_and_pics',
    process.env.DB_USER || 'root',
    process.env.DB_PASSWORD ?? '',
    {
      ...options,
      dialect: 'mysql',
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 3306),

      define: {
        charset: 'utf8mb4',
        collate: 'utf8mb4_unicode_ci'
      }
    }
  );

} else {
  throw new Error('Unsupported DB_DIALECT');
}

module.exports = sequelize;
