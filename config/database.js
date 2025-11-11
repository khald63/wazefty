const { Sequelize } = require('sequelize');

// Database configuration
const dbConfig = {
  development: {
    username: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'job_site_db',
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: false,
    dialectOptions: process.env.DB_SSL === 'true' ? { ssl: { require: true, rejectUnauthorized: false } } : {}
  },
  production: {
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: false,
    dialectOptions: process.env.DB_SSL === 'true' ? { ssl: { require: true, rejectUnauthorized: false } } : {}
  }
};

const env = process.env.NODE_ENV || 'development';
const config = dbConfig[env];

// Function to create database if it doesn't exist
async function createDatabaseIfNotExists() {
  const sequelizeWithoutDB = new Sequelize('', config.username, config.password, {
    host: config.host,
    port: config.port,
    dialect: config.dialect,
    logging: false,
  });

  try {
    await sequelizeWithoutDB.query(`CREATE DATABASE IF NOT EXISTS \`${config.database}\`;`);
    console.log(`Database '${config.database}' created or already exists.`);
  } catch (error) {
    console.error('Error creating database:', error.message);
  } finally {
    await sequelizeWithoutDB.close();
  }
}

const sequelize = new Sequelize(
  config.database,
  config.username,
  config.password,
  {
    host: config.host,
    port: config.port,
    dialect: config.dialect,
    logging: config.logging,
    dialectOptions: config.dialectOptions,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000
    }
  }
);

module.exports = { sequelize, Sequelize, createDatabaseIfNotExists };