import sqlite3 from "sqlite3";
import dotenv from "dotenv";
import path from "path";

dotenv.config();

// Provide a sensible default DB file when DB_PATH is not set
const defaultDbPath = path.resolve(process.cwd(), process.env.DB_PATH || "./semoid3.sqlite");

const db = new sqlite3.Database(defaultDbPath, (err) => {
  if (err) console.error("Error connecting to SQLite:", err.message);
  else console.log(`Connected to SQLite database at ${defaultDbPath}`);
});

// Create products table if not exists
db.run(
  `
  CREATE TABLE IF NOT EXISTS products (
    sku TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    color TEXT,
    size TEXT,
    mrp REAL NOT NULL,
    price REAL NOT NULL,
    quantity INTEGER NOT NULL
  )
`,
  (err) => {
    if (err) console.error("Error creating products table:", err.message);
  }
);

export default db;
