const express = require('express');
const router = express.Router();
const db = require('../db/init');

router.get('/summary', (req, res) => {
  try {
    const from = req.query.from || '2000-01-01';
    const to = req.query.to || '2999-12-31';

    const sales = db.prepare(`
      SELECT COUNT(*) AS count,
             COALESCE(SUM(CASE WHEN grand_total > 0 THEN grand_total ELSE total_amount END),0) AS total,
             COALESCE(SUM(profit_amount),0) AS profit,
             COALESCE(SUM(tax_amount),0) AS tax,
             COALESCE(SUM(paid_amount),0) AS paid,
             COALESCE(SUM(balance_due),0) AS due
      FROM sales
      WHERE date(sale_date) BETWEEN date(?) AND date(?)
    `).get(from, to);

    const purchases = db.prepare(`
      SELECT COUNT(*) AS count,
             COALESCE(SUM(grand_total),0) AS total,
             COALESCE(SUM(tax_amount),0) AS tax,
             COALESCE(SUM(paid_amount),0) AS paid,
             COALESCE(SUM(balance_due),0) AS due
      FROM purchases
      WHERE date(purchase_date) BETWEEN date(?) AND date(?)
    `).get(from, to);

    const inventory = db.prepare(`
      SELECT COUNT(*) AS items,
             COALESCE(SUM(quantity),0) AS units,
             COALESCE(SUM(quantity * cost_price),0) AS cost_value,
             COALESCE(SUM(quantity * selling_price),0) AS retail_value,
             COALESCE(SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END),0) AS low_stock,
             COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END),0) AS out_of_stock
      FROM items WHERE is_active = 1
    `).get();

    const topProducts = db.prepare(`
      SELECT i.name, SUM(si.quantity) AS units, SUM(si.line_total) AS revenue
      FROM sale_items si
      JOIN items i ON i.item_id = si.item_id
      JOIN sales s ON s.sale_id = si.sale_id
      WHERE date(s.sale_date) BETWEEN date(?) AND date(?)
      GROUP BY i.item_id
      ORDER BY units DESC
      LIMIT 10
    `).all(from, to);

    const supplierPurchases = db.prepare(`
      SELECT s.name, COUNT(p.purchase_id) AS orders, COALESCE(SUM(p.grand_total),0) AS total
      FROM suppliers s
      LEFT JOIN purchases p ON p.supplier_id = s.supplier_id
        AND date(p.purchase_date) BETWEEN date(?) AND date(?)
      GROUP BY s.supplier_id
      HAVING COUNT(p.purchase_id) > 0
      ORDER BY total DESC
      LIMIT 10
    `).all(from, to);

    const dailySales = db.prepare(`
      SELECT date(sale_date) AS day,
             COUNT(*) AS invoices,
             ROUND(COALESCE(SUM(CASE WHEN grand_total > 0 THEN grand_total ELSE total_amount END),0),2) AS sales,
             ROUND(COALESCE(SUM(profit_amount),0),2) AS profit
      FROM sales
      WHERE date(sale_date) BETWEEN date(?) AND date(?)
      GROUP BY date(sale_date)
      ORDER BY day
    `).all(from, to);

    res.json({ sales, purchases, inventory, topProducts, supplierPurchases, dailySales, from, to });
  } catch (error) {
    console.error('Report generation failed:', error);
    res.status(500).json({ error: `Report generation failed: ${error.message}` });
  }
});

module.exports = router;
