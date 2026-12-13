-- ============================================================
-- Warehouse Management System — Database Schema (MySQL 8+)
-- StockVault
-- ============================================================
-- Run with:  mysql -u root -p < schema.sql
-- ============================================================

DROP DATABASE IF EXISTS warehouse_db;
CREATE DATABASE warehouse_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE warehouse_db;

-- ------------------------------------------------------------
-- Users (staff who operate the system)
-- ------------------------------------------------------------
CREATE TABLE users (
    user_id       INT AUTO_INCREMENT PRIMARY KEY,
    full_name     VARCHAR(100) NOT NULL,
    email         VARCHAR(150) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role          ENUM('admin', 'staff') NOT NULL DEFAULT 'staff',
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- Categories (hinges, handles, locks, screws, drawer slides ...)
-- ------------------------------------------------------------
CREATE TABLE categories (
    category_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(80) NOT NULL UNIQUE,
    description   VARCHAR(255)
);

-- ------------------------------------------------------------
-- Suppliers
-- ------------------------------------------------------------
CREATE TABLE suppliers (
    supplier_id   INT AUTO_INCREMENT PRIMARY KEY,
    name          VARCHAR(120) NOT NULL,
    contact_person VARCHAR(100),
    phone         VARCHAR(30),
    email         VARCHAR(150),
    address       VARCHAR(255),
    gst_number    VARCHAR(30),
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ------------------------------------------------------------
-- Items (the core inventory table)
-- ------------------------------------------------------------
CREATE TABLE items (
    item_id       INT AUTO_INCREMENT PRIMARY KEY,
    sku           VARCHAR(40) NOT NULL UNIQUE,
    name          VARCHAR(150) NOT NULL,
    category_id   INT,
    supplier_id   INT,
    unit          VARCHAR(20) NOT NULL DEFAULT 'pcs',   -- pcs, box, set, kg ...
    cost_price    DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- price paid to supplier
    selling_price DECIMAL(10,2) NOT NULL DEFAULT 0.00,  -- price charged to customer
    quantity      INT NOT NULL DEFAULT 0,
    reorder_level INT NOT NULL DEFAULT 5,                -- low-stock threshold
    bin_location  VARCHAR(40),                           -- shelf / rack / bin code
    description   VARCHAR(255),
    barcode       VARCHAR(40),
    image_data    LONGTEXT,
    hsn_code      VARCHAR(20),
    gst_rate      DECIMAL(5,2) NOT NULL DEFAULT 0,
    is_active     TINYINT(1) NOT NULL DEFAULT 1,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_items_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL,
    CONSTRAINT fk_items_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
    INDEX idx_items_quantity (quantity)
);

-- ------------------------------------------------------------
-- Sales (one row per sale/invoice)
-- ------------------------------------------------------------
CREATE TABLE sales (
    sale_id       INT AUTO_INCREMENT PRIMARY KEY,
    invoice_no    VARCHAR(30) NOT NULL UNIQUE,
    customer_name VARCHAR(120) DEFAULT 'Walk-in Customer',
    user_id       INT,
    total_amount  DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    sale_date     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sales_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- Sale line items (many items per sale)
-- ------------------------------------------------------------
CREATE TABLE sale_items (
    sale_item_id  INT AUTO_INCREMENT PRIMARY KEY,
    sale_id       INT NOT NULL,
    item_id       INT NOT NULL,
    quantity      INT NOT NULL,
    unit_price    DECIMAL(10,2) NOT NULL,
    line_total    DECIMAL(12,2) NOT NULL,
    CONSTRAINT fk_saleitems_sale FOREIGN KEY (sale_id) REFERENCES sales(sale_id) ON DELETE CASCADE,
    CONSTRAINT fk_saleitems_item FOREIGN KEY (item_id) REFERENCES items(item_id)
);

-- ------------------------------------------------------------
-- Stock movement log (every add / sale / adjustment, for audit trail)
-- ------------------------------------------------------------
CREATE TABLE stock_movements (
    movement_id   INT AUTO_INCREMENT PRIMARY KEY,
    item_id       INT NOT NULL,
    change_qty    INT NOT NULL,               -- positive = stock in, negative = stock out
    reason        ENUM('purchase', 'sale', 'adjustment', 'return', 'initial') NOT NULL,
    reference     VARCHAR(60),                -- e.g. invoice no. or note
    user_id       INT,
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_movements_item FOREIGN KEY (item_id) REFERENCES items(item_id) ON DELETE CASCADE,
    CONSTRAINT fk_movements_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- Notifications (persisted low-stock / system alerts)
-- ------------------------------------------------------------
CREATE TABLE notifications (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    item_id         INT,
    type            ENUM('low_stock', 'out_of_stock', 'system') NOT NULL DEFAULT 'low_stock',
    message         VARCHAR(255) NOT NULL,
    is_read         TINYINT(1) NOT NULL DEFAULT 0,
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_item FOREIGN KEY (item_id) REFERENCES items(item_id) ON DELETE CASCADE
);

-- ------------------------------------------------------------
-- View: items currently at/under their reorder level
-- ------------------------------------------------------------
CREATE OR REPLACE VIEW v_low_stock_items AS
SELECT item_id, sku, name, quantity, reorder_level, bin_location
FROM items
WHERE quantity <= reorder_level AND is_active = 1;

-- ------------------------------------------------------------
-- Trigger: auto-create a notification whenever stock drops <= reorder level
-- ------------------------------------------------------------
DELIMITER $$
CREATE TRIGGER trg_items_low_stock
AFTER UPDATE ON items
FOR EACH ROW
BEGIN
    IF NEW.quantity <= NEW.reorder_level AND OLD.quantity > NEW.reorder_level THEN
        INSERT INTO notifications (item_id, type, message)
        VALUES (
            NEW.item_id,
            IF(NEW.quantity = 0, 'out_of_stock', 'low_stock'),
            CONCAT('Low stock: "', NEW.name, '" has only ', NEW.quantity, ' ', NEW.unit, ' left (reorder level: ', NEW.reorder_level, ').')
        );
    END IF;
END$$
DELIMITER ;

-- ------------------------------------------------------------
-- Seed data — categories
-- ------------------------------------------------------------
INSERT INTO categories (name, description) VALUES
('Hinges', 'Door, cabinet and furniture hinges'),
('Handles & Knobs', 'Drawer, cabinet and door handles'),
('Locks & Latches', 'Furniture, cabinet and door security fittings'),
('Drawer Slides', 'Telescopic channels and drawer runners'),
('Screws & Fasteners', 'Wood, chipboard, drywall, machine and self-tapping screws'),
('Furniture Legs', 'Metal, plastic and wooden furniture legs'),
('Brackets & Braces', 'L-brackets, corner braces and supports'),
('Adhesives & Sealants', 'Wood glues, sealants, tapes and fillers'),
('Bolts, Nuts & Washers', 'Hex bolts, nuts, washers and threaded fasteners'),
('Nails & Pins', 'Wire nails, panel pins and upholstery fasteners'),
('Tools & Accessories', 'Drill bits, driver bits and installation tools');

-- ------------------------------------------------------------
-- Seed data — suppliers
-- ------------------------------------------------------------
INSERT INTO suppliers (name, contact_person, phone, email, address, gst_number) VALUES
('Hettich India Pvt Ltd','Rakesh Sharma','9822011223','sales@hettich-demo.in','MIDC, Pune','27AAACH0001A1Z1'),
('Ebco Fittings Co.','Anita Deshmukh','9876543210','orders@ebco-demo.in','Bhosari, Pune','27AAACE0002B1Z2'),
('Hafele Distributors','Vikram Nair','9765432109','contact@hafele-demo.in','Chinchwad, Pune','27AAACH0003C1Z3'),
('Godrej','Amit Patil','9823101001','godrej@stockvault-demo.in','Nashik, Maharashtra','27AAACG1001A1Z1'),
('Metalico','Sanjay More','9823101002','metalico@stockvault-demo.in','Mumbai, Maharashtra','27AAACM1002B1Z2'),
('MaQueen','Neeraj Shah','9823101003','maqueen@stockvault-demo.in','Ahmedabad, Gujarat','24AAACM1003C1Z3'),
('DRS PREMIUM','Rahul Singh','9823101004','drspremium@stockvault-demo.in','Delhi, India','07AAACD1004D1Z4'),
('National Steel','Imran Khan','9823101005','nationalsteel@stockvault-demo.in','Pune, Maharashtra','27AAACN1005E1Z5'),
('MUSUF','Yusuf Shaikh','9823101006','musuf@stockvault-demo.in','Nashik, Maharashtra','27AAACM1006F1Z6'),
('EX-PRO','Kunal Mehta','9823101007','expro@stockvault-demo.in','Rajkot, Gujarat','24AAACE1007G1Z7'),
('Kriva','Pooja Jain','9823101008','kriva@stockvault-demo.in','Jaipur, Rajasthan','08AAACK1008H1Z8'),
('VINAYAK','Mahesh Joshi','9823101009','vinayak@stockvault-demo.in','Nashik, Maharashtra','27AAACV1009J1Z9'),
('R.Kumar','Rohit Kumar','9823101010','rkumar@stockvault-demo.in','Indore, Madhya Pradesh','23AAACR1010K1Z0');

-- ------------------------------------------------------------
-- Seed data — sample admin user (password: "admin123" — hash below is a placeholder, replace via app)
-- ------------------------------------------------------------
INSERT INTO users (full_name, email, password_hash, role) VALUES
('Store Admin', 'admin@furniturehardware.com', '$2b$10$replaceWithRealBcryptHashAtSignup', 'admin');

-- ------------------------------------------------------------
-- Seed data — sample inventory items
-- ------------------------------------------------------------
INSERT INTO items (sku,name,category_id,supplier_id,unit,cost_price,selling_price,quantity,reorder_level,bin_location,description,barcode,hsn_code,gst_rate) VALUES
('HNG-001','Soft-Close Concealed Hinge 35mm',1,4,'pcs',45,65,120,20,'A1-01','Standard overlay soft-close hinge','HNG-001','830210',18),
('HNG-002','Piano Hinge 900mm',1,5,'pcs',180,250,18,5,'A1-02','Full-length steel piano hinge','HNG-002','830210',18),
('HDL-001','SS Cabinet Handle 128mm',2,6,'pcs',60,95,80,10,'B2-05','Brushed steel bar handle','HDL-001','830242',18),
('HDL-002','Round Knob Brass Finish',2,7,'pcs',25,40,200,30,'B2-06','Antique brass round knob','HDL-002','830242',18),
('LCK-001','Cabinet Cam Lock 19mm',3,8,'pcs',35,55,44,8,'C3-02','Cylinder cam lock with two keys','LCK-001','830130',18),
('SLD-001','Telescopic Drawer Slide 18 inch',4,9,'pair',220,300,55,8,'D4-01','Ball-bearing full extension slide','SLD-001','830242',18),
('SCR-001','Wood Screw #8 x 1-1/2 inch (Box of 100)',5,10,'box',80,120,63,10,'E5-10','Zinc-plated wood screws','SCR-001','731812',18),
('LEG-001','Adjustable Metal Furniture Leg 150mm',6,11,'pcs',55,85,60,15,'F6-03','Powder-coated steel leg with leveler','LEG-001','940390',18),
('BRK-001','L-Bracket 3 inch (Pack of 10)',7,12,'pack',40,65,42,8,'G7-01','Heavy-duty zinc L-brackets','BRK-001','830250',18),
('ADH-001','Wood Glue 500ml',8,13,'pcs',90,130,25,10,'H8-02','Fast-bonding PVA wood adhesive','ADH-001','350691',18);

INSERT INTO items (sku,name,category_id,supplier_id,unit,cost_price,selling_price,quantity,reorder_level,bin_location,description,barcode,hsn_code,gst_rate) VALUES
('SCR-0001','Wood Screw #6 x 1/2 inch (Box of 100)',5,1,'box',48.0,63.36,12,8,'A1-01','Zinc-plated countersunk wood screw; size #6, length 1/2 inch','SCR-0001','731812',18),
('SCR-0002','Wood Screw #6 x 3/4 inch (Box of 100)',5,2,'box',50.5,68.18,29,9,'B1-02','Zinc-plated countersunk wood screw; size #6, length 3/4 inch','SCR-0002','731812',18),
('SCR-0003','Wood Screw #6 x 1 inch (Box of 100)',5,3,'box',53.0,73.14,46,10,'C1-03','Zinc-plated countersunk wood screw; size #6, length 1 inch','SCR-0003','731812',18),
('SCR-0004','Wood Screw #6 x 1-1/2 inch (Box of 100)',5,4,'box',55.5,78.26,63,11,'D1-04','Zinc-plated countersunk wood screw; size #6, length 1-1/2 inch','SCR-0004','731812',18),
('SCR-0005','Wood Screw #8 x 1/2 inch (Box of 100)',5,5,'box',58.0,76.56,80,12,'E1-05','Zinc-plated countersunk wood screw; size #8, length 1/2 inch','SCR-0005','731812',18),
('SCR-0006','Wood Screw #8 x 3/4 inch (Box of 100)',5,6,'box',60.5,81.68,97,13,'F1-06','Zinc-plated countersunk wood screw; size #8, length 3/4 inch','SCR-0006','731812',18),
('SCR-0007','Wood Screw #8 x 1 inch (Box of 100)',5,7,'box',63.0,86.94,114,14,'G1-07','Zinc-plated countersunk wood screw; size #8, length 1 inch','SCR-0007','731812',18),
('SCR-0008','Wood Screw #8 x 1-1/2 inch (Box of 100)',5,8,'box',48.0,67.68,131,15,'H1-08','Zinc-plated countersunk wood screw; size #8, length 1-1/2 inch','SCR-0008','731812',18),
('SCR-0009','Wood Screw #10 x 1/2 inch (Box of 100)',5,9,'box',50.5,66.66,148,16,'I1-09','Zinc-plated countersunk wood screw; size #10, length 1/2 inch','SCR-0009','731812',18),
('SCR-0010','Wood Screw #10 x 3/4 inch (Box of 100)',5,10,'box',53.0,71.55,165,17,'J1-10','Zinc-plated countersunk wood screw; size #10, length 3/4 inch','SCR-0010','731812',18),
('SCR-0011','Wood Screw #10 x 1 inch (Box of 100)',5,11,'box',55.5,76.59,182,18,'K1-11','Zinc-plated countersunk wood screw; size #10, length 1 inch','SCR-0011','731812',18),
('SCR-0012','Wood Screw #10 x 1-1/2 inch (Box of 100)',5,12,'box',58.0,81.78,199,19,'A2-12','Zinc-plated countersunk wood screw; size #10, length 1-1/2 inch','SCR-0012','731812',18),
('SCR-0013','Wood Screw #12 x 1/2 inch (Box of 100)',5,13,'box',60.5,79.86,27,20,'B2-13','Zinc-plated countersunk wood screw; size #12, length 1/2 inch','SCR-0013','731812',18),
('SCR-0014','Wood Screw #12 x 3/4 inch (Box of 100)',5,1,'box',63.0,85.05,44,21,'C2-14','Zinc-plated countersunk wood screw; size #12, length 3/4 inch','SCR-0014','731812',18),
('SCR-0015','Wood Screw #12 x 1 inch (Box of 100)',5,2,'box',48.0,66.24,61,22,'D2-15','Zinc-plated countersunk wood screw; size #12, length 1 inch','SCR-0015','731812',18),
('SCR-0016','Wood Screw #12 x 1-1/2 inch (Box of 100)',5,3,'box',50.5,71.21,78,23,'E2-16','Zinc-plated countersunk wood screw; size #12, length 1-1/2 inch','SCR-0016','731812',18),
('SCR-0017','Wood Screw M4 x 1/2 inch (Box of 100)',5,4,'box',53.0,69.96,95,24,'F2-17','Zinc-plated countersunk wood screw; size M4, length 1/2 inch','SCR-0017','731812',18),
('SCR-0018','Wood Screw M4 x 3/4 inch (Box of 100)',5,5,'box',55.5,74.93,112,25,'G2-18','Zinc-plated countersunk wood screw; size M4, length 3/4 inch','SCR-0018','731812',18),
('SCR-0019','Wood Screw M4 x 1 inch (Box of 100)',5,6,'box',58.0,80.04,129,8,'H2-19','Zinc-plated countersunk wood screw; size M4, length 1 inch','SCR-0019','731812',18),
('SCR-0020','Wood Screw M4 x 1-1/2 inch (Box of 100)',5,7,'box',60.5,85.31,146,9,'I2-20','Zinc-plated countersunk wood screw; size M4, length 1-1/2 inch','SCR-0020','731812',18),
('SCR-0021','Chipboard Screw #6 x 1/2 inch (Box of 100)',5,8,'box',63.0,83.16,163,10,'J2-01','Hardened steel chipboard screw; size #6, length 1/2 inch','SCR-0021','731812',18),
('SCR-0022','Chipboard Screw #6 x 3/4 inch (Box of 100)',5,9,'box',48.0,64.8,180,11,'K2-02','Hardened steel chipboard screw; size #6, length 3/4 inch','SCR-0022','731812',18),
('SCR-0023','Chipboard Screw #6 x 1 inch (Box of 100)',5,10,'box',50.5,69.69,197,12,'A3-03','Hardened steel chipboard screw; size #6, length 1 inch','SCR-0023','731812',18),
('SCR-0024','Chipboard Screw #6 x 1-1/2 inch (Box of 100)',5,11,'box',53.0,74.73,25,13,'B3-04','Hardened steel chipboard screw; size #6, length 1-1/2 inch','SCR-0024','731812',18),
('SCR-0025','Chipboard Screw #8 x 1/2 inch (Box of 100)',5,12,'box',55.5,73.26,42,14,'C3-05','Hardened steel chipboard screw; size #8, length 1/2 inch','SCR-0025','731812',18),
('SCR-0026','Chipboard Screw #8 x 3/4 inch (Box of 100)',5,13,'box',58.0,78.3,59,15,'D3-06','Hardened steel chipboard screw; size #8, length 3/4 inch','SCR-0026','731812',18),
('SCR-0027','Chipboard Screw #8 x 1 inch (Box of 100)',5,1,'box',60.5,83.49,76,16,'E3-07','Hardened steel chipboard screw; size #8, length 1 inch','SCR-0027','731812',18),
('SCR-0028','Chipboard Screw #8 x 1-1/2 inch (Box of 100)',5,2,'box',63.0,88.83,93,17,'F3-08','Hardened steel chipboard screw; size #8, length 1-1/2 inch','SCR-0028','731812',18),
('SCR-0029','Chipboard Screw #10 x 1/2 inch (Box of 100)',5,3,'box',48.0,63.36,110,18,'G3-09','Hardened steel chipboard screw; size #10, length 1/2 inch','SCR-0029','731812',18),
('SCR-0030','Chipboard Screw #10 x 3/4 inch (Box of 100)',5,4,'box',50.5,68.18,127,19,'H3-10','Hardened steel chipboard screw; size #10, length 3/4 inch','SCR-0030','731812',18),
('SCR-0031','Chipboard Screw #10 x 1 inch (Box of 100)',5,5,'box',53.0,73.14,144,20,'I3-11','Hardened steel chipboard screw; size #10, length 1 inch','SCR-0031','731812',18),
('SCR-0032','Chipboard Screw #10 x 1-1/2 inch (Box of 100)',5,6,'box',55.5,78.26,161,21,'J3-12','Hardened steel chipboard screw; size #10, length 1-1/2 inch','SCR-0032','731812',18),
('SCR-0033','Chipboard Screw #12 x 1/2 inch (Box of 100)',5,7,'box',58.0,76.56,178,22,'K3-13','Hardened steel chipboard screw; size #12, length 1/2 inch','SCR-0033','731812',18),
('SCR-0034','Chipboard Screw #12 x 3/4 inch (Box of 100)',5,8,'box',60.5,81.68,195,23,'A4-14','Hardened steel chipboard screw; size #12, length 3/4 inch','SCR-0034','731812',18),
('SCR-0035','Chipboard Screw #12 x 1 inch (Box of 100)',5,9,'box',63.0,86.94,23,24,'B4-15','Hardened steel chipboard screw; size #12, length 1 inch','SCR-0035','731812',18),
('SCR-0036','Chipboard Screw #12 x 1-1/2 inch (Box of 100)',5,10,'box',48.0,67.68,40,25,'C4-16','Hardened steel chipboard screw; size #12, length 1-1/2 inch','SCR-0036','731812',18),
('SCR-0037','Chipboard Screw M4 x 1/2 inch (Box of 100)',5,11,'box',50.5,66.66,57,8,'D4-17','Hardened steel chipboard screw; size M4, length 1/2 inch','SCR-0037','731812',18),
('SCR-0038','Chipboard Screw M4 x 3/4 inch (Box of 100)',5,12,'box',53.0,71.55,74,9,'E4-18','Hardened steel chipboard screw; size M4, length 3/4 inch','SCR-0038','731812',18),
('SCR-0039','Chipboard Screw M4 x 1 inch (Box of 100)',5,13,'box',55.5,76.59,91,10,'F4-19','Hardened steel chipboard screw; size M4, length 1 inch','SCR-0039','731812',18),
('SCR-0040','Chipboard Screw M4 x 1-1/2 inch (Box of 100)',5,1,'box',58.0,81.78,108,11,'G4-20','Hardened steel chipboard screw; size M4, length 1-1/2 inch','SCR-0040','731812',18),
('SCR-0041','Drywall Screw #6 x 1/2 inch (Box of 100)',5,2,'box',60.5,79.86,125,12,'H4-01','Black phosphate bugle-head drywall screw; size #6, length 1/2 inch','SCR-0041','731812',18),
('SCR-0042','Drywall Screw #6 x 3/4 inch (Box of 100)',5,3,'box',63.0,85.05,142,13,'I4-02','Black phosphate bugle-head drywall screw; size #6, length 3/4 inch','SCR-0042','731812',18),
('SCR-0043','Drywall Screw #6 x 1 inch (Box of 100)',5,4,'box',48.0,66.24,159,14,'J4-03','Black phosphate bugle-head drywall screw; size #6, length 1 inch','SCR-0043','731812',18),
('SCR-0044','Drywall Screw #6 x 1-1/2 inch (Box of 100)',5,5,'box',50.5,71.21,176,15,'K4-04','Black phosphate bugle-head drywall screw; size #6, length 1-1/2 inch','SCR-0044','731812',18),
('SCR-0045','Drywall Screw #8 x 1/2 inch (Box of 100)',5,6,'box',53.0,69.96,193,16,'A5-05','Black phosphate bugle-head drywall screw; size #8, length 1/2 inch','SCR-0045','731812',18),
('SCR-0046','Drywall Screw #8 x 3/4 inch (Box of 100)',5,7,'box',55.5,74.93,21,17,'B5-06','Black phosphate bugle-head drywall screw; size #8, length 3/4 inch','SCR-0046','731812',18),
('SCR-0047','Drywall Screw #8 x 1 inch (Box of 100)',5,8,'box',58.0,80.04,38,18,'C5-07','Black phosphate bugle-head drywall screw; size #8, length 1 inch','SCR-0047','731812',18),
('SCR-0048','Drywall Screw #8 x 1-1/2 inch (Box of 100)',5,9,'box',60.5,85.31,55,19,'D5-08','Black phosphate bugle-head drywall screw; size #8, length 1-1/2 inch','SCR-0048','731812',18),
('SCR-0049','Drywall Screw #10 x 1/2 inch (Box of 100)',5,10,'box',63.0,83.16,72,20,'E5-09','Black phosphate bugle-head drywall screw; size #10, length 1/2 inch','SCR-0049','731812',18),
('SCR-0050','Drywall Screw #10 x 3/4 inch (Box of 100)',5,11,'box',48.0,64.8,89,21,'F5-10','Black phosphate bugle-head drywall screw; size #10, length 3/4 inch','SCR-0050','731812',18),
('SCR-0051','Drywall Screw #10 x 1 inch (Box of 100)',5,12,'box',50.5,69.69,106,22,'G5-11','Black phosphate bugle-head drywall screw; size #10, length 1 inch','SCR-0051','731812',18),
('SCR-0052','Drywall Screw #10 x 1-1/2 inch (Box of 100)',5,13,'box',53.0,74.73,123,23,'H5-12','Black phosphate bugle-head drywall screw; size #10, length 1-1/2 inch','SCR-0052','731812',18),
('SCR-0053','Drywall Screw #12 x 1/2 inch (Box of 100)',5,1,'box',55.5,73.26,140,24,'I5-13','Black phosphate bugle-head drywall screw; size #12, length 1/2 inch','SCR-0053','731812',18),
('SCR-0054','Drywall Screw #12 x 3/4 inch (Box of 100)',5,2,'box',58.0,78.3,157,25,'J5-14','Black phosphate bugle-head drywall screw; size #12, length 3/4 inch','SCR-0054','731812',18),
('SCR-0055','Drywall Screw #12 x 1 inch (Box of 100)',5,3,'box',60.5,83.49,174,8,'K5-15','Black phosphate bugle-head drywall screw; size #12, length 1 inch','SCR-0055','731812',18),
('SCR-0056','Drywall Screw #12 x 1-1/2 inch (Box of 100)',5,4,'box',63.0,88.83,191,9,'A6-16','Black phosphate bugle-head drywall screw; size #12, length 1-1/2 inch','SCR-0056','731812',18),
('SCR-0057','Drywall Screw M4 x 1/2 inch (Box of 100)',5,5,'box',48.0,63.36,19,10,'B6-17','Black phosphate bugle-head drywall screw; size M4, length 1/2 inch','SCR-0057','731812',18),
('SCR-0058','Drywall Screw M4 x 3/4 inch (Box of 100)',5,6,'box',50.5,68.18,36,11,'C6-18','Black phosphate bugle-head drywall screw; size M4, length 3/4 inch','SCR-0058','731812',18),
('SCR-0059','Drywall Screw M4 x 1 inch (Box of 100)',5,7,'box',53.0,73.14,53,12,'D6-19','Black phosphate bugle-head drywall screw; size M4, length 1 inch','SCR-0059','731812',18),
('SCR-0060','Drywall Screw M4 x 1-1/2 inch (Box of 100)',5,8,'box',55.5,78.26,70,13,'E6-20','Black phosphate bugle-head drywall screw; size M4, length 1-1/2 inch','SCR-0060','731812',18),
('SCR-0061','Self-Tapping Screw #6 x 1/2 inch (Box of 100)',5,9,'box',58.0,76.56,87,14,'F6-01','Pan-head self-tapping metal screw; size #6, length 1/2 inch','SCR-0061','731812',18),
('SCR-0062','Self-Tapping Screw #6 x 3/4 inch (Box of 100)',5,10,'box',60.5,81.68,104,15,'G6-02','Pan-head self-tapping metal screw; size #6, length 3/4 inch','SCR-0062','731812',18),
('SCR-0063','Self-Tapping Screw #6 x 1 inch (Box of 100)',5,11,'box',63.0,86.94,121,16,'H6-03','Pan-head self-tapping metal screw; size #6, length 1 inch','SCR-0063','731812',18),
('SCR-0064','Self-Tapping Screw #6 x 1-1/2 inch (Box of 100)',5,12,'box',48.0,67.68,138,17,'I6-04','Pan-head self-tapping metal screw; size #6, length 1-1/2 inch','SCR-0064','731812',18),
('SCR-0065','Self-Tapping Screw #8 x 1/2 inch (Box of 100)',5,13,'box',50.5,66.66,155,18,'J6-05','Pan-head self-tapping metal screw; size #8, length 1/2 inch','SCR-0065','731812',18),
('SCR-0066','Self-Tapping Screw #8 x 3/4 inch (Box of 100)',5,1,'box',53.0,71.55,172,19,'K6-06','Pan-head self-tapping metal screw; size #8, length 3/4 inch','SCR-0066','731812',18),
('SCR-0067','Self-Tapping Screw #8 x 1 inch (Box of 100)',5,2,'box',55.5,76.59,189,20,'A7-07','Pan-head self-tapping metal screw; size #8, length 1 inch','SCR-0067','731812',18),
('SCR-0068','Self-Tapping Screw #8 x 1-1/2 inch (Box of 100)',5,3,'box',58.0,81.78,17,21,'B7-08','Pan-head self-tapping metal screw; size #8, length 1-1/2 inch','SCR-0068','731812',18),
('SCR-0069','Self-Tapping Screw #10 x 1/2 inch (Box of 100)',5,4,'box',60.5,79.86,34,22,'C7-09','Pan-head self-tapping metal screw; size #10, length 1/2 inch','SCR-0069','731812',18),
('SCR-0070','Self-Tapping Screw #10 x 3/4 inch (Box of 100)',5,5,'box',63.0,85.05,51,23,'D7-10','Pan-head self-tapping metal screw; size #10, length 3/4 inch','SCR-0070','731812',18),
('SCR-0071','Self-Tapping Screw #10 x 1 inch (Box of 100)',5,6,'box',48.0,66.24,68,24,'E7-11','Pan-head self-tapping metal screw; size #10, length 1 inch','SCR-0071','731812',18),
('SCR-0072','Self-Tapping Screw #10 x 1-1/2 inch (Box of 100)',5,7,'box',50.5,71.21,85,25,'F7-12','Pan-head self-tapping metal screw; size #10, length 1-1/2 inch','SCR-0072','731812',18),
('SCR-0073','Self-Tapping Screw #12 x 1/2 inch (Box of 100)',5,8,'box',53.0,69.96,102,8,'G7-13','Pan-head self-tapping metal screw; size #12, length 1/2 inch','SCR-0073','731812',18),
('SCR-0074','Self-Tapping Screw #12 x 3/4 inch (Box of 100)',5,9,'box',55.5,74.93,119,9,'H7-14','Pan-head self-tapping metal screw; size #12, length 3/4 inch','SCR-0074','731812',18),
('SCR-0075','Self-Tapping Screw #12 x 1 inch (Box of 100)',5,10,'box',58.0,80.04,136,10,'I7-15','Pan-head self-tapping metal screw; size #12, length 1 inch','SCR-0075','731812',18),
('SCR-0076','Self-Tapping Screw #12 x 1-1/2 inch (Box of 100)',5,11,'box',60.5,85.31,153,11,'J7-16','Pan-head self-tapping metal screw; size #12, length 1-1/2 inch','SCR-0076','731812',18),
('SCR-0077','Self-Tapping Screw M4 x 1/2 inch (Box of 100)',5,12,'box',63.0,83.16,170,12,'K7-17','Pan-head self-tapping metal screw; size M4, length 1/2 inch','SCR-0077','731812',18),
('SCR-0078','Self-Tapping Screw M4 x 3/4 inch (Box of 100)',5,13,'box',48.0,64.8,187,13,'A8-18','Pan-head self-tapping metal screw; size M4, length 3/4 inch','SCR-0078','731812',18),
('SCR-0079','Self-Tapping Screw M4 x 1 inch (Box of 100)',5,1,'box',50.5,69.69,15,14,'B8-19','Pan-head self-tapping metal screw; size M4, length 1 inch','SCR-0079','731812',18),
('SCR-0080','Self-Tapping Screw M4 x 1-1/2 inch (Box of 100)',5,2,'box',53.0,74.73,32,15,'C8-20','Pan-head self-tapping metal screw; size M4, length 1-1/2 inch','SCR-0080','731812',18),
('SCR-0081','Machine Screw #6 x 1/2 inch (Box of 100)',5,3,'box',55.5,73.26,49,16,'D8-01','Metric pan-head machine screw; size #6, length 1/2 inch','SCR-0081','731812',18),
('SCR-0082','Machine Screw #6 x 3/4 inch (Box of 100)',5,4,'box',58.0,78.3,66,17,'E8-02','Metric pan-head machine screw; size #6, length 3/4 inch','SCR-0082','731812',18),
('SCR-0083','Machine Screw #6 x 1 inch (Box of 100)',5,5,'box',60.5,83.49,83,18,'F8-03','Metric pan-head machine screw; size #6, length 1 inch','SCR-0083','731812',18),
('SCR-0084','Machine Screw #6 x 1-1/2 inch (Box of 100)',5,6,'box',63.0,88.83,100,19,'G8-04','Metric pan-head machine screw; size #6, length 1-1/2 inch','SCR-0084','731812',18),
('SCR-0085','Machine Screw #8 x 1/2 inch (Box of 100)',5,7,'box',48.0,63.36,117,20,'H8-05','Metric pan-head machine screw; size #8, length 1/2 inch','SCR-0085','731812',18),
('SCR-0086','Machine Screw #8 x 3/4 inch (Box of 100)',5,8,'box',50.5,68.18,134,21,'I8-06','Metric pan-head machine screw; size #8, length 3/4 inch','SCR-0086','731812',18),
('SCR-0087','Machine Screw #8 x 1 inch (Box of 100)',5,9,'box',53.0,73.14,151,22,'J8-07','Metric pan-head machine screw; size #8, length 1 inch','SCR-0087','731812',18),
('SCR-0088','Machine Screw #8 x 1-1/2 inch (Box of 100)',5,10,'box',55.5,78.26,168,23,'K8-08','Metric pan-head machine screw; size #8, length 1-1/2 inch','SCR-0088','731812',18),
('SCR-0089','Machine Screw #10 x 1/2 inch (Box of 100)',5,11,'box',58.0,76.56,185,24,'A9-09','Metric pan-head machine screw; size #10, length 1/2 inch','SCR-0089','731812',18),
('SCR-0090','Machine Screw #10 x 3/4 inch (Box of 100)',5,12,'box',60.5,81.68,13,25,'B9-10','Metric pan-head machine screw; size #10, length 3/4 inch','SCR-0090','731812',18),
('SCR-0091','Machine Screw #10 x 1 inch (Box of 100)',5,13,'box',63.0,86.94,30,8,'C9-11','Metric pan-head machine screw; size #10, length 1 inch','SCR-0091','731812',18),
('SCR-0092','Machine Screw #10 x 1-1/2 inch (Box of 100)',5,1,'box',48.0,67.68,47,9,'D9-12','Metric pan-head machine screw; size #10, length 1-1/2 inch','SCR-0092','731812',18),
('SCR-0093','Machine Screw #12 x 1/2 inch (Box of 100)',5,2,'box',50.5,66.66,64,10,'E9-13','Metric pan-head machine screw; size #12, length 1/2 inch','SCR-0093','731812',18),
('SCR-0094','Machine Screw #12 x 3/4 inch (Box of 100)',5,3,'box',53.0,71.55,81,11,'F9-14','Metric pan-head machine screw; size #12, length 3/4 inch','SCR-0094','731812',18),
('SCR-0095','Machine Screw #12 x 1 inch (Box of 100)',5,4,'box',55.5,76.59,98,12,'G9-15','Metric pan-head machine screw; size #12, length 1 inch','SCR-0095','731812',18),
('SCR-0096','Machine Screw #12 x 1-1/2 inch (Box of 100)',5,5,'box',58.0,81.78,115,13,'H9-16','Metric pan-head machine screw; size #12, length 1-1/2 inch','SCR-0096','731812',18),
('SCR-0097','Machine Screw M4 x 1/2 inch (Box of 100)',5,6,'box',60.5,79.86,132,14,'I9-17','Metric pan-head machine screw; size M4, length 1/2 inch','SCR-0097','731812',18),
('SCR-0098','Machine Screw M4 x 3/4 inch (Box of 100)',5,7,'box',63.0,85.05,149,15,'J9-18','Metric pan-head machine screw; size M4, length 3/4 inch','SCR-0098','731812',18),
('SCR-0099','Machine Screw M4 x 1 inch (Box of 100)',5,8,'box',48.0,66.24,166,16,'K9-19','Metric pan-head machine screw; size M4, length 1 inch','SCR-0099','731812',18),
('SCR-0100','Machine Screw M4 x 1-1/2 inch (Box of 100)',5,9,'box',50.5,71.21,183,17,'A1-20','Metric pan-head machine screw; size M4, length 1-1/2 inch','SCR-0100','731812',18),
('SCR-0101','Confirmat Screw #6 x 1/2 inch (Box of 100)',5,10,'box',53.0,69.96,200,18,'B1-01','Furniture confirmat connector screw; size #6, length 1/2 inch','SCR-0101','731812',18),
('SCR-0102','Confirmat Screw #6 x 3/4 inch (Box of 100)',5,11,'box',55.5,74.93,28,19,'C1-02','Furniture confirmat connector screw; size #6, length 3/4 inch','SCR-0102','731812',18),
('SCR-0103','Confirmat Screw #6 x 1 inch (Box of 100)',5,12,'box',58.0,80.04,45,20,'D1-03','Furniture confirmat connector screw; size #6, length 1 inch','SCR-0103','731812',18),
('SCR-0104','Confirmat Screw #6 x 1-1/2 inch (Box of 100)',5,13,'box',60.5,85.31,62,21,'E1-04','Furniture confirmat connector screw; size #6, length 1-1/2 inch','SCR-0104','731812',18),
('SCR-0105','Confirmat Screw #8 x 1/2 inch (Box of 100)',5,1,'box',63.0,83.16,79,22,'F1-05','Furniture confirmat connector screw; size #8, length 1/2 inch','SCR-0105','731812',18),
('SCR-0106','Confirmat Screw #8 x 3/4 inch (Box of 100)',5,2,'box',48.0,64.8,96,23,'G1-06','Furniture confirmat connector screw; size #8, length 3/4 inch','SCR-0106','731812',18),
('SCR-0107','Confirmat Screw #8 x 1 inch (Box of 100)',5,3,'box',50.5,69.69,113,24,'H1-07','Furniture confirmat connector screw; size #8, length 1 inch','SCR-0107','731812',18),
('SCR-0108','Confirmat Screw #8 x 1-1/2 inch (Box of 100)',5,4,'box',53.0,74.73,130,25,'I1-08','Furniture confirmat connector screw; size #8, length 1-1/2 inch','SCR-0108','731812',18),
('SCR-0109','Confirmat Screw #10 x 1/2 inch (Box of 100)',5,5,'box',55.5,73.26,147,8,'J1-09','Furniture confirmat connector screw; size #10, length 1/2 inch','SCR-0109','731812',18),
('SCR-0110','Confirmat Screw #10 x 3/4 inch (Box of 100)',5,6,'box',58.0,78.3,164,9,'K1-10','Furniture confirmat connector screw; size #10, length 3/4 inch','SCR-0110','731812',18),
('SCR-0111','Confirmat Screw #10 x 1 inch (Box of 100)',5,7,'box',60.5,83.49,181,10,'A2-11','Furniture confirmat connector screw; size #10, length 1 inch','SCR-0111','731812',18),
('SCR-0112','Confirmat Screw #10 x 1-1/2 inch (Box of 100)',5,8,'box',63.0,88.83,198,11,'B2-12','Furniture confirmat connector screw; size #10, length 1-1/2 inch','SCR-0112','731812',18),
('SCR-0113','Confirmat Screw #12 x 1/2 inch (Box of 100)',5,9,'box',48.0,63.36,26,12,'C2-13','Furniture confirmat connector screw; size #12, length 1/2 inch','SCR-0113','731812',18),
('SCR-0114','Confirmat Screw #12 x 3/4 inch (Box of 100)',5,10,'box',50.5,68.18,43,13,'D2-14','Furniture confirmat connector screw; size #12, length 3/4 inch','SCR-0114','731812',18),
('SCR-0115','Confirmat Screw #12 x 1 inch (Box of 100)',5,11,'box',53.0,73.14,60,14,'E2-15','Furniture confirmat connector screw; size #12, length 1 inch','SCR-0115','731812',18),
('SCR-0116','Confirmat Screw #12 x 1-1/2 inch (Box of 100)',5,12,'box',55.5,78.26,77,15,'F2-16','Furniture confirmat connector screw; size #12, length 1-1/2 inch','SCR-0116','731812',18),
('SCR-0117','Confirmat Screw M4 x 1/2 inch (Box of 100)',5,13,'box',58.0,76.56,94,16,'G2-17','Furniture confirmat connector screw; size M4, length 1/2 inch','SCR-0117','731812',18),
('SCR-0118','Confirmat Screw M4 x 3/4 inch (Box of 100)',5,1,'box',60.5,81.68,111,17,'H2-18','Furniture confirmat connector screw; size M4, length 3/4 inch','SCR-0118','731812',18),
('SCR-0119','Confirmat Screw M4 x 1 inch (Box of 100)',5,2,'box',63.0,86.94,128,18,'I2-19','Furniture confirmat connector screw; size M4, length 1 inch','SCR-0119','731812',18),
('SCR-0120','Confirmat Screw M4 x 1-1/2 inch (Box of 100)',5,3,'box',48.0,67.68,145,19,'J2-20','Furniture confirmat connector screw; size M4, length 1-1/2 inch','SCR-0120','731812',18),
('HNG-0121','Soft-Close Concealed Hinge 26mm',1,4,'pair',40.5,53.46,162,20,'K2-01','Soft-Close Concealed Hinge in 26mm size for cabinet and furniture installation','HNG-0121','830210',18),
('HNG-0122','Soft-Close Concealed Hinge 35mm',1,5,'pair',43.0,58.05,179,21,'A3-02','Soft-Close Concealed Hinge in 35mm size for cabinet and furniture installation','HNG-0122','830210',18),
('HNG-0123','Soft-Close Concealed Hinge 2 inch',1,6,'pair',45.5,62.79,196,22,'B3-03','Soft-Close Concealed Hinge in 2 inch size for cabinet and furniture installation','HNG-0123','830210',18),
('HNG-0124','Soft-Close Concealed Hinge 3 inch',1,7,'pair',48.0,67.68,24,23,'C3-04','Soft-Close Concealed Hinge in 3 inch size for cabinet and furniture installation','HNG-0124','830210',18),
('HNG-0125','Soft-Close Concealed Hinge 4 inch',1,8,'pair',50.5,66.66,41,24,'D3-05','Soft-Close Concealed Hinge in 4 inch size for cabinet and furniture installation','HNG-0125','830210',18),
('HNG-0126','Soft-Close Concealed Hinge 6 inch',1,9,'pair',53.0,71.55,58,25,'E3-06','Soft-Close Concealed Hinge in 6 inch size for cabinet and furniture installation','HNG-0126','830210',18),
('HNG-0127','Soft-Close Concealed Hinge 450mm',1,10,'pair',38.0,52.44,75,8,'F3-07','Soft-Close Concealed Hinge in 450mm size for cabinet and furniture installation','HNG-0127','830210',18),
('HNG-0128','Soft-Close Concealed Hinge 900mm',1,11,'pair',40.5,57.11,92,9,'G3-08','Soft-Close Concealed Hinge in 900mm size for cabinet and furniture installation','HNG-0128','830210',18),
('HNG-0129','Full Overlay Hinge 26mm',1,12,'pair',43.0,56.76,109,10,'H3-09','Full Overlay Hinge in 26mm size for cabinet and furniture installation','HNG-0129','830210',18),
('HNG-0130','Full Overlay Hinge 35mm',1,13,'pair',45.5,61.43,126,11,'I3-10','Full Overlay Hinge in 35mm size for cabinet and furniture installation','HNG-0130','830210',18),
('HNG-0131','Full Overlay Hinge 2 inch',1,1,'pair',48.0,66.24,143,12,'J3-11','Full Overlay Hinge in 2 inch size for cabinet and furniture installation','HNG-0131','830210',18),
('HNG-0132','Full Overlay Hinge 3 inch',1,2,'pair',50.5,71.21,160,13,'K3-12','Full Overlay Hinge in 3 inch size for cabinet and furniture installation','HNG-0132','830210',18),
('HNG-0133','Full Overlay Hinge 4 inch',1,3,'pair',53.0,69.96,177,14,'A4-13','Full Overlay Hinge in 4 inch size for cabinet and furniture installation','HNG-0133','830210',18),
('HNG-0134','Full Overlay Hinge 6 inch',1,4,'pair',38.0,51.3,194,15,'B4-14','Full Overlay Hinge in 6 inch size for cabinet and furniture installation','HNG-0134','830210',18),
('HNG-0135','Full Overlay Hinge 450mm',1,5,'pair',40.5,55.89,22,16,'C4-15','Full Overlay Hinge in 450mm size for cabinet and furniture installation','HNG-0135','830210',18),
('HNG-0136','Full Overlay Hinge 900mm',1,6,'pair',43.0,60.63,39,17,'D4-16','Full Overlay Hinge in 900mm size for cabinet and furniture installation','HNG-0136','830210',18),
('HNG-0137','Half Overlay Hinge 26mm',1,7,'pair',45.5,60.06,56,18,'E4-17','Half Overlay Hinge in 26mm size for cabinet and furniture installation','HNG-0137','830210',18),
('HNG-0138','Half Overlay Hinge 35mm',1,8,'pair',48.0,64.8,73,19,'F4-18','Half Overlay Hinge in 35mm size for cabinet and furniture installation','HNG-0138','830210',18),
('HNG-0139','Half Overlay Hinge 2 inch',1,9,'pair',50.5,69.69,90,20,'G4-19','Half Overlay Hinge in 2 inch size for cabinet and furniture installation','HNG-0139','830210',18),
('HNG-0140','Half Overlay Hinge 3 inch',1,10,'pair',53.0,74.73,107,21,'H4-20','Half Overlay Hinge in 3 inch size for cabinet and furniture installation','HNG-0140','830210',18),
('HNG-0141','Half Overlay Hinge 4 inch',1,11,'pair',38.0,50.16,124,22,'I4-01','Half Overlay Hinge in 4 inch size for cabinet and furniture installation','HNG-0141','830210',18),
('HNG-0142','Half Overlay Hinge 6 inch',1,12,'pair',40.5,54.68,141,23,'J4-02','Half Overlay Hinge in 6 inch size for cabinet and furniture installation','HNG-0142','830210',18),
('HNG-0143','Half Overlay Hinge 450mm',1,13,'pair',43.0,59.34,158,24,'K4-03','Half Overlay Hinge in 450mm size for cabinet and furniture installation','HNG-0143','830210',18),
('HNG-0144','Half Overlay Hinge 900mm',1,1,'pair',45.5,64.16,175,25,'A5-04','Half Overlay Hinge in 900mm size for cabinet and furniture installation','HNG-0144','830210',18),
('HNG-0145','Inset Hinge 26mm',1,2,'pair',48.0,63.36,192,8,'B5-05','Inset Hinge in 26mm size for cabinet and furniture installation','HNG-0145','830210',18),
('HNG-0146','Inset Hinge 35mm',1,3,'pair',50.5,68.18,20,9,'C5-06','Inset Hinge in 35mm size for cabinet and furniture installation','HNG-0146','830210',18),
('HNG-0147','Inset Hinge 2 inch',1,4,'pair',53.0,73.14,37,10,'D5-07','Inset Hinge in 2 inch size for cabinet and furniture installation','HNG-0147','830210',18),
('HNG-0148','Inset Hinge 3 inch',1,5,'pair',38.0,53.58,54,11,'E5-08','Inset Hinge in 3 inch size for cabinet and furniture installation','HNG-0148','830210',18),
('HNG-0149','Inset Hinge 4 inch',1,6,'pair',40.5,53.46,71,12,'F5-09','Inset Hinge in 4 inch size for cabinet and furniture installation','HNG-0149','830210',18),
('HNG-0150','Inset Hinge 6 inch',1,7,'pair',43.0,58.05,88,13,'G5-10','Inset Hinge in 6 inch size for cabinet and furniture installation','HNG-0150','830210',18),
('HNG-0151','Inset Hinge 450mm',1,8,'pair',45.5,62.79,105,14,'H5-11','Inset Hinge in 450mm size for cabinet and furniture installation','HNG-0151','830210',18),
('HNG-0152','Inset Hinge 900mm',1,9,'pair',48.0,67.68,122,15,'I5-12','Inset Hinge in 900mm size for cabinet and furniture installation','HNG-0152','830210',18),
('HNG-0153','Piano Hinge 26mm',1,10,'pair',50.5,66.66,139,16,'J5-13','Piano Hinge in 26mm size for cabinet and furniture installation','HNG-0153','830210',18),
('HNG-0154','Piano Hinge 35mm',1,11,'pair',53.0,71.55,156,17,'K5-14','Piano Hinge in 35mm size for cabinet and furniture installation','HNG-0154','830210',18),
('HNG-0155','Piano Hinge 2 inch',1,12,'pair',38.0,52.44,173,18,'A6-15','Piano Hinge in 2 inch size for cabinet and furniture installation','HNG-0155','830210',18),
('HNG-0156','Piano Hinge 3 inch',1,13,'pair',40.5,57.11,190,19,'B6-16','Piano Hinge in 3 inch size for cabinet and furniture installation','HNG-0156','830210',18),
('HNG-0157','Piano Hinge 4 inch',1,1,'pair',43.0,56.76,18,20,'C6-17','Piano Hinge in 4 inch size for cabinet and furniture installation','HNG-0157','830210',18),
('HNG-0158','Piano Hinge 6 inch',1,2,'pair',45.5,61.43,35,21,'D6-18','Piano Hinge in 6 inch size for cabinet and furniture installation','HNG-0158','830210',18),
('HNG-0159','Piano Hinge 450mm',1,3,'pair',48.0,66.24,52,22,'E6-19','Piano Hinge in 450mm size for cabinet and furniture installation','HNG-0159','830210',18),
('HNG-0160','Piano Hinge 900mm',1,4,'pair',50.5,71.21,69,23,'F6-20','Piano Hinge in 900mm size for cabinet and furniture installation','HNG-0160','830210',18),
('HDL-0161','SS Bar Handle 64mm',2,5,'pcs',57.0,75.24,86,24,'G6-01','SS Bar Handle with 64mm centre-to-centre fitting','HDL-0161','830242',18),
('HDL-0162','SS Bar Handle 96mm',2,6,'pcs',42.0,56.7,103,25,'H6-02','SS Bar Handle with 96mm centre-to-centre fitting','HDL-0162','830242',18),
('HDL-0163','SS Bar Handle 128mm',2,7,'pcs',44.5,61.41,120,8,'I6-03','SS Bar Handle with 128mm centre-to-centre fitting','HDL-0163','830242',18),
('HDL-0164','SS Bar Handle 160mm',2,8,'pcs',47.0,66.27,137,9,'J6-04','SS Bar Handle with 160mm centre-to-centre fitting','HDL-0164','830242',18),
('HDL-0165','SS Bar Handle 192mm',2,9,'pcs',49.5,65.34,154,10,'K6-05','SS Bar Handle with 192mm centre-to-centre fitting','HDL-0165','830242',18),
('HDL-0166','SS Bar Handle 224mm',2,10,'pcs',52.0,70.2,171,11,'A7-06','SS Bar Handle with 224mm centre-to-centre fitting','HDL-0166','830242',18),
('HDL-0167','SS Bar Handle 256mm',2,11,'pcs',54.5,75.21,188,12,'B7-07','SS Bar Handle with 256mm centre-to-centre fitting','HDL-0167','830242',18),
('HDL-0168','SS Bar Handle 320mm',2,12,'pcs',57.0,80.37,16,13,'C7-08','SS Bar Handle with 320mm centre-to-centre fitting','HDL-0168','830242',18),
('HDL-0169','SS Bar Handle 12 inch',2,13,'pcs',42.0,55.44,33,14,'D7-09','SS Bar Handle with 12 inch centre-to-centre fitting','HDL-0169','830242',18),
('HDL-0170','Aluminium Profile Handle 64mm',2,1,'pcs',44.5,60.08,50,15,'E7-10','Aluminium Profile Handle with 64mm centre-to-centre fitting','HDL-0170','830242',18),
('HDL-0171','Aluminium Profile Handle 96mm',2,2,'pcs',47.0,64.86,67,16,'F7-11','Aluminium Profile Handle with 96mm centre-to-centre fitting','HDL-0171','830242',18),
('HDL-0172','Aluminium Profile Handle 128mm',2,3,'pcs',49.5,69.8,84,17,'G7-12','Aluminium Profile Handle with 128mm centre-to-centre fitting','HDL-0172','830242',18),
('HDL-0173','Aluminium Profile Handle 160mm',2,4,'pcs',52.0,68.64,101,18,'H7-13','Aluminium Profile Handle with 160mm centre-to-centre fitting','HDL-0173','830242',18),
('HDL-0174','Aluminium Profile Handle 192mm',2,5,'pcs',54.5,73.58,118,19,'I7-14','Aluminium Profile Handle with 192mm centre-to-centre fitting','HDL-0174','830242',18),
('HDL-0175','Aluminium Profile Handle 224mm',2,6,'pcs',57.0,78.66,135,20,'J7-15','Aluminium Profile Handle with 224mm centre-to-centre fitting','HDL-0175','830242',18),
('HDL-0176','Aluminium Profile Handle 256mm',2,7,'pcs',42.0,59.22,152,21,'K7-16','Aluminium Profile Handle with 256mm centre-to-centre fitting','HDL-0176','830242',18),
('HDL-0177','Aluminium Profile Handle 320mm',2,8,'pcs',44.5,58.74,169,22,'A8-17','Aluminium Profile Handle with 320mm centre-to-centre fitting','HDL-0177','830242',18),
('HDL-0178','Aluminium Profile Handle 12 inch',2,9,'pcs',47.0,63.45,186,23,'B8-18','Aluminium Profile Handle with 12 inch centre-to-centre fitting','HDL-0178','830242',18),
('HDL-0179','Antique Brass Handle 64mm',2,10,'pcs',49.5,68.31,14,24,'C8-19','Antique Brass Handle with 64mm centre-to-centre fitting','HDL-0179','830242',18),
('HDL-0180','Antique Brass Handle 96mm',2,11,'pcs',52.0,73.32,31,25,'D8-20','Antique Brass Handle with 96mm centre-to-centre fitting','HDL-0180','830242',18),
('HDL-0181','Antique Brass Handle 128mm',2,12,'pcs',54.5,71.94,48,8,'E8-01','Antique Brass Handle with 128mm centre-to-centre fitting','HDL-0181','830242',18),
('HDL-0182','Antique Brass Handle 160mm',2,13,'pcs',57.0,76.95,65,9,'F8-02','Antique Brass Handle with 160mm centre-to-centre fitting','HDL-0182','830242',18),
('HDL-0183','Antique Brass Handle 192mm',2,1,'pcs',42.0,57.96,82,10,'G8-03','Antique Brass Handle with 192mm centre-to-centre fitting','HDL-0183','830242',18),
('HDL-0184','Antique Brass Handle 224mm',2,2,'pcs',44.5,62.75,99,11,'H8-04','Antique Brass Handle with 224mm centre-to-centre fitting','HDL-0184','830242',18),
('HDL-0185','Antique Brass Handle 256mm',2,3,'pcs',47.0,62.04,116,12,'I8-05','Antique Brass Handle with 256mm centre-to-centre fitting','HDL-0185','830242',18),
('HDL-0186','Antique Brass Handle 320mm',2,4,'pcs',49.5,66.83,133,13,'J8-06','Antique Brass Handle with 320mm centre-to-centre fitting','HDL-0186','830242',18),
('HDL-0187','Antique Brass Handle 12 inch',2,5,'pcs',52.0,71.76,150,14,'K8-07','Antique Brass Handle with 12 inch centre-to-centre fitting','HDL-0187','830242',18),
('HDL-0188','Matt Black Handle 64mm',2,6,'pcs',54.5,76.85,167,15,'A9-08','Matt Black Handle with 64mm centre-to-centre fitting','HDL-0188','830242',18),
('HDL-0189','Matt Black Handle 96mm',2,7,'pcs',57.0,75.24,184,16,'B9-09','Matt Black Handle with 96mm centre-to-centre fitting','HDL-0189','830242',18),
('HDL-0190','Matt Black Handle 128mm',2,8,'pcs',42.0,56.7,12,17,'C9-10','Matt Black Handle with 128mm centre-to-centre fitting','HDL-0190','830242',18),
('HDL-0191','Matt Black Handle 160mm',2,9,'pcs',44.5,61.41,29,18,'D9-11','Matt Black Handle with 160mm centre-to-centre fitting','HDL-0191','830242',18),
('HDL-0192','Matt Black Handle 192mm',2,10,'pcs',47.0,66.27,46,19,'E9-12','Matt Black Handle with 192mm centre-to-centre fitting','HDL-0192','830242',18),
('HDL-0193','Matt Black Handle 224mm',2,11,'pcs',49.5,65.34,63,20,'F9-13','Matt Black Handle with 224mm centre-to-centre fitting','HDL-0193','830242',18),
('HDL-0194','Matt Black Handle 256mm',2,12,'pcs',52.0,70.2,80,21,'G9-14','Matt Black Handle with 256mm centre-to-centre fitting','HDL-0194','830242',18),
('HDL-0195','Matt Black Handle 320mm',2,13,'pcs',54.5,75.21,97,22,'H9-15','Matt Black Handle with 320mm centre-to-centre fitting','HDL-0195','830242',18),
('HDL-0196','Matt Black Handle 12 inch',2,1,'pcs',57.0,80.37,114,23,'I9-16','Matt Black Handle with 12 inch centre-to-centre fitting','HDL-0196','830242',18),
('HDL-0197','Chrome Cabinet Handle 64mm',2,2,'pcs',42.0,55.44,131,24,'J9-17','Chrome Cabinet Handle with 64mm centre-to-centre fitting','HDL-0197','830242',18),
('HDL-0198','Chrome Cabinet Handle 96mm',2,3,'pcs',44.5,60.08,148,25,'K9-18','Chrome Cabinet Handle with 96mm centre-to-centre fitting','HDL-0198','830242',18),
('HDL-0199','Chrome Cabinet Handle 128mm',2,4,'pcs',47.0,64.86,165,8,'A1-19','Chrome Cabinet Handle with 128mm centre-to-centre fitting','HDL-0199','830242',18),
('HDL-0200','Chrome Cabinet Handle 160mm',2,5,'pcs',49.5,69.8,182,9,'B1-20','Chrome Cabinet Handle with 160mm centre-to-centre fitting','HDL-0200','830242',18),
('HDL-0201','Chrome Cabinet Handle 192mm',2,6,'pcs',52.0,68.64,199,10,'C1-01','Chrome Cabinet Handle with 192mm centre-to-centre fitting','HDL-0201','830242',18),
('HDL-0202','Chrome Cabinet Handle 224mm',2,7,'pcs',54.5,73.58,27,11,'D1-02','Chrome Cabinet Handle with 224mm centre-to-centre fitting','HDL-0202','830242',18),
('HDL-0203','Chrome Cabinet Handle 256mm',2,8,'pcs',57.0,78.66,44,12,'E1-03','Chrome Cabinet Handle with 256mm centre-to-centre fitting','HDL-0203','830242',18),
('HDL-0204','Chrome Cabinet Handle 320mm',2,9,'pcs',42.0,59.22,61,13,'F1-04','Chrome Cabinet Handle with 320mm centre-to-centre fitting','HDL-0204','830242',18),
('HDL-0205','Chrome Cabinet Handle 12 inch',2,10,'pcs',44.5,58.74,78,14,'G1-05','Chrome Cabinet Handle with 12 inch centre-to-centre fitting','HDL-0205','830242',18),
('LCK-0206','Cabinet Cam Lock 16mm (2 keys)',3,11,'pcs',60.0,81.0,95,15,'H1-06','Cabinet Cam Lock with 16mm body size','LCK-0206','830130',18),
('LCK-0207','Cabinet Cam Lock 19mm (2 keys)',3,12,'pcs',62.5,86.25,112,16,'I1-07','Cabinet Cam Lock with 19mm body size','LCK-0207','830130',18),
('LCK-0208','Cabinet Cam Lock 22mm (2 keys)',3,13,'pcs',65.0,91.65,129,17,'J1-08','Cabinet Cam Lock with 22mm body size','LCK-0208','830130',18),
('LCK-0209','Cabinet Cam Lock 25mm (2 keys)',3,1,'pcs',67.5,89.1,146,18,'K1-09','Cabinet Cam Lock with 25mm body size','LCK-0209','830130',18),
('LCK-0210','Cabinet Cam Lock 32mm (2 keys)',3,2,'pcs',70.0,94.5,163,19,'A2-10','Cabinet Cam Lock with 32mm body size','LCK-0210','830130',18),
('LCK-0211','Cabinet Cam Lock 40mm (2 keys)',3,3,'pcs',55.0,75.9,180,20,'B2-11','Cabinet Cam Lock with 40mm body size','LCK-0211','830130',18),
('LCK-0212','Drawer Lock 16mm (2 keys)',3,4,'pcs',57.5,81.08,197,21,'C2-12','Drawer Lock with 16mm body size','LCK-0212','830130',18),
('LCK-0213','Drawer Lock 19mm (2 keys)',3,5,'pcs',60.0,79.2,25,22,'D2-13','Drawer Lock with 19mm body size','LCK-0213','830130',18),
('LCK-0214','Drawer Lock 22mm (2 keys)',3,6,'pcs',62.5,84.38,42,23,'E2-14','Drawer Lock with 22mm body size','LCK-0214','830130',18),
('LCK-0215','Drawer Lock 25mm (2 keys)',3,7,'pcs',65.0,89.7,59,24,'F2-15','Drawer Lock with 25mm body size','LCK-0215','830130',18),
('LCK-0216','Drawer Lock 32mm (2 keys)',3,8,'pcs',67.5,95.18,76,25,'G2-16','Drawer Lock with 32mm body size','LCK-0216','830130',18),
('LCK-0217','Drawer Lock 40mm (2 keys)',3,9,'pcs',70.0,92.4,93,8,'H2-17','Drawer Lock with 40mm body size','LCK-0217','830130',18),
('LCK-0218','Multipurpose Furniture Lock 16mm (2 keys)',3,10,'pcs',55.0,74.25,110,9,'I2-18','Multipurpose Furniture Lock with 16mm body size','LCK-0218','830130',18),
('LCK-0219','Multipurpose Furniture Lock 19mm (2 keys)',3,11,'pcs',57.5,79.35,127,10,'J2-19','Multipurpose Furniture Lock with 19mm body size','LCK-0219','830130',18),
('LCK-0220','Multipurpose Furniture Lock 22mm (2 keys)',3,12,'pcs',60.0,84.6,144,11,'K2-20','Multipurpose Furniture Lock with 22mm body size','LCK-0220','830130',18),
('LCK-0221','Multipurpose Furniture Lock 25mm (2 keys)',3,13,'pcs',62.5,82.5,161,12,'A3-01','Multipurpose Furniture Lock with 25mm body size','LCK-0221','830130',18),
('LCK-0222','Multipurpose Furniture Lock 32mm (2 keys)',3,1,'pcs',65.0,87.75,178,13,'B3-02','Multipurpose Furniture Lock with 32mm body size','LCK-0222','830130',18),
('LCK-0223','Multipurpose Furniture Lock 40mm (2 keys)',3,2,'pcs',67.5,93.15,195,14,'C3-03','Multipurpose Furniture Lock with 40mm body size','LCK-0223','830130',18),
('LCK-0224','Glass Door Lock 16mm (2 keys)',3,3,'pcs',70.0,98.7,23,15,'D3-04','Glass Door Lock with 16mm body size','LCK-0224','830130',18),
('LCK-0225','Glass Door Lock 19mm (2 keys)',3,4,'pcs',55.0,72.6,40,16,'E3-05','Glass Door Lock with 19mm body size','LCK-0225','830130',18),
('LCK-0226','Glass Door Lock 22mm (2 keys)',3,5,'pcs',57.5,77.62,57,17,'F3-06','Glass Door Lock with 22mm body size','LCK-0226','830130',18),
('LCK-0227','Glass Door Lock 25mm (2 keys)',3,6,'pcs',60.0,82.8,74,18,'G3-07','Glass Door Lock with 25mm body size','LCK-0227','830130',18),
('LCK-0228','Glass Door Lock 32mm (2 keys)',3,7,'pcs',62.5,88.13,91,19,'H3-08','Glass Door Lock with 32mm body size','LCK-0228','830130',18),
('LCK-0229','Glass Door Lock 40mm (2 keys)',3,8,'pcs',65.0,85.8,108,20,'I3-09','Glass Door Lock with 40mm body size','LCK-0229','830130',18),
('LCK-0230','Sliding Door Lock 16mm (2 keys)',3,9,'pcs',67.5,91.12,125,21,'J3-10','Sliding Door Lock with 16mm body size','LCK-0230','830130',18),
('LCK-0231','Sliding Door Lock 19mm (2 keys)',3,10,'pcs',70.0,96.6,142,22,'K3-11','Sliding Door Lock with 19mm body size','LCK-0231','830130',18),
('LCK-0232','Sliding Door Lock 22mm (2 keys)',3,11,'pcs',55.0,77.55,159,23,'A4-12','Sliding Door Lock with 22mm body size','LCK-0232','830130',18),
('LCK-0233','Sliding Door Lock 25mm (2 keys)',3,12,'pcs',57.5,75.9,176,24,'B4-13','Sliding Door Lock with 25mm body size','LCK-0233','830130',18),
('LCK-0234','Sliding Door Lock 32mm (2 keys)',3,13,'pcs',60.0,81.0,193,25,'C4-14','Sliding Door Lock with 32mm body size','LCK-0234','830130',18),
('LCK-0235','Sliding Door Lock 40mm (2 keys)',3,1,'pcs',62.5,86.25,21,8,'D4-15','Sliding Door Lock with 40mm body size','LCK-0235','830130',18),
('SLD-0236','Regular Telescopic Channel 10 inch',4,2,'pair',155.0,218.55,38,9,'E4-16','Regular Telescopic Channel, full-extension, 10 inch length','SLD-0236','830242',18),
('SLD-0237','Regular Telescopic Channel 12 inch',4,3,'pair',157.5,207.9,55,10,'F4-17','Regular Telescopic Channel, full-extension, 12 inch length','SLD-0237','830242',18),
('SLD-0238','Regular Telescopic Channel 14 inch',4,4,'pair',160.0,216.0,72,11,'G4-18','Regular Telescopic Channel, full-extension, 14 inch length','SLD-0238','830242',18),
('SLD-0239','Regular Telescopic Channel 16 inch',4,5,'pair',145.0,200.1,89,12,'H4-19','Regular Telescopic Channel, full-extension, 16 inch length','SLD-0239','830242',18),
('SLD-0240','Regular Telescopic Channel 18 inch',4,6,'pair',147.5,207.98,106,13,'I4-20','Regular Telescopic Channel, full-extension, 18 inch length','SLD-0240','830242',18),
('SLD-0241','Regular Telescopic Channel 20 inch',4,7,'pair',150.0,198.0,123,14,'J4-01','Regular Telescopic Channel, full-extension, 20 inch length','SLD-0241','830242',18),
('SLD-0242','Regular Telescopic Channel 22 inch',4,8,'pair',152.5,205.88,140,15,'K4-02','Regular Telescopic Channel, full-extension, 22 inch length','SLD-0242','830242',18),
('SLD-0243','Regular Telescopic Channel 24 inch',4,9,'pair',155.0,213.9,157,16,'A5-03','Regular Telescopic Channel, full-extension, 24 inch length','SLD-0243','830242',18),
('SLD-0244','Soft-Close Drawer Channel 10 inch',4,10,'pair',157.5,222.08,174,17,'B5-04','Soft-Close Drawer Channel, full-extension, 10 inch length','SLD-0244','830242',18),
('SLD-0245','Soft-Close Drawer Channel 12 inch',4,11,'pair',160.0,211.2,191,18,'C5-05','Soft-Close Drawer Channel, full-extension, 12 inch length','SLD-0245','830242',18),
('SLD-0246','Soft-Close Drawer Channel 14 inch',4,12,'pair',145.0,195.75,19,19,'D5-06','Soft-Close Drawer Channel, full-extension, 14 inch length','SLD-0246','830242',18),
('SLD-0247','Soft-Close Drawer Channel 16 inch',4,13,'pair',147.5,203.55,36,20,'E5-07','Soft-Close Drawer Channel, full-extension, 16 inch length','SLD-0247','830242',18),
('SLD-0248','Soft-Close Drawer Channel 18 inch',4,1,'pair',150.0,211.5,53,21,'F5-08','Soft-Close Drawer Channel, full-extension, 18 inch length','SLD-0248','830242',18),
('SLD-0249','Soft-Close Drawer Channel 20 inch',4,2,'pair',152.5,201.3,70,22,'G5-09','Soft-Close Drawer Channel, full-extension, 20 inch length','SLD-0249','830242',18),
('SLD-0250','Soft-Close Drawer Channel 22 inch',4,3,'pair',155.0,209.25,87,23,'H5-10','Soft-Close Drawer Channel, full-extension, 22 inch length','SLD-0250','830242',18),
('SLD-0251','Soft-Close Drawer Channel 24 inch',4,4,'pair',157.5,217.35,104,24,'I5-11','Soft-Close Drawer Channel, full-extension, 24 inch length','SLD-0251','830242',18),
('SLD-0252','Push-to-Open Channel 10 inch',4,5,'pair',160.0,225.6,121,25,'J5-12','Push-to-Open Channel, full-extension, 10 inch length','SLD-0252','830242',18),
('SLD-0253','Push-to-Open Channel 12 inch',4,6,'pair',145.0,191.4,138,8,'K5-13','Push-to-Open Channel, full-extension, 12 inch length','SLD-0253','830242',18),
('SLD-0254','Push-to-Open Channel 14 inch',4,7,'pair',147.5,199.12,155,9,'A6-14','Push-to-Open Channel, full-extension, 14 inch length','SLD-0254','830242',18),
('SLD-0255','Push-to-Open Channel 16 inch',4,8,'pair',150.0,207.0,172,10,'B6-15','Push-to-Open Channel, full-extension, 16 inch length','SLD-0255','830242',18),
('SLD-0256','Push-to-Open Channel 18 inch',4,9,'pair',152.5,215.03,189,11,'C6-16','Push-to-Open Channel, full-extension, 18 inch length','SLD-0256','830242',18),
('SLD-0257','Push-to-Open Channel 20 inch',4,10,'pair',155.0,204.6,17,12,'D6-17','Push-to-Open Channel, full-extension, 20 inch length','SLD-0257','830242',18),
('SLD-0258','Push-to-Open Channel 22 inch',4,11,'pair',157.5,212.62,34,13,'E6-18','Push-to-Open Channel, full-extension, 22 inch length','SLD-0258','830242',18),
('SLD-0259','Push-to-Open Channel 24 inch',4,12,'pair',160.0,220.8,51,14,'F6-19','Push-to-Open Channel, full-extension, 24 inch length','SLD-0259','830242',18),
('LEG-0260','Adjustable Steel Leg 50mm',6,13,'pcs',48.0,67.68,68,15,'G6-20','Adjustable Steel Leg with 50mm height','LEG-0260','940390',18),
('LEG-0261','Adjustable Steel Leg 75mm',6,1,'pcs',50.5,66.66,85,16,'H6-01','Adjustable Steel Leg with 75mm height','LEG-0261','940390',18),
('LEG-0262','Adjustable Steel Leg 100mm',6,2,'pcs',53.0,71.55,102,17,'I6-02','Adjustable Steel Leg with 100mm height','LEG-0262','940390',18),
('LEG-0263','Adjustable Steel Leg 125mm',6,3,'pcs',55.5,76.59,119,18,'J6-03','Adjustable Steel Leg with 125mm height','LEG-0263','940390',18),
('LEG-0264','Adjustable Steel Leg 150mm',6,4,'pcs',58.0,81.78,136,19,'K6-04','Adjustable Steel Leg with 150mm height','LEG-0264','940390',18),
('LEG-0265','Adjustable Steel Leg 200mm',6,5,'pcs',60.5,79.86,153,20,'A7-05','Adjustable Steel Leg with 200mm height','LEG-0265','940390',18),
('LEG-0266','Matt Black Sofa Leg 50mm',6,6,'pcs',63.0,85.05,170,21,'B7-06','Matt Black Sofa Leg with 50mm height','LEG-0266','940390',18),
('LEG-0267','Matt Black Sofa Leg 75mm',6,7,'pcs',48.0,66.24,187,22,'C7-07','Matt Black Sofa Leg with 75mm height','LEG-0267','940390',18),
('LEG-0268','Matt Black Sofa Leg 100mm',6,8,'pcs',50.5,71.21,15,23,'D7-08','Matt Black Sofa Leg with 100mm height','LEG-0268','940390',18),
('LEG-0269','Matt Black Sofa Leg 125mm',6,9,'pcs',53.0,69.96,32,24,'E7-09','Matt Black Sofa Leg with 125mm height','LEG-0269','940390',18),
('LEG-0270','Matt Black Sofa Leg 150mm',6,10,'pcs',55.5,74.93,49,25,'F7-10','Matt Black Sofa Leg with 150mm height','LEG-0270','940390',18),
('LEG-0271','Matt Black Sofa Leg 200mm',6,11,'pcs',58.0,80.04,66,8,'G7-11','Matt Black Sofa Leg with 200mm height','LEG-0271','940390',18),
('LEG-0272','Chrome Furniture Leg 50mm',6,12,'pcs',60.5,85.31,83,9,'H7-12','Chrome Furniture Leg with 50mm height','LEG-0272','940390',18),
('LEG-0273','Chrome Furniture Leg 75mm',6,13,'pcs',63.0,83.16,100,10,'I7-13','Chrome Furniture Leg with 75mm height','LEG-0273','940390',18),
('LEG-0274','Chrome Furniture Leg 100mm',6,1,'pcs',48.0,64.8,117,11,'J7-14','Chrome Furniture Leg with 100mm height','LEG-0274','940390',18),
('LEG-0275','Chrome Furniture Leg 125mm',6,2,'pcs',50.5,69.69,134,12,'K7-15','Chrome Furniture Leg with 125mm height','LEG-0275','940390',18),
('LEG-0276','Chrome Furniture Leg 150mm',6,3,'pcs',53.0,74.73,151,13,'A8-16','Chrome Furniture Leg with 150mm height','LEG-0276','940390',18),
('LEG-0277','Chrome Furniture Leg 200mm',6,4,'pcs',55.5,73.26,168,14,'B8-17','Chrome Furniture Leg with 200mm height','LEG-0277','940390',18),
('LEG-0278','Plastic Cabinet Leg 50mm',6,5,'pcs',58.0,78.3,185,15,'C8-18','Plastic Cabinet Leg with 50mm height','LEG-0278','940390',18),
('LEG-0279','Plastic Cabinet Leg 75mm',6,6,'pcs',60.5,83.49,13,16,'D8-19','Plastic Cabinet Leg with 75mm height','LEG-0279','940390',18),
('LEG-0280','Plastic Cabinet Leg 100mm',6,7,'pcs',63.0,88.83,30,17,'E8-20','Plastic Cabinet Leg with 100mm height','LEG-0280','940390',18),
('LEG-0281','Plastic Cabinet Leg 125mm',6,8,'pcs',48.0,63.36,47,18,'F8-01','Plastic Cabinet Leg with 125mm height','LEG-0281','940390',18),
('LEG-0282','Plastic Cabinet Leg 150mm',6,9,'pcs',50.5,68.18,64,19,'G8-02','Plastic Cabinet Leg with 150mm height','LEG-0282','940390',18),
('LEG-0283','Plastic Cabinet Leg 200mm',6,10,'pcs',53.0,73.14,81,20,'H8-03','Plastic Cabinet Leg with 200mm height','LEG-0283','940390',18),
('BRK-0284','L-Bracket 1 inch (Pack of 10)',7,11,'pack',42.5,59.93,98,21,'I8-04','L-Bracket in 1 inch size','BRK-0284','830250',18),
('BRK-0285','L-Bracket 1.5 inch (Pack of 10)',7,12,'pack',45.0,59.4,115,22,'J8-05','L-Bracket in 1.5 inch size','BRK-0285','830250',18),
('BRK-0286','L-Bracket 2 inch (Pack of 10)',7,13,'pack',47.5,64.12,132,23,'K8-06','L-Bracket in 2 inch size','BRK-0286','830250',18),
('BRK-0287','L-Bracket 3 inch (Pack of 10)',7,1,'pack',50.0,69.0,149,24,'A9-07','L-Bracket in 3 inch size','BRK-0287','830250',18),
('BRK-0288','L-Bracket 4 inch (Pack of 10)',7,2,'pack',35.0,49.35,166,25,'B9-08','L-Bracket in 4 inch size','BRK-0288','830250',18),
('BRK-0289','L-Bracket 6 inch (Pack of 10)',7,3,'pack',37.5,49.5,183,8,'C9-09','L-Bracket in 6 inch size','BRK-0289','830250',18),
('BRK-0290','L-Bracket 8 inch (Pack of 10)',7,4,'pack',40.0,54.0,200,9,'D9-10','L-Bracket in 8 inch size','BRK-0290','830250',18),
('BRK-0291','Corner Brace 1 inch (Pack of 10)',7,5,'pack',42.5,58.65,28,10,'E9-11','Corner Brace in 1 inch size','BRK-0291','830250',18),
('BRK-0292','Corner Brace 1.5 inch (Pack of 10)',7,6,'pack',45.0,63.45,45,11,'F9-12','Corner Brace in 1.5 inch size','BRK-0292','830250',18),
('BRK-0293','Corner Brace 2 inch (Pack of 10)',7,7,'pack',47.5,62.7,62,12,'G9-13','Corner Brace in 2 inch size','BRK-0293','830250',18),
('BRK-0294','Corner Brace 3 inch (Pack of 10)',7,8,'pack',50.0,67.5,79,13,'H9-14','Corner Brace in 3 inch size','BRK-0294','830250',18),
('BRK-0295','Corner Brace 4 inch (Pack of 10)',7,9,'pack',35.0,48.3,96,14,'I9-15','Corner Brace in 4 inch size','BRK-0295','830250',18),
('BRK-0296','Corner Brace 6 inch (Pack of 10)',7,10,'pack',37.5,52.88,113,15,'J9-16','Corner Brace in 6 inch size','BRK-0296','830250',18),
('BRK-0297','Corner Brace 8 inch (Pack of 10)',7,11,'pack',40.0,52.8,130,16,'K9-17','Corner Brace in 8 inch size','BRK-0297','830250',18),
('BRK-0298','Shelf Bracket 1 inch (Pack of 10)',7,12,'pack',42.5,57.38,147,17,'A1-18','Shelf Bracket in 1 inch size','BRK-0298','830250',18),
('BRK-0299','Shelf Bracket 1.5 inch (Pack of 10)',7,13,'pack',45.0,62.1,164,18,'B1-19','Shelf Bracket in 1.5 inch size','BRK-0299','830250',18),
('BRK-0300','Shelf Bracket 2 inch (Pack of 10)',7,1,'pack',47.5,66.98,181,19,'C1-20','Shelf Bracket in 2 inch size','BRK-0300','830250',18),
('BRK-0301','Shelf Bracket 3 inch (Pack of 10)',7,2,'pack',50.0,66.0,198,20,'D1-01','Shelf Bracket in 3 inch size','BRK-0301','830250',18),
('BRK-0302','Shelf Bracket 4 inch (Pack of 10)',7,3,'pack',35.0,47.25,26,21,'E1-02','Shelf Bracket in 4 inch size','BRK-0302','830250',18),
('BRK-0303','Shelf Bracket 6 inch (Pack of 10)',7,4,'pack',37.5,51.75,43,22,'F1-03','Shelf Bracket in 6 inch size','BRK-0303','830250',18),
('BRK-0304','Shelf Bracket 8 inch (Pack of 10)',7,5,'pack',40.0,56.4,60,23,'G1-04','Shelf Bracket in 8 inch size','BRK-0304','830250',18),
('BRK-0305','Heavy Duty Angle Bracket 1 inch (Pack of 10)',7,6,'pack',42.5,56.1,77,24,'H1-05','Heavy Duty Angle Bracket in 1 inch size','BRK-0305','830250',18),
('BRK-0306','Heavy Duty Angle Bracket 1.5 inch (Pack of 10)',7,7,'pack',45.0,60.75,94,25,'I1-06','Heavy Duty Angle Bracket in 1.5 inch size','BRK-0306','830250',18),
('BRK-0307','Heavy Duty Angle Bracket 2 inch (Pack of 10)',7,8,'pack',47.5,65.55,111,8,'J1-07','Heavy Duty Angle Bracket in 2 inch size','BRK-0307','830250',18),
('BRK-0308','Heavy Duty Angle Bracket 3 inch (Pack of 10)',7,9,'pack',50.0,70.5,128,9,'K1-08','Heavy Duty Angle Bracket in 3 inch size','BRK-0308','830250',18),
('BRK-0309','Heavy Duty Angle Bracket 4 inch (Pack of 10)',7,10,'pack',35.0,46.2,145,10,'A2-09','Heavy Duty Angle Bracket in 4 inch size','BRK-0309','830250',18),
('BRK-0310','Heavy Duty Angle Bracket 6 inch (Pack of 10)',7,11,'pack',37.5,50.62,162,11,'B2-10','Heavy Duty Angle Bracket in 6 inch size','BRK-0310','830250',18),
('BRK-0311','Heavy Duty Angle Bracket 8 inch (Pack of 10)',7,12,'pack',40.0,55.2,179,12,'C2-11','Heavy Duty Angle Bracket in 8 inch size','BRK-0311','830250',18),
('ADH-0312','Wood Glue 50ml',8,13,'pcs',72.5,102.23,196,13,'D2-12','Wood Glue supplied in 50ml pack','ADH-0312','350691',18),
('ADH-0313','Wood Glue 200ml',8,1,'pcs',75.0,99.0,24,14,'E2-13','Wood Glue supplied in 200ml pack','ADH-0313','350691',18),
('ADH-0314','Wood Glue 500ml',8,2,'pcs',77.5,104.62,41,15,'F2-14','Wood Glue supplied in 500ml pack','ADH-0314','350691',18),
('ADH-0315','Wood Glue 1kg',8,3,'pcs',80.0,110.4,58,16,'G2-15','Wood Glue supplied in 1kg pack','ADH-0315','350691',18),
('ADH-0316','Contact Adhesive 50ml',8,4,'pcs',65.0,91.65,75,17,'H2-16','Contact Adhesive supplied in 50ml pack','ADH-0316','350691',18),
('ADH-0317','Contact Adhesive 200ml',8,5,'pcs',67.5,89.1,92,18,'I2-17','Contact Adhesive supplied in 200ml pack','ADH-0317','350691',18),
('ADH-0318','Contact Adhesive 500ml',8,6,'pcs',70.0,94.5,109,19,'J2-18','Contact Adhesive supplied in 500ml pack','ADH-0318','350691',18),
('ADH-0319','Contact Adhesive 1kg',8,7,'pcs',72.5,100.05,126,20,'K2-19','Contact Adhesive supplied in 1kg pack','ADH-0319','350691',18),
('ADH-0320','Silicone Sealant 50ml',8,8,'pcs',75.0,105.75,143,21,'A3-20','Silicone Sealant supplied in 50ml pack','ADH-0320','350691',18),
('ADH-0321','Silicone Sealant 200ml',8,9,'pcs',77.5,102.3,160,22,'B3-01','Silicone Sealant supplied in 200ml pack','ADH-0321','350691',18),
('ADH-0322','Silicone Sealant 500ml',8,10,'pcs',80.0,108.0,177,23,'C3-02','Silicone Sealant supplied in 500ml pack','ADH-0322','350691',18),
('ADH-0323','Silicone Sealant 1kg',8,11,'pcs',65.0,89.7,194,24,'D3-03','Silicone Sealant supplied in 1kg pack','ADH-0323','350691',18),
('ADH-0324','Acrylic Gap Filler 50ml',8,12,'pcs',67.5,95.18,22,25,'E3-04','Acrylic Gap Filler supplied in 50ml pack','ADH-0324','350691',18),
('ADH-0325','Acrylic Gap Filler 200ml',8,13,'pcs',70.0,92.4,39,8,'F3-05','Acrylic Gap Filler supplied in 200ml pack','ADH-0325','350691',18),
('ADH-0326','Acrylic Gap Filler 500ml',8,1,'pcs',72.5,97.88,56,9,'G3-06','Acrylic Gap Filler supplied in 500ml pack','ADH-0326','350691',18),
('ADH-0327','Acrylic Gap Filler 1kg',8,2,'pcs',75.0,103.5,73,10,'H3-07','Acrylic Gap Filler supplied in 1kg pack','ADH-0327','350691',18),
('ADH-0328','Double-Sided Foam Tape 50ml',8,3,'pcs',77.5,109.28,90,11,'I3-08','Double-Sided Foam Tape supplied in 50ml pack','ADH-0328','350691',18),
('ADH-0329','Double-Sided Foam Tape 200ml',8,4,'pcs',80.0,105.6,107,12,'J3-09','Double-Sided Foam Tape supplied in 200ml pack','ADH-0329','350691',18),
('ADH-0330','Double-Sided Foam Tape 500ml',8,5,'pcs',65.0,87.75,124,13,'K3-10','Double-Sided Foam Tape supplied in 500ml pack','ADH-0330','350691',18),
('ADH-0331','Double-Sided Foam Tape 1kg',8,6,'pcs',67.5,93.15,141,14,'A4-11','Double-Sided Foam Tape supplied in 1kg pack','ADH-0331','350691',18),
('BLT-0332','Hex Bolt with Nut M4 x 20mm (Pack of 25)',9,7,'pack',75.0,105.75,158,15,'B4-12','Hex Bolt with Nut, metric size M4 x 20mm','BLT-0332','731815',18),
('BLT-0333','Hex Bolt with Nut M5 x 30mm (Pack of 25)',9,8,'pack',77.5,102.3,175,16,'C4-13','Hex Bolt with Nut, metric size M5 x 30mm','BLT-0333','731815',18),
('BLT-0334','Hex Bolt with Nut M6 x 40mm (Pack of 25)',9,9,'pack',80.0,108.0,192,17,'D4-14','Hex Bolt with Nut, metric size M6 x 40mm','BLT-0334','731815',18),
('BLT-0335','Hex Bolt with Nut M8 x 50mm (Pack of 25)',9,10,'pack',82.5,113.85,20,18,'E4-15','Hex Bolt with Nut, metric size M8 x 50mm','BLT-0335','731815',18),
('BLT-0336','Hex Bolt with Nut M10 x 75mm (Pack of 25)',9,11,'pack',85.0,119.85,37,19,'F4-16','Hex Bolt with Nut, metric size M10 x 75mm','BLT-0336','731815',18),
('BLT-0337','Hex Bolt with Nut M12 x 100mm (Pack of 25)',9,12,'pack',70.0,92.4,54,20,'G4-17','Hex Bolt with Nut, metric size M12 x 100mm','BLT-0337','731815',18),
('BLT-0338','Carriage Bolt M4 x 20mm (Pack of 25)',9,13,'pack',72.5,97.88,71,21,'H4-18','Carriage Bolt, metric size M4 x 20mm','BLT-0338','731815',18),
('BLT-0339','Carriage Bolt M5 x 30mm (Pack of 25)',9,1,'pack',75.0,103.5,88,22,'I4-19','Carriage Bolt, metric size M5 x 30mm','BLT-0339','731815',18),
('BLT-0340','Carriage Bolt M6 x 40mm (Pack of 25)',9,2,'pack',77.5,109.28,105,23,'J4-20','Carriage Bolt, metric size M6 x 40mm','BLT-0340','731815',18),
('BLT-0341','Carriage Bolt M8 x 50mm (Pack of 25)',9,3,'pack',80.0,105.6,122,24,'K4-01','Carriage Bolt, metric size M8 x 50mm','BLT-0341','731815',18),
('BLT-0342','Carriage Bolt M10 x 75mm (Pack of 25)',9,4,'pack',82.5,111.38,139,25,'A5-02','Carriage Bolt, metric size M10 x 75mm','BLT-0342','731815',18),
('BLT-0343','Carriage Bolt M12 x 100mm (Pack of 25)',9,5,'pack',85.0,117.3,156,8,'B5-03','Carriage Bolt, metric size M12 x 100mm','BLT-0343','731815',18),
('BLT-0344','Allen Bolt M4 x 20mm (Pack of 25)',9,6,'pack',70.0,98.7,173,9,'C5-04','Allen Bolt, metric size M4 x 20mm','BLT-0344','731815',18),
('BLT-0345','Allen Bolt M5 x 30mm (Pack of 25)',9,7,'pack',72.5,95.7,190,10,'D5-05','Allen Bolt, metric size M5 x 30mm','BLT-0345','731815',18),
('BLT-0346','Allen Bolt M6 x 40mm (Pack of 25)',9,8,'pack',75.0,101.25,18,11,'E5-06','Allen Bolt, metric size M6 x 40mm','BLT-0346','731815',18),
('BLT-0347','Allen Bolt M8 x 50mm (Pack of 25)',9,9,'pack',77.5,106.95,35,12,'F5-07','Allen Bolt, metric size M8 x 50mm','BLT-0347','731815',18),
('BLT-0348','Allen Bolt M10 x 75mm (Pack of 25)',9,10,'pack',80.0,112.8,52,13,'G5-08','Allen Bolt, metric size M10 x 75mm','BLT-0348','731815',18),
('BLT-0349','Allen Bolt M12 x 100mm (Pack of 25)',9,11,'pack',82.5,108.9,69,14,'H5-09','Allen Bolt, metric size M12 x 100mm','BLT-0349','731815',18),
('BLT-0350','Threaded Rod M4 x 20mm (Pack of 25)',9,12,'pack',85.0,114.75,86,15,'I5-10','Threaded Rod, metric size M4 x 20mm','BLT-0350','731815',18),
('BLT-0351','Threaded Rod M5 x 30mm (Pack of 25)',9,13,'pack',70.0,96.6,103,16,'J5-11','Threaded Rod, metric size M5 x 30mm','BLT-0351','731815',18),
('BLT-0352','Threaded Rod M6 x 40mm (Pack of 25)',9,1,'pack',72.5,102.23,120,17,'K5-12','Threaded Rod, metric size M6 x 40mm','BLT-0352','731815',18),
('BLT-0353','Threaded Rod M8 x 50mm (Pack of 25)',9,2,'pack',75.0,99.0,137,18,'A6-13','Threaded Rod, metric size M8 x 50mm','BLT-0353','731815',18),
('BLT-0354','Threaded Rod M10 x 75mm (Pack of 25)',9,3,'pack',77.5,104.62,154,19,'B6-14','Threaded Rod, metric size M10 x 75mm','BLT-0354','731815',18),
('BLT-0355','Threaded Rod M12 x 100mm (Pack of 25)',9,4,'pack',80.0,110.4,171,20,'C6-15','Threaded Rod, metric size M12 x 100mm','BLT-0355','731815',18),
('BLT-0356','Flat Washer M4 x 20mm (Pack of 25)',9,5,'pack',82.5,116.33,188,21,'D6-16','Flat Washer, metric size M4 x 20mm','BLT-0356','731815',18),
('BLT-0357','Flat Washer M5 x 30mm (Pack of 25)',9,6,'pack',85.0,112.2,16,22,'E6-17','Flat Washer, metric size M5 x 30mm','BLT-0357','731815',18),
('BLT-0358','Flat Washer M6 x 40mm (Pack of 25)',9,7,'pack',70.0,94.5,33,23,'F6-18','Flat Washer, metric size M6 x 40mm','BLT-0358','731815',18),
('BLT-0359','Flat Washer M8 x 50mm (Pack of 25)',9,8,'pack',72.5,100.05,50,24,'G6-19','Flat Washer, metric size M8 x 50mm','BLT-0359','731815',18),
('BLT-0360','Flat Washer M10 x 75mm (Pack of 25)',9,9,'pack',75.0,105.75,67,25,'H6-20','Flat Washer, metric size M10 x 75mm','BLT-0360','731815',18),
('BLT-0361','Flat Washer M12 x 100mm (Pack of 25)',9,10,'pack',77.5,102.3,84,8,'I6-01','Flat Washer, metric size M12 x 100mm','BLT-0361','731815',18),
('NAL-0362','Wire Nail 1 inch (500g box)',10,11,'box',65.0,87.75,101,9,'J6-02','Wire Nail in 1 inch length','NAL-0362','731700',18),
('NAL-0363','Wire Nail 1.5 inch (500g box)',10,12,'box',67.5,93.15,118,10,'K6-03','Wire Nail in 1.5 inch length','NAL-0363','731700',18),
('NAL-0364','Wire Nail 2 inch (500g box)',10,13,'box',70.0,98.7,135,11,'A7-04','Wire Nail in 2 inch length','NAL-0364','731700',18),
('NAL-0365','Wire Nail 2.5 inch (500g box)',10,1,'box',55.0,72.6,152,12,'B7-05','Wire Nail in 2.5 inch length','NAL-0365','731700',18),
('NAL-0366','Wire Nail 3 inch (500g box)',10,2,'box',57.5,77.62,169,13,'C7-06','Wire Nail in 3 inch length','NAL-0366','731700',18),
('NAL-0367','Panel Pin 1 inch (500g box)',10,3,'box',60.0,82.8,186,14,'D7-07','Panel Pin in 1 inch length','NAL-0367','731700',18),
('NAL-0368','Panel Pin 1.5 inch (500g box)',10,4,'box',62.5,88.13,14,15,'E7-08','Panel Pin in 1.5 inch length','NAL-0368','731700',18),
('NAL-0369','Panel Pin 2 inch (500g box)',10,5,'box',65.0,85.8,31,16,'F7-09','Panel Pin in 2 inch length','NAL-0369','731700',18),
('NAL-0370','Panel Pin 2.5 inch (500g box)',10,6,'box',67.5,91.12,48,17,'G7-10','Panel Pin in 2.5 inch length','NAL-0370','731700',18),
('NAL-0371','Panel Pin 3 inch (500g box)',10,7,'box',70.0,96.6,65,18,'H7-11','Panel Pin in 3 inch length','NAL-0371','731700',18),
('NAL-0372','Concrete Nail 1 inch (500g box)',10,8,'box',55.0,77.55,82,19,'I7-12','Concrete Nail in 1 inch length','NAL-0372','731700',18),
('NAL-0373','Concrete Nail 1.5 inch (500g box)',10,9,'box',57.5,75.9,99,20,'J7-13','Concrete Nail in 1.5 inch length','NAL-0373','731700',18),
('NAL-0374','Concrete Nail 2 inch (500g box)',10,10,'box',60.0,81.0,116,21,'K7-14','Concrete Nail in 2 inch length','NAL-0374','731700',18),
('NAL-0375','Concrete Nail 2.5 inch (500g box)',10,11,'box',62.5,86.25,133,22,'A8-15','Concrete Nail in 2.5 inch length','NAL-0375','731700',18),
('NAL-0376','Concrete Nail 3 inch (500g box)',10,12,'box',65.0,91.65,150,23,'B8-16','Concrete Nail in 3 inch length','NAL-0376','731700',18),
('NAL-0377','Upholstery Tack 1 inch (500g box)',10,13,'box',67.5,89.1,167,24,'C8-17','Upholstery Tack in 1 inch length','NAL-0377','731700',18),
('NAL-0378','Upholstery Tack 1.5 inch (500g box)',10,1,'box',70.0,94.5,184,25,'D8-18','Upholstery Tack in 1.5 inch length','NAL-0378','731700',18),
('NAL-0379','Upholstery Tack 2 inch (500g box)',10,2,'box',55.0,75.9,12,8,'E8-19','Upholstery Tack in 2 inch length','NAL-0379','731700',18),
('NAL-0380','Upholstery Tack 2.5 inch (500g box)',10,3,'box',57.5,81.08,29,9,'F8-20','Upholstery Tack in 2.5 inch length','NAL-0380','731700',18),
('NAL-0381','Upholstery Tack 3 inch (500g box)',10,4,'box',60.0,79.2,46,10,'G8-01','Upholstery Tack in 3 inch length','NAL-0381','731700',18),
('TOL-0382','Phillips Driver Bit PH1',11,5,'pcs',67.5,91.12,63,11,'H8-02','Phillips Driver Bit PH1 for hardware fitting and installation','TOL-0382','820790',18),
('TOL-0383','Phillips Driver Bit PH2',11,6,'pcs',70.0,96.6,80,12,'I8-03','Phillips Driver Bit PH2 for hardware fitting and installation','TOL-0383','820790',18),
('TOL-0384','Phillips Driver Bit PH3',11,7,'pcs',72.5,102.23,97,13,'J8-04','Phillips Driver Bit PH3 for hardware fitting and installation','TOL-0384','820790',18),
('TOL-0385','Pozi Driver Bit PZ1',11,8,'pcs',75.0,99.0,114,14,'K8-05','Pozi Driver Bit PZ1 for hardware fitting and installation','TOL-0385','820790',18),
('TOL-0386','Pozi Driver Bit PZ2',11,9,'pcs',60.0,81.0,131,15,'A9-06','Pozi Driver Bit PZ2 for hardware fitting and installation','TOL-0386','820790',18),
('TOL-0387','Slotted Driver Bit 4mm',11,10,'pcs',62.5,86.25,148,16,'B9-07','Slotted Driver Bit 4mm for hardware fitting and installation','TOL-0387','820790',18),
('TOL-0388','Slotted Driver Bit 6mm',11,11,'pcs',65.0,91.65,165,17,'C9-08','Slotted Driver Bit 6mm for hardware fitting and installation','TOL-0388','820790',18),
('TOL-0389','Masonry Drill Bit 5mm',11,12,'pcs',67.5,89.1,182,18,'D9-09','Masonry Drill Bit 5mm for hardware fitting and installation','TOL-0389','820790',18),
('TOL-0390','Masonry Drill Bit 6mm',11,13,'pcs',70.0,94.5,199,19,'E9-10','Masonry Drill Bit 6mm for hardware fitting and installation','TOL-0390','820790',18),
('TOL-0391','Masonry Drill Bit 8mm',11,1,'pcs',72.5,100.05,27,20,'F9-11','Masonry Drill Bit 8mm for hardware fitting and installation','TOL-0391','820790',18),
('TOL-0392','HSS Drill Bit 3mm',11,2,'pcs',75.0,105.75,44,21,'G9-12','HSS Drill Bit 3mm for hardware fitting and installation','TOL-0392','820790',18),
('TOL-0393','HSS Drill Bit 4mm',11,3,'pcs',60.0,79.2,61,22,'H9-13','HSS Drill Bit 4mm for hardware fitting and installation','TOL-0393','820790',18),
('TOL-0394','HSS Drill Bit 5mm',11,4,'pcs',62.5,84.38,78,23,'I9-14','HSS Drill Bit 5mm for hardware fitting and installation','TOL-0394','820790',18),
('TOL-0395','Wood Drill Bit 6mm',11,5,'pcs',65.0,89.7,95,24,'J9-15','Wood Drill Bit 6mm for hardware fitting and installation','TOL-0395','820790',18),
('TOL-0396','Wood Drill Bit 8mm',11,6,'pcs',67.5,95.18,112,25,'K9-16','Wood Drill Bit 8mm for hardware fitting and installation','TOL-0396','820790',18),
('TOL-0397','Countersink Bit 12mm',11,7,'pcs',70.0,92.4,129,8,'A1-17','Countersink Bit 12mm for hardware fitting and installation','TOL-0397','820790',18),
('TOL-0398','Magnetic Bit Holder 60mm',11,8,'pcs',72.5,97.88,146,9,'B1-18','Magnetic Bit Holder 60mm for hardware fitting and installation','TOL-0398','820790',18),
('TOL-0399','Measuring Tape 3m',11,9,'pcs',75.0,103.5,163,10,'C1-19','Measuring Tape 3m for hardware fitting and installation','TOL-0399','820790',18),
('TOL-0400','Measuring Tape 5m',11,10,'pcs',60.0,84.6,180,11,'D1-20','Measuring Tape 5m for hardware fitting and installation','TOL-0400','820790',18);
