const express = require('express');
const router = express.Router();
const db = require('../db/init');
const { checkLowStock, SELECT_ITEM } = require('./items');

router.get('/', (req, res) => {
  res.json(db.prepare(`
    SELECT s.*, COALESCE(c.name, s.customer_name) AS display_customer,
           CASE WHEN s.grand_total > 0 THEN s.grand_total ELSE s.total_amount END AS payable_total
    FROM sales s LEFT JOIN customers c ON c.customer_id=s.customer_id
    ORDER BY s.sale_date DESC LIMIT 200
  `).all());
});

router.get('/:id', (req, res) => {
  const sale = db.prepare(`
    SELECT s.*, COALESCE(c.name,s.customer_name) AS display_customer,
      COALESCE(c.phone,s.customer_phone) AS display_phone,
      COALESCE(c.email,s.customer_email) AS display_email,
      COALESCE(c.address,s.customer_address) AS display_address,
      COALESCE(c.gst_number,s.customer_gst) AS display_gst
    FROM sales s LEFT JOIN customers c ON c.customer_id=s.customer_id WHERE s.sale_id=?
  `).get(req.params.id);
  if (!sale) return res.status(404).json({ error: 'Sale not found' });
  const items = db.prepare(`SELECT si.*, i.name, i.sku, i.unit FROM sale_items si JOIN items i ON i.item_id=si.item_id WHERE si.sale_id=?`).all(req.params.id);
  res.json({ ...sale, items });
});

router.post('/', (req, res) => {
  const {
    customer_id = null, customer_name = 'Walk-in Customer', customer_phone = '', customer_email = '',
    customer_address = '', customer_gst = '', payment_method = 'Cash', discount_amount = 0,
    tax_percent = 0, amount_paid = null, save_customer = false, due_date = null, items
  } = req.body;
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'items array is required' });

  const itemRows = [];
  for (const line of items) {
    const item = db.prepare('SELECT * FROM items WHERE item_id=? AND is_active=1').get(line.item_id);
    const quantity = Number(line.quantity);
    if (!item) return res.status(404).json({ error: `Item ${line.item_id} not found` });
    if (!Number.isInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'Quantity must be a positive whole number' });
    if (item.quantity < quantity) return res.status(400).json({ error: `Not enough stock for "${item.name}" (available: ${item.quantity})` });
    itemRows.push({ item, quantity });
  }

  const subtotal = itemRows.reduce((sum, r) => sum + r.item.selling_price * r.quantity, 0);
  const discount = Math.max(0, Math.min(Number(discount_amount) || 0, subtotal));
  const taxable = subtotal - discount;
  const taxAmount = Math.max(0, taxable * ((Number(tax_percent) || 0) / 100));
  const grandTotal = taxable + taxAmount;
  const profitAmount = itemRows.reduce((sum, r) => sum + (r.item.selling_price - r.item.cost_price) * r.quantity, 0) - discount;
  const paidAmount = Math.max(0, Math.min(amount_paid === null || amount_paid === '' ? grandTotal : Number(amount_paid) || 0, grandTotal));
  const balanceDue = Math.max(0, grandTotal - paidAmount);
  const paymentStatus = balanceDue <= 0.009 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';
  const invoiceNo = `INV-${new Date().toISOString().slice(0,10).replaceAll('-','')}-${Date.now().toString().slice(-6)}`;

  const tx = db.transaction(() => {
    let finalCustomerId = customer_id || null;
    if (!finalCustomerId && save_customer && customer_name.trim() && customer_name.trim() !== 'Walk-in Customer') {
      const existing = customer_phone ? db.prepare('SELECT customer_id FROM customers WHERE phone=? LIMIT 1').get(customer_phone) : null;
      if (existing) {
        finalCustomerId = existing.customer_id;
        db.prepare(`UPDATE customers SET name=?,email=?,address=?,gst_number=?,updated_at=CURRENT_TIMESTAMP WHERE customer_id=?`)
          .run(customer_name.trim(), customer_email || null, customer_address || null, customer_gst || null, finalCustomerId);
      } else {
        finalCustomerId = db.prepare(`INSERT INTO customers (name,phone,email,address,gst_number) VALUES (?,?,?,?,?)`)
          .run(customer_name.trim(), customer_phone || null, customer_email || null, customer_address || null, customer_gst || null).lastInsertRowid;
      }
    }

    const saleId = db.prepare(`
      INSERT INTO sales (invoice_no,customer_id,customer_name,customer_phone,customer_email,customer_address,customer_gst,payment_method,total_amount,discount_amount,tax_amount,grand_total,paid_amount,balance_due,payment_status,profit_amount,due_date)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(invoiceNo, finalCustomerId, customer_name.trim() || 'Walk-in Customer', customer_phone || null,
      customer_email || null, customer_address || null, customer_gst || null, payment_method,
      subtotal, discount, taxAmount, grandTotal, paidAmount, balanceDue, paymentStatus, profitAmount, due_date || null).lastInsertRowid;

    for (const { item, quantity } of itemRows) {
      const lineTotal = item.selling_price * quantity;
      db.prepare('INSERT INTO sale_items (sale_id,item_id,quantity,unit_price,line_total,cost_price,profit) VALUES (?,?,?,?,?,?,?)')
        .run(saleId, item.item_id, quantity, item.selling_price, lineTotal, item.cost_price, (item.selling_price-item.cost_price)*quantity);
      db.prepare('UPDATE items SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP WHERE item_id=?').run(quantity, item.item_id);
      db.prepare("INSERT INTO stock_movements (item_id,change_qty,reason,reference) VALUES (?,?,'sale',?)").run(item.item_id, -quantity, invoiceNo);
      checkLowStock(db.prepare(SELECT_ITEM + ' WHERE i.item_id=?').get(item.item_id));
    }
    return saleId;
  });

  const saleId = tx();
  res.status(201).json(db.prepare('SELECT * FROM sales WHERE sale_id=?').get(saleId));
});


router.patch('/:id/payment', (req, res) => {
  const sale = db.prepare('SELECT * FROM sales WHERE sale_id=?').get(req.params.id);
  if (!sale) return res.status(404).json({ error: 'Sale not found' });
  const received = Number(req.body.amount);
  if (!Number.isFinite(received) || received <= 0) return res.status(400).json({ error: 'Enter a valid payment amount' });
  const grand = sale.grand_total > 0 ? sale.grand_total : sale.total_amount;
  const newPaid = Math.min(grand, (sale.paid_amount || 0) + received);
  const newDue = Math.max(0, grand - newPaid);
  const status = newDue <= 0.009 ? 'paid' : newPaid > 0 ? 'partial' : 'unpaid';
  db.prepare(`UPDATE sales SET paid_amount=?, balance_due=?, payment_status=? WHERE sale_id=?`)
    .run(newPaid, newDue, status, req.params.id);
  res.json(db.prepare('SELECT * FROM sales WHERE sale_id=?').get(req.params.id));
});

module.exports = router;
