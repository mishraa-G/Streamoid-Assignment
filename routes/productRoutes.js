import express from "express";
import multer from "multer";
import csv from "csv-parser";
import fs from "fs";
import {
  insertProduct,
  getAllProducts,
  searchProducts,
} from "../models/productModel.js";

const router = express.Router();
const upload = multer({ dest: "uploads/" });

// Serve upload form at /upload (browser-friendly)
router.get("/upload", (req, res) => {
  // public/upload.html is served by express.static, but provide an explicit route
  res.sendFile("upload.html", { root: "public" }, (err) => {
    if (err) res.status(500).send("Upload page not found");
  });
});

// ✅ POST /upload — upload and validate CSV
router.post("/upload", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const results = [];
  const failed = [];
  let line = 2; // data lines (assume header is line 1)

  const transformRow = (rawRow) => {
    const row = {};
    for (const k of Object.keys(rawRow)) {
      const key = k.trim().toLowerCase();
      const val = rawRow[k] == null ? "" : String(rawRow[k]).trim();
      row[key] = val;
    }
    return row;
  };

  const stream = fs.createReadStream(req.file.path).pipe(csv());

  stream.on("data", (rawRow) => {
    const r = transformRow(rawRow);
    const hasAny = Object.values(r).some((v) => v !== "");
    if (!hasAny) {
      line++;
      return;
    }
    results.push({ row: r, line: line++ });
  });

  stream.on("end", async () => {
    let storedCount = 0;

    for (const item of results) {
      const row = item.row;
      const rowNum = item.line;

      const sku = row.sku || row.id || row.product_sku || "";
      const name = row.name || row.title || "";
      const brand = row.brand || "";
      const color = row.color || "";
      const size = row.size || "";

      const mrp = row.mrp !== "" ? Number(row.mrp) : null;
      const price = row.price !== "" ? Number(row.price) : null;
      const quantity = row.quantity !== "" ? Number(row.quantity) : 0;

      if (!sku || !name || !brand || mrp == null || price == null) {
        failed.push({ row: rowNum, sku: sku || null, reason: "Missing required fields", raw: row });
        continue;
      }

      if (Number.isNaN(mrp) || Number.isNaN(price) || Number.isNaN(quantity)) {
        failed.push({ row: rowNum, sku, reason: "Invalid numeric value", raw: row });
        continue;
      }

      if (price > mrp) {
        failed.push({ row: rowNum, sku, reason: "Price greater than MRP", raw: row });
        continue;
      }

      if (quantity < 0) {
        failed.push({ row: rowNum, sku, reason: "Negative quantity", raw: row });
        continue;
      }

      try {
        await insertProduct({ sku, name, brand, color, size, mrp, price, quantity });
        storedCount++;
      } catch (err) {
        failed.push({ row: rowNum, sku, reason: "Duplicate or DB error", error: err.message, raw: row });
      }
    }

    try {
      fs.unlinkSync(req.file.path);
    } catch (e) {
      console.error("Failed to remove temp file:", e.message);
    }

    res.json({ stored: storedCount, failed });
  });

  stream.on("error", (err) => {
    try {
      fs.unlinkSync(req.file.path);
    } catch (e) {
      console.error("Failed to remove temp file after error:", e.message);
    }
    res.status(500).json({ error: err.message });
  });
});

// --- Product CRUD endpoints ---
// GET /product/:sku
router.get("/product/:sku", async (req, res) => {
  try {
    const rows = await getAllProducts(1, 1e6); // get all and filter
    const found = rows.find((r) => r.sku === req.params.sku);
    if (!found) return res.status(404).json({ error: "Product not found" });
    res.json(found);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /product — create single product
router.post("/product", async (req, res) => {
  try {
    const p = req.body;
    // basic normalization
    p.mrp = Number(p.mrp);
    p.price = Number(p.price);
    p.quantity = Number(p.quantity || 0);
    await insertProduct(p);
    res.status(201).json({ message: "Created" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /product/:sku — update
router.put("/product/:sku", async (req, res) => {
  const { sku } = req.params;
  // naive update: delete then insert (sqlite simple approach)
  try {
    const { name, brand, color, size, mrp, price, quantity } = req.body;
    await insertProduct({ sku, name, brand, color, size, mrp, price, quantity });
    res.json({ message: "Upserted" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /product/:sku
router.delete("/product/:sku", async (req, res) => {
  const sku = req.params.sku;
  try {
    // use db directly to delete
    const { default: db } = await import("../database/db.js");
    db.run("DELETE FROM products WHERE sku = ?", [sku], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: "Product not found" });
      res.json({ message: "Deleted" });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ GET /products?page=1&limit=10 — list products
router.get("/products", async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  try {
    const products = await getAllProducts(page, limit);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ✅ GET /products/search?brand=...&color=...&minPrice=...&maxPrice=...
router.get("/products/search", async (req, res) => {
  try {
    const products = await searchProducts(req.query);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

// --- Assignment API endpoints under /api/products ---
// POST /api/products/upload  (CSV)
router.post("/api/products/upload", upload.single("file"), async (req, res) => {
  // reuse the same upload flow as /upload
  if (!req.file) return res.status(400).json({ error: "No file uploaded" });

  const results = [];
  const failed = [];
  let line = 2;

  const transformRow = (rawRow) => {
    const row = {};
    for (const k of Object.keys(rawRow)) {
      const key = k.trim().toLowerCase();
      const val = rawRow[k] == null ? "" : String(rawRow[k]).trim();
      row[key] = val;
    }
    return row;
  };

  const stream = fs.createReadStream(req.file.path).pipe(csv());

  stream.on("data", (rawRow) => {
    const r = transformRow(rawRow);
    const hasAny = Object.values(r).some((v) => v !== "");
    if (!hasAny) {
      line++;
      return;
    }
    results.push({ row: r, line: line++ });
  });

  stream.on("end", async () => {
    let storedCount = 0;
    for (const item of results) {
      const row = item.row;
      const rowNum = item.line;
      const sku = row.sku || row.id || "";
      const name = row.name || "";
      const brand = row.brand || "";
      const color = row.color || "";
      const size = row.size || "";
      const mrp = row.mrp !== "" ? Number(row.mrp) : null;
      const price = row.price !== "" ? Number(row.price) : null;
      const quantity = row.quantity !== "" ? Number(row.quantity) : 0;

      if (!sku || !name || !brand || mrp == null || price == null) {
        failed.push({ row: rowNum, sku: sku || null, reason: "Missing required fields", raw: row });
        continue;
      }
      if (Number.isNaN(mrp) || Number.isNaN(price) || Number.isNaN(quantity)) {
        failed.push({ row: rowNum, sku, reason: "Invalid numeric value", raw: row });
        continue;
      }
      if (price > mrp) {
        failed.push({ row: rowNum, sku, reason: "Price greater than MRP", raw: row });
        continue;
      }
      if (quantity < 0) {
        failed.push({ row: rowNum, sku, reason: "Negative quantity", raw: row });
        continue;
      }

      try {
        await insertProduct({ sku, name, brand, color, size, mrp, price, quantity });
        storedCount++;
      } catch (err) {
        failed.push({ row: rowNum, sku, reason: "Duplicate or DB error", error: err.message, raw: row });
      }
    }

    try {
      fs.unlinkSync(req.file.path);
    } catch (e) {
      console.error("Failed to remove temp file:", e.message);
    }

    res.json({ stored: storedCount, failed });
  });

  stream.on("error", (err) => {
    try {
      fs.unlinkSync(req.file.path);
    } catch (e) {}
    res.status(500).json({ error: err.message });
  });
});

// GET /api/products?page=1&limit=10
router.get("/api/products", async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  try {
    const products = await getAllProducts(page, limit);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/products/search?...
router.get("/api/products/search", async (req, res) => {
  try {
    const products = await searchProducts(req.query);
    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/products/:sku
router.get("/api/products/:sku", async (req, res) => {
  try {
    const rows = await getAllProducts(1, 1e6);
    const found = rows.find((r) => r.sku === req.params.sku);
    if (!found) return res.status(404).json({ error: "Product not found" });
    res.json(found);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/products
router.post("/api/products", async (req, res) => {
  try {
    const p = req.body;
    p.mrp = Number(p.mrp);
    p.price = Number(p.price);
    p.quantity = Number(p.quantity || 0);
    await insertProduct(p);
    res.status(201).json({ message: "Created" });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/products/:sku — do UPDATE if exists, else INSERT
router.put("/api/products/:sku", async (req, res) => {
  const sku = req.params.sku;
  try {
    const { name, brand, color, size, mrp, price, quantity } = req.body;
    const { default: db } = await import("../database/db.js");
    db.run(
      `UPDATE products SET name = ?, brand = ?, color = ?, size = ?, mrp = ?, price = ?, quantity = ? WHERE sku = ?`,
      [name, brand, color, size, mrp, price, quantity, sku],
      function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) {
          // insert
          insertProduct({ sku, name, brand, color, size, mrp, price, quantity })
            .then(() => res.json({ message: "Inserted" }))
            .catch((e) => res.status(400).json({ error: e.message }));
        } else {
          res.json({ message: "Updated" });
        }
      }
    );
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/products/:sku
router.delete("/api/products/:sku", async (req, res) => {
  const sku = req.params.sku;
  try {
    const { default: db } = await import("../database/db.js");
    db.run("DELETE FROM products WHERE sku = ?", [sku], function (err) {
      if (err) return res.status(500).json({ error: err.message });
      if (this.changes === 0) return res.status(404).json({ error: "Product not found" });
      res.json({ message: "Deleted" });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
