import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { rateLimit } from "express-rate-limit";
import { randomInt } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureSchema, pool } from "./db.js";
import { rankSupplierQuotes } from "./recommendations.js";
import { createLicenceRouter, sendLicenceReminders } from "./licence-routes.js";

const app = express();
const PORT = Number(process.env.PORT || 10000);
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters.");

app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      workerSrc: ["'self'", "blob:"],
      scriptSrc: ["'self'", "https://cdn.jsdelivr.net", "'wasm-unsafe-eval'"],
      connectSrc: ["'self'", "https://cdn.jsdelivr.net", "https://tessdata.projectnaptha.com"]
    }
  }
}));
app.use(express.json({ limit: "7mb" }));
app.use(cookieParser());

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: "draft-8", legacyHeaders: false });
app.use("/api", rateLimit({ windowMs: 60 * 1000, limit: 180, standardHeaders: "draft-8", legacyHeaders: false }));

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const requestNumber = () => "PC-" + Date.now().toString(36).toUpperCase() + "-" + randomInt(1000, 9999);
const orderNumber = () => "PCO-" + Date.now().toString(36).toUpperCase() + "-" + randomInt(100, 999);

function setSession(res, user) {
  const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: "7d", issuer: "pharma-connect" });
  res.cookie("pc_session", token, cookieOptions);
}
function safeUser(user) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.full_name,
    role: user.role,
    preferredLanguage: user.preferred_language,
    status: user.status,
    business: user.business_name ? {
      name: user.business_name,
      city: user.city,
      drugLicenseNumber: user.drug_license_number,
      verificationStatus: user.verification_status
    } : null
  };
}
async function authenticate(req, res, next) {
  const token = req.cookies?.pc_session;
  if (!token) return res.status(401).json({ error: "Please sign in to continue." });
  try {
    const payload = jwt.verify(token, JWT_SECRET, { issuer: "pharma-connect" });
    const result = await pool.query(
      "SELECT u.*, b.business_name,b.city,b.drug_license_number,b.verification_status " +
      "FROM users u LEFT JOIN business_profiles b ON b.user_id=u.id WHERE u.id=$1",
      [payload.sub]
    );
    if (!result.rowCount) return res.status(401).json({ error: "Your session is no longer valid." });
    req.user = result.rows[0];
    return next();
  } catch {
    res.clearCookie("pc_session", cookieOptions);
    return res.status(401).json({ error: "Your session has expired. Please sign in again." });
  }
}
const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: "You do not have access to this area." });
  next();
};
const requireActive = (req, res, next) => {
  if (req.user.role !== "admin" && req.user.status !== "active") {
    return res.status(403).json({ error: "Your business account must be verified before ordering or quoting." });
  }
  next();
};
async function notify(userId, title, message, href) {
  await pool.query(
    "INSERT INTO notifications (user_id,title,message,href) VALUES ($1,$2,$3,$4)",
    [userId,title,message,href || null]
  );
}

app.use("/api", createLicenceRouter({ pool, authenticate, requireRole, notify }));

app.get("/api/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true, service: "pharma-connect-api", database: "connected" });
}));

app.post("/api/auth/register", authLimiter, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const fullName = String(body.fullName || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const password = String(body.password || "");
  const businessName = String(body.businessName || "").trim();
  const role = body.role;
  const phone = String(body.phone || "").trim() || null;
  const city = String(body.city || "Meerut").trim();
  const language = String(body.language || "en");
  const drugLicenseNumber = String(body.drugLicenseNumber || "").trim();
  const allowedLanguages = ["en","hi","ur","bn","mr","gu","pa","ta","te","kn","ml","or","as"];

  if (!fullName || !email || !password || !businessName || !city) return res.status(400).json({ error: "Please complete all required fields." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (password.length < 10) return res.status(400).json({ error: "Use a password with at least 10 characters." });
  if (!["retailer","supplier"].includes(role)) return res.status(400).json({ error: "Choose a medical store or wholesaler account." });
  if (!allowedLanguages.includes(language)) return res.status(400).json({ error: "Choose a supported language." });

  const hash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const inserted = await client.query(
      "INSERT INTO users (email,phone,password_hash,full_name,role,preferred_language) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
      [email,phone,hash,fullName,role,language]
    );
    const user = inserted.rows[0];
    await client.query(
      "INSERT INTO business_profiles (user_id,business_name,drug_license_number,city) VALUES ($1,$2,$3,$4)",
      [user.id,businessName,drugLicenseNumber || null,city]
    );
    await client.query("COMMIT");
    setSession(res,user);
    return res.status(201).json({
      user: {
        ...safeUser(user),
        business: { name: businessName, city, drugLicenseNumber, verificationStatus: "pending" }
      }
    });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23505") return res.status(409).json({ error: "An account with this email or phone already exists." });
    throw error;
  } finally {
    client.release();
  }
}));

app.post("/api/auth/login", authLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!email || !password) return res.status(400).json({ error: "Enter your email and password." });
  const result = await pool.query("SELECT * FROM users WHERE email=$1", [email]);
  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(password,user.password_hash))) return res.status(401).json({ error: "Email or password is incorrect." });
  if (user.status === "suspended") return res.status(403).json({ error: "This account is suspended. Please contact support." });
  setSession(res,user);
  const full = await pool.query(
    "SELECT u.*,b.business_name,b.city,b.drug_license_number,b.verification_status FROM users u LEFT JOIN business_profiles b ON b.user_id=u.id WHERE u.id=$1",
    [user.id]
  );
  return res.json({ user: safeUser(full.rows[0]) });
}));

app.post("/api/auth/logout", (_req, res) => {
  res.clearCookie("pc_session", cookieOptions);
  res.json({ ok: true });
});
app.get("/api/auth/me", authenticate, (req, res) => res.json({ user: safeUser(req.user) }));

app.patch("/api/profile/language", authenticate, asyncRoute(async (req, res) => {
  const language = String(req.body?.language || "");
  const allowed = ["en","hi","ur","bn","mr","gu","pa","ta","te","kn","ml","or","as"];
  if (!allowed.includes(language)) return res.status(400).json({ error: "Choose a supported language." });
  await pool.query("UPDATE users SET preferred_language=$1,updated_at=NOW() WHERE id=$2",[language,req.user.id]);
  res.json({ ok:true, language });
}));

app.get("/api/overview", authenticate, asyncRoute(async (req, res) => {
  const id = req.user.id;
  if (req.user.role === "retailer") {
    const [requests,orders,suppliers] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM purchase_requests WHERE retailer_id=$1 AND status NOT IN ('cancelled','fulfilled')",[id]),
      pool.query("SELECT COUNT(*)::int AS count FROM orders WHERE retailer_id=$1 AND status NOT IN ('delivered','cancelled')",[id]),
      pool.query("SELECT COUNT(*)::int AS count FROM users u JOIN business_profiles b ON b.user_id=u.id WHERE u.role='supplier' AND u.status='active' AND b.verification_status='verified' AND lower(b.city)=lower($1)",[req.user.city || "Meerut"])
    ]);
    return res.json({ openRequests:requests.rows[0].count,activeOrders:orders.rows[0].count,verifiedSuppliers:suppliers.rows[0].count });
  }
  if (req.user.role === "supplier") {
    const [requests,quotes,orders] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS count FROM request_recipients rr JOIN purchase_requests r ON r.id=rr.request_id WHERE rr.supplier_id=$1 AND r.status IN ('open','partially_allocated')",[id]),
      pool.query("SELECT COUNT(*)::int AS count FROM quotations WHERE supplier_id=$1 AND status='submitted'",[id]),
      pool.query("SELECT COUNT(*)::int AS count FROM orders WHERE supplier_id=$1 AND status NOT IN ('delivered','cancelled')",[id])
    ]);
    return res.json({ newRequests:requests.rows[0].count,quotations:quotes.rows[0].count,activeOrders:orders.rows[0].count });
  }
  const [users,requests,orders] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS count FROM users WHERE status='pending_verification' AND role<>'admin'"),
    pool.query("SELECT COUNT(*)::int AS count FROM purchase_requests"),
    pool.query("SELECT COUNT(*)::int AS count FROM orders")
  ]);
  res.json({ pendingBusinesses:users.rows[0].count,requests:requests.rows[0].count,orders:orders.rows[0].count });
}));

app.get("/api/medicines", authenticate, asyncRoute(async (req, res) => {
  const q = String(req.query.q || "").trim();
  const result = await pool.query(
    "SELECT id,product_name,brand_name,salt,strength,dosage_form,pack_size,manufacturer FROM medicines " +
    "WHERE is_active=TRUE AND ($1='' OR product_name ILIKE $2 OR brand_name ILIKE $2 OR salt ILIKE $2) " +
    "ORDER BY product_name LIMIT 40",
    [q,"%" + q + "%"]
  );
  res.json({ medicines:result.rows });
}));

app.get("/api/suppliers", authenticate, asyncRoute(async (req, res) => {
  const result = await pool.query(
    "SELECT u.id,b.business_name,b.city FROM users u JOIN business_profiles b ON b.user_id=u.id " +
    "WHERE u.role='supplier' AND u.status='active' AND b.verification_status='verified' ORDER BY b.business_name LIMIT 100"
  );
  res.json({ suppliers:result.rows });
}));

app.post("/api/requests", authenticate, requireRole("retailer"), requireActive, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const items = body.items;
  if (!Array.isArray(items) || items.length < 1 || items.length > 100) return res.status(400).json({ error: "Add at least one medicine to your request." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const request = await client.query(
      "INSERT INTO purchase_requests (request_number,retailer_id,delivery_preference,notes) VALUES ($1,$2,$3,$4) RETURNING *",
      [requestNumber(),req.user.id,String(body.deliveryPreference || "As soon as available"),String(body.notes || "").slice(0,1000)]
    );
    for (const item of items) {
      const quantity = Number(item.quantity);
      if (!item.medicineId || !Number.isInteger(quantity) || quantity < 1) throw new Error("Each medicine needs a valid quantity.");
      await client.query(
        "INSERT INTO purchase_request_items (request_id,medicine_id,quantity) VALUES ($1,$2,$3)",
        [request.rows[0].id,item.medicineId,quantity]
      );
    }
    const recipients = await client.query(
      "SELECT u.id FROM users u JOIN business_profiles b ON b.user_id=u.id " +
      "WHERE u.role='supplier' AND u.status='active' AND b.verification_status='verified' AND lower(b.city)=lower($1)",
      [req.user.city || "Meerut"]
    );
    for (const supplier of recipients.rows) {
      await client.query("INSERT INTO request_recipients (request_id,supplier_id) VALUES ($1,$2) ON CONFLICT DO NOTHING",[request.rows[0].id,supplier.id]);
      await client.query(
        "INSERT INTO notifications (user_id,title,message,href) VALUES ($1,$2,$3,$4)",
        [supplier.id,"New medicine request","A medical store has requested medicines in your service area.","/requests"]
      );
    }
    await client.query("COMMIT");
    res.status(201).json({ request:request.rows[0],suppliersNotified:recipients.rowCount });
  } catch (error) {
    await client.query("ROLLBACK");
    if (error.code === "23503") return res.status(400).json({ error: "One of the selected medicines is not available in the catalogue." });
    if (error.message?.includes("valid quantity")) return res.status(400).json({ error:error.message });
    throw error;
  } finally { client.release(); }
}));

app.get("/api/requests", authenticate, asyncRoute(async (req, res) => {
  if (req.user.role === "supplier" && req.user.status !== "active") return res.status(403).json({ error: "Your business must be verified before viewing requests." });
  let result;
  if (req.user.role === "retailer") {
    result = await pool.query(
      "SELECT r.*,(SELECT COUNT(*)::int FROM purchase_request_items i WHERE i.request_id=r.id) AS item_count," +
      "(SELECT COUNT(*)::int FROM quotations q WHERE q.request_id=r.id) AS quote_count " +
      "FROM purchase_requests r WHERE r.retailer_id=$1 ORDER BY r.created_at DESC LIMIT 100",
      [req.user.id]
    );
  } else if (req.user.role === "supplier") {
    result = await pool.query(
      "SELECT r.*,u.full_name AS retailer_name,b.business_name AS retailer_business," +
      "(SELECT COUNT(*)::int FROM purchase_request_items i WHERE i.request_id=r.id) AS item_count," +
      "EXISTS(SELECT 1 FROM quotations q WHERE q.request_id=r.id AND q.supplier_id=$1) AS quoted " +
      "FROM request_recipients rr JOIN purchase_requests r ON r.id=rr.request_id " +
      "JOIN users u ON u.id=r.retailer_id LEFT JOIN business_profiles b ON b.user_id=u.id " +
      "WHERE rr.supplier_id=$1 AND r.status IN ('open','partially_allocated') ORDER BY r.created_at DESC LIMIT 100",
      [req.user.id]
    );
  } else {
    result = await pool.query(
      "SELECT r.*,u.full_name AS retailer_name,b.business_name AS retailer_business," +
      "(SELECT COUNT(*)::int FROM purchase_request_items i WHERE i.request_id=r.id) AS item_count " +
      "FROM purchase_requests r JOIN users u ON u.id=r.retailer_id LEFT JOIN business_profiles b ON b.user_id=u.id " +
      "ORDER BY r.created_at DESC LIMIT 200"
    );
  }
  res.json({ requests:result.rows });
}));

app.get("/api/requests/:id", authenticate, asyncRoute(async (req, res) => {
  const request = await pool.query(
    "SELECT r.*,u.full_name AS retailer_name,b.business_name AS retailer_business FROM purchase_requests r " +
    "JOIN users u ON u.id=r.retailer_id LEFT JOIN business_profiles b ON b.user_id=u.id WHERE r.id=$1",
    [req.params.id]
  );
  if (!request.rowCount) return res.status(404).json({ error: "Request not found." });
  const row = request.rows[0];
  if (req.user.role === "retailer" && row.retailer_id !== req.user.id) return res.status(403).json({ error: "You cannot view this request." });
  if (req.user.role === "supplier") {
    const access = await pool.query("SELECT 1 FROM request_recipients WHERE request_id=$1 AND supplier_id=$2",[row.id,req.user.id]);
    if (!access.rowCount) return res.status(403).json({ error: "This request was not shared with your business." });
  }
  const items = await pool.query(
    "SELECT i.id AS request_item_id,i.quantity,m.id AS medicine_id,m.product_name,m.brand_name,m.salt,m.strength,m.dosage_form,m.pack_size " +
    "FROM purchase_request_items i JOIN medicines m ON m.id=i.medicine_id WHERE i.request_id=$1 ORDER BY m.product_name",
    [row.id]
  );
  res.json({ request:row,items:items.rows });
}));

app.post("/api/requests/:id/quotations", authenticate, requireRole("supplier"), requireActive, asyncRoute(async (req, res) => {
  const body = req.body || {};
  if (!Array.isArray(body.items) || !body.items.length) return res.status(400).json({ error: "Add at least one available item to your quotation." });
  const deliveryCharge = Number(body.deliveryCharge || 0);
  if (!Number.isFinite(deliveryCharge) || deliveryCharge < 0) return res.status(400).json({ error: "Enter a valid delivery charge." });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const access = await client.query(
      "SELECT r.id FROM purchase_requests r JOIN request_recipients rr ON rr.request_id=r.id " +
      "WHERE r.id=$1 AND rr.supplier_id=$2 AND r.status IN ('open','partially_allocated') FOR UPDATE",
      [req.params.id,req.user.id]
    );
    if (!access.rowCount) throw new Error("This request is not available to your business.");
    const quotation = await client.query(
      "INSERT INTO quotations (request_id,supplier_id,delivery_charge,eta_text,notes,valid_until) " +
      "VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (request_id,supplier_id) DO UPDATE SET " +
      "delivery_charge=EXCLUDED.delivery_charge,eta_text=EXCLUDED.eta_text,notes=EXCLUDED.notes,valid_until=EXCLUDED.valid_until,updated_at=NOW() RETURNING *",
      [req.params.id,req.user.id,deliveryCharge,String(body.etaText || "To be confirmed").slice(0,100),String(body.notes || "").slice(0,500),body.validUntil || null]
    );
    await client.query("DELETE FROM quotation_items WHERE quotation_id=$1",[quotation.rows[0].id]);
    for (const item of body.items) {
      const qty = Number(item.quantityAvailable);
      const price = Number(item.unitPrice);
      if (!item.requestItemId || !Number.isInteger(qty) || qty < 0 || !Number.isFinite(price) || price < 0) throw new Error("Check the available quantity and price.");
      const requestItem = await client.query(
        "SELECT pri.id,pri.medicine_id FROM purchase_request_items pri WHERE pri.id=$1 AND pri.request_id=$2",
        [item.requestItemId,req.params.id]
      );
      if (!requestItem.rowCount) throw new Error("One of the medicine lines does not belong to this request.");
      const stock = await client.query(
        "SELECT COALESCE(SUM(available_qty),0)::int AS qty FROM inventory WHERE supplier_id=$1 AND medicine_id=$2",
        [req.user.id,requestItem.rows[0].medicine_id]
      );
      if (qty > Number(stock.rows[0].qty)) throw new Error("Quoted quantity cannot exceed the stock currently listed in your inventory.");
      await client.query(
        "INSERT INTO quotation_items (quotation_id,request_item_id,quantity_available,unit_price,notes) VALUES ($1,$2,$3,$4,$5)",
        [quotation.rows[0].id,item.requestItemId,qty,price,String(item.notes || "").slice(0,200)]
      );
    }
    await client.query("COMMIT");
    await notify((await pool.query("SELECT retailer_id FROM purchase_requests WHERE id=$1",[req.params.id])).rows[0].retailer_id,"New supplier quotation","A wholesaler has sent a quotation for your medicine request.","/requests");
    res.status(201).json({ quotation:quotation.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ error:error.message || "Unable to submit quotation." });
  } finally { client.release(); }
}));

app.get("/api/requests/:id/quotations", authenticate, requireRole("retailer"), asyncRoute(async (req, res) => {
  const owner = await pool.query("SELECT id FROM purchase_requests WHERE id=$1 AND retailer_id=$2",[req.params.id,req.user.id]);
  if (!owner.rowCount) return res.status(404).json({ error: "Request not found." });
  const result = await pool.query(
    "SELECT q.id,q.supplier_id,q.delivery_charge,q.eta_text,q.valid_until,q.notes,q.created_at,b.business_name,b.city," +
    "COALESCE(json_agg(json_build_object('requestItemId',qi.request_item_id,'quantityAvailable',qi.quantity_available,'requestedQuantity',pri.quantity,'unitPrice',qi.unit_price,'notes',qi.notes)) " +
    "FILTER (WHERE qi.id IS NOT NULL),'[]') AS items FROM quotations q JOIN business_profiles b ON b.user_id=q.supplier_id " +
    "LEFT JOIN quotation_items qi ON qi.quotation_id=q.id LEFT JOIN purchase_request_items pri ON pri.id=qi.request_item_id WHERE q.request_id=$1 GROUP BY q.id,b.business_name,b.city ORDER BY q.created_at DESC",
    [req.params.id]
  );
  const quotes = result.rows.map((q) => ({
    ...q, deliveryCharge:Number(q.delivery_charge),
    items:q.items.map((i) => ({ ...i,unitPrice:Number(i.unitPrice),quantityAvailable:Number(i.quantityAvailable) }))
  }));
  res.json({ quotations:rankSupplierQuotes(quotes) });
}));

app.post("/api/requests/:id/allocate", authenticate, requireRole("retailer"), requireActive, asyncRoute(async (req, res) => {
  const allocations = req.body?.allocations;
  if (!Array.isArray(allocations) || !allocations.length) return res.status(400).json({ error: "Select at least one supplier." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const request = await client.query(
      "SELECT * FROM purchase_requests WHERE id=$1 AND retailer_id=$2 FOR UPDATE",
      [req.params.id,req.user.id]
    );
    if (!request.rowCount) throw new Error("Request not found.");
    const created = [];
    for (const allocation of allocations) {
      if (!Array.isArray(allocation.items) || !allocation.items.length) continue;
      const quotation = await client.query(
        "SELECT q.*,b.business_name FROM quotations q JOIN business_profiles b ON b.user_id=q.supplier_id " +
        "WHERE q.id=$1 AND q.request_id=$2 AND q.status='submitted' FOR UPDATE",
        [allocation.quotationId,req.params.id]
      );
      if (!quotation.rowCount) throw new Error("A selected quotation is no longer available.");
      const qItems = await client.query(
        "SELECT qi.request_item_id,qi.quantity_available,qi.unit_price,pri.medicine_id,pri.quantity AS requested_quantity " +
        "FROM quotation_items qi JOIN purchase_request_items pri ON pri.id=qi.request_item_id WHERE qi.quotation_id=$1",
        [allocation.quotationId]
      );
      const allowed = new Map(qItems.rows.map((item) => [item.request_item_id,item]));
      let total = 0;
      const prepared = [];
      for (const chosen of allocation.items) {
        const source = allowed.get(chosen.requestItemId);
        const selectedQty = Number(chosen.quantity);
        if (!source || !Number.isInteger(selectedQty) || selectedQty < 1) throw new Error("Enter a valid quantity for every selected medicine.");
        const already = await client.query(
          "SELECT COALESCE(SUM(oi.quantity),0)::int AS qty FROM order_items oi JOIN orders o ON o.id=oi.order_id " +
          "WHERE o.parent_request_id=$1 AND oi.request_item_id=$2 AND o.status<>'cancelled'",
          [req.params.id,chosen.requestItemId]
        );
        const remainingQty = Number(source.requested_quantity) - Number(already.rows[0].qty);
        const qty = Math.min(selectedQty,remainingQty);
        if (qty < 1) throw new Error("The requested quantity for this medicine has already been allocated.");
        if (qty > Number(source.quantity_available)) throw new Error("The selected quantity exceeds the supplier's quoted availability.");
        const stock = await client.query(
          "SELECT id,available_qty,batch_number,expiry_date FROM inventory WHERE supplier_id=$1 AND medicine_id=$2 AND available_qty>0 " +
          "ORDER BY expiry_date ASC NULLS LAST,updated_at ASC FOR UPDATE",
          [quotation.rows[0].supplier_id,source.medicine_id]
        );
        const totalStock = stock.rows.reduce((sum,row) => sum + Number(row.available_qty),0);
        if (totalStock < qty) throw new Error("A supplier's available stock has changed. Please request an updated quotation.");
        total += qty * Number(source.unit_price);
        prepared.push({ source,qty,stock:stock.rows });
      }
      const createdOrder = await client.query(
        "INSERT INTO orders (parent_request_id,order_number,retailer_id,supplier_id,status,delivery_charge,total_amount) " +
        "VALUES ($1,$2,$3,$4,'placed',$5,$6) RETURNING *",
        [req.params.id,orderNumber(),req.user.id,quotation.rows[0].supplier_id,quotation.rows[0].delivery_charge,total + Number(quotation.rows[0].delivery_charge)]
      );
      for (const item of prepared) {
        let remaining = item.qty;
        for (const stockRow of item.stock) {
          if (remaining <= 0) break;
          const take = Math.min(remaining,Number(stockRow.available_qty));
          if (take <= 0) continue;
          await client.query("UPDATE inventory SET available_qty=available_qty-$1,updated_at=NOW() WHERE id=$2",[take,stockRow.id]);
          await client.query(
            "INSERT INTO order_items (order_id,request_item_id,medicine_id,inventory_id,quantity,unit_price,batch_number,expiry_date) " +
            "VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
            [createdOrder.rows[0].id,item.source.request_item_id,item.source.medicine_id,stockRow.id,take,item.source.unit_price,stockRow.batch_number,stockRow.expiry_date]
          );
          remaining -= take;
        }
        if (remaining > 0) throw new Error("Stock changed while preparing the order. Please try again.");
      }
      await client.query("UPDATE request_recipients SET status='order_placed' WHERE request_id=$1 AND supplier_id=$2",[req.params.id,quotation.rows[0].supplier_id]);
      await client.query("INSERT INTO notifications (user_id,title,message,href) VALUES ($1,$2,$3,$4)",
        [quotation.rows[0].supplier_id,"New purchase order","You have received order " + createdOrder.rows[0].order_number + ".","/orders"]);
      created.push(createdOrder.rows[0]);
    }
    if (!created.length) throw new Error("No valid supplier allocation was provided.");
    const completion = await client.query(
      "SELECT BOOL_AND(COALESCE(a.allocated,0)>=pri.quantity) AS fulfilled FROM purchase_request_items pri " +
      "LEFT JOIN (SELECT oi.request_item_id,SUM(oi.quantity)::int AS allocated FROM order_items oi " +
      "JOIN orders o ON o.id=oi.order_id WHERE o.parent_request_id=$1 AND o.status<>'cancelled' GROUP BY oi.request_item_id) a " +
      "ON a.request_item_id=pri.id WHERE pri.request_id=$1",
      [req.params.id]
    );
    const nextStatus = completion.rows[0]?.fulfilled ? "fulfilled" : "partially_allocated";
    await client.query("UPDATE purchase_requests SET status=$1,updated_at=NOW() WHERE id=$2",[nextStatus,req.params.id]);
    await client.query("COMMIT");
    res.status(201).json({ orders:created });
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(error.message === "Request not found." ? 404 : 400).json({ error:error.message || "Unable to create supplier orders." });
  } finally { client.release(); }
}));

app.get("/api/orders", authenticate, asyncRoute(async (req, res) => {
  const where = req.user.role === "admin" ? "TRUE" : req.user.role === "supplier" ? "o.supplier_id=$1" : "o.retailer_id=$1";
  const values = req.user.role === "admin" ? [] : [req.user.id];
  const result = await pool.query(
    "SELECT o.*,rb.business_name AS retailer_business,sb.business_name AS supplier_business," +
    "COALESCE(json_agg(json_build_object('requestItemId',oi.request_item_id,'medicineId',oi.medicine_id,'productName',m.product_name,'strength',m.strength,'packSize',m.pack_size,'quantity',oi.quantity,'unitPrice',oi.unit_price,'batchNumber',oi.batch_number,'expiryDate',oi.expiry_date)) " +
    "FILTER (WHERE oi.id IS NOT NULL),'[]') AS items " +
    "FROM orders o LEFT JOIN business_profiles rb ON rb.user_id=o.retailer_id " +
    "LEFT JOIN business_profiles sb ON sb.user_id=o.supplier_id LEFT JOIN order_items oi ON oi.order_id=o.id " +
    "LEFT JOIN medicines m ON m.id=oi.medicine_id WHERE " + where +
    " GROUP BY o.id,rb.business_name,sb.business_name ORDER BY o.created_at DESC LIMIT 150",
    values
  );
  res.json({ orders:result.rows });
}));

app.patch("/api/orders/:id/status", authenticate, requireRole("supplier"), requireActive, asyncRoute(async (req, res) => {
  const allowed = ["preparing","dispatched","out_for_delivery","delivered","cancelled"];
  const status = req.body?.status;
  if (!allowed.includes(status)) return res.status(400).json({ error: "Choose a valid order status." });
  const updated = await pool.query(
    "UPDATE orders SET status=$1,updated_at=NOW() WHERE id=$2 AND supplier_id=$3 RETURNING *",
    [status,req.params.id,req.user.id]
  );
  if (!updated.rowCount) return res.status(404).json({ error: "Order not found." });
  await notify(updated.rows[0].retailer_id,"Order update","Your order " + updated.rows[0].order_number + " is now " + status.replaceAll("_"," ") + ".","/orders");
  res.json({ order:updated.rows[0] });
}));

app.post("/api/orders/:id/confirm-receipt", authenticate, requireRole("retailer"), requireActive, asyncRoute(async (req, res) => {
  const updated = await pool.query(
    "UPDATE orders SET status='delivered',updated_at=NOW() WHERE id=$1 AND retailer_id=$2 AND status IN ('dispatched','out_for_delivery') RETURNING *",
    [req.params.id,req.user.id]
  );
  if (!updated.rowCount) return res.status(400).json({ error: "This order cannot be marked as received yet." });
  res.json({ order:updated.rows[0] });
}));

app.get("/api/inventory", authenticate, requireRole("supplier"), asyncRoute(async (req, res) => {
  const result = await pool.query(
    "SELECT i.*,m.product_name,m.brand_name,m.strength,m.dosage_form,m.pack_size " +
    "FROM inventory i JOIN medicines m ON m.id=i.medicine_id WHERE i.supplier_id=$1 ORDER BY m.product_name,i.expiry_date",
    [req.user.id]
  );
  res.json({ inventory:result.rows });
}));

app.post("/api/inventory", authenticate, requireRole("supplier"), requireActive, asyncRoute(async (req, res) => {
  const body = req.body || {};
  const qty = Number(body.availableQty);
  const price = Number(body.unitPrice);
  if (!body.medicineId || !Number.isInteger(qty) || qty < 0 || !Number.isFinite(price) || price < 0) return res.status(400).json({ error: "Enter a medicine, valid quantity, and valid price." });
  const result = await pool.query(
    "INSERT INTO inventory (supplier_id,medicine_id,available_qty,unit_price,min_order_qty,batch_number,expiry_date) " +
    "VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (supplier_id,medicine_id,batch_number) DO UPDATE SET " +
    "available_qty=EXCLUDED.available_qty,unit_price=EXCLUDED.unit_price,min_order_qty=EXCLUDED.min_order_qty," +
    "expiry_date=EXCLUDED.expiry_date,updated_at=NOW() RETURNING *",
    [req.user.id,body.medicineId,qty,price,Math.max(1,Number(body.minOrderQty || 1)),String(body.batchNumber || "UNSPECIFIED"),body.expiryDate || null]
  );
  res.status(201).json({ inventory:result.rows[0] });
}));

app.get("/api/notifications", authenticate, asyncRoute(async (req, res) => {
  const result = await pool.query("SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50",[req.user.id]);
  res.json({ notifications:result.rows });
}));
app.patch("/api/notifications/:id/read", authenticate, asyncRoute(async (req, res) => {
  await pool.query("UPDATE notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2",[req.params.id,req.user.id]);
  res.json({ ok:true });
}));

app.get("/api/admin/users", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
  const result = await pool.query(
    "SELECT u.id,u.full_name,u.email,u.phone,u.role,u.status,u.created_at,b.business_name,b.city,b.drug_license_number,b.verification_status " +
    "FROM users u LEFT JOIN business_profiles b ON b.user_id=u.id WHERE u.role<>'admin' " +
    "ORDER BY CASE WHEN u.status='pending_verification' THEN 0 ELSE 1 END,u.created_at DESC LIMIT 200"
  );
  res.json({ users:result.rows });
}));

app.patch("/api/admin/users/:id/status", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
  const status = req.body?.status;
  if (!["active","pending_verification","suspended"].includes(status)) return res.status(400).json({ error: "Choose a valid account status." });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (status === "active") {
      const verified = await client.query(
        "SELECT id FROM licence_submissions WHERE user_id=$1 AND status='verified' " +
        "AND verification_source IN ('up_fsda_directory','ondls','authority_confirmation') " +
        "AND COALESCE(verification_reference,'')<>'' ORDER BY submitted_at DESC LIMIT 1",
        [req.params.id]
      );
      if (!verified.rowCount) {
        throw new Error("A business can only be activated after an official-source licence review is recorded in the Licence Verification Centre.");
      }
    }
    const result = await client.query("UPDATE users SET status=$1,updated_at=NOW() WHERE id=$2 AND role<>'admin' RETURNING id",[status,req.params.id]);
    if (!result.rowCount) throw new Error("Business account not found.");
    const verification = status === "active" ? "verified" : status === "suspended" ? "rejected" : "pending";
    await client.query("UPDATE business_profiles SET verification_status=$1,updated_at=NOW() WHERE user_id=$2",[verification,req.params.id]);
    await client.query("COMMIT");
    await notify(req.params.id,"Business account update","Your business account status is now " + status.replaceAll("_"," ") + ".",null);
    res.json({ ok:true });
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ error:error.message });
  } finally { client.release(); }
}));

app.post("/api/admin/medicines", authenticate, requireRole("admin"), asyncRoute(async (req, res) => {
  const b = req.body || {};
  if (!String(b.productName || "").trim() || !String(b.strength || "").trim() || !String(b.dosageForm || "").trim() || !String(b.packSize || "").trim()) {
    return res.status(400).json({ error: "Medicine name, strength, dosage form, and pack size are required." });
  }
  const result = await pool.query(
    "INSERT INTO medicines (product_name,brand_name,salt,strength,dosage_form,pack_size,manufacturer,regulatory_category,product_code) " +
    "VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *",
    [b.productName.trim(),String(b.brandName || "").trim() || null,String(b.salt || "").trim() || null,b.strength.trim(),b.dosageForm.trim(),b.packSize.trim(),String(b.manufacturer || "").trim() || null,String(b.regulatoryCategory || "").trim() || null,String(b.productCode || "").trim() || null]
  );
  res.status(201).json({ medicine:result.rows[0] });
}));

app.post("/api/complaints", authenticate, asyncRoute(async (req, res) => {
  const subject = String(req.body?.subject || "").trim();
  const message = String(req.body?.message || "").trim();
  const orderId = req.body?.orderId || null;
  if (!subject || !message) return res.status(400).json({ error: "Enter a subject and describe the problem." });
  if (orderId) {
    const access = await pool.query("SELECT id FROM orders WHERE id=$1 AND (retailer_id=$2 OR supplier_id=$2)",[orderId,req.user.id]);
    if (!access.rowCount && req.user.role !== "admin") return res.status(404).json({ error: "Order not found." });
  }
  const result = await pool.query(
    "INSERT INTO complaints (user_id,order_id,subject,message) VALUES ($1,$2,$3,$4) RETURNING *",
    [req.user.id,orderId,subject.slice(0,160),message.slice(0,2000)]
  );
  res.status(201).json({ complaint:result.rows[0] });
}));

const clientRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../dist");
app.use(express.static(clientRoot));
app.get("/{*splat}",(req,res,next)=>{
  if (req.path.startsWith("/api/")) return next();
  res.sendFile(path.join(clientRoot,"index.html"),(error)=>{ if(error) next(error); });
});
app.use((error,_req,res,_next)=>{
  console.error("Request error:",error.message);
  if (res.headersSent) return;
  res.status(500).json({ error:"Something went wrong. Please try again." });
});

await ensureSchema();
const runLicenceReminders = async () => {
  try {
    const sent = await sendLicenceReminders(pool);
    if (sent) console.log("Sent " + sent + " drug licence re-check reminders.");
  } catch (error) {
    console.error("Licence reminder run failed:", error.message);
  }
};
await runLicenceReminders();
const licenceReminderInterval = setInterval(runLicenceReminders, 24 * 60 * 60 * 1000);
licenceReminderInterval.unref?.();
app.listen(PORT,()=>console.log("Pharma Connect is running on port " + PORT));
