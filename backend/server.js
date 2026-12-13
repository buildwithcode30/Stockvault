const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { router: itemsRouter } = require('./routes/items');
const metaRouter = require('./routes/meta');
const salesRouter = require('./routes/sales');
const notificationsRouter = require('./routes/notifications');
const dashboardRouter = require('./routes/dashboard');
const customersRouter = require('./routes/customers');
const remindersRouter = require('./routes/reminders');
const purchasesRouter = require('./routes/purchases');
const paymentsRouter = require('./routes/payments');
const reportsRouter = require('./routes/reports');
const aiRouter = require('./routes/ai');

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '20mb' }));

// Publicly accessible invoice PDFs. For internet sharing, set PUBLIC_BASE_URL
// to your deployed backend URL, e.g. https://wms.example.com.
const INVOICE_DIR = path.join(__dirname, 'public', 'invoices');
fs.mkdirSync(INVOICE_DIR, { recursive: true });
app.use('/invoices', express.static(INVOICE_DIR, {
  setHeaders: (res) => res.setHeader('Content-Disposition', 'inline')
}));

app.post('/api/invoices/pdf', (req, res) => {
  try {
    const invoiceNo = String(req.body.invoice_no || '').trim();
    const pdfBase64 = String(req.body.pdf_base64 || '');
    if (!invoiceNo || !pdfBase64) {
      return res.status(400).json({ error: 'invoice_no and pdf_base64 are required' });
    }
    const safeName = invoiceNo.replace(/[^A-Za-z0-9_-]/g, '_');
    const cleanBase64 = pdfBase64.replace(/^data:application\/pdf;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length < 5 || buffer.subarray(0, 5).toString() !== '%PDF-') {
      return res.status(400).json({ error: 'Invalid PDF data' });
    }
    if (buffer.length > 15 * 1024 * 1024) {
      return res.status(413).json({ error: 'PDF is too large' });
    }
    const filename = `${safeName}.pdf`;
    fs.writeFileSync(path.join(INVOICE_DIR, filename), buffer);
    const configuredBase = String(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
    const detectedBase = `${req.protocol}://${req.get('host')}`;
    const url = `${configuredBase || detectedBase}/invoices/${encodeURIComponent(filename)}`;
    res.json({ success: true, filename, url });
  } catch (error) {
    console.error('Invoice PDF save failed:', error);
    res.status(500).json({ error: 'Unable to save invoice PDF' });
  }
});

// API routes
app.use('/api/items', itemsRouter);
app.use('/api', metaRouter); // /api/categories, /api/suppliers
app.use('/api/sales', salesRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/customers', customersRouter);
app.use('/api/reminders', remindersRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/payments', paymentsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/ai', aiRouter);

// Serve the frontend
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');
app.use(express.static(FRONTEND_DIR));
app.get('/{*splat}', (req, res) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(FRONTEND_DIR, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n  StockVault Warehouse Management System`);
  console.log(`  Server running at http://localhost:${PORT}\n`);
});
