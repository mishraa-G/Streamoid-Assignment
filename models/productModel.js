import db from "../database/db.js";

export const insertProduct = (product) => {
  const { sku, name, brand, color, size, mrp, price, quantity } = product;
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO products (sku, name, brand, color, size, mrp, price, quantity)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [sku, name, brand, color, size, mrp, price, quantity],
      (err) => {
        if (err) reject(err);
        else resolve();
      }
    );
  });
};

export const getAllProducts = (page, limit) => {
  const offset = (page - 1) * limit;
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT * FROM products LIMIT ? OFFSET ?`,
      [limit, offset],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      }
    );
  });
};

export const searchProducts = (filters) => {
  const { brand, color } = filters;
  // coerce numeric filters safely
  const minPrice = filters.minPrice ? Number(filters.minPrice) : null;
  const maxPrice = filters.maxPrice ? Number(filters.maxPrice) : null;

  let query = "SELECT * FROM products WHERE 1=1";
  const params = [];

  if (brand) {
    query += " AND LOWER(brand) = LOWER(?)";
    params.push(brand);
  }
  if (color) {
    query += " AND LOWER(color) = LOWER(?)";
    params.push(color);
  }
  if (minPrice != null && !Number.isNaN(minPrice)) {
    query += " AND price >= ?";
    params.push(minPrice);
  }
  if (maxPrice != null && !Number.isNaN(maxPrice)) {
    query += " AND price <= ?";
    params.push(maxPrice);
  }

  return new Promise((resolve, reject) => {
    db.all(query, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};
