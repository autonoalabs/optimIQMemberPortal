// Creates ONLY the new CTQ database. Never touches any other database.
import mysql from 'mysql2/promise';
import { dbConfig } from './_env.mjs';

const cfg = dbConfig(false);
const name = process.env.DB_NAME;
if (!/^[A-Za-z0-9_]+$/.test(name || '')) throw new Error('Invalid DB_NAME');
const conn = await mysql.createConnection(cfg);
try {
  await conn.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  console.log(`Database ready: ${name}`);
} catch (e) {
  console.error(`Could not create database (${e.code}: ${e.message}).`);
  console.error('Create an empty utf8mb4 database in your hosting panel and set DB_NAME in .env.local.');
  process.exit(1);
} finally {
  await conn.end();
}
