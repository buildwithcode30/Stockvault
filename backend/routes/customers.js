const express = require('express');
const router = express.Router();
const db = require('../db/init');

router.get('/', (req, res) => {
  const search = String(req.query.search || '').trim();
  const payment = String(req.query.payment || 'all').trim();
  const amount = String(req.query.amount || 'all').trim();
  const like = `%${search}%`;
  const conditions = [];
  if (payment === 'due') conditions.push('total_due > 0.009');
  else if (payment === 'paid') conditions.push('bill_count > 0 AND total_due <= 0.009');
  else if (payment === 'no_bills') conditions.push('bill_count = 0');

  if (amount === 'under_5000') conditions.push('total_billed < 5000');
  else if (amount === '5000_10000') conditions.push('total_billed >= 5000 AND total_billed <= 10000');
  else if (amount === '10000_25000') conditions.push('total_billed > 10000 AND total_billed <= 25000');
  else if (amount === '25000_50000') conditions.push('total_billed > 25000 AND total_billed <= 50000');
  else if (amount === '50000_100000') conditions.push('total_billed > 50000 AND total_billed <= 100000');
  else if (amount === 'above_100000') conditions.push('total_billed > 100000');

  const having = conditions.length ? `HAVING ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT c.*, COUNT(s.sale_id) AS bill_count,
           COALESCE(SUM(CASE WHEN s.grand_total > 0 THEN s.grand_total ELSE s.total_amount END), 0) AS total_billed,
           COALESCE(SUM(s.paid_amount), 0) AS total_paid,
           COALESCE(SUM(s.balance_due), 0) AS total_due,
           MAX(s.sale_date) AS last_purchase
    FROM customers c LEFT JOIN sales s ON s.customer_id = c.customer_id
    WHERE (? = '' OR c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.gst_number LIKE ?)
    GROUP BY c.customer_id ${having}
    ORDER BY total_due DESC, c.name
  `;
  res.json(db.prepare(sql).all(search, like, like, like, like));
});

router.get('/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE customer_id=?').get(req.params.id);
  if (!customer) return res.status(404).json({ error: 'Customer not found' });
  const bills = db.prepare(`
    SELECT sale_id, invoice_no, total_amount, grand_total, paid_amount, balance_due,
           payment_status, payment_method, sale_date
    FROM sales WHERE customer_id=? ORDER BY sale_date DESC
  `).all(req.params.id);
  res.json({ ...customer, bills });
});

router.post('/', (req, res) => {
  const { name, phone, email, address, gst_number } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Customer name is required' });
  const info = db.prepare(`INSERT INTO customers (name, phone, email, address, gst_number) VALUES (?, ?, ?, ?, ?)`)
    .run(name.trim(), phone || null, email || null, address || null, gst_number || null);
  res.status(201).json(db.prepare('SELECT * FROM customers WHERE customer_id=?').get(info.lastInsertRowid));
});

router.put('/:id', (req, res) => {
  const { name, phone, email, address, gst_number } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Customer name is required' });
  const info = db.prepare(`UPDATE customers SET name=?, phone=?, email=?, address=?, gst_number=?, updated_at=CURRENT_TIMESTAMP WHERE customer_id=?`)
    .run(name.trim(), phone || null, email || null, address || null, gst_number || null, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Customer not found' });
  res.json(db.prepare('SELECT * FROM customers WHERE customer_id=?').get(req.params.id));
});

module.exports = router;
