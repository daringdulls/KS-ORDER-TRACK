const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));

// Early diagnostic logs
console.log('[server] starting initialization...');

// Serve frontend static files
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// Serve uploaded images
const uploadsPath = path.join(__dirname, 'uploads');
app.use('/uploads', express.static(uploadsPath));

// Multer setup for uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const type = req.body.type || 'misc';
    const dir = path.join(uploadsPath, type);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: function (req, file, cb) {
    // sanitize name
    const base = (req.body.name || Date.now()).toString().replace(/[^a-z0-9\-_.]/gi, '_');
    const ext = path.extname(file.originalname) || '';
    cb(null, base + ext);
  }
});
const upload = multer({ storage });

// Helper: read or create orders.json
const ordersFile = path.join(__dirname, 'orders.json');
function ensureOrdersFile() {
  if (!fs.existsSync(ordersFile)) {
    fs.writeFileSync(ordersFile, '[]', 'utf8');
  }
}

// Log orders file path for debugging
console.log('[server] orders file ->', ordersFile);

function readOrders() {
  ensureOrdersFile();
  try {
    const raw = fs.readFileSync(ordersFile, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (err) {
    console.error('Error reading orders.json', err);
    return [];
  }
}

// Read config (dropdowns, images)
const configFile = path.join(__dirname, 'config.json');
function readConfig() {
  try {
    const raw = fs.readFileSync(configFile, 'utf8');
    return JSON.parse(raw || '{}');
  } catch (err) {
    console.error('[server] Error reading config.json', err);
    return {};
  }
}
function writeConfig(cfg) {
  try { fs.writeFileSync(configFile, JSON.stringify(cfg, null, 2), 'utf8'); return true; } catch (err) { console.error('[server] Error writing config.json', err); return false; }
}

function writeOrders(arr) {
  fs.writeFileSync(ordersFile, JSON.stringify(arr, null, 2), 'utf8');
}

// API: GET /api/init
app.get('/api/init', (req, res) => {
  const cfg = readConfig();
  // Provide defaults if missing
  const data = {
    jerseyTypes: cfg.jerseyTypes || [],
    sleeveTypes: cfg.sleeveTypes || [],
    shortsOptions: cfg.shortsOptions || [],
    neckTypes: cfg.neckTypes || [],
    fabrics: cfg.fabrics || [],
    printCuts: cfg.printCuts || [],
    images: cfg.images || {},
    termsText: cfg.termsText || ''
  };
  res.json(data);
});

console.log('[server] /api/init route configured');

// Helper: generate order id
function generateOrderId() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const y = now.getFullYear();
  const m = pad(now.getMonth() + 1);
  const d = pad(now.getDate());
  const hh = pad(now.getHours());
  const mm = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  const short = uuidv4().split('-')[0];
  return `ORD-${y}${m}${d}${hh}${mm}${ss}-${short}`;
}

// API: POST /api/save-order
app.post('/api/save-order', (req, res) => {
  const { summary, items, options, termsAccepted } = req.body || {};

  if (!termsAccepted) {
    return res.status(400).json({ success: false, message: 'Terms must be accepted' });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: 'No items provided' });
  }

  const orderId = generateOrderId();
  const order = {
    orderId,
    timestamp: new Date().toISOString(),
    status: 'Pending',
    summary: summary || {},
    items: items || [],
    options: options || {}
  };

  try {
    const orders = readOrders();
    orders.push(order);
    writeOrders(orders);

    const pdfUrl = ''; // placeholder

    res.json({ success: true, orderId, totalItems: order.items.length, pdfUrl });
  } catch (err) {
    console.error('Error saving order', err);
    res.status(500).json({ success: false, message: 'Failed to save order' });
  }
});

// Config endpoints for admin
app.get('/api/config', (req, res) => {
  const cfg = readConfig();
  res.json({ success: true, config: cfg });
});

app.post('/api/config', (req, res) => {
  const newCfg = req.body || {};
  const ok = writeConfig(newCfg);
  if (!ok) return res.status(500).json({ success: false, message: 'Failed to write config' });
  res.json({ success: true, config: newCfg });
});

// Upload image for a type and name
app.post('/api/upload-image', upload.single('file'), (req, res) => {
  try {
    const type = req.body.type || 'misc';
    const name = req.body.name || '';
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const relative = `/uploads/${type}/${req.file.filename}`;
    const cfg = readConfig();
    if (!cfg.images) cfg.images = {};
    if (!cfg.images[type]) cfg.images[type] = {};
    if (name) cfg.images[type][name] = relative;
    writeConfig(cfg);
    res.json({ success: true, url: relative });
  } catch (err) {
    console.error('[server] upload error', err);
    res.status(500).json({ success: false, message: 'Upload failed' });
  }
});

console.log('[server] /api/save-order route configured');

// Admin: list orders
app.get('/api/orders', (req, res) => {
  const orders = readOrders();
  res.json({ success: true, orders });
});

// Admin: get single order
app.get('/api/orders/:id', (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).json({ success: false, message: 'Not found' });
  res.json({ success: true, order });
});

// Admin: update order status
app.post('/api/orders/:id/status', (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ success: false, message: 'Status required' });

  const orders = readOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

  order.status = status;
  writeOrders(orders);

  res.json({ success: true, status: order.status });
});

// API: GET /api/orders/:id/pdf
app.get('/api/orders/:id/pdf', (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).send('Order not found');

  const doc = new PDFDocument();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename=order-${order.orderId}.pdf`);

  doc.pipe(res);

  doc.fontSize(20).text('Kingsports Order Receipt', { align: 'center' });
  doc.moveDown();
  doc.fontSize(12).text(`Order ID: ${order.orderId}`);
  doc.text(`Date: ${new Date(order.timestamp).toLocaleString()}`);
  doc.text(`Status: ${order.status}`);
  doc.moveDown();

  if (order.summary) {
    doc.text(`Team Name: ${order.summary.teamName || 'N/A'}`);
    doc.text(`Contact: ${order.summary.contactName || 'N/A'} (${order.summary.contactNumber || 'N/A'})`);
    doc.text(`Email: ${order.summary.email || 'N/A'}`);
  }
  doc.moveDown();

  doc.fontSize(14).text('Items:', { underline: true });
  doc.moveDown(0.5);

  (order.items || []).forEach((item, i) => {
    doc.fontSize(12).text(`${i + 1}. ${item.type || 'Item'} - Qty: ${item.quantity || 1}`);
    doc.fontSize(10).text(`   Details: ${item.details || ''}`);
    if (item.name) doc.text(`   Name: ${item.name}`);
    if (item.number) doc.text(`   Number: ${item.number}`);
    if (item.size) doc.text(`   Size: ${item.size}`);
    doc.moveDown(0.5);
  });

  doc.end();
});

// API: GET /api/orders/:id/excel
app.get('/api/orders/:id/excel', async (req, res) => {
  const orders = readOrders();
  const order = orders.find(o => o.orderId === req.params.id);
  if (!order) return res.status(404).send('Order not found');

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Order Details');

  sheet.columns = [
    { header: 'Field', key: 'field', width: 20 },
    { header: 'Value', key: 'value', width: 40 }
  ];

  sheet.addRow({ field: 'Order ID', value: order.orderId });
  sheet.addRow({ field: 'Date', value: new Date(order.timestamp).toLocaleString() });
  sheet.addRow({ field: 'Status', value: order.status });

  if (order.summary) {
    sheet.addRow({ field: 'Team Name', value: order.summary.teamName });
    sheet.addRow({ field: 'Contact Name', value: order.summary.contactName });
    sheet.addRow({ field: 'Contact Number', value: order.summary.contactNumber });
    sheet.addRow({ field: 'Email', value: order.summary.email });
  }

  sheet.addRow({});
  sheet.addRow({ field: 'Items', value: '' });

  const itemSheet = workbook.addWorksheet('Items');
  itemSheet.columns = [
    { header: 'Type', key: 'type', width: 15 },
    { header: 'Name', key: 'name', width: 20 },
    { header: 'Number', key: 'number', width: 10 },
    { header: 'Size', key: 'size', width: 10 },
    { header: 'Quantity', key: 'quantity', width: 10 },
    { header: 'Details', key: 'details', width: 30 }
  ];

  (order.items || []).forEach(item => {
    itemSheet.addRow({
      type: item.type,
      name: item.name,
      number: item.number,
      size: item.size,
      quantity: item.quantity,
      details: item.details
    });
  });

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=order-${order.orderId}.xlsx`);

  await workbook.xlsx.write(res);
  res.end();
});

// Global error handlers to surface synchronous/asynchronous crashes
process.on('uncaughtException', (err) => {
  console.error('[server] Uncaught Exception:', err);
});
process.on('unhandledRejection', (reason, promise) => {
  console.error('[server] Unhandled Rejection at:', promise, 'reason:', reason);
});

app.listen(PORT, () => {
  console.log(`Server started on http://localhost:${PORT}`);
});

console.log('[server] listen called, waiting for connections...');
