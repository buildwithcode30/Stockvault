const express = require('express');
const router = express.Router();
const db = require('../db/init');

router.get('/', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT p.*, c.name AS customer_name, s.name AS supplier_name,
             sa.invoice_no AS sale_invoice, pu.invoice_number AS purchase_invoice
      FROM payments p
      LEFT JOIN customers c ON c.customer_id = p.customer_id
      LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id
      LEFT JOIN sales sa ON sa.sale_id = p.sale_id
      LEFT JOIN purchases pu ON pu.purchase_id = p.purchase_id
      ORDER BY date(p.payment_date) DESC, p.payment_id DESC
    `).all();
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/dues', (req, res) => {
  try {
    const customers = db.prepare(`
      SELECT sale_id, invoice_no AS invoice_number, customer_name, customer_phone,
             CASE WHEN grand_total > 0 THEN grand_total ELSE total_amount END AS grand_total,
             paid_amount, balance_due, due_date
      FROM sales
      WHERE balance_due > 0.009
      ORDER BY CASE WHEN due_date IS NULL THEN 1 ELSE 0 END, date(due_date), sale_id DESC
    `).all();
    const suppliers = db.prepare(`
      SELECT p.purchase_id, p.invoice_number, s.name AS supplier_name,
             p.grand_total, p.paid_amount, p.balance_due, p.purchase_date
      FROM purchases p
      LEFT JOIN suppliers s ON s.supplier_id = p.supplier_id
      WHERE p.balance_due > 0.009
      ORDER BY date(p.purchase_date), p.purchase_id DESC
    `).all();
    const summary = {
      customer_due: customers.reduce((sum, x) => sum + Number(x.balance_due || 0), 0),
      supplier_due: suppliers.reduce((sum, x) => sum + Number(x.balance_due || 0), 0),
      customer_invoices: customers.length,
      supplier_invoices: suppliers.length,
      received_total: db.prepare("SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE party_type='customer'").get().v,
      paid_total: db.prepare("SELECT COALESCE(SUM(amount),0) AS v FROM payments WHERE party_type='supplier'").get().v
    };
    res.json({ customers, suppliers, summary });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', (req, res) => {
  const { party_type, sale_id, purchase_id, amount, payment_method='Cash', payment_date, reference, notes } = req.body;
  const amt = Number(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'Enter a valid payment amount' });
  try {
    const tx = db.transaction(() => {
      if (party_type === 'customer') {
        const x = db.prepare('SELECT * FROM sales WHERE sale_id=?').get(sale_id);
        if (!x) throw new Error('Sale not found');
        const accepted = Math.min(amt, Number(x.balance_due || 0));
        if (accepted <= 0) throw new Error('This invoice is already fully paid');
        const grand = x.grand_total > 0 ? x.grand_total : x.total_amount;
        const paid = Math.min(grand, Number(x.paid_amount || 0) + accepted);
        const bal = Math.max(0, grand - paid);
        const status = bal <= 0.009 ? 'paid' : 'partial';
        db.prepare('UPDATE sales SET paid_amount=?, balance_due=?, payment_status=? WHERE sale_id=?').run(paid, bal, status, sale_id);
        return db.prepare(`INSERT INTO payments(party_type,customer_id,sale_id,amount,payment_method,payment_date,reference,notes) VALUES('customer',?,?,?,?,?,?,?)`)
          .run(x.customer_id, sale_id, accepted, payment_method, payment_date || new Date().toISOString().slice(0,10), reference || null, notes || null).lastInsertRowid;
      }
      if (party_type === 'supplier') {
        const x = db.prepare('SELECT * FROM purchases WHERE purchase_id=?').get(purchase_id);
        if (!x) throw new Error('Purchase not found');
        const accepted = Math.min(amt, Number(x.balance_due || 0));
        if (accepted <= 0) throw new Error('This purchase is already fully paid');
        const paid = Math.min(x.grand_total, Number(x.paid_amount || 0) + accepted);
        const bal = Math.max(0, x.grand_total - paid);
        const status = bal <= 0.009 ? 'paid' : 'partial';
        db.prepare('UPDATE purchases SET paid_amount=?, balance_due=?, payment_status=? WHERE purchase_id=?').run(paid, bal, status, purchase_id);
        return db.prepare(`INSERT INTO payments(party_type,supplier_id,purchase_id,amount,payment_method,payment_date,reference,notes) VALUES('supplier',?,?,?,?,?,?,?)`)
          .run(x.supplier_id, purchase_id, accepted, payment_method, payment_date || new Date().toISOString().slice(0,10), reference || null, notes || null).lastInsertRowid;
      }
      throw new Error('Invalid payment type');
    });
    const id = tx();
    res.status(201).json(db.prepare('SELECT * FROM payments WHERE payment_id=?').get(id));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

module.exports = router;
