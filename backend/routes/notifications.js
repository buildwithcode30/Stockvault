const express = require('express');
const router = express.Router();
const db = require('../db/init');

function syncLowStockNotifications() {
  const lowItems = db.prepare(`
    SELECT item_id, name, quantity, reorder_level, unit
    FROM items
    WHERE is_active=1 AND quantity <= reorder_level
  `).all();
  const findActive = db.prepare(`SELECT notification_id FROM notifications WHERE item_id=? AND is_read=0 AND type IN ('low_stock','out_of_stock') LIMIT 1`);
  const insert = db.prepare(`INSERT INTO notifications(item_id,type,message,is_read) VALUES(?,?,?,0)`);
  const update = db.prepare(`UPDATE notifications SET type=?, message=?, created_at=CURRENT_TIMESTAMP WHERE notification_id=?`);
  const tx = db.transaction(() => {
    for (const item of lowItems) {
      const type = item.quantity <= 0 ? 'out_of_stock' : 'low_stock';
      const message = type === 'out_of_stock'
        ? `Out of stock: "${item.name}" has 0 ${item.unit || 'pcs'} left. Reorder immediately.`
        : `Low stock: "${item.name}" has only ${item.quantity} ${item.unit || 'pcs'} left (reorder level: ${item.reorder_level}).`;
      const active = findActive.get(item.item_id);
      if (active) update.run(type, message, active.notification_id);
      else insert.run(item.item_id, type, message);
    }
  });
  tx();
}

router.get('/', (req, res) => {
  try {
    syncLowStockNotifications();
    const { unread_only } = req.query;
    let sql = `SELECT n.*, i.name AS item_name, i.sku, i.quantity, i.reorder_level, i.bin_location FROM notifications n LEFT JOIN items i ON i.item_id=n.item_id`;
    if (unread_only === 'true') sql += ' WHERE n.is_read=0';
    sql += ' ORDER BY n.is_read ASC, CASE n.type WHEN \'out_of_stock\' THEN 0 ELSE 1 END, n.created_at DESC LIMIT 250';
    res.json(db.prepare(sql).all());
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/count', (req, res) => {
  try {
    syncLowStockNotifications();
    const row = db.prepare('SELECT COUNT(*) AS c FROM notifications WHERE is_read=0').get();
    const stock = db.prepare(`SELECT SUM(CASE WHEN quantity=0 THEN 1 ELSE 0 END) AS out_of_stock, SUM(CASE WHEN quantity>0 AND quantity<=reorder_level THEN 1 ELSE 0 END) AS low_stock FROM items WHERE is_active=1`).get();
    res.json({ unread: row.c, low_stock: stock.low_stock || 0, out_of_stock: stock.out_of_stock || 0 });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.patch('/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET is_read=1 WHERE is_read=0').run();
  res.json({ success: true });
});

router.patch('/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET is_read=1 WHERE notification_id=?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
