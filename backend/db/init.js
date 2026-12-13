// db/init.js
// Creates (if needed) and seeds a local SQLite database that mirrors the
// MySQL schema in /database/schema.sql, so the whole app runs out-of-the-box
// with zero external database setup. Swap this file for a MySQL connection
// pool in production if you'd rather point at the schema.sql directly.

const path = require('path');
const Database = require('better-sqlite3');

const DB_PATH = path.join(__dirname, 'warehouse.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function tableExists(name) {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?")
    .get(name);
  return !!row;
}

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name     TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT 'staff',
      created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS categories (
      category_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL UNIQUE,
      description   TEXT
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      supplier_id    INTEGER PRIMARY KEY AUTOINCREMENT,
      name           TEXT NOT NULL,
      contact_person TEXT,
      phone          TEXT,
      email          TEXT,
      address        TEXT,
      created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS items (
      item_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      sku           TEXT NOT NULL UNIQUE,
      name          TEXT NOT NULL,
      category_id   INTEGER REFERENCES categories(category_id) ON DELETE SET NULL,
      supplier_id   INTEGER REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
      unit          TEXT NOT NULL DEFAULT 'pcs',
      cost_price    REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      quantity      INTEGER NOT NULL DEFAULT 0,
      reorder_level INTEGER NOT NULL DEFAULT 5,
      bin_location  TEXT,
      description   TEXT,
      is_active     INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      sale_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_no    TEXT NOT NULL UNIQUE,
      customer_name TEXT DEFAULT 'Walk-in Customer',
      user_id       INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
      total_amount  REAL NOT NULL DEFAULT 0,
      sale_date     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      sale_item_id  INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id       INTEGER NOT NULL REFERENCES sales(sale_id) ON DELETE CASCADE,
      item_id       INTEGER NOT NULL REFERENCES items(item_id),
      quantity      INTEGER NOT NULL,
      unit_price    REAL NOT NULL,
      line_total    REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      movement_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id       INTEGER NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
      change_qty    INTEGER NOT NULL,
      reason        TEXT NOT NULL,
      reference     TEXT,
      user_id       INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
      created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_id         INTEGER REFERENCES items(item_id) ON DELETE CASCADE,
      type            TEXT NOT NULL DEFAULT 'low_stock',
      message         TEXT NOT NULL,
      is_read         INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_items_quantity ON items(quantity);
  `);
}


function columnExists(table, column) {
  return db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === column);
}

function migrateSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      customer_id   INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      phone         TEXT,
      email         TEXT,
      address       TEXT,
      gst_number    TEXT,
      created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

    CREATE TABLE IF NOT EXISTS purchases (
      purchase_id INTEGER PRIMARY KEY AUTOINCREMENT,
      supplier_id INTEGER REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
      invoice_number TEXT,
      purchase_date TEXT NOT NULL DEFAULT (date('now')),
      subtotal REAL NOT NULL DEFAULT 0,
      tax_amount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance_due REAL NOT NULL DEFAULT 0,
      payment_status TEXT NOT NULL DEFAULT 'unpaid',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS purchase_items (
      purchase_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_id INTEGER NOT NULL REFERENCES purchases(purchase_id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES items(item_id),
      quantity INTEGER NOT NULL,
      cost_price REAL NOT NULL,
      line_total REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS payments (
      payment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      party_type TEXT NOT NULL CHECK(party_type IN ('customer','supplier')),
      customer_id INTEGER REFERENCES customers(customer_id) ON DELETE SET NULL,
      supplier_id INTEGER REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
      sale_id INTEGER REFERENCES sales(sale_id) ON DELETE SET NULL,
      purchase_id INTEGER REFERENCES purchases(purchase_id) ON DELETE SET NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      payment_date TEXT NOT NULL DEFAULT (date('now')),
      reference TEXT,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_purchases_supplier ON purchases(supplier_id);
    CREATE INDEX IF NOT EXISTS idx_payments_date ON payments(payment_date);
  `);

  const saleColumns = [
    ['customer_id', 'INTEGER REFERENCES customers(customer_id) ON DELETE SET NULL'],
    ['customer_phone', 'TEXT'],
    ['customer_email', 'TEXT'],
    ['customer_address', 'TEXT'],
    ['customer_gst', 'TEXT'],
    ['payment_method', "TEXT NOT NULL DEFAULT 'Cash'"],
    ['discount_amount', 'REAL NOT NULL DEFAULT 0'],
    ['tax_amount', 'REAL NOT NULL DEFAULT 0'],
    ['grand_total', 'REAL NOT NULL DEFAULT 0'],
    ['paid_amount', 'REAL NOT NULL DEFAULT 0'],
    ['balance_due', 'REAL NOT NULL DEFAULT 0'],
    ['payment_status', "TEXT NOT NULL DEFAULT 'unpaid'"]
  ];
  for (const [name, definition] of saleColumns) {
    if (!columnExists('sales', name)) db.exec(`ALTER TABLE sales ADD COLUMN ${name} ${definition}`);
  }

  if (!columnExists('suppliers', 'gst_number')) db.exec('ALTER TABLE suppliers ADD COLUMN gst_number TEXT');
  const itemColumns = [
    ['barcode', 'TEXT'], ['image_data', 'TEXT'], ['hsn_code', 'TEXT'], ['gst_rate', 'REAL NOT NULL DEFAULT 0']
  ];
  for (const [name, definition] of itemColumns) {
    if (!columnExists('items', name)) db.exec(`ALTER TABLE items ADD COLUMN ${name} ${definition}`);
  }
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_items_barcode ON items(barcode) WHERE barcode IS NOT NULL');
  const saleItemColumns = [['cost_price', 'REAL NOT NULL DEFAULT 0'], ['profit', 'REAL NOT NULL DEFAULT 0']];
  for (const [name, definition] of saleItemColumns) {
    if (!columnExists('sale_items', name)) db.exec(`ALTER TABLE sale_items ADD COLUMN ${name} ${definition}`);
  }
  if (!columnExists('sales', 'profit_amount')) db.exec('ALTER TABLE sales ADD COLUMN profit_amount REAL NOT NULL DEFAULT 0');
  if (!columnExists('sales', 'due_date')) db.exec('ALTER TABLE sales ADD COLUMN due_date TEXT');
  db.exec(`
    UPDATE sales SET grand_total = total_amount WHERE grand_total = 0;
    UPDATE sales
       SET paid_amount = CASE WHEN payment_status = 'paid' THEN grand_total ELSE COALESCE(paid_amount, 0) END;
    UPDATE sales
       SET balance_due = MAX(0, grand_total - COALESCE(paid_amount, 0));
    UPDATE sales
       SET payment_status = CASE
         WHEN balance_due <= 0 THEN 'paid'
         WHEN paid_amount > 0 THEN 'partial'
         ELSE 'unpaid'
       END;
  `);
}

function seed() {
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (catCount > 0) return;

  const insertCat = db.prepare('INSERT INTO categories (name, description) VALUES (?, ?)');
  const categories = [
    ['Hinges', 'Door, cabinet and furniture hinges'],
    ['Handles & Knobs', 'Drawer, cabinet and door handles'],
    ['Locks & Latches', 'Furniture, cabinet and door security fittings'],
    ['Drawer Slides', 'Telescopic channels and drawer runners'],
    ['Screws & Fasteners', 'Wood, chipboard, drywall, machine and self-tapping screws'],
    ['Furniture Legs', 'Metal, plastic and wooden furniture legs'],
    ['Brackets & Braces', 'L-brackets, corner braces and supports'],
    ['Adhesives & Sealants', 'Wood glues, sealants, tapes and fillers'],
    ['Bolts, Nuts & Washers', 'Hex bolts, nuts, washers and threaded fasteners'],
    ['Nails & Pins', 'Wire nails, panel pins and upholstery fasteners'],
    ['Tools & Accessories', 'Drill bits, driver bits and installation tools'],
  ];
  const catIds = {};
  for (const [name, desc] of categories) {
    const info = insertCat.run(name, desc);
    catIds[name] = info.lastInsertRowid;
  }

  const insertSup = db.prepare(
    'INSERT INTO suppliers (name, contact_person, phone, email, address, gst_number) VALUES (?, ?, ?, ?, ?, ?)'
  );
  const suppliers = [
    ['Hettich India Pvt Ltd', 'Rakesh Sharma', '9822011223', 'sales@hettich-demo.in', 'MIDC, Pune', '27AAACH0001A1Z1'],
    ['Ebco Fittings Co.', 'Anita Deshmukh', '9876543210', 'orders@ebco-demo.in', 'Bhosari, Pune', '27AAACE0002B1Z2'],
    ['Hafele Distributors', 'Vikram Nair', '9765432109', 'contact@hafele-demo.in', 'Chinchwad, Pune', '27AAACH0003C1Z3'],
    ['Godrej', 'Amit Patil', '9823101001', 'godrej@stockvault-demo.in', 'Nashik, Maharashtra', '27AAACG1001A1Z1'],
    ['Metalico', 'Sanjay More', '9823101002', 'metalico@stockvault-demo.in', 'Mumbai, Maharashtra', '27AAACM1002B1Z2'],
    ['MaQueen', 'Neeraj Shah', '9823101003', 'maqueen@stockvault-demo.in', 'Ahmedabad, Gujarat', '24AAACM1003C1Z3'],
    ['DRS PREMIUM', 'Rahul Singh', '9823101004', 'drspremium@stockvault-demo.in', 'Delhi, India', '07AAACD1004D1Z4'],
    ['National Steel', 'Imran Khan', '9823101005', 'nationalsteel@stockvault-demo.in', 'Pune, Maharashtra', '27AAACN1005E1Z5'],
    ['MUSUF', 'Yusuf Shaikh', '9823101006', 'musuf@stockvault-demo.in', 'Nashik, Maharashtra', '27AAACM1006F1Z6'],
    ['EX-PRO', 'Kunal Mehta', '9823101007', 'expro@stockvault-demo.in', 'Rajkot, Gujarat', '24AAACE1007G1Z7'],
    ['Kriva', 'Pooja Jain', '9823101008', 'kriva@stockvault-demo.in', 'Jaipur, Rajasthan', '08AAACK1008H1Z8'],
    ['VINAYAK', 'Mahesh Joshi', '9823101009', 'vinayak@stockvault-demo.in', 'Nashik, Maharashtra', '27AAACV1009J1Z9'],
    ['R.Kumar', 'Rohit Kumar', '9823101010', 'rkumar@stockvault-demo.in', 'Indore, Madhya Pradesh', '23AAACR1010K1Z0'],
    ['Dorset', 'Ajay Kulkarni', '9823202001', 'dorset@stockvault-demo.in', 'Mumbai, Maharashtra', '27DORSE2001A1Z1'],
    ['Ozone', 'Ravi Bansal', '9823202002', 'ozone@stockvault-demo.in', 'New Delhi, India', '07OZONE2002B1Z2'],
    ['Yale', 'Nikhil Rao', '9823202003', 'yale@stockvault-demo.in', 'Bengaluru, Karnataka', '29YALEL2003C1Z3'],
    ['Europa', 'Prashant Pawar', '9823202004', 'europa@stockvault-demo.in', 'Pune, Maharashtra', '27EUROP2004D1Z4'],
    ['Harrison', 'Mohit Arora', '9823202005', 'harrison@stockvault-demo.in', 'Aligarh, Uttar Pradesh', '09HARRI2005E1Z5'],
    ['Link Locks', 'Sameer Khan', '9823202006', 'linklocks@stockvault-demo.in', 'Aligarh, Uttar Pradesh', '09LINKL2006F1Z6'],
    ['Hardwyn', 'Gaurav Jain', '9823202007', 'hardwyn@stockvault-demo.in', 'Delhi, India', '07HARDW2007G1Z7'],
    ['Hafele', 'Deepak Menon', '9823202008', 'hafele@stockvault-demo.in', 'Mumbai, Maharashtra', '27HAFEL2008H1Z8'],
    ['Hettich', 'Suresh Iyer', '9823202009', 'hettich@stockvault-demo.in', 'Mumbai, Maharashtra', '27HETTI2009J1Z9'],
    ['Ebco', 'Anil Thomas', '9823202010', 'ebco@stockvault-demo.in', 'Mumbai, Maharashtra', '27EBCOO2010K1Z0'],
    ['Blum', 'Karan Shah', '9823202011', 'blum@stockvault-demo.in', 'Mumbai, Maharashtra', '27BLUMM2011L1Z1'],
    ['Grass', 'Rajeev Pillai', '9823202012', 'grass@stockvault-demo.in', 'Pune, Maharashtra', '27GRASS2012M1Z2'],
    ['TVS Fasteners', 'Arun Kumar', '9823202013', 'tvsfasteners@stockvault-demo.in', 'Chennai, Tamil Nadu', '33TVSFA2013N1Z3'],
    ['Unbrako', 'Vivek Sethi', '9823202014', 'unbrako@stockvault-demo.in', 'Ludhiana, Punjab', '03UNBRA2014P1Z4'],
    ['Hilti', 'Manish Gupta', '9823202015', 'hilti@stockvault-demo.in', 'Gurugram, Haryana', '06HILTI2015Q1Z5'],
    ['Fischer', 'Siddharth Bose', '9823202016', 'fischer@stockvault-demo.in', 'Bengaluru, Karnataka', '29FISCH2016R1Z6'],
    ['Deepak Fasteners', 'Jaspreet Singh', '9823202017', 'deepakfasteners@stockvault-demo.in', 'Ludhiana, Punjab', '03DEEPA2017S1Z7'],
    ['Bosch', 'Rohit Verma', '9823202018', 'bosch@stockvault-demo.in', 'Bengaluru, Karnataka', '29BOSCH2018T1Z8'],
    ['Stanley', 'Ashok Yadav', '9823202019', 'stanley@stockvault-demo.in', 'Pune, Maharashtra', '27STANL2019U1Z9'],
    ['Taparia', 'Sanjay Taparia', '9823202020', 'taparia@stockvault-demo.in', 'Nashik, Maharashtra', '27TAPAR2020V1Z0'],
    ['Ingco', 'Naveen Reddy', '9823202021', 'ingco@stockvault-demo.in', 'Hyderabad, Telangana', '36INGCO2021W1Z1'],
    ['DeWalt', 'Aman Malhotra', '9823202022', 'dewalt@stockvault-demo.in', 'Gurugram, Haryana', '06DEWAL2022X1Z2'],
    ['Makita', 'Vinod Nair', '9823202023', 'makita@stockvault-demo.in', 'Mumbai, Maharashtra', '27MAKIT2023Y1Z3'],
    ['Kich', 'Paresh Patel', '9823202024', 'kich@stockvault-demo.in', 'Rajkot, Gujarat', '24KICHH2024Z1Z4'],
    ['Jindal Hardware', 'Mukesh Jindal', '9823202025', 'jindal@stockvault-demo.in', 'Delhi, India', '07JINDA2025A1Z5'],
    ['Astral', 'Harsh Mehta', '9823202026', 'astral@stockvault-demo.in', 'Ahmedabad, Gujarat', '24ASTRA2026B1Z6'],
    ['Supreme', 'Nitin Joshi', '9823202027', 'supreme@stockvault-demo.in', 'Mumbai, Maharashtra', '27SUPRE2027C1Z7'],
    ['Prince Pipes', 'Mahendra Singh', '9823202028', 'princepipes@stockvault-demo.in', 'Mumbai, Maharashtra', '27PRINC2028D1Z8'],
    ['Finolex', 'Shailesh Patil', '9823202029', 'finolex@stockvault-demo.in', 'Pune, Maharashtra', '27FINOL2029E1Z9'],
    ['Pidilite', 'Ramesh Shah', '9823202030', 'pidilite@stockvault-demo.in', 'Mumbai, Maharashtra', '27PIDIL2030F1Z0'],
    ['Fevicol', 'Hemant Desai', '9823202031', 'fevicol@stockvault-demo.in', 'Mumbai, Maharashtra', '27FEVIC2031G1Z1'],
    ['Dr. Fixit', 'Mayur Sawant', '9823202032', 'drfixit@stockvault-demo.in', 'Mumbai, Maharashtra', '27DRFIX2032H1Z2'],
    ['Araldite', 'Devendra Mishra', '9823202033', 'araldite@stockvault-demo.in', 'Kolkata, West Bengal', '19ARALD2033J1Z3'],
    ['Sika', 'Pankaj Chawla', '9823202034', 'sika@stockvault-demo.in', 'Pune, Maharashtra', '27SIKAA2034K1Z4'],
    ['3M', 'Joseph Dsouza', '9823202035', '3m@stockvault-demo.in', 'Bengaluru, Karnataka', '29THREM2035L1Z5'],
    ['Karam', 'Abhishek Rana', '9823202036', 'karam@stockvault-demo.in', 'Lucknow, Uttar Pradesh', '09KARAM2036M1Z6'],
    ['Venus Safety', 'Rituraj Das', '9823202037', 'venus@stockvault-demo.in', 'Navi Mumbai, Maharashtra', '27VENUS2037N1Z7'],
  ];
  const supIds = {};
  for (const [name, cp, phone, email, addr, gst] of suppliers) {
    const info = insertSup.run(name, cp, phone, email, addr, gst);
    supIds[name] = info.lastInsertRowid;
  }

  db.prepare('INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run('Store Admin', 'admin@furniturehardware.com', 'demo-hash-not-for-production', 'admin');

  const insertItem = db.prepare(`
    INSERT INTO items
      (sku, name, category_id, supplier_id, unit, cost_price, selling_price, quantity,
       reorder_level, bin_location, description, barcode, hsn_code, gst_rate)
    VALUES
      (@sku, @name, @category_id, @supplier_id, @unit, @cost_price, @selling_price, @quantity,
       @reorder_level, @bin_location, @description, @barcode, @hsn_code, @gst_rate)
  `);
  const insertMovement = db.prepare(`
    INSERT INTO stock_movements (item_id, change_qty, reason, reference)
    VALUES (?, ?, 'initial', 'Opening stock')
  `);
  const insertNotif = db.prepare('INSERT INTO notifications (item_id, type, message) VALUES (?, ?, ?)');

  const baseItems = [
    ['HNG-001', 'Soft-Close Concealed Hinge 35mm', 'Hinges', 'Godrej', 'pcs', 45, 65, 120, 20, 'A1-01', 'Standard overlay soft-close hinge', '830210'],
    ['HNG-002', 'Piano Hinge 900mm', 'Hinges', 'Metalico', 'pcs', 180, 250, 18, 5, 'A1-02', 'Full-length steel piano hinge', '830210'],
    ['HDL-001', 'SS Cabinet Handle 128mm', 'Handles & Knobs', 'MaQueen', 'pcs', 60, 95, 80, 10, 'B2-05', 'Brushed steel bar handle', '830242'],
    ['HDL-002', 'Round Knob Brass Finish', 'Handles & Knobs', 'DRS PREMIUM', 'pcs', 25, 40, 200, 30, 'B2-06', 'Antique brass round knob', '830242'],
    ['LCK-001', 'Cabinet Cam Lock 19mm', 'Locks & Latches', 'National Steel', 'pcs', 35, 55, 44, 8, 'C3-02', 'Cylinder cam lock with two keys', '830130'],
    ['SLD-001', 'Telescopic Drawer Slide 18 inch', 'Drawer Slides', 'MUSUF', 'pair', 220, 300, 55, 8, 'D4-01', 'Ball-bearing full extension slide', '830242'],
    ['SCR-001', 'Wood Screw #8 x 1-1/2 inch (Box of 100)', 'Screws & Fasteners', 'EX-PRO', 'box', 80, 120, 63, 10, 'E5-10', 'Zinc-plated wood screws', '731812'],
    ['LEG-001', 'Adjustable Metal Furniture Leg 150mm', 'Furniture Legs', 'Kriva', 'pcs', 55, 85, 60, 15, 'F6-03', 'Powder-coated steel leg with leveler', '940390'],
    ['BRK-001', 'L-Bracket 3 inch (Pack of 10)', 'Brackets & Braces', 'VINAYAK', 'pack', 40, 65, 42, 8, 'G7-01', 'Heavy-duty zinc L-brackets', '830250'],
    ['ADH-001', 'Wood Glue 500ml', 'Adhesives & Sealants', 'R.Kumar', 'pcs', 90, 130, 25, 10, 'H8-02', 'Fast-bonding PVA wood adhesive', '350691']
  ];
  for (const [sku, name, category, supplier, unit, cost, sell, qty, reorder, bin, desc, hsn] of baseItems) {
    const info = insertItem.run({ sku, name, category_id: catIds[category], supplier_id: supIds[supplier], unit,
      cost_price: cost, selling_price: sell, quantity: qty, reorder_level: reorder, bin_location: bin,
      description: desc, barcode: sku, hsn_code: hsn, gst_rate: 18 });
    insertMovement.run(info.lastInsertRowid, qty);
  }

  const supplierNames = suppliers.map(s => s[0]);
  const catalog = [];
  let sequence = 1;
  const addItem = (prefix, name, category, unit, baseCost, packText, description) => {
    const idx = catalog.length;
    const sku = `${prefix}-${String(sequence++).padStart(4, '0')}`;
    const cost = Number((baseCost + (idx % 7) * 2.5).toFixed(2));
    const sell = Number((cost * (1.32 + (idx % 4) * 0.03)).toFixed(2));
    const quantity = 12 + ((idx * 17) % 189);
    const reorder = 8 + (idx % 18);
    const aisle = String.fromCharCode(65 + (idx % 11));
    const rack = 1 + (Math.floor(idx / 11) % 9);
    const bin = 1 + (idx % 20);
    const hsnMap = {
      'Hinges': '830210', 'Handles & Knobs': '830242', 'Locks & Latches': '830130',
      'Drawer Slides': '830242', 'Screws & Fasteners': '731812', 'Furniture Legs': '940390',
      'Brackets & Braces': '830250', 'Adhesives & Sealants': '350691',
      'Bolts, Nuts & Washers': '731815', 'Nails & Pins': '731700', 'Tools & Accessories': '820790'
    };
    catalog.push({
      sku, name: packText ? `${name} (${packText})` : name,
      category_id: catIds[category],
      supplier_id: supIds[supplierNames[idx % supplierNames.length]],
      unit, cost_price: cost, selling_price: sell, quantity, reorder_level: reorder,
      bin_location: `${aisle}${rack}-${String(bin).padStart(2, '0')}`,
      description, barcode: sku, hsn_code: hsnMap[category] || '830249', gst_rate: 18
    });
  };

  // 120 screw products: every name explicitly includes gauge/diameter and length.
  const screwTypes = [
    ['Wood Screw', 'Zinc-plated countersunk wood screw'],
    ['Chipboard Screw', 'Hardened steel chipboard screw'],
    ['Drywall Screw', 'Black phosphate bugle-head drywall screw'],
    ['Self-Tapping Screw', 'Pan-head self-tapping metal screw'],
    ['Machine Screw', 'Metric pan-head machine screw'],
    ['Confirmat Screw', 'Furniture confirmat connector screw']
  ];
  const screwSizes = ['#6', '#8', '#10', '#12', 'M4'];
  const screwLengths = ['1/2 inch', '3/4 inch', '1 inch', '1-1/2 inch'];
  for (const [type, desc] of screwTypes) {
    for (const size of screwSizes) {
      for (const length of screwLengths) {
        addItem('SCR', `${type} ${size} x ${length}`, 'Screws & Fasteners', 'box', 48, 'Box of 100', `${desc}; size ${size}, length ${length}`);
      }
    }
  }

  const hingeTypes = ['Soft-Close Concealed Hinge', 'Full Overlay Hinge', 'Half Overlay Hinge', 'Inset Hinge', 'Piano Hinge'];
  const hingeSizes = ['26mm', '35mm', '2 inch', '3 inch', '4 inch', '6 inch', '450mm', '900mm'];
  for (const t of hingeTypes) for (const s of hingeSizes) addItem('HNG', `${t} ${s}`, 'Hinges', 'pair', 38, '', `${t} in ${s} size for cabinet and furniture installation`); // 40

  const handleStyles = ['SS Bar Handle', 'Aluminium Profile Handle', 'Antique Brass Handle', 'Matt Black Handle', 'Chrome Cabinet Handle'];
  const handleSizes = ['64mm', '96mm', '128mm', '160mm', '192mm', '224mm', '256mm', '320mm', '12 inch'];
  for (const t of handleStyles) for (const s of handleSizes) addItem('HDL', `${t} ${s}`, 'Handles & Knobs', 'pcs', 42, '', `${t} with ${s} centre-to-centre fitting`); // 45

  const lockTypes = ['Cabinet Cam Lock', 'Drawer Lock', 'Multipurpose Furniture Lock', 'Glass Door Lock', 'Sliding Door Lock'];
  const lockSizes = ['16mm', '19mm', '22mm', '25mm', '32mm', '40mm'];
  for (const t of lockTypes) for (const s of lockSizes) addItem('LCK', `${t} ${s}`, 'Locks & Latches', 'pcs', 55, '2 keys', `${t} with ${s} body size`); // 30

  const slideTypes = ['Regular Telescopic Channel', 'Soft-Close Drawer Channel', 'Push-to-Open Channel'];
  const slideSizes = ['10 inch', '12 inch', '14 inch', '16 inch', '18 inch', '20 inch', '22 inch', '24 inch'];
  for (const t of slideTypes) for (const s of slideSizes) addItem('SLD', `${t} ${s}`, 'Drawer Slides', 'pair', 145, '', `${t}, full-extension, ${s} length`); // 24

  const legTypes = ['Adjustable Steel Leg', 'Matt Black Sofa Leg', 'Chrome Furniture Leg', 'Plastic Cabinet Leg'];
  const legSizes = ['50mm', '75mm', '100mm', '125mm', '150mm', '200mm'];
  for (const t of legTypes) for (const s of legSizes) addItem('LEG', `${t} ${s}`, 'Furniture Legs', 'pcs', 48, '', `${t} with ${s} height`); // 24

  const bracketTypes = ['L-Bracket', 'Corner Brace', 'Shelf Bracket', 'Heavy Duty Angle Bracket'];
  const bracketSizes = ['1 inch', '1.5 inch', '2 inch', '3 inch', '4 inch', '6 inch', '8 inch'];
  for (const t of bracketTypes) for (const s of bracketSizes) addItem('BRK', `${t} ${s}`, 'Brackets & Braces', 'pack', 35, 'Pack of 10', `${t} in ${s} size`); // 28

  const adhesiveTypes = ['Wood Glue', 'Contact Adhesive', 'Silicone Sealant', 'Acrylic Gap Filler', 'Double-Sided Foam Tape'];
  const adhesiveSizes = ['50ml', '200ml', '500ml', '1kg'];
  for (const t of adhesiveTypes) for (const s of adhesiveSizes) addItem('ADH', `${t} ${s}`, 'Adhesives & Sealants', 'pcs', 65, '', `${t} supplied in ${s} pack`); // 20

  const boltTypes = ['Hex Bolt with Nut', 'Carriage Bolt', 'Allen Bolt', 'Threaded Rod', 'Flat Washer'];
  const boltSizes = ['M4 x 20mm', 'M5 x 30mm', 'M6 x 40mm', 'M8 x 50mm', 'M10 x 75mm', 'M12 x 100mm'];
  for (const t of boltTypes) for (const s of boltSizes) addItem('BLT', `${t} ${s}`, 'Bolts, Nuts & Washers', 'pack', 70, 'Pack of 25', `${t}, metric size ${s}`); // 30

  const nailTypes = ['Wire Nail', 'Panel Pin', 'Concrete Nail', 'Upholstery Tack'];
  const nailSizes = ['1 inch', '1.5 inch', '2 inch', '2.5 inch', '3 inch'];
  for (const t of nailTypes) for (const s of nailSizes) addItem('NAL', `${t} ${s}`, 'Nails & Pins', 'box', 55, '500g box', `${t} in ${s} length`); // 20

  const toolNames = [
    'Phillips Driver Bit PH1', 'Phillips Driver Bit PH2', 'Phillips Driver Bit PH3',
    'Pozi Driver Bit PZ1', 'Pozi Driver Bit PZ2', 'Slotted Driver Bit 4mm',
    'Slotted Driver Bit 6mm', 'Masonry Drill Bit 5mm', 'Masonry Drill Bit 6mm',
    'Masonry Drill Bit 8mm', 'HSS Drill Bit 3mm', 'HSS Drill Bit 4mm',
    'HSS Drill Bit 5mm', 'Wood Drill Bit 6mm', 'Wood Drill Bit 8mm',
    'Countersink Bit 12mm', 'Magnetic Bit Holder 60mm', 'Measuring Tape 3m', 'Measuring Tape 5m'
  ];
  for (const name of toolNames) addItem('TOL', name, 'Tools & Accessories', 'pcs', 60, '', `${name} for hardware fitting and installation`); // 19


  // Additional 600 catalogue items for a production-style 1,000-item seed catalogue.
  const expansionFamilies = [
    ['SCRX','Stainless Steel Screw','Screws & Fasteners','box',72,'Box of 100'],
    ['ANCH','Wall Plug Anchor','Screws & Fasteners','pack',48,'Pack of 50'],
    ['HNGX','Heavy Duty Door Hinge','Hinges','pair',110,''],
    ['KNOB','Designer Cabinet Knob','Handles & Knobs','pcs',32,''],
    ['LCKX','Premium Door Lock','Locks & Latches','pcs',480,''],
    ['SLDX','Drawer Channel','Drawer Slides','pair',185,''],
    ['BRKX','Furniture Support Bracket','Brackets & Braces','pack',55,'Pack of 10'],
    ['BLTX','Industrial Bolt Set','Bolts, Nuts & Washers','pack',95,'Pack of 25'],
    ['NAILX','Hardware Nail','Nails & Pins','box',60,'500g box'],
    ['TOOLX','Workshop Tool Accessory','Tools & Accessories','pcs',125,'']
  ];
  const expansionSizes = ['6mm','8mm','10mm','12mm','16mm','20mm','25mm','30mm','35mm','40mm','50mm','60mm','75mm','90mm','100mm','125mm','150mm','175mm','200mm','225mm'];
  for (let familyIndex=0; familyIndex<expansionFamilies.length; familyIndex++) {
    const [prefix,label,category,unit,cost,pack] = expansionFamilies[familyIndex];
    for (let variant=1; variant<=60; variant++) {
      const size = expansionSizes[(variant-1) % expansionSizes.length];
      const grade = ['Standard','Premium','Heavy Duty'][Math.floor((variant-1)/20)];
      addItem(prefix, `${grade} ${label} ${size} Variant ${String(variant).padStart(2,'0')}`, category, unit, cost + familyIndex*8, pack, `${grade} ${label.toLowerCase()} in ${size} size, catalogue variant ${variant}`);
    }
  }

  if (catalog.length !== 1000) throw new Error(`Expected 1000 generated items, got ${catalog.length}`);

  const insertAll = db.transaction(() => {
    for (const item of catalog) {
      const info = insertItem.run(item);
      insertMovement.run(info.lastInsertRowid, item.quantity);
      if (item.quantity <= item.reorder_level) {
        const type = item.quantity === 0 ? 'out_of_stock' : 'low_stock';
        insertNotif.run(info.lastInsertRowid, type,
          `Low stock: "${item.name}" has only ${item.quantity} ${item.unit} left (reorder level: ${item.reorder_level}).`);
      }
    }
  });
  insertAll();
}

createSchema();
migrateSchema();
seed();

module.exports = db;
