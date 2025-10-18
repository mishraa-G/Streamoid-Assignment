import express from "express";
import dotenv from "dotenv";
import productRoutes from "./routes/productRoutes.js";
import "./database/db.js"; // ensures DB is initialized

dotenv.config();
const app = express();

app.use(express.json());
app.use(express.static("public"));
app.use("/", productRoutes);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () =>
  console.log(`✅ Server running at http://localhost:${PORT}`)
);
