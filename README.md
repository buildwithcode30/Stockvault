# 📦 StockVault

### Furniture Hardware Warehouse & Inventory Management System

**StockVault** is a digital warehouse and inventory management system designed to simplify the management of products, stock, suppliers, customers, purchases, sales, billing, and payments.

The platform provides a centralized dashboard where warehouse operations can be managed efficiently instead of relying on manual registers, spreadsheets, and separate billing records.

StockVault is particularly designed for a **furniture hardware warehouse**, where hundreds of products such as screws, handles, hinges, channels, locks, fittings, and accessories need to be tracked accurately.

---

# 🎯 Project Objectives

The main objectives of StockVault are:

- Digitize warehouse inventory management.
- Maintain accurate product stock.
- Automatically update stock after sales.
- Record incoming stock and purchases.
- Manage suppliers from one platform.
- Maintain customer information.
- Generate and maintain customer bills.
- Track paid and pending payments.
- Identify low-stock products.
- Maintain product SKU and barcode information.
- Track warehouse rack locations.
- Generate useful inventory and sales reports.
- Reduce manual inventory calculation errors.
- Provide a centralized system for warehouse operations.

---

# 🏠 Dashboard

The StockVault dashboard provides an overview of important warehouse information.

The dashboard can display:

- Total Products
- Total Stock
- Low Stock Products
- Out-of-Stock Products
- Total Customers
- Total Suppliers
- Recent Sales
- Recent Purchases
- Pending Payments
- Sales Summary
- Inventory Status
- Recent Transactions

This allows the warehouse manager to quickly understand the current condition of the business.

---

# 📦 Inventory Management

Inventory Management is one of the main modules of StockVault.

Every product can contain information such as:

- Product Name
- Product ID
- Category
- SKU
- Barcode
- Quantity
- Purchase Price
- Selling Price
- Supplier
- Rack Location
- Reorder Level
- Product Description

Users can:

- Add products
- Edit products
- Delete products
- Search products
- Filter products
- Check available quantity
- Monitor low stock
- Check product location

---

# 🔄 Automatic Stock Management

StockVault automatically manages product quantities when purchases and sales are recorded.

### Stock-In

When new stock arrives:

```text
Supplier
   ↓
Purchase Entry
   ↓
Products Received
   ↓
Stock Quantity Increased
   ↓
Database Updated
```

For example:

```text
Current Stock = 100

New Purchase = 50

Updated Stock = 150
```

### Stock-Out

When a product is sold:

```text
Customer
   ↓
Bill Created
   ↓
Products Sold
   ↓
Stock Quantity Reduced
   ↓
Database Updated
```

Example:

```text
Current Stock = 150

Quantity Sold = 20

Updated Stock = 130
```

This helps prevent manual stock calculation errors.

---

# ⚠️ Low Stock Alerts

StockVault monitors the available quantity of products.

Each product can have a **Reorder Level**.

For example:

```text
Product: Soft Close Hinge

Current Quantity: 8
Reorder Level: 10

Status: LOW STOCK
```

Products below the required stock level can be highlighted on the dashboard.

This helps warehouse managers reorder products before they become unavailable.

---

# 🚫 Out-of-Stock Detection

When the quantity of a product reaches:

```text
Quantity = 0
```

StockVault can automatically classify the product as:

```text
OUT OF STOCK
```

This prevents unavailable products from being accidentally treated as available inventory.

---

# 🚚 Supplier Management

StockVault maintains information about warehouse suppliers.

Supplier information can include:

- Supplier Name
- Supplier ID
- Company Name
- Phone Number
- Email
- Address
- Products Supplied
- Purchase History
- Pending Payments

The supplier module helps organize purchase operations and makes it easier to identify where particular products are sourced.

---

# 🛒 Purchase Management

The Purchase module records products entering the warehouse.

A purchase can contain:

- Purchase Number
- Supplier
- Date
- Products
- Quantity
- Purchase Price
- Total Amount
- Payment Status

When a purchase is completed:

```text
Purchase Created
       ↓
Purchase Items Stored
       ↓
Product Quantity Increased
       ↓
Database Updated
```

This creates a proper record of stock entering the warehouse.

---

# 👥 Customer Management

StockVault maintains customer information for sales and billing.

Customer information can include:

- Customer Name
- Customer ID
- Phone Number
- Address
- Purchase History
- Total Purchases
- Paid Amount
- Pending Amount

Each customer can have multiple bills stored against their account.

---

# 🧾 Billing System

StockVault includes a customer billing system.

A bill can contain:

- Bill Number
- Customer Name
- Date
- Products
- Product Quantity
- Product Price
- Subtotal
- Total Amount
- Amount Paid
- Remaining Amount
- Payment Status

The basic billing workflow is:

```text
Select Customer
       ↓
Select Products
       ↓
Enter Quantity
       ↓
Calculate Price
       ↓
Generate Bill
       ↓
Save Sale
       ↓
Reduce Inventory
       ↓
Update Database
```

This connects the billing system directly with inventory.

---

# 💰 Payment Tracking

StockVault keeps track of customer payments.

For every bill, the system can maintain:

```text
Total Amount
Paid Amount
Remaining Amount
Payment Status
```

Example:

```text
Bill Total: ₹25,000

Paid: ₹18,000

Remaining: ₹7,000

Status: PARTIALLY PAID
```

Possible payment statuses include:

- Paid
- Partially Paid
- Pending

This makes it easier to track outstanding customer payments.

---

# 🔍 Customer Bill History

Every bill can remain connected to the customer who made the purchase.

Example:

```text
Customer
   │
   ├── Bill #101
   │
   ├── Bill #115
   │
   ├── Bill #138
   │
   └── Bill #156
```

This allows previous transactions to be checked whenever required.

---

# 💵 Amount-Based Filtering

Bills and customer transactions can be filtered according to amount.

For example:

```text
Show bills above ₹10,000
```

This can help identify:

- Large transactions
- High-value customers
- Major pending payments

---

# 🏷️ Barcode & SKU Management

Products can have a unique:

- SKU
- Barcode

Example:

```text
Product:
Soft Close Hinge

SKU:
SCH-001

Barcode:
8901234567890
```

The SKU or barcode can be used to quickly identify products inside the inventory.

A future version can integrate physical barcode scanners or mobile-camera barcode scanning.

---

# 🗄️ Rack Location Management

StockVault can maintain the physical warehouse location of each product.

For example:

```text
Product:
Stainless Steel Handle

Warehouse Location:
Rack B-12
```

This makes physical product retrieval easier in large warehouses.

---

# 📊 Reports

StockVault can generate useful business and warehouse reports.

Reports can include:

### Sales Reports

- Daily Sales
- Weekly Sales
- Monthly Sales
- Date-wise Sales
- Customer-wise Sales

### Inventory Reports

- Current Stock
- Low Stock
- Out-of-Stock
- Product-wise Stock

### Purchase Reports

- Supplier-wise Purchases
- Date-wise Purchases
- Product Purchase History

### Payment Reports

- Paid Bills
- Pending Payments
- Partially Paid Bills

These reports help warehouse managers understand business performance.

---

# 📜 Transaction History

StockVault can maintain a history of stock movements.

A transaction record can contain:

```text
Product
Transaction Type
Quantity
Date
Reference
```

For example:

```text
Soft Close Hinge
STOCK IN
+100
Purchase #P102
```

or:

```text
Soft Close Hinge
STOCK OUT
-15
Bill #B245
```

This makes it easier to understand why a product's quantity changed.

---

# 🤖 AI Assistant

StockVault can be extended with an AI-powered warehouse assistant.

The assistant can help answer questions such as:

```text
Which products are low in stock?
```

```text
Show products that need to be reordered.
```

```text
Which customer has the highest pending payment?
```

```text
What were today's sales?
```

```text
Which products are selling the fastest?
```

A production version can connect the assistant with an AI API and safely provide relevant warehouse data as context.

---

# 🗃️ Database

StockVault uses **MySQL** as its relational database.

The database is responsible for permanently storing and managing information such as:

- Products
- Suppliers
- Customers
- Purchases
- Sales
- Bills
- Payments
- Stock Transactions
- User Accounts

Using a relational database allows different parts of the system to remain connected.

---

# 🗂️ Database Structure

The main database tables can include:

## Products

```text
products

product_id
name
category
sku
barcode
quantity
purchase_price
selling_price
rack_location
reorder_level
```

---

## Suppliers

```text
suppliers

supplier_id
supplier_name
company_name
phone
email
address
```

---

## Customers

```text
customers

customer_id
customer_name
phone
email
address
```

---

## Purchases

```text
purchases

purchase_id
supplier_id
purchase_date
total_amount
payment_status
```

---

## Purchase Items

```text
purchase_items

purchase_item_id
purchase_id
product_id
quantity
purchase_price
```

---

## Sales / Bills

```text
sales

sale_id
customer_id
sale_date
total_amount
paid_amount
remaining_amount
payment_status
```

---

## Sale Items

```text
sale_items

sale_item_id
sale_id
product_id
quantity
selling_price
```

---

## Payments

```text
payments

payment_id
sale_id
customer_id
amount
payment_date
payment_mode
```

---

## Stock Transactions

```text
stock_transactions

transaction_id
product_id
transaction_type
quantity
reference
transaction_date
```

---

# 🔗 Database Relationships

StockVault uses relationships between tables to avoid unnecessary duplication.

A simplified database relationship is:

```text
SUPPLIER
   │
   │
   ▼
PURCHASE
   │
   ▼
PURCHASE ITEMS
   │
   ▼
PRODUCT
   ▲
   │
SALE ITEMS
   ▲
   │
SALE / BILL
   ▲
   │
CUSTOMER
```

Payments are connected with the relevant customer or bill.

This allows StockVault to determine:

- Which supplier provided a product
- Which products were included in a purchase
- Which products were sold
- Which customer purchased them
- Which bills have pending payments

---

# 🔄 Database Transaction Flow

A reliable billing operation should perform related database operations together.

For example:

```text
Customer Bill
      ↓
Create Sale Record
      ↓
Create Sale Items
      ↓
Reduce Product Stock
      ↓
Record Payment
      ↓
Commit Transaction
```

If an important step fails, the database transaction can be rolled back.

This prevents situations where a bill is created but inventory is not updated correctly.

---

# 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| HTML5 | Web interface structure |
| CSS3 | UI design and responsive layout |
| JavaScript | Frontend logic and interaction |
| PHP | Server-side application logic |
| MySQL | Main relational database |
| SQL | Database queries and reporting |
| Apache | Local web server |
| XAMPP | Local PHP/MySQL development environment |
| phpMyAdmin | Database management during development |
| AI API | Optional intelligent warehouse assistant |

---

# 🏗️ System Architecture

StockVault follows a basic web application architecture:

```text
                    USER
                      │
                      ▼
           ┌─────────────────────┐
           │    Web Interface    │
           │                     │
           │ HTML + CSS + JS     │
           └──────────┬──────────┘
                      │
                      ▼
           ┌─────────────────────┐
           │     PHP Backend     │
           │                     │
           │ Inventory Logic     │
           │ Billing Logic       │
           │ Payment Logic       │
           │ Reports             │
           └──────────┬──────────┘
                      │
                      ▼
           ┌─────────────────────┐
           │   MySQL Database    │
           │                     │
           │ Products            │
           │ Suppliers           │
           │ Customers           │
           │ Purchases           │
           │ Sales               │
           │ Payments            │
           └─────────────────────┘
```

---

# ⚙️ How StockVault Works

## Adding Inventory

```text
User
  ↓
Add Product Form
  ↓
Frontend Validation
  ↓
PHP Backend
  ↓
INSERT Query
  ↓
MySQL Database
  ↓
Product Added
```

---

## Purchase Workflow

```text
Supplier
    ↓
Create Purchase
    ↓
Add Purchase Items
    ↓
Store Purchase
    ↓
Increase Product Quantity
    ↓
Update MySQL
```

---

## Sales Workflow

```text
Customer
    ↓
Create Bill
    ↓
Add Products
    ↓
Calculate Total
    ↓
Store Sale
    ↓
Reduce Product Quantity
    ↓
Record Payment
    ↓
Update MySQL
```

---

# 🔐 Security

A production version of StockVault should implement:

- Secure user authentication
- Password hashing
- Prepared SQL statements
- SQL injection protection
- Input validation
- Role-based access
- HTTPS
- Secure sessions
- Database backups
- Audit logs
- CSRF protection
- Rate limiting

The database should never be exposed directly to the public internet.

---

# 💾 Database Backup

Regular MySQL backups are important because the database contains critical business information.

Backups should include:

- Inventory
- Suppliers
- Customers
- Purchases
- Sales
- Bills
- Payments
- Transaction History

A production system can automate daily or weekly database backups.

---

# ▶️ Running StockVault

## Requirements

Install:

- XAMPP
- MySQL
- PHP
- Modern Web Browser

---

## Step 1 – Start XAMPP

Open the **XAMPP Control Panel**.

Start:

```text
Apache
MySQL
```

---

## Step 2 – Add Project

Place the StockVault project folder inside:

```text
C:\xampp\htdocs\
```

Example:

```text
C:\xampp\htdocs\StockVault
```

---

## Step 3 – Create Database

Open:

```text
http://localhost/phpmyadmin
```

Create the StockVault database.

Import the provided:

```text
database.sql
```

file if included with the project.

---

## Step 4 – Database Connection

Configure the PHP database connection.

Typical local configuration:

```text
Host: localhost
Username: root
Password:
Database: stockvault
```

---

## Step 5 – Open StockVault

Open:

```text
http://localhost/StockVault
```

StockVault should now load in the browser.

---

# 📂 Suggested Project Structure

```text
StockVault/
│
├── assets/
│   ├── css/
│   ├── js/
│   └── images/
│
├── config/
│   └── database.php
│
├── database/
│   └── database.sql
│
├── includes/
│
├── inventory/
│
├── suppliers/
│
├── customers/
│
├── purchases/
│
├── billing/
│
├── payments/
│
├── reports/
│
├── barcode/
│
├── index.php
│
├── .gitignore
│
└── README.md
```

> The exact folder structure may differ depending on the current version of StockVault.

---

# 🚀 Future Improvements

StockVault can be expanded with several advanced features.

### 📱 Mobile Barcode Scanner

Allow warehouse staff to scan products using a smartphone camera.

### 📦 Automatic Reorder Suggestions

Recommend products that should be reordered based on:

- Current quantity
- Reorder level
- Previous sales
- Product demand

### 📊 Advanced Analytics

Add charts for:

- Monthly Sales
- Revenue
- Profit
- Product Performance
- Customer Purchases
- Supplier Performance

### 🤖 AI Inventory Assistant

Allow natural-language questions about warehouse data.

### ☁️ Cloud Deployment

Deploy StockVault online so authorized employees can access it from multiple devices.

### 🏢 Multi-Warehouse Support

Manage stock across multiple warehouse locations.

Example:

```text
StockVault

├── Pune Warehouse
├── Nashik Warehouse
└── Mumbai Warehouse
```

### 🔔 Automatic Notifications

Send notifications for:

- Low Stock
- Pending Payments
- New Purchases
- Large Sales
- Overdue Customer Payments

### 📲 WhatsApp Integration

Send:

- Bills
- Payment Reminders
- Order Information

to customers through approved WhatsApp Business integration.

### 📧 Email Invoices

Automatically email invoices to customers.

### 👥 Role-Based Accounts

Create separate roles such as:

- Admin
- Warehouse Manager
- Billing Staff
- Accountant
- Inventory Staff

### 🧾 GST Billing

Add:

- GST calculations
- HSN codes
- Tax invoices
- CGST
- SGST
- IGST

for a production-oriented Indian billing workflow.

### 📈 Demand Forecasting

Use historical sales data to estimate future inventory requirements.

---

# ⚠️ Current Project Status

StockVault is currently designed as a functional inventory and warehouse management project.

The system focuses on:

- Inventory Management
- Supplier Management
- Customer Management
- Purchase Management
- Sales
- Billing
- Payment Tracking
- Automatic Stock Updates
- Low Stock Monitoring
- Reports
- Barcode/SKU Management
- Rack Locations
- MySQL Database Integration

Additional production-level security, accounting, taxation, deployment, and automation features can be added as the project evolves.

---

# 👨‍💻 Created By

## Mehul Jain

**StockVault – Furniture Hardware Warehouse & Inventory Management System**

---

# ⭐ Support

If you find StockVault useful or interesting, consider giving the repository a **star ⭐**.

Suggestions, improvements, and contributions are welcome.