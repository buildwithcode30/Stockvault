const express = require('express');
const router = express.Router();
const db = require('../db/init');

// Helper: check stock level and raise a notification if it just crossed
// at/under the reorder level (avoids spamming duplicate unread alerts).
function checkLowStock(item) {
  if (item.quantity > item.reorder_level) return;

  const existing = db
    .prepare(
      `SELECT notification_id FROM notifications
       WHERE item_id = ? AND is_read = 0 AND type IN ('low_stock','out_of_stock')`
    )
    .get(item.item_id);
  if (existing) return; // already have an active alert for this item

  const type = item.quantity === 0 ? 'out_of_stock' : 'low_stock';
  const message =
    item.quantity === 0
      ? `Out of stock: "${item.name}" has 0 ${item.unit} left. Reorder immediately.`
      : `Low stock: "${item.name}" has only ${item.quantity} ${item.unit} left (reorder level: ${item.reorder_level}).`;

  db.prepare(
    `INSERT INTO notifications (item_id, type, message) VALUES (?, ?, ?)`
  ).run(item.item_id, type, message);
}

const SELECT_ITEM = `
  SELECT i.*, c.name AS category_name, s.name AS supplier_name
  FROM items i
  LEFT JOIN categories c ON c.category_id = i.category_id
  LEFT JOIN suppliers s ON s.supplier_id = i.supplier_id
`;

// GET /api/items  — list all items, with optional search/filter/sort
router.get('/', (req, res) => {
  const { search, category_id, low_stock, sort = 'name', dir = 'asc' } = req.query;
  let sql = SELECT_ITEM + ' WHERE i.is_active = 1';
  const params = [];

  if (search) {
    sql += ' AND (i.name LIKE ? OR i.sku LIKE ? OR i.barcode LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (category_id) {
    sql += ' AND i.category_id = ?';
    params.push(category_id);
  }
  if (low_stock === 'true') {
    sql += ' AND i.quantity <= i.reorder_level';
  }

  const allowedSort = ['name', 'quantity', 'selling_price', 'sku', 'created_at'];
  const sortCol = allowedSort.includes(sort) ? sort : 'name';
  const sortDir = dir === 'desc' ? 'DESC' : 'ASC';
  sql += ` ORDER BY i.${sortCol} ${sortDir}`;

  const rows = db.prepare(sql).all(...params);
  res.json(rows);
});

// GET /api/items/barcode/:code — scanner/keyboard lookup
router.get('/barcode/:code', (req, res) => {
  const item = db.prepare(SELECT_ITEM + ' WHERE i.is_active=1 AND (i.barcode=? OR i.sku=?)').get(req.params.code, req.params.code);
  if (!item) return res.status(404).json({ error: 'Barcode not found' });
  res.json(item);
});

// Printable Code 39 barcode SVG (supports A-Z, 0-9 and common symbols)
router.get('/:id/barcode.svg', (req, res) => {
  const item = db.prepare('SELECT sku, barcode, name FROM items WHERE item_id=?').get(req.params.id);
  if (!item) return res.status(404).send('Not found');
  const patterns = { '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn','A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn','K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn','U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','*':'nwnnwnwnn','$':'nwnwnwnnn','/':'nwnwnnnwn','+':'nwnnnwnwn','%':'nnnwnwnwn'};
  const raw = String(item.barcode || item.sku).toUpperCase().replace(/[^0-9A-Z. \-$\/+%]/g,'-');
  const text = `*${raw}*`; let x=12; const bars=[];
  for (const ch of text) { const pat=patterns[ch]||patterns['-']; for (let i=0;i<9;i++){const w=pat[i]==='w'?3:1;if(i%2===0) bars.push(`<rect x="${x}" y="8" width="${w}" height="64"/>`);x+=w;}x+=1; }
  const width=x+12;
  res.type('image/svg+xml').send(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="100" viewBox="0 0 ${width} 100"><rect width="100%" height="100%" fill="white"/><g fill="black">${bars.join('')}</g><text x="${width/2}" y="90" text-anchor="middle" font-family="monospace" font-size="13">${raw}</text></svg>`);
});

// GET /api/items/:id — single item
router.get('/:id', (req, res) => {
  const item = db.prepare(SELECT_ITEM + ' WHERE i.item_id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  res.json(item);
});

// POST /api/items — add a new inventory item
router.post('/', (req, res) => {
  const {
    sku, name, category_id, supplier_id, unit = 'pcs',
    cost_price = 0, selling_price = 0, quantity = 0,
    reorder_level = 5, bin_location, description, barcode, image_data, hsn_code, gst_rate = 0,
  } = req.body;

  if (!sku || !name) {
    return res.status(400).json({ error: 'sku and name are required' });
  }

  try {
    const info = db.prepare(`
      INSERT INTO items (sku, name, category_id, supplier_id, unit, cost_price, selling_price, quantity, reorder_level, bin_location, description, barcode, image_data, hsn_code, gst_rate)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(sku, name, category_id || null, supplier_id || null, unit, cost_price, selling_price, quantity, reorder_level, bin_location || null, description || null, barcode || sku, image_data || null, hsn_code || null, Number(gst_rate)||0);

    if (quantity > 0) {
      db.prepare(`INSERT INTO stock_movements (item_id, change_qty, reason, reference) VALUES (?, ?, 'initial', 'New item added')`)
        .run(info.lastInsertRowid, quantity);
    }

    const newItem = db.prepare(SELECT_ITEM + ' WHERE i.item_id = ?').get(info.lastInsertRowid);
    checkLowStock(newItem);
    res.status(201).json(newItem);
  } catch (err) {
    if (String(err).includes('UNIQUE')) {
      return res.status(409).json({ error: `SKU "${sku}" already exists` });
    }
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/items/:id — update item details (name, price, category, reorder level, etc.)
router.put('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE item_id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found' });

  const fields = [
    'name', 'category_id', 'supplier_id', 'unit', 'cost_price',
    'selling_price', 'reorder_level', 'bin_location', 'description', 'sku', 'barcode', 'image_data', 'hsn_code', 'gst_rate',
  ];
  const updates = [];
  const params = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = ?`);
      params.push(req.body[f]);
    }
  }
  if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });

  updates.push("updated_at = CURRENT_TIMESTAMP");
  params.push(req.params.id);

  db.prepare(`UPDATE items SET ${updates.join(', ')} WHERE item_id = ?`).run(...params);
  const updated = db.prepare(SELECT_ITEM + ' WHERE i.item_id = ?').get(req.params.id);
  checkLowStock(updated);
  res.json(updated);
});

// PATCH /api/items/:id/stock — adjust quantity (restock, correction, etc.)
router.patch('/:id/stock', (req, res) => {
  const { change_qty, reason = 'adjustment', reference = '' } = req.body;
  if (change_qty === undefined || isNaN(change_qty)) {
    return res.status(400).json({ error: 'change_qty (number) is required' });
  }

  const item = db.prepare('SELECT * FROM items WHERE item_id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });

  const newQty = item.quantity + Number(change_qty);
  if (newQty < 0) return res.status(400).json({ error: 'Resulting stock cannot be negative' });

  db.prepare('UPDATE items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE item_id = ?').run(newQty, item.item_id);
  db.prepare('INSERT INTO stock_movements (item_id, change_qty, reason, reference) VALUES (?, ?, ?, ?)')
    .run(item.item_id, change_qty, reason, reference);

  const updated = db.prepare(SELECT_ITEM + ' WHERE i.item_id = ?').get(item.item_id);
  checkLowStock(updated);
  res.json(updated);
});

// DELETE /api/items/:id — soft delete (deactivate) an item
router.delete('/:id', (req, res) => {
  const existing = db.prepare('SELECT * FROM items WHERE item_id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Item not found' });
  db.prepare('UPDATE items SET is_active = 0 WHERE item_id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = { router, checkLowStock, SELECT_ITEM };
