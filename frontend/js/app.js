// ============================================================
// StockVault — frontend application logic
// Talks to the Express API at /api/*
// ============================================================
const API = '/api';

const state = {
  categories: [],
  suppliers: [],
  items: [],
  saleLines: [], // { item_id, name, sku, unit_price, quantity }
  customers: [],
  sales: [],
};

// ---------- helpers ----------
function money(n) {
  return '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function timeAgo(iso) {
  const diffMs = Date.now() - new Date(iso.replace(' ', 'T') + 'Z');
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}
function showToast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.classList.remove('hidden');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.add('hidden'), 3000);
}
async function api(path, opts = {}) {
  const res = await fetch(API + path, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

// ---------- navigation ----------
const views = ['dashboard', 'inventory', 'sales', 'purchases', 'suppliers', 'customers', 'payments', 'reports', 'barcodes', 'notifications', 'ai'];
function switchView(view) {
  views.forEach(v => {
    document.getElementById(`view-${v}`).classList.toggle('hidden', v !== view);
  });
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  if (view === 'dashboard') loadDashboard();
  if (view === 'inventory') loadInventory();
  if (view === 'sales') loadSalesView();
  if (view === 'purchases') loadPurchases();
  if (view === 'suppliers') loadSuppliers();
  if (view === 'customers') loadCustomers();
  if (view === 'payments') loadPayments();
  if (view === 'reports') loadReports();
  if (view === 'barcodes') loadBarcodeCenter();
  if (view === 'notifications') loadNotifications();
  if (view === 'ai') loadAiAssistant();
}
document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.view));
});

// ---------- dashboard ----------
async function loadDashboard() {
  try {
    const s = await api('/dashboard/summary');
    const grid = document.getElementById('statGrid');
    grid.innerHTML = `
      <div class="stat-card">
        <span class="stat-label">Active items</span>
        <span class="stat-value">${s.totalItems}</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Stock value (cost)</span>
        <span class="stat-value">${money(s.totalStockValue)}</span>
      </div>
      <div class="stat-card ${s.lowStockCount + s.outOfStockCount > 0 ? 'alert' : ''}">
        <span class="stat-label">Low / out of stock</span>
        <span class="stat-value">${s.lowStockCount + s.outOfStockCount}</span>
        <span class="stat-sub">${s.outOfStockCount} out of stock</span>
      </div>
      <div class="stat-card">
        <span class="stat-label">Sales today</span>
        <span class="stat-value">${money(s.todaySalesTotal)}</span>
        <span class="stat-sub">${s.todaySalesCount} invoice(s)</span>
      </div>
      <div class="stat-card"><span class="stat-label">Profit today</span><span class="stat-value">${money(s.todayProfit)}</span><span class="stat-sub">All-time ${money(s.totalProfit)}</span></div>
      <div class="stat-card ${s.totalDue>0?'alert':''}"><span class="stat-label">Payments due</span><span class="stat-value">${money(s.totalDue)}</span><span class="stat-sub">${s.dueInvoices} invoice(s)</span></div>
    `;
    const maxTrend=Math.max(1,...(s.salesTrend||[]).map(x=>x.sales));
    document.getElementById('salesTrendChart').innerHTML=(s.salesTrend||[]).length?(s.salesTrend||[]).map(x=>`<div class="trend-col"><div class="trend-bars"><span class="trend-profit" style="height:${Math.max(3,(x.profit/maxTrend)*120)}px" title="Profit ${money(x.profit)}"></span><span class="trend-sales" style="height:${Math.max(3,(x.sales/maxTrend)*120)}px" title="Sales ${money(x.sales)}"></span></div><small>${new Date(x.day+'T00:00:00').toLocaleDateString('en-IN',{weekday:'short'})}</small><b>${money(x.sales)}</b></div>`).join(''):'<p class="empty-state">No sales in the last 7 days.</p>';

    const lowList = document.getElementById('lowStockList');
    lowList.innerHTML = s.lowStockItems.length
      ? s.lowStockItems.map(i => `
        <div class="bin-tag critical">
          <span class="hole"></span>
          <div class="bin-tag-main">
            <span class="bin-tag-name">${escapeHtml(i.name)}</span>
            <span class="bin-tag-meta">${i.sku} · Bin ${i.bin_location || '—'}</span>
          </div>
          <span class="bin-tag-qty">${i.quantity} ${i.unit}</span>
        </div>
      `).join('')
      : `<p class="empty-state">Nothing needs reordering. Shelves are healthy.</p>`;

    const moverList = document.getElementById('topSellingList');
    moverList.innerHTML = s.topSelling.length
      ? s.topSelling.map(m => `
        <div class="mover-row">
          <div>
            <span class="mv-name">${escapeHtml(m.name)}</span>
            <span class="mv-sku">${m.sku}</span>
          </div>
          <span class="mv-count">${m.total_sold} sold</span>
        </div>
      `).join('')
      : `<p class="empty-state">No sales recorded yet.</p>`;

    updateNotifBadge(s.unreadNotifications);
  } catch (err) {
    showToast(err.message, true);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function updateNotifBadge(count) {
  const badge = document.getElementById('navNotifBadge');
  if (count > 0) {
    badge.textContent = count;
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

// ---------- reference data ----------
async function loadReferenceData() {
  state.categories = await api('/categories');
  state.suppliers = await api('/suppliers');
  state.customers = await api('/customers');

  const catFilter = document.getElementById('categoryFilter');
  catFilter.innerHTML = '<option value="">All categories</option>' +
    state.categories.map(c => `<option value="${c.category_id}">${escapeHtml(c.name)}</option>`).join('');

  const fCat = document.getElementById('f_category');
  fCat.innerHTML = '<option value="">— None —</option>' +
    state.categories.map(c => `<option value="${c.category_id}">${escapeHtml(c.name)}</option>`).join('');

  const fSup = document.getElementById('f_supplier');
  fSup.innerHTML = '<option value="">— None —</option>' +
    state.suppliers.map(s => `<option value="${s.supplier_id}">${escapeHtml(s.name)}</option>`).join('');
  populateCustomerSelect();
}

// ---------- inventory ----------
async function loadInventory() {
  try {
    const search = document.getElementById('searchInput').value.trim();
    const category_id = document.getElementById('categoryFilter').value;
    const lowOnly = document.getElementById('lowStockOnly').checked;

    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category_id) params.set('category_id', category_id);
    if (lowOnly) params.set('low_stock', 'true');

    state.items = await api('/items?' + params.toString());
    renderInventory();
  } catch (err) {
    showToast(err.message, true);
  }
}

function statusPill(item) {
  if (item.quantity === 0) return `<span class="status-pill status-out">Out of stock</span>`;
  if (item.quantity <= item.reorder_level) return `<span class="status-pill status-low">Low stock</span>`;
  return `<span class="status-pill status-ok">In stock</span>`;
}

function renderInventory() {
  const body = document.getElementById('inventoryBody');
  if (state.items.length === 0) {
    body.innerHTML = `<tr><td colspan="10"><p class="empty-state">No items match. Try clearing filters or add a new item.</p></td></tr>`;
    return;
  }
  body.innerHTML = state.items.map(i => `
    <tr>
      <td>${i.image_data?`<img class="product-thumb" src="${i.image_data}" alt="">`:'<span class="product-placeholder">📦</span>'}</td>
      <td class="item-sku">${escapeHtml(i.sku)}<small class="barcode-text">${escapeHtml(i.barcode||i.sku)}</small><button class="icon-btn" data-action="barcode" data-id="${i.item_id}">Print</button></td>
      <td class="item-name">${escapeHtml(i.name)}</td>
      <td>${escapeHtml(i.category_name || '—')}</td>
      <td class="item-sku">${escapeHtml(i.bin_location || '—')}</td>
      <td class="num">${money(i.cost_price)}</td>
      <td class="num">${money(i.selling_price)}</td>
      <td class="num">${i.quantity} ${escapeHtml(i.unit)}</td>
      <td>${statusPill(i)}</td>
      <td class="num">
        <div class="row-actions">
          <button class="icon-btn" data-action="stock" data-id="${i.item_id}">Stock</button>
          <button class="icon-btn" data-action="edit" data-id="${i.item_id}">Edit</button>
          <button class="icon-btn" data-action="delete" data-id="${i.item_id}">Remove</button>
        </div>
      </td>
    </tr>
  `).join('');
}

document.getElementById('searchInput').addEventListener('input', debounce(loadInventory, 300));
document.getElementById('categoryFilter').addEventListener('change', loadInventory);
document.getElementById('lowStockOnly').addEventListener('change', loadInventory);

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

document.getElementById('inventoryBody').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  const item = state.items.find(i => String(i.item_id) === id);
  if (btn.dataset.action === 'edit') openItemModal(item);
  if (btn.dataset.action === 'stock') openStockModal(item);
  if (btn.dataset.action === 'delete') deleteItem(item);
  if (btn.dataset.action === 'barcode') printBarcode(item);
});

function printBarcode(item){const w=window.open('','_blank','width=500,height=350');w.document.write(`<html><body style="font-family:Arial;text-align:center;padding:30px"><h2>${escapeHtml(item.name)}</h2><img src="${API}/items/${item.item_id}/barcode.svg" style="max-width:100%"><p>${escapeHtml(item.sku)}</p><script>setTimeout(()=>window.print(),500)<\/script></body></html>`);w.document.close();}

async function deleteItem(item) {
  if (!confirm(`Remove "${item.name}" from inventory? This can't be undone.`)) return;
  try {
    await api(`/items/${item.item_id}`, { method: 'DELETE' });
    showToast('Item removed');
    loadInventory();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ---------- item add/edit modal ----------
const itemModalBackdrop = document.getElementById('itemModalBackdrop');
document.getElementById('openAddItem').addEventListener('click', () => openItemModal(null));
document.getElementById('closeItemModal').addEventListener('click', closeItemModal);
document.getElementById('cancelItemForm').addEventListener('click', closeItemModal);

function openItemModal(item) {
  document.getElementById('itemFormMsg').textContent = '';
  document.getElementById('itemModalTitle').textContent = item ? 'Edit item' : 'Add item';
  document.getElementById('itemId').value = item ? item.item_id : '';
  document.getElementById('f_sku').value = item ? item.sku : '';
  document.getElementById('f_sku').disabled = !!item;
  document.getElementById('f_barcode').value = item ? (item.barcode||item.sku) : '';
  document.getElementById('f_name').value = item ? item.name : '';
  document.getElementById('f_category').value = item ? (item.category_id || '') : '';
  document.getElementById('f_supplier').value = item ? (item.supplier_id || '') : '';
  document.getElementById('f_unit').value = item ? item.unit : 'pcs';
  document.getElementById('f_bin').value = item ? (item.bin_location || '') : '';
  document.getElementById('f_cost').value = item ? item.cost_price : 0;
  document.getElementById('f_price').value = item ? item.selling_price : 0;
  document.getElementById('f_qty').value = item ? item.quantity : 0;
  document.getElementById('f_qty').disabled = !!item; // qty changes go through the Stock modal once item exists
  document.getElementById('f_reorder').value = item ? item.reorder_level : 5;
  document.getElementById('f_hsn').value=item?(item.hsn_code||''):''; document.getElementById('f_gst').value=item?(item.gst_rate||0):0; document.getElementById('f_image_data').value=item?(item.image_data||''):''; const preview=document.getElementById('imagePreview'); preview.src=item&&item.image_data?item.image_data:''; preview.classList.toggle('hidden',!(item&&item.image_data));
  document.getElementById('f_desc').value = item ? (item.description || '') : '';
  itemModalBackdrop.classList.remove('hidden');
}
function closeItemModal() { itemModalBackdrop.classList.add('hidden'); }

document.getElementById('itemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('itemId').value;
  const payload = {
    sku: document.getElementById('f_sku').value.trim(),
    barcode: document.getElementById('f_barcode').value.trim() || document.getElementById('f_sku').value.trim(),
    image_data: document.getElementById('f_image_data').value, hsn_code: document.getElementById('f_hsn').value.trim(), gst_rate: parseFloat(document.getElementById('f_gst').value)||0,
    name: document.getElementById('f_name').value.trim(),
    category_id: document.getElementById('f_category').value || null,
    supplier_id: document.getElementById('f_supplier').value || null,
    unit: document.getElementById('f_unit').value.trim() || 'pcs',
    bin_location: document.getElementById('f_bin').value.trim(),
    cost_price: parseFloat(document.getElementById('f_cost').value) || 0,
    selling_price: parseFloat(document.getElementById('f_price').value) || 0,
    reorder_level: parseInt(document.getElementById('f_reorder').value) || 0,
    description: document.getElementById('f_desc').value.trim(),
  };
  if (!id) payload.quantity = parseInt(document.getElementById('f_qty').value) || 0;

  try {
    if (id) {
      await api(`/items/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    } else {
      await api('/items', { method: 'POST', body: JSON.stringify(payload) });
    }
    showToast('Item saved');
    closeItemModal();
    loadInventory();
  } catch (err) {
    document.getElementById('itemFormMsg').textContent = err.message;
    document.getElementById('itemFormMsg').className = 'hint error';
  }
});

document.getElementById('f_image').addEventListener('change',e=>{const file=e.target.files[0];if(!file)return;if(file.size>1500000)return showToast('Image must be under 1.5 MB',true);const r=new FileReader();r.onload=()=>{document.getElementById('f_image_data').value=r.result;const p=document.getElementById('imagePreview');p.src=r.result;p.classList.remove('hidden')};r.readAsDataURL(file);});

// ---------- stock adjust modal ----------
const stockModalBackdrop = document.getElementById('stockModalBackdrop');
document.getElementById('closeStockModal').addEventListener('click', closeStockModal);
document.getElementById('cancelStockForm').addEventListener('click', closeStockModal);

function openStockModal(item) {
  document.getElementById('stockFormMsg').textContent = '';
  document.getElementById('stockItemId').value = item.item_id;
  document.getElementById('stockItemLabel').textContent = `${item.name} — currently ${item.quantity} ${item.unit} in stock.`;
  document.getElementById('stockChange').value = '';
  stockModalBackdrop.classList.remove('hidden');
}
function closeStockModal() { stockModalBackdrop.classList.add('hidden'); }

document.getElementById('stockForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const id = document.getElementById('stockItemId').value;
  const change_qty = parseInt(document.getElementById('stockChange').value);
  const reason = document.getElementById('stockReason').value;
  if (isNaN(change_qty) || change_qty === 0) {
    document.getElementById('stockFormMsg').textContent = 'Enter a non-zero number (negative to remove stock).';
    document.getElementById('stockFormMsg').className = 'hint error';
    return;
  }
  try {
    await api(`/items/${id}/stock`, { method: 'PATCH', body: JSON.stringify({ change_qty, reason }) });
    showToast('Stock updated');
    closeStockModal();
    loadInventory();
  } catch (err) {
    document.getElementById('stockFormMsg').textContent = err.message;
    document.getElementById('stockFormMsg').className = 'hint error';
  }
});

// ---------- sales / POS ----------
async function loadSalesView() {
  try {
    const [items, customers, sales] = await Promise.all([api('/items'), api('/customers'), api('/sales')]);
    state.customers = customers;
    state.sales = sales;
    populateCustomerSelect();
    const select = document.getElementById('saleItemSelect');
    select.innerHTML = items.filter(i => i.quantity > 0)
      .map(i => `<option value="${i.item_id}" data-price="${i.selling_price}" data-name="${escapeHtml(i.name)}" data-sku="${i.sku}" data-max="${i.quantity}">${escapeHtml(i.name)} (${i.sku}) — ${i.quantity} left</option>`).join('');
    renderRecentBills();
  } catch (err) { showToast(err.message, true); }
}

function populateCustomerSelect() {
  const select = document.getElementById('existingCustomer');
  if (!select) return;
  const current = select.value;
  select.innerHTML = '<option value="">New / walk-in customer</option>' + state.customers.map(c => `<option value="${c.customer_id}">${escapeHtml(c.name)}${c.phone ? ' — ' + escapeHtml(c.phone) : ''}</option>`).join('');
  select.value = current;
}

document.getElementById('existingCustomer').addEventListener('change', (e) => {
  const c = state.customers.find(x => String(x.customer_id) === e.target.value);
  document.getElementById('customerName').value = c?.name || '';
  document.getElementById('customerPhone').value = c?.phone || '';
  document.getElementById('customerEmail').value = c?.email || '';
  document.getElementById('customerAddress').value = c?.address || '';
  document.getElementById('customerGst').value = c?.gst_number || '';
});

document.getElementById('addSaleLine').addEventListener('click', () => {
  const select = document.getElementById('saleItemSelect');
  const opt = select.selectedOptions[0];
  if (!opt) return;
  const qty = parseInt(document.getElementById('saleItemQty').value) || 1;
  const max = parseInt(opt.dataset.max);
  if (qty > max) {
    showToast(`Only ${max} in stock`, true);
    return;
  }
  const itemId = opt.value;
  const existing = state.saleLines.find(l => l.item_id === itemId);
  if (existing) {
    existing.quantity += qty;
  } else {
    state.saleLines.push({
      item_id: itemId,
      name: opt.dataset.name,
      sku: opt.dataset.sku,
      unit_price: parseFloat(opt.dataset.price),
      quantity: qty,
    });
  }
  renderSaleLines();
});

function renderSaleLines() {
  const body = document.getElementById('saleLinesBody');
  body.innerHTML = state.saleLines.length
    ? state.saleLines.map((l, idx) => `
      <tr>
        <td><span class="item-name">${escapeHtml(l.name)}</span><br><span class="item-sku">${l.sku}</span></td>
        <td class="num">${l.quantity}</td>
        <td class="num">${money(l.unit_price)}</td>
        <td class="num">${money(l.unit_price * l.quantity)}</td>
        <td class="num"><button class="icon-btn" data-idx="${idx}">Remove</button></td>
      </tr>
    `).join('')
    : `<tr><td colspan="5"><p class="empty-state">No items added yet.</p></td></tr>`;

  const subtotal = state.saleLines.reduce((sum, l) => sum + l.unit_price * l.quantity, 0);
  const discount = Math.min(parseFloat(document.getElementById('saleDiscount').value) || 0, subtotal);
  const tax = (subtotal - discount) * ((parseFloat(document.getElementById('saleTax').value) || 0) / 100);
  const grand = subtotal - discount + tax;
  document.getElementById('saleTotal').textContent = money(grand);
  const paidInput = document.getElementById('amountPaid');
  const paid = paidInput.value === '' ? grand : Math.max(0, Math.min(parseFloat(paidInput.value) || 0, grand));
  document.getElementById('balanceLeft').textContent = money(Math.max(0, grand - paid));
}

document.getElementById('saleLinesBody').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-idx]');
  if (!btn) return;
  state.saleLines.splice(parseInt(btn.dataset.idx), 1);
  renderSaleLines();
});

document.getElementById('saleDiscount').addEventListener('input', renderSaleLines);
document.getElementById('saleTax').addEventListener('input', renderSaleLines);
document.getElementById('amountPaid').addEventListener('input', renderSaleLines);
document.getElementById('refreshBills').addEventListener('click', loadSalesView);

async function addByBarcode(){const code=document.getElementById('barcodeScanInput').value.trim();if(!code)return;try{const item=await api('/items/barcode/'+encodeURIComponent(code));const existing=state.saleLines.find(l=>l.item_id===item.item_id);if(existing)existing.quantity+=1;else state.saleLines.push({item_id:item.item_id,name:item.name,sku:item.sku,unit_price:item.selling_price,quantity:1});document.getElementById('barcodeScanInput').value='';renderSaleLines();showToast(item.name+' added');}catch(err){showToast(err.message,true);}}
document.getElementById('barcodeAddBtn').addEventListener('click',addByBarcode);document.getElementById('barcodeScanInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addByBarcode();}});

document.getElementById('completeSaleBtn').addEventListener('click', async () => {
  const msg = document.getElementById('saleMsg');
  msg.textContent = '';
  if (state.saleLines.length === 0) {
    msg.textContent = 'Add at least one item to the sale.';
    msg.className = 'hint error';
    return;
  }
  const customer_name = document.getElementById('customerName').value.trim() || 'Walk-in Customer';
  const customer_id = document.getElementById('existingCustomer').value || null;
  try {
    const sale = await api('/sales', {
      method: 'POST',
      body: JSON.stringify({
        customer_id,
        customer_name,
        customer_phone: document.getElementById('customerPhone').value.trim(),
        customer_email: document.getElementById('customerEmail').value.trim(),
        customer_address: document.getElementById('customerAddress').value.trim(),
        customer_gst: document.getElementById('customerGst').value.trim(),
        payment_method: document.getElementById('paymentMethod').value,
        discount_amount: parseFloat(document.getElementById('saleDiscount').value) || 0,
        tax_percent: parseFloat(document.getElementById('saleTax').value) || 0,
        amount_paid: document.getElementById('amountPaid').value === '' ? null : (parseFloat(document.getElementById('amountPaid').value) || 0),
        save_customer: document.getElementById('saveCustomer').checked,
      due_date: document.getElementById('saleDueDate').value || null,
        items: state.saleLines.map(l => ({ item_id: l.item_id, quantity: l.quantity })),
      }),
    });
    msg.textContent = `Sale recorded: ${sale.invoice_no}`;
    msg.className = 'hint success';
    state.saleLines = [];
    renderSaleLines();
    ['customerName','customerPhone','customerEmail','customerAddress','customerGst'].forEach(id => document.getElementById(id).value = '');
    document.getElementById('existingCustomer').value = ''; document.getElementById('saleDiscount').value = 0; document.getElementById('saleTax').value = 0; document.getElementById('amountPaid').value = '';
    await loadSalesView();
    openBill(sale.sale_id);
    showToast(`Sale complete — ${sale.invoice_no}`);
  } catch (err) {
    msg.textContent = err.message;
    msg.className = 'hint error';
  }
});


// ---------- suppliers ----------
async function loadSuppliers() {
  try { state.suppliers = await api('/suppliers'); renderSuppliers(); } catch (err) { showToast(err.message, true); }
}
function renderSuppliers() {
  document.getElementById('suppliersBody').innerHTML = state.suppliers.length ? state.suppliers.map(s => `<tr><td><strong>${escapeHtml(s.name)}</strong><br><span class="muted small">${escapeHtml(s.address || '—')}</span></td><td>${escapeHtml(s.contact_person || '—')}</td><td>${escapeHtml(s.phone || '—')}</td><td>${escapeHtml(s.email || '—')}</td><td>${escapeHtml(s.gst_number || '—')}</td><td class="num">${s.item_count || 0}</td><td class="num"><button class="icon-btn" data-sup-edit="${s.supplier_id}">Edit</button> <button class="icon-btn" data-sup-delete="${s.supplier_id}">Delete</button></td></tr>`).join('') : '<tr><td colspan="7"><p class="empty-state">No suppliers added.</p></td></tr>';
}
const supplierModal = document.getElementById('supplierModalBackdrop');
function openSupplierModal(supplier=null) {
  document.getElementById('supplierModalTitle').textContent = supplier ? 'Edit supplier' : 'Add supplier';
  document.getElementById('supplierId').value = supplier?.supplier_id || '';
  document.getElementById('supName').value = supplier?.name || '';
  document.getElementById('supContact').value = supplier?.contact_person || '';
  document.getElementById('supPhone').value = supplier?.phone || '';
  document.getElementById('supEmail').value = supplier?.email || '';
  document.getElementById('supGst').value = supplier?.gst_number || '';
  document.getElementById('supAddress').value = supplier?.address || '';
  document.getElementById('supplierFormMsg').textContent = '';
  supplierModal.classList.remove('hidden');
}
function closeSupplierModal(){ supplierModal.classList.add('hidden'); }
document.getElementById('openAddSupplier').addEventListener('click',()=>openSupplierModal());
document.getElementById('closeSupplierModal').addEventListener('click',closeSupplierModal);
document.getElementById('cancelSupplierForm').addEventListener('click',closeSupplierModal);
document.getElementById('suppliersBody').addEventListener('click', async e => {
  const edit=e.target.closest('[data-sup-edit]'), del=e.target.closest('[data-sup-delete]');
  if(edit) openSupplierModal(state.suppliers.find(s=>String(s.supplier_id)===edit.dataset.supEdit));
  if(del && confirm('Delete this supplier?')) { try { await api(`/suppliers/${del.dataset.supDelete}`,{method:'DELETE'}); showToast('Supplier deleted'); await loadSuppliers(); await loadReferenceData(); } catch(err){showToast(err.message,true);} }
});
document.getElementById('supplierForm').addEventListener('submit',async e=>{e.preventDefault(); const id=document.getElementById('supplierId').value; const payload={name:document.getElementById('supName').value.trim(),contact_person:document.getElementById('supContact').value.trim(),phone:document.getElementById('supPhone').value.trim(),email:document.getElementById('supEmail').value.trim(),gst_number:document.getElementById('supGst').value.trim(),address:document.getElementById('supAddress').value.trim()}; try{await api(id?`/suppliers/${id}`:'/suppliers',{method:id?'PUT':'POST',body:JSON.stringify(payload)}); closeSupplierModal(); showToast('Supplier saved'); await loadSuppliers(); await loadReferenceData();}catch(err){document.getElementById('supplierFormMsg').textContent=err.message;document.getElementById('supplierFormMsg').className='hint error';}});

// ---------- customers and bills ----------
async function loadCustomers(){try{const q=document.getElementById('customerSearch').value.trim();const payment=document.getElementById('customerPaymentFilter').value;const amount=document.getElementById('customerAmountFilter').value;state.customers=await api('/customers?search='+encodeURIComponent(q)+'&payment='+encodeURIComponent(payment)+'&amount='+encodeURIComponent(amount));renderCustomers();populateCustomerSelect();}catch(err){showToast(err.message,true);}}
function renderCustomers(){document.getElementById('customersBody').innerHTML=state.customers.length?state.customers.map(c=>`<tr><td><strong>${escapeHtml(c.name)}</strong><br><span class="muted small">${escapeHtml(c.address||'—')}</span></td><td>${escapeHtml(c.phone||'—')}</td><td>${escapeHtml(c.email||'—')}</td><td class="num">${c.bill_count||0}</td><td class="num">${money(c.total_billed)}</td><td class="num">${money(c.total_paid)}</td><td class="num"><strong>${money(c.total_due)}</strong></td><td>${c.last_purchase?new Date(c.last_purchase.replace(' ','T')+'Z').toLocaleDateString('en-IN'):'—'}</td><td class="num"><button class="icon-btn" data-cust-bills="${c.customer_id}">Bills</button> <button class="icon-btn" data-cust-edit="${c.customer_id}">Edit</button></td></tr>`).join(''):'<tr><td colspan="10"><p class="empty-state">No customers match this filter.</p></td></tr>'; }
const customerModal=document.getElementById('customerModalBackdrop');
function openCustomerModal(c=null){document.getElementById('customerModalTitle').textContent=c?'Edit customer':'Add customer';document.getElementById('customerId').value=c?.customer_id||'';document.getElementById('custName').value=c?.name||'';document.getElementById('custPhone').value=c?.phone||'';document.getElementById('custEmail').value=c?.email||'';document.getElementById('custGst').value=c?.gst_number||'';document.getElementById('custAddress').value=c?.address||'';document.getElementById('customerFormMsg').textContent='';customerModal.classList.remove('hidden');}
function closeCustomerModal(){customerModal.classList.add('hidden');}
document.getElementById('openAddCustomer').addEventListener('click',()=>openCustomerModal());document.getElementById('closeCustomerModal').addEventListener('click',closeCustomerModal);document.getElementById('cancelCustomerForm').addEventListener('click',closeCustomerModal);document.getElementById('customerSearch').addEventListener('input',debounce(loadCustomers,300));document.getElementById('customerPaymentFilter').addEventListener('change',loadCustomers);document.getElementById('customerAmountFilter').addEventListener('change',loadCustomers);
document.getElementById('customerForm').addEventListener('submit',async e=>{e.preventDefault();const id=document.getElementById('customerId').value,payload={name:document.getElementById('custName').value.trim(),phone:document.getElementById('custPhone').value.trim(),email:document.getElementById('custEmail').value.trim(),gst_number:document.getElementById('custGst').value.trim(),address:document.getElementById('custAddress').value.trim()};try{await api(id?`/customers/${id}`:'/customers',{method:id?'PUT':'POST',body:JSON.stringify(payload)});closeCustomerModal();showToast('Customer saved');loadCustomers();}catch(err){document.getElementById('customerFormMsg').textContent=err.message;document.getElementById('customerFormMsg').className='hint error';}});
document.getElementById('customersBody').addEventListener('click',async e=>{const edit=e.target.closest('[data-cust-edit]'),bills=e.target.closest('[data-cust-bills]');if(edit)openCustomerModal(state.customers.find(c=>String(c.customer_id)===edit.dataset.custEdit));if(bills){const c=await api(`/customers/${bills.dataset.custBills}`);if(!c.bills.length)return showToast('No bills for this customer');openBill(c.bills[0].sale_id);}});

function renderRecentBills(){const body=document.getElementById('recentBillsBody');body.innerHTML=state.sales.length?state.sales.map(s=>`<tr><td><strong>${escapeHtml(s.invoice_no)}</strong></td><td>${escapeHtml(s.display_customer||s.customer_name)}</td><td>${new Date(s.sale_date.replace(' ','T')+'Z').toLocaleString('en-IN')}</td><td>${escapeHtml(s.payment_method||'Cash')}</td><td class="num">${money(s.payable_total)}</td><td class="num">${money(s.paid_amount)}</td><td class="num"><strong>${money(s.balance_due)}</strong></td><td><span class="status ${s.payment_status==='paid'?'in-stock':s.payment_status==='partial'?'low-stock':'out-stock'}">${escapeHtml(s.payment_status||'unpaid')}</span></td><td class="num"><button class="icon-btn" data-bill-id="${s.sale_id}">View / Print</button>${Number(s.balance_due)>0.009?` <button class="icon-btn" data-pay-id="${s.sale_id}" data-due="${s.balance_due}">Receive</button>`:''}</td></tr>`).join(''):'<tr><td colspan="10"><p class="empty-state">No bills recorded yet.</p></td></tr>'; }
document.getElementById('recentBillsBody').addEventListener('click',async e=>{const b=e.target.closest('[data-bill-id]');if(b)return openBill(b.dataset.billId);const pay=e.target.closest('[data-pay-id]');if(pay){const amount=prompt(`Amount received (maximum ${money(pay.dataset.due)}):`,pay.dataset.due);if(amount===null)return;try{await api(`/sales/${pay.dataset.payId}/payment`,{method:'PATCH',body:JSON.stringify({amount:parseFloat(amount)})});showToast('Payment updated');await loadSalesView();if(document.getElementById('view-customers').classList.contains('hidden')===false)await loadCustomers();}catch(err){showToast(err.message,true);}}});
const billModal=document.getElementById('billModalBackdrop');
let currentBill=null; async function openBill(id){try{const b=await api(`/sales/${id}`);currentBill=b;const grand=b.grand_total>0?b.grand_total:b.total_amount;document.getElementById('billPrintArea').innerHTML=`<div class="invoice"><div class="invoice-head"><div><h1>StockVault</h1><p>Pune, Maharashtra</p></div><div class="invoice-meta"><strong>${escapeHtml(b.invoice_no)}</strong><span>${new Date(b.sale_date.replace(' ','T')+'Z').toLocaleString('en-IN')}</span></div></div><div class="invoice-customer"><div><small>BILL TO</small><strong>${escapeHtml(b.display_customer||'Walk-in Customer')}</strong><span>${escapeHtml(b.display_phone||'')}</span><span>${escapeHtml(b.display_email||'')}</span><span>${escapeHtml(b.display_address||'')}</span></div><div><small>PAYMENT</small><strong>${escapeHtml(b.payment_method||'Cash')}</strong>${b.display_gst?`<span>GST: ${escapeHtml(b.display_gst)}</span>`:''}</div></div><table class="invoice-table"><thead><tr><th>Item</th><th>SKU</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>${b.items.map(i=>`<tr><td>${escapeHtml(i.name)}</td><td>${escapeHtml(i.sku)}</td><td class="num">${i.quantity}</td><td class="num">${money(i.unit_price)}</td><td class="num">${money(i.line_total)}</td></tr>`).join('')}</tbody></table><div class="invoice-totals"><div><span>Subtotal</span><strong>${money(b.total_amount)}</strong></div><div><span>Discount</span><strong>− ${money(b.discount_amount)}</strong></div><div><span>Tax</span><strong>${money(b.tax_amount)}</strong></div><div class="grand"><span>Grand total</span><strong>${money(grand)}</strong></div><div><span>Paid</span><strong>${money(b.paid_amount)}</strong></div><div><span>Balance left</span><strong>${money(b.balance_due)}</strong></div><div><span>Status</span><strong>${escapeHtml(b.payment_status||'unpaid')}</strong></div></div><p class="invoice-thanks">Thank you for shopping with StockVault.</p></div>`;billModal.classList.remove('hidden');}catch(err){showToast(err.message,true);}}
function closeBill(){billModal.classList.add('hidden');}document.getElementById('closeBillModal').addEventListener('click',closeBill);document.getElementById('closeBillBtn').addEventListener('click',closeBill);document.getElementById('printBillBtn').addEventListener('click',()=>window.print());

// ---------- notifications ----------
async function loadNotifications() {
  try {
    const list = await api('/notifications');
    const container = document.getElementById('notificationsList');
    container.innerHTML = list.length
      ? list.map(n => `
        <div class="notif-item ${n.is_read ? '' : 'unread'} ${n.type === 'out_of_stock' ? 'out' : ''}" data-id="${n.notification_id}">
          <div class="notif-body">
            <p class="notif-msg">${escapeHtml(n.message)}</p>
            <span class="notif-time">${timeAgo(n.created_at)}</span>
          </div>
          ${n.is_read ? '' : `<button class="icon-btn" data-mark="${n.notification_id}">Mark read</button>`}
        </div>
      `).join('')
      : `<p class="empty-state">No notifications yet. You'll see alerts here when stock runs low.</p>`;

    const unread = list.filter(n => !n.is_read).length;
    updateNotifBadge(unread);
  } catch (err) {
    showToast(err.message, true);
  }
}

document.getElementById('notificationsList').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-mark]');
  if (!btn) return;
  try {
    await api(`/notifications/${btn.dataset.mark}/read`, { method: 'PATCH' });
    loadNotifications();
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('markAllRead').addEventListener('click', async () => {
  try {
    await api('/notifications/read-all', { method: 'PATCH' });
    loadNotifications();
    showToast('All notifications marked read');
  } catch (err) {
    showToast(err.message, true);
  }
});

document.getElementById('refreshDashboard').addEventListener('click', loadDashboard);

// ---------- boot ----------
async function boot() {
  await loadReferenceData();
  await loadDashboard();
  try {
    const c = await api('/notifications/count');
    updateNotifBadge(c.unread);
  } catch (_) {}
}
boot();


// ---------- invoice PDF and WhatsApp sharing ----------
function pdfSafe(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[\u0080-\uFFFF]/g, ch => {
      const map = {'–':'-','—':'-','‘':"'",'’':"'",'“':'"','”':'"','₹':'Rs. '};
      return map[ch] || '?';
    });
}

function makeInvoicePdfBlob(bill) {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const left = 42;
  const right = pageWidth - 42;
  const lines = [];
  const grand = Number(bill.grand_total) > 0 ? Number(bill.grand_total) : Number(bill.total_amount || 0);
  const dateText = new Date(bill.sale_date.replace(' ', 'T') + 'Z').toLocaleString('en-IN');

  // PDF drawing commands are generated page-by-page using built-in Helvetica.
  const pages = [];
  let commands = [];
  let y = pageHeight - 48;

  const text = (value, x, yy, size=10, bold=false, align='left') => {
    const str = pdfSafe(value);
    let tx = x;
    if (align === 'right') tx = x - (str.length * size * 0.50);
    commands.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${tx.toFixed(2)} ${yy.toFixed(2)} Tm (${str}) Tj ET`);
  };
  const line = (x1, y1, x2, y2, width=0.5) => commands.push(`${width} w ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  const finishPage = () => { pages.push(commands.join('\n')); commands=[]; y=pageHeight-48; };
  const header = () => {
    text('STOCKVAULT', left, y, 18, true); y -= 17;
    text('Pune, Maharashtra', left, y, 9); 
    text('TAX INVOICE', right, pageHeight-48, 14, true, 'right');
    text(bill.invoice_no, right, pageHeight-65, 10, true, 'right');
    text(dateText, right, pageHeight-79, 8, false, 'right');
    y -= 20; line(left, y, right, y, 1); y -= 22;
  };
  const tableHeader = () => {
    text('Item', left, y, 9, true); text('SKU', 286, y, 9, true);
    text('Qty', 405, y, 9, true, 'right'); text('Rate', 475, y, 9, true, 'right'); text('Amount', right, y, 9, true, 'right');
    y -= 7; line(left, y, right, y); y -= 15;
  };
  const ensureSpace = (needed=24) => {
    if (y < 80 + needed) { finishPage(); header(); tableHeader(); }
  };

  header();
  text('BILL TO', left, y, 8, true); y -= 15;
  text(bill.display_customer || 'Walk-in Customer', left, y, 11, true); y -= 14;
  if (bill.display_phone) { text(`Phone: ${bill.display_phone}`, left, y, 9); y -= 13; }
  if (bill.display_email) { text(`Email: ${bill.display_email}`, left, y, 9); y -= 13; }
  if (bill.display_address) { text(`Address: ${bill.display_address}`, left, y, 9); y -= 13; }
  if (bill.display_gst) { text(`GSTIN: ${bill.display_gst}`, left, y, 9); y -= 13; }
  text(`Payment: ${bill.payment_method || 'Cash'}`, right, y + 39, 9, true, 'right');
  y -= 7; line(left, y, right, y); y -= 18;
  tableHeader();

  for (const item of bill.items || []) {
    ensureSpace(26);
    let name = String(item.name || 'Item');
    if (name.length > 36) name = name.slice(0, 33) + '...';
    text(name, left, y, 8.5);
    text(item.sku || '', 286, y, 8);
    text(String(item.quantity), 405, y, 8.5, false, 'right');
    text(`Rs. ${Number(item.unit_price || 0).toFixed(2)}`, 475, y, 8.5, false, 'right');
    text(`Rs. ${Number(item.line_total || 0).toFixed(2)}`, right, y, 8.5, false, 'right');
    y -= 18;
  }
  y -= 3; line(left, y, right, y); y -= 18;
  const totalRow=(label,value,bold=false)=>{ensureSpace(18);text(label,405,y,9,bold,'right');text(value,right,y,9,bold,'right');y-=16;};
  totalRow('Subtotal', `Rs. ${Number(bill.total_amount||0).toFixed(2)}`);
  totalRow('Discount', `Rs. ${Number(bill.discount_amount||0).toFixed(2)}`);
  totalRow('Tax', `Rs. ${Number(bill.tax_amount||0).toFixed(2)}`);
  totalRow('Grand Total', `Rs. ${grand.toFixed(2)}`, true);
  totalRow('Paid', `Rs. ${Number(bill.paid_amount||0).toFixed(2)}`);
  totalRow('Balance', `Rs. ${Number(bill.balance_due||0).toFixed(2)}`, true);
  y -= 10; text('Thank you for shopping with StockVault.', left, y, 9, true);
  finishPage();

  // Minimal valid PDF 1.4 document with one content stream per page.
  const objects = [];
  const addObj = body => { objects.push(body); return objects.length; };
  const catalogId = addObj('');
  const pagesId = addObj('');
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pageIds = [];
  for (const content of pages) {
    const bytes = new TextEncoder().encode(content).length;
    const streamId = addObj(`<< /Length ${bytes} >>\nstream\n${content}\nendstream`);
    const pageId = addObj(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${streamId} 0 R >>`);
    pageIds.push(pageId);
  }
  objects[catalogId-1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId-1] = `<< /Type /Pages /Kids [${pageIds.map(id=>`${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  objects.forEach((obj, idx) => { offsets.push(pdf.length); pdf += `${idx+1} 0 obj\n${obj}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;
  for (let i=1;i<offsets.length;i++) pdf += `${String(offsets[i]).padStart(10,'0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length+1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([new TextEncoder().encode(pdf)], {type:'application/pdf'});
}

function invoicePdfFile(bill) {
  const safeName = String(bill.invoice_no || 'invoice').replace(/[^A-Za-z0-9_-]/g, '_');
  return new File([makeInvoicePdfBlob(bill)], `${safeName}.pdf`, {type:'application/pdf'});
}

function downloadCurrentBillPdf() {
  if (!currentBill) return;
  const file = invoicePdfFile(currentBill);
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast('Invoice PDF downloaded');
}

document.getElementById('downloadBillPdfBtn').addEventListener('click', downloadCurrentBillPdf);

async function blobToDataUrl(blob) {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read the invoice PDF'));
    reader.readAsDataURL(blob);
  });
}

document.getElementById('whatsappBillBtn').addEventListener('click', async () => {
  if (!currentBill) return;
  const button = document.getElementById('whatsappBillBtn');
  const originalText = button.textContent;
  button.disabled = true;
  button.textContent = 'Preparing PDF link...';

  try {
    const phoneDigits = String(currentBill.display_phone || '').replace(/\D/g, '');
    if (phoneDigits && phoneDigits.length < 10) throw new Error('Customer phone number is invalid');
    const phone = phoneDigits.length > 10 ? phoneDigits : `91${phoneDigits.slice(-10)}`;
    const grand = Number(currentBill.grand_total) > 0 ? Number(currentBill.grand_total) : Number(currentBill.total_amount || 0);
    const pdfDataUrl = await blobToDataUrl(makeInvoicePdfBlob(currentBill));
    const saved = await api('/invoices/pdf', {
      method: 'POST',
      body: JSON.stringify({ invoice_no: currentBill.invoice_no, pdf_base64: pdfDataUrl })
    });

    const billDate = new Date((currentBill.sale_date || new Date().toISOString()).replace(' ', 'T')).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
    const message = `🏪 *StockVault*\n\nDear ${currentBill.display_customer || 'Customer'},\n\nThank you for shopping with us.\n\n🧾 Invoice No.: ${currentBill.invoice_no}\n📅 Date: ${billDate}\n💰 Total Amount: ₹${grand.toFixed(2)}\n\nYour invoice PDF is available here:\n\n${saved.url}\n\nIf you have any questions regarding your order, please feel free to contact us.\n\nThank you for choosing StockVault.\n\n📍 RTO Road, Nashik, Maharashtra`;
    const whatsappUrl = `https://wa.me/${phoneDigits ? phone : ''}?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
    showToast('PDF link created and WhatsApp opened');
  } catch (err) {
    showToast(err.message || 'Unable to prepare WhatsApp invoice', true);
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
});

// ---------- purchases ----------
let purchaseLines=[];
async function loadPurchases(){ await loadReferenceData(); state.items=await api('/items'); const rows=await api('/purchases'); document.getElementById('purchaseSupplier').innerHTML='<option value="">Select supplier</option>'+state.suppliers.map(x=>`<option value="${x.supplier_id}">${x.name}</option>`).join(''); document.getElementById('purchaseItem').innerHTML='<option value="">Select inventory item</option>'+state.items.map(x=>`<option value="${x.item_id}" data-cost="${x.cost_price}">${x.name} (${x.sku})</option>`).join(''); document.getElementById('purchasesBody').innerHTML=rows.length?rows.map(x=>`<tr><td>#${x.purchase_id}</td><td>${x.supplier_name||'-'}</td><td>${x.invoice_number||'-'}</td><td>${x.purchase_date}</td><td class="num">${money(x.grand_total)}</td><td class="num">${money(x.paid_amount)}</td><td class="num">${money(x.balance_due)}</td><td><span class="status ${x.payment_status}">${x.payment_status}</span></td></tr>`).join(''):'<tr><td colspan="8" class="empty-state">No purchases recorded.</td></tr>'; }
function renderPurchaseLines(){document.getElementById('purchaseLinesBody').innerHTML=purchaseLines.map((x,i)=>`<tr><td>${x.name}</td><td class="num">${x.quantity}</td><td class="num">${money(x.cost_price)}</td><td class="num">${money(x.quantity*x.cost_price)}</td><td><button class="btn btn-danger btn-sm" onclick="purchaseLines.splice(${i},1);renderPurchaseLines()">×</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty-state">Add products to this purchase.</td></tr>'}
document.getElementById('newPurchaseBtn').onclick=()=>{document.getElementById('purchaseFormPanel').hidden=false;document.getElementById('purchaseDate').value=new Date().toISOString().slice(0,10)};
document.getElementById('cancelPurchase').onclick=()=>document.getElementById('purchaseFormPanel').hidden=true;
document.getElementById('purchaseItem').onchange=e=>{const o=e.target.selectedOptions[0];document.getElementById('purchaseCost').value=o?.dataset.cost||''};
document.getElementById('addPurchaseLine').onclick=()=>{const id=Number(document.getElementById('purchaseItem').value),qty=Number(document.getElementById('purchaseQty').value),cost=Number(document.getElementById('purchaseCost').value),it=state.items.find(x=>x.item_id===id);if(!it||qty<=0||cost<0)return showToast('Select an item and enter valid quantity/cost',true);purchaseLines.push({item_id:id,name:it.name,quantity:qty,cost_price:cost});renderPurchaseLines()};
document.getElementById('savePurchase').onclick=async()=>{try{await api('/purchases',{method:'POST',body:JSON.stringify({supplier_id:Number(document.getElementById('purchaseSupplier').value),invoice_number:document.getElementById('purchaseInvoice').value,purchase_date:document.getElementById('purchaseDate').value,tax_rate:Number(document.getElementById('purchaseTax').value),paid_amount:Number(document.getElementById('purchasePaid').value),payment_method:document.getElementById('purchaseMethod').value,items:purchaseLines})});purchaseLines=[];renderPurchaseLines();document.getElementById('purchaseFormPanel').hidden=true;showToast('Purchase received and stock updated');await loadPurchases()}catch(e){showToast(e.message,true)}};

// ---------- payments ----------
async function loadPayments(){
  try{
    const [dues,history]=await Promise.all([api('/payments/dues'),api('/payments')]);
    const sm=dues.summary||{};
    document.getElementById('paymentSummary').innerHTML=`
      <div class="stat-card"><span class="stat-label">Customer outstanding</span><span class="stat-value">${money(sm.customer_due||0)}</span><span class="stat-sub">${sm.customer_invoices||0} invoices</span></div>
      <div class="stat-card"><span class="stat-label">Supplier payable</span><span class="stat-value">${money(sm.supplier_due||0)}</span><span class="stat-sub">${sm.supplier_invoices||0} purchases</span></div>
      <div class="stat-card"><span class="stat-label">Payments received</span><span class="stat-value">${money(sm.received_total||0)}</span></div>
      <div class="stat-card"><span class="stat-label">Payments made</span><span class="stat-value">${money(sm.paid_total||0)}</span></div>`;
    const card=(x,type)=>`<div class="due-card"><div><strong>${type==='customer'?(x.customer_name||'Walk-in customer'):(x.supplier_name||'Unknown supplier')}</strong><small>${x.invoice_number||'#'+(x.sale_id||x.purchase_id)} · Due ${money(x.balance_due)}</small></div><button class="btn btn-secondary btn-sm" onclick="recordPayment('${type}',${x.sale_id||x.purchase_id},${x.balance_due})">Record payment</button></div>`;
    document.getElementById('customerDues').innerHTML=dues.customers.map(x=>card(x,'customer')).join('')||'<p class="empty-state">No customer dues. Create a credit/partial sale to see it here.</p>';
    document.getElementById('supplierDues').innerHTML=dues.suppliers.map(x=>card(x,'supplier')).join('')||'<p class="empty-state">No supplier dues. Record a partially paid purchase to see it here.</p>';
    document.getElementById('paymentsBody').innerHTML=history.map(x=>`<tr><td>${x.payment_date}</td><td>${x.party_type}</td><td>${x.customer_name||x.supplier_name||'-'}</td><td>${x.sale_invoice||x.purchase_invoice||x.reference||'-'}</td><td>${x.payment_method}</td><td class="num">${money(x.amount)}</td></tr>`).join('')||'<tr><td colspan="6" class="empty-state">No payment entries yet.</td></tr>';
  }catch(e){showToast(e.message||'Unable to load payments',true)}
}
async function recordPayment(type,id,due){const amount=prompt(`Enter payment amount (maximum ${due})`,due);if(!amount)return;const method=prompt('Payment method: Cash / UPI / Card / Bank Transfer','Cash')||'Cash';try{await api('/payments',{method:'POST',body:JSON.stringify({party_type:type,[type==='customer'?'sale_id':'purchase_id']:id,amount:Number(amount),payment_method:method})});showToast('Payment recorded');loadPayments()}catch(e){showToast(e.message,true)}}

// ---------- reports ----------
let currentReport=null;
async function loadReports(){const today=new Date(),first=new Date(today.getFullYear(),today.getMonth(),1);document.getElementById('reportFrom').value ||= first.toISOString().slice(0,10);document.getElementById('reportTo').value ||= today.toISOString().slice(0,10);await runReport()}
async function runReport(){
  const content=document.getElementById('reportContent');
  try{
    content.innerHTML='<p class="empty-state">Generating report...</p>';
    const from=document.getElementById('reportFrom').value,to=document.getElementById('reportTo').value;
    currentReport=await api(`/reports/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    const r=currentReport;
    content.innerHTML=`<div class="stat-grid"><div class="stat-card"><span class="stat-label">Sales</span><span class="stat-value">${money(r.sales.total)}</span><span class="stat-sub">${r.sales.count} invoices · Due ${money(r.sales.due)}</span></div><div class="stat-card"><span class="stat-label">Purchases</span><span class="stat-value">${money(r.purchases.total)}</span><span class="stat-sub">${r.purchases.count} entries · Due ${money(r.purchases.due)}</span></div><div class="stat-card"><span class="stat-label">Gross profit</span><span class="stat-value">${money(r.sales.profit)}</span></div><div class="stat-card"><span class="stat-label">GST collected</span><span class="stat-value">${money(r.sales.tax)}</span></div><div class="stat-card"><span class="stat-label">Stock at cost</span><span class="stat-value">${money(r.inventory.cost_value)}</span><span class="stat-sub">${r.inventory.units} units</span></div><div class="stat-card"><span class="stat-label">Low / out of stock</span><span class="stat-value">${r.inventory.low_stock} / ${r.inventory.out_of_stock}</span></div></div><div class="split-grid"><div class="panel"><div class="panel-head"><h2>Top products</h2></div>${r.topProducts.map(x=>`<div class="report-row"><span>${x.name}</span><b>${x.units} units · ${money(x.revenue)}</b></div>`).join('')||'<p class="empty-state">No sales in this date range. The report is still generated successfully.</p>'}</div><div class="panel"><div class="panel-head"><h2>Supplier purchases</h2></div>${r.supplierPurchases.map(x=>`<div class="report-row"><span>${x.name}</span><b>${x.orders} orders · ${money(x.total)}</b></div>`).join('')||'<p class="empty-state">No purchases in this date range.</p>'}</div></div>`;
  }catch(e){currentReport=null;content.innerHTML=`<div class="panel"><p class="empty-state">Report could not be generated: ${escapeHtml(e.message||'Unknown error')}</p></div>`;showToast(e.message||'Report generation failed',true)}
}
document.getElementById('runReport').onclick=runReport;document.getElementById('printReport').onclick=()=>window.print();document.getElementById('exportReportCsv').onclick=()=>{if(!currentReport)return showToast('Run the report first',true);const rows=[['Metric','Value'],['Sales',currentReport.sales.total],['Sales invoices',currentReport.sales.count],['Sales due',currentReport.sales.due],['Purchases',currentReport.purchases.total],['Purchase due',currentReport.purchases.due],['Profit',currentReport.sales.profit],['GST collected',currentReport.sales.tax],['Stock cost value',currentReport.inventory.cost_value],['Stock retail value',currentReport.inventory.retail_value],['Low stock products',currentReport.inventory.low_stock],['Out of stock products',currentReport.inventory.out_of_stock]];const blob=new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`StockVault-Report-${document.getElementById('reportFrom').value}-to-${document.getElementById('reportTo').value}.csv`;a.click();URL.revokeObjectURL(a.href)};

// ---------- barcode center ----------
async function loadBarcodeCenter(){await loadInventory();renderBarcodeCards(state.items.slice(0,60))}
function renderBarcodeCards(items){document.getElementById('barcodeGrid').innerHTML=items.map(x=>`<label class="barcode-card"><input type="checkbox" class="barcode-select" value="${x.item_id}" checked><strong>${x.name}</strong><small>${x.sku} · ${x.barcode||x.sku}</small><img src="/api/items/${x.item_id}/barcode.svg" alt="Barcode ${x.sku}"><span>${money(x.selling_price)}</span></label>`).join('')||'<p class="empty-state">No matching products.</p>'}
document.getElementById('barcodeCenterFind').onclick=async()=>{const q=document.getElementById('barcodeCenterSearch').value.trim();const items=await api('/items'+(q?`?search=${encodeURIComponent(q)}`:''));renderBarcodeCards(items)};document.getElementById('barcodeCenterSearch').onkeydown=e=>{if(e.key==='Enter')document.getElementById('barcodeCenterFind').click()};document.getElementById('printSelectedLabels').onclick=()=>{document.querySelectorAll('.barcode-card').forEach(c=>c.classList.toggle('print-hide',!c.querySelector('input').checked));window.print();document.querySelectorAll('.barcode-card').forEach(c=>c.classList.remove('print-hide'))};


// ---------- AI Assistant ----------
const aiChatHistory = [];
let aiBusy = false;

function aiEscape(text) {
  return String(text ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function aiFormat(text) {
  return aiEscape(text).replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
}
function appendAiMessage(role, text, remember = true) {
  const box = document.getElementById('aiMessages');
  if (!box) return;
  const row = document.createElement('div');
  row.className = `ai-message ${role}`;
  row.innerHTML = `<div class="ai-avatar">${role === 'user' ? 'You' : 'AI'}</div><div class="ai-bubble">${aiFormat(text)}</div>`;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
  if (remember) {
    aiChatHistory.push({ role, content: String(text) });
    if (aiChatHistory.length > 16) aiChatHistory.splice(0, aiChatHistory.length - 16);
  }
}
async function loadAiAssistant() {
  try {
    const status = await api('/ai/status');
    const el = document.getElementById('aiStatus');
    const mode = document.getElementById('aiModeLabel');
    if (!el || !mode) return;
    el.classList.toggle('online', status.configured);
    el.innerHTML = `<span class="ai-status-dot"></span><span>${status.configured ? `Gemini · ${aiEscape(status.model)}` : 'Local smart mode'}</span>`;
    mode.textContent = status.configured ? `Powered by Gemini (${status.model}) + live warehouse data` : 'Local database assistant · add API key for full AI';
  } catch (_) {}
}
async function sendAiMessage(prefill) {
  if (aiBusy) return;
  const input = document.getElementById('aiInput');
  const message = String(prefill ?? input.value).trim();
  if (!message) return;
  if (!prefill) input.value = '';
  appendAiMessage('user', message);
  aiBusy = true;
  const btn = document.getElementById('sendAiMessage');
  btn.disabled = true; btn.textContent = 'Thinking…';
  const thinking = document.createElement('div');
  thinking.className = 'ai-message assistant ai-thinking';
  thinking.innerHTML = '<div class="ai-avatar">AI</div><div class="ai-bubble"><span></span><span></span><span></span></div>';
  document.getElementById('aiMessages').appendChild(thinking);
  try {
    const payloadHistory = aiChatHistory.slice(0, -1).slice(-8);
    const data = await api('/ai/chat', { method: 'POST', body: JSON.stringify({ message, history: payloadHistory }) });
    thinking.remove();
    appendAiMessage('assistant', data.reply || 'I could not produce an answer.');
    const mode = document.getElementById('aiModeLabel');
    if (mode && data.mode === 'local') mode.textContent = 'Local database assistant · add API key for full AI';
  } catch (e) {
    thinking.remove();
    appendAiMessage('assistant', `I couldn't answer that: ${e.message}`, false);
  } finally {
    aiBusy = false; btn.disabled = false; btn.textContent = 'Send'; input.focus();
  }
}
const aiSendBtn = document.getElementById('sendAiMessage');
if (aiSendBtn) aiSendBtn.addEventListener('click', () => sendAiMessage());
const aiInput = document.getElementById('aiInput');
if (aiInput) aiInput.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAiMessage(); } });
document.querySelectorAll('.ai-prompt').forEach(btn => btn.addEventListener('click', () => sendAiMessage(btn.dataset.aiPrompt)));
const clearAi = document.getElementById('clearAiChat');
if (clearAi) clearAi.addEventListener('click', () => {
  aiChatHistory.length = 0;
  document.getElementById('aiMessages').innerHTML = '<div class="ai-message assistant"><div class="ai-avatar">AI</div><div class="ai-bubble">Chat cleared. What would you like to know about the warehouse?</div></div>';
});
