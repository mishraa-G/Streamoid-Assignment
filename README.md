# semoid3 — simple products API

A tiny Express app that accepts a products CSV and exposes basic product APIs using a local SQLite file.

Quick start

1. Install:

```powershell
cd 'C:\Users\rober\OneDrive\Desktop\Expressjs\semoid3'
npm install
```

2. Run:

```powershell
$env:PORT=3000; node app.js
```

Upload CSV (UI)
- Open: http://localhost:3000/upload.html
- CSV headers: sku,name,brand,color,size,mrp,price,quantity

Main API endpoints
- GET  /api/products?page=1&limit=10
- GET  /api/products/search?brand=...&color=...&minPrice=...&maxPrice=...
- GET  /api/products/:sku
- POST /api/products
- PUT  /api/products/:sku
- DELETE /api/products/:sku

That's it — if you want CSV imports to update existing SKUs instead of failing, I can add UPSERT behavior.
