const express = require('express');
const router = express.Router();
const db = require('../db/init');

router.get('/summary', (req, res) => {
  const totalItems = db.prepare('SELECT COUNT(*) c FROM items WHERE is_active = 1').get().c;
  const totalStockValue = db.prepare(
    'SELECT COALESCE(SUM(quantity * cost_price), 0) v FROM items WHERE is_active = 1'
  ).get().v;
  const lowStockCount = db.prepare(
    'SELECT COUNT(*) c FROM items WHERE is_active = 1 AND quantity <= reorder_level AND quantity > 0'
  ).get().c;
  const outOfStockCount = db.prepare(
    'SELECT COUNT(*) c FROM items WHERE is_active = 1 AND quantity = 0'
  ).get().c;
  const todaySales = db.prepare(
    "SELECT COALESCE(SUM(total_amount), 0) v, COUNT(*) c FROM sales WHERE date(sale_date) = date('now')"
  ).get();
  const profit = db.prepare(`SELECT COALESCE(SUM(profit_amount),0) total, COALESCE(SUM(CASE WHEN date(sale_date)=date('now') THEN profit_amount ELSE 0 END),0) today FROM sales`).get();
  const due = db.prepare(`SELECT COALESCE(SUM(balance_due),0) amount, COUNT(*) count FROM sales WHERE balance_due > 0.009`).get();
  const salesTrend = db.prepare(`SELECT date(sale_date) day, ROUND(SUM(CASE WHEN grand_total>0 THEN grand_total ELSE total_amount END),2) sales, ROUND(SUM(profit_amount),2) profit FROM sales WHERE date(sale_date)>=date('now','-6 days') GROUP BY date(sale_date) ORDER BY day`).all();
  const unreadNotifications = db.prepare(
    'SELECT COUNT(*) c FROM notifications WHERE is_read = 0'
  ).get().c;

  const topSelling = db.prepare(`
    SELECT i.name, i.sku, SUM(si.quantity) AS total_sold
    FROM sale_items si
    JOIN items i ON i.item_id = si.item_id
    GROUP BY si.item_id
    ORDER BY total_sold DESC
    LIMIT 5
  `).all();

  const lowStockItems = db.prepare(`
    SELECT item_id, sku, name, quantity, reorder_level, unit, bin_location
    FROM items
    WHERE is_active = 1 AND quantity <= reorder_level
    ORDER BY quantity ASC
    LIMIT 10
  `).all();

  res.json({
    totalItems,
    totalStockValue,
    lowStockCount,
    outOfStockCount,
    todaySalesTotal: todaySales.v,
    todaySalesCount: todaySales.c,
    unreadNotifications,
    totalProfit: profit.total, todayProfit: profit.today, totalDue: due.amount, dueInvoices: due.count, salesTrend,
    topSelling,
    lowStockItems,
  });
});

module.exports = router;
