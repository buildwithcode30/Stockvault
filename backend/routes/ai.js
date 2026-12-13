const express = require('express');
const fs = require('fs');
const path = require('path');
const router = express.Router();
const db = require('../db/init');

function readLocalEnv() {
  const envPath = path.join(__dirname, '..', '.env');
  const values = {};
  try {
    const text = fs.readFileSync(envPath, 'utf8');
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx < 1) continue;
      const key = line.slice(0, idx).trim();
      let value = line.slice(idx + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
      values[key] = value;
    }
  } catch (_) {}
  return values;
}

function config() {
  const local = readLocalEnv();
  return {
    apiKey: process.env.GEMINI_API_KEY || local.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || local.GEMINI_MODEL || 'gemini-3.6-flash',
  };
}

function n(v) { return Number(v || 0); }
function money(v) { return `₹${n(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`; }
function safeTerm(q) { return `%${String(q || '').replace(/[%_]/g, '').slice(0, 80)}%`; }

function buildWarehouseContext(question) {
  const summary = {
    active_items: db.prepare('SELECT COUNT(*) c FROM items WHERE is_active=1').get().c,
    total_units: db.prepare('SELECT COALESCE(SUM(quantity),0) v FROM items WHERE is_active=1').get().v,
    stock_cost_value: db.prepare('SELECT COALESCE(SUM(quantity*cost_price),0) v FROM items WHERE is_active=1').get().v,
    stock_retail_value: db.prepare('SELECT COALESCE(SUM(quantity*selling_price),0) v FROM items WHERE is_active=1').get().v,
    low_stock_items: db.prepare('SELECT COUNT(*) c FROM items WHERE is_active=1 AND quantity<=reorder_level').get().c,
    out_of_stock_items: db.prepare('SELECT COUNT(*) c FROM items WHERE is_active=1 AND quantity=0').get().c,
    supplier_count: db.prepare('SELECT COUNT(*) c FROM suppliers').get().c,
    customer_count: db.prepare('SELECT COUNT(*) c FROM customers').get().c,
    today_sales: db.prepare("SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN grand_total>0 THEN grand_total ELSE total_amount END),0) total, COALESCE(SUM(profit_amount),0) profit FROM sales WHERE date(sale_date)=date('now')").get(),
    month_sales: db.prepare("SELECT COUNT(*) c, COALESCE(SUM(CASE WHEN grand_total>0 THEN grand_total ELSE total_amount END),0) total, COALESCE(SUM(profit_amount),0) profit FROM sales WHERE strftime('%Y-%m',sale_date)=strftime('%Y-%m','now')").get(),
    customer_due: db.prepare('SELECT COALESCE(SUM(balance_due),0) v, COUNT(*) c FROM sales WHERE balance_due>0.009').get(),
    supplier_due: db.prepare('SELECT COALESCE(SUM(balance_due),0) v, COUNT(*) c FROM purchases WHERE balance_due>0.009').get(),
  };

  const lowStock = db.prepare(`SELECT sku,name,quantity,reorder_level,unit,bin_location FROM items WHERE is_active=1 AND quantity<=reorder_level ORDER BY quantity ASC, name LIMIT 20`).all();
  const topProducts = db.prepare(`SELECT i.name,i.sku,SUM(si.quantity) units,ROUND(SUM(si.line_total),2) revenue FROM sale_items si JOIN items i ON i.item_id=si.item_id GROUP BY i.item_id ORDER BY units DESC LIMIT 12`).all();
  const customerDues = db.prepare(`SELECT customer_name,invoice_no,ROUND(balance_due,2) balance_due,due_date FROM sales WHERE balance_due>0.009 ORDER BY balance_due DESC LIMIT 12`).all();
  const supplierDues = db.prepare(`SELECT s.name supplier_name,p.invoice_number,ROUND(p.balance_due,2) balance_due,p.purchase_date FROM purchases p LEFT JOIN suppliers s ON s.supplier_id=p.supplier_id WHERE p.balance_due>0.009 ORDER BY p.balance_due DESC LIMIT 12`).all();

  const q = String(question || '').trim();
  let matches = [];
  if (q.length >= 2) {
    const like = safeTerm(q);
    matches = db.prepare(`
      SELECT i.sku,i.name,c.name category,s.name supplier,i.quantity,i.reorder_level,i.unit,i.cost_price,i.selling_price,i.bin_location,i.barcode
      FROM items i
      LEFT JOIN categories c ON c.category_id=i.category_id
      LEFT JOIN suppliers s ON s.supplier_id=i.supplier_id
      WHERE i.is_active=1 AND (i.name LIKE ? OR i.sku LIKE ? OR i.barcode LIKE ? OR c.name LIKE ? OR s.name LIKE ?)
      ORDER BY i.name LIMIT 20
    `).all(like, like, like, like, like);

    if (!matches.length) {
      const words = q.toLowerCase().split(/\s+/).filter(w => w.length >= 3).slice(0, 4);
      if (words.length) {
        const clauses = words.map(() => `(lower(i.name) LIKE ? OR lower(i.sku) LIKE ? OR lower(c.name) LIKE ? OR lower(s.name) LIKE ?)`).join(' OR ');
        const args = words.flatMap(w => Array(4).fill(`%${w.replace(/[%_]/g, '')}%`));
        matches = db.prepare(`SELECT i.sku,i.name,c.name category,s.name supplier,i.quantity,i.reorder_level,i.unit,i.cost_price,i.selling_price,i.bin_location,i.barcode FROM items i LEFT JOIN categories c ON c.category_id=i.category_id LEFT JOIN suppliers s ON s.supplier_id=i.supplier_id WHERE i.is_active=1 AND (${clauses}) ORDER BY i.name LIMIT 20`).all(...args);
      }
    }
  }

  return { summary, lowStock, topProducts, customerDues, supplierDues, matchingInventory: matches };
}

function localAnswer(question, ctx) {
  const q = String(question || '').toLowerCase();
  const s = ctx.summary;
  if (/low stock|reorder|out of stock/.test(q)) {
    if (!ctx.lowStock.length) return 'No products are currently at or below their reorder level.';
    return `There are ${s.low_stock_items} low/out-of-stock products. The most urgent are:\n` + ctx.lowStock.slice(0, 10).map(x => `• ${x.name} (${x.sku}) — ${x.quantity} ${x.unit} left; reorder level ${x.reorder_level}; bin ${x.bin_location || '-'}`).join('\n');
  }
  if (/today.*sale|sale.*today|today.*profit|profit.*today/.test(q)) return `Today: ${s.today_sales.c} invoice(s), sales ${money(s.today_sales.total)}, profit ${money(s.today_sales.profit)}.`;
  if (/month.*sale|sale.*month|monthly.*sale|month.*profit/.test(q)) return `This month: ${s.month_sales.c} invoice(s), sales ${money(s.month_sales.total)}, profit ${money(s.month_sales.profit)}.`;
  if (/pending|due|outstanding|payment/.test(q)) return `Customer outstanding: ${money(s.customer_due.v)} across ${s.customer_due.c} invoice(s). Supplier payable: ${money(s.supplier_due.v)} across ${s.supplier_due.c} purchase(s).`;
  if (/top.*product|best.*sell|fast.*sell|top mover/.test(q)) return ctx.topProducts.length ? 'Top-selling products:\n' + ctx.topProducts.slice(0, 10).map((x,i)=>`${i+1}. ${x.name} — ${x.units} units, ${money(x.revenue)} revenue`).join('\n') : 'There are no recorded sales yet.';
  if (ctx.matchingInventory.length) return 'I found these matching inventory items:\n' + ctx.matchingInventory.slice(0, 10).map(x=>`• ${x.name} (${x.sku}) — stock ${x.quantity} ${x.unit}, price ${money(x.selling_price)}, supplier ${x.supplier || '-'}, bin ${x.bin_location || '-'}`).join('\n');
  return `Warehouse snapshot: ${s.active_items} active items, ${s.total_units} units in stock, ${s.low_stock_items} at/below reorder level, ${s.supplier_count} suppliers, ${s.customer_count} customers. Add a Gemini API key in backend/.env for full conversational AI; until then I can answer stock, sales, profit, dues, top-product and inventory-search questions.`;
}

function outputText(data) {
  if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
  for (const item of data.output || []) {
    if (item.type !== 'message') continue;
    for (const c of item.content || []) if (c.type === 'output_text' && c.text) return c.text.trim();
  }
  return '';
}

router.get('/status', (req, res) => {
  const c = config();
  res.json({ configured: !!c.apiKey, model: c.model, mode: c.apiKey ? 'gemini' : 'local' });
});

router.post('/chat', async (req, res) => {
  try {
    const message = String(req.body.message || '').trim();
    if (!message) return res.status(400).json({ error: 'Message is required' });
    if (message.length > 2000) return res.status(400).json({ error: 'Message is too long' });

    const history = Array.isArray(req.body.history) ? req.body.history.slice(-8).filter(x => x && ['user','assistant'].includes(x.role) && typeof x.content === 'string').map(x => ({ role: x.role, content: x.content.slice(0, 2500) })) : [];
    const ctx = buildWarehouseContext(message);
    const c = config();

    if (!c.apiKey) return res.json({ reply: localAnswer(message, ctx), mode: 'local', model: null });

    const instructions = `You are StockVault AI, the warehouse assistant for StockVault, Pune, Maharashtra. Answer using the warehouse data supplied below. Be concise, practical, and numerical. Never invent a product, stock quantity, customer balance, supplier balance, sale, profit, or invoice that is not present in the supplied data. If the data is insufficient, say what is missing. You are read-only: never claim to have changed stock, created orders, sent messages, or recorded payments. Currency is INR.\n\nCURRENT WAREHOUSE DATA:\n${JSON.stringify(ctx)}`;

    const geminiHistory = history.map(x => ({
      role: x.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: x.content }]
    }));
    geminiHistory.push({ role: 'user', parts: [{ text: message }] });

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent?key=${encodeURIComponent(c.apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: instructions }] },
        contents: geminiHistory
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg = data?.error?.message || `Gemini request failed (${response.status})`;
      return res.status(502).json({ error: msg });
    }
    const reply = (data?.candidates?.[0]?.content?.parts || [])
      .map(p => p?.text || '')
      .join('')
      .trim();
    if (!reply) {
      const block = data?.promptFeedback?.blockReason;
      return res.status(502).json({ error: block ? `Gemini did not return a response (${block})` : 'Gemini returned an empty response' });
    }
    res.json({ reply, mode: 'gemini', model: c.model });
  } catch (error) {
    console.error('AI chat failed:', error);
    res.status(500).json({ error: `AI chat failed: ${error.message}` });
  }
});

module.exports = router;
