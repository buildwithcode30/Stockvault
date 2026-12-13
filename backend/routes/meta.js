const express = require('express');
const router = express.Router();
const db = require('../db/init');

router.get('/categories', (req, res) => {
  res.json(db.prepare('SELECT * FROM categories ORDER BY name').all());
});

router.post('/categories', (req, res) => {
  const { name, description } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
  try {
    const info = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)').run(name.trim(), description || null);
    res.status(201).json(db.prepare('SELECT * FROM categories WHERE category_id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(409).json({ error: 'Category already exists' });
  }
});

router.get('/suppliers', (req, res) => {
  res.json(db.prepare(`
    SELECT s.*, COUNT(i.item_id) AS item_count
    FROM suppliers s LEFT JOIN items i ON i.supplier_id = s.supplier_id AND i.is_active = 1
    GROUP BY s.supplier_id ORDER BY s.name
  `).all());
});

router.post('/suppliers', (req, res) => {
  const { name, contact_person, phone, email, address, gst_number } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Supplier name is required' });
  const info = db.prepare(`
    INSERT INTO suppliers (name, contact_person, phone, email, address, gst_number)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(name.trim(), contact_person || null, phone || null, email || null, address || null, gst_number || null);
  res.status(201).json(db.prepare('SELECT * FROM suppliers WHERE supplier_id = ?').get(info.lastInsertRowid));
});

router.put('/suppliers/:id', (req, res) => {
  const { name, contact_person, phone, email, address, gst_number } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Supplier name is required' });
  const info = db.prepare(`
    UPDATE suppliers SET name=?, contact_person=?, phone=?, email=?, address=?, gst_number=?
    WHERE supplier_id=?
  `).run(name.trim(), contact_person || null, phone || null, email || null, address || null, gst_number || null, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Supplier not found' });
  res.json(db.prepare('SELECT * FROM suppliers WHERE supplier_id = ?').get(req.params.id));
});

router.delete('/suppliers/:id', (req, res) => {
  const linked = db.prepare('SELECT COUNT(*) AS c FROM items WHERE supplier_id=? AND is_active=1').get(req.params.id).c;
  if (linked) return res.status(409).json({ error: `Cannot delete: ${linked} inventory item(s) use this supplier` });
  const info = db.prepare('DELETE FROM suppliers WHERE supplier_id=?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Supplier not found' });
  res.json({ success: true });
});

module.exports = router;
