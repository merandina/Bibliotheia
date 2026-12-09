/*
 Bibliotheia database schema
 Based on Bibliotheia_Database_Design.xlsx (14 original tables), extended with InventoryMovements for physical stock auditing.
 Run in SQL Server Management Studio against a new database named Bibliotheia.
*/
IF DB_ID(N'Bibliotheia') IS NULL CREATE DATABASE Bibliotheia;
GO
USE Bibliotheia;
GO

CREATE TABLE dbo.Users (
 id INT IDENTITY(1,1) PRIMARY KEY,
 name NVARCHAR(100) NOT NULL,
 email NVARCHAR(255) NOT NULL UNIQUE,
 password_hash NVARCHAR(255) NOT NULL,
 role NVARCHAR(10) NOT NULL CHECK (role IN ('READER','AUTHOR','ADMIN')),
 royalty_balance DECIMAL(10,2) NOT NULL CONSTRAINT DF_Users_Royalty DEFAULT 0,
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Users_Created DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.Categories (
 id INT IDENTITY(1,1) PRIMARY KEY,
 name NVARCHAR(100) NOT NULL UNIQUE
);
CREATE TABLE dbo.Products (
 id INT IDENTITY(1,1) PRIMARY KEY,
 title NVARCHAR(200) NOT NULL,
 description NVARCHAR(MAX) NULL,
 price DECIMAL(10,2) NOT NULL CHECK (price >= 0),
 type NVARCHAR(10) NOT NULL CHECK (type IN ('EBOOK','PRINT','MERCH')),
 status NVARCHAR(10) NOT NULL CHECK (status IN ('PENDING','PUBLISHED','REJECTED')),
 author_id INT NULL REFERENCES dbo.Users(id),
 category_id INT NOT NULL REFERENCES dbo.Categories(id),
 image_url NVARCHAR(1000) NULL,
 stock_quantity INT NULL CONSTRAINT CK_Products_StockQuantity_NonNegative CHECK (stock_quantity IS NULL OR stock_quantity >= 0),
 low_stock_threshold INT NOT NULL CONSTRAINT DF_Products_LowStockThreshold DEFAULT 5 CONSTRAINT CK_Products_LowStockThreshold_NonNegative CHECK (low_stock_threshold >= 0),
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Products_Created DEFAULT SYSUTCDATETIME(),
 is_active BIT NOT NULL CONSTRAINT DF_Products_Active DEFAULT 1
);
CREATE TABLE dbo.EbookDetails (
 product_id INT PRIMARY KEY REFERENCES dbo.Products(id),
 pdf_file NVARCHAR(500) NOT NULL
);
CREATE TABLE dbo.PrintBookDetails (
 product_id INT PRIMARY KEY REFERENCES dbo.Products(id),
 page_count INT NOT NULL CHECK (page_count > 0),
 print_cost DECIMAL(10,2) NOT NULL CHECK (print_cost >= 0)
);
CREATE TABLE dbo.MerchDetails (
 product_id INT PRIMARY KEY REFERENCES dbo.Products(id),
 size NVARCHAR(20) NULL,
 color NVARCHAR(30) NULL,
 print_cost DECIMAL(10,2) NOT NULL CHECK (print_cost >= 0)
);
CREATE TABLE dbo.Reviews (
 id INT IDENTITY(1,1) PRIMARY KEY,
 product_id INT NOT NULL REFERENCES dbo.Products(id),
 user_id INT NOT NULL REFERENCES dbo.Users(id),
 rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
 comment NVARCHAR(1000) NULL,
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Reviews_Created DEFAULT SYSUTCDATETIME(),
 CONSTRAINT UQ_Reviews_User_Product UNIQUE(user_id,product_id)
);
CREATE TABLE dbo.Carts (
 id INT IDENTITY(1,1) PRIMARY KEY,
 user_id INT NOT NULL UNIQUE REFERENCES dbo.Users(id),
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Carts_Created DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.CartItems (
 id INT IDENTITY(1,1) PRIMARY KEY,
 cart_id INT NOT NULL REFERENCES dbo.Carts(id),
 product_id INT NOT NULL REFERENCES dbo.Products(id),
 quantity INT NOT NULL CHECK (quantity > 0),
 CONSTRAINT UQ_CartItems_Cart_Product UNIQUE(cart_id,product_id)
);
CREATE TABLE dbo.Orders (
 id INT IDENTITY(1,1) PRIMARY KEY,
 user_id INT NOT NULL REFERENCES dbo.Users(id),
 total_amount DECIMAL(10,2) NOT NULL,
 status NVARCHAR(15) NOT NULL CONSTRAINT DF_Orders_Status DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED','CANCELLED')),
 shipping_address NVARCHAR(500) NULL,
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Orders_Created DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.InventoryMovements (
 id INT IDENTITY(1,1) PRIMARY KEY,
 product_id INT NOT NULL REFERENCES dbo.Products(id),
 quantity_change INT NOT NULL CHECK(quantity_change<>0),
 movement_type NVARCHAR(20) NOT NULL CHECK(movement_type IN ('INITIAL_STOCK','RESTOCK','ADJUSTMENT','SALE','CANCELLATION')),
 reference_order_id INT NULL REFERENCES dbo.Orders(id),
 note NVARCHAR(250) NULL,
 created_by INT NULL REFERENCES dbo.Users(id),
 created_at DATETIME2 NOT NULL CONSTRAINT DF_InventoryMovements_Created DEFAULT SYSUTCDATETIME()
);
CREATE TABLE dbo.OrderItems (
 id INT IDENTITY(1,1) PRIMARY KEY,
 order_id INT NOT NULL REFERENCES dbo.Orders(id),
 product_id INT NOT NULL REFERENCES dbo.Products(id),
 quantity INT NOT NULL CHECK (quantity > 0),
 unit_price DECIMAL(10,2) NOT NULL,
 unit_cost DECIMAL(10,2) NOT NULL
);
CREATE TABLE dbo.PrintOrders (
 id INT IDENTITY(1,1) PRIMARY KEY,
 order_item_id INT NOT NULL UNIQUE REFERENCES dbo.OrderItems(id),
 status NVARCHAR(20) NOT NULL CHECK (status IN ('QUEUED_FOR_PRINT','PRINTING','SHIPPED','DELIVERED','CANCELLED')),
 queued_at DATETIME2 NOT NULL CONSTRAINT DF_PrintOrders_Queued DEFAULT SYSUTCDATETIME(),
 shipped_at DATETIME2 NULL,
 delivered_at DATETIME2 NULL,
 carrier NVARCHAR(80) NULL,
 tracking_number NVARCHAR(120) NULL
);
CREATE TABLE dbo.Submissions (
 id INT IDENTITY(1,1) PRIMARY KEY,
 product_id INT NOT NULL UNIQUE REFERENCES dbo.Products(id),
 submitted_at DATETIME2 NOT NULL CONSTRAINT DF_Submissions_Submitted DEFAULT SYSUTCDATETIME(),
 reviewed_by INT NULL REFERENCES dbo.Users(id),
 reviewed_at DATETIME2 NULL,
 rejection_reason NVARCHAR(500) NULL,
 manuscript_file NVARCHAR(500) NOT NULL
);
CREATE TABLE dbo.Royalties (
 id INT IDENTITY(1,1) PRIMARY KEY,
 author_id INT NOT NULL REFERENCES dbo.Users(id),
 order_item_id INT NOT NULL UNIQUE REFERENCES dbo.OrderItems(id),
 amount DECIMAL(10,2) NOT NULL,
 created_at DATETIME2 NOT NULL CONSTRAINT DF_Royalties_Created DEFAULT SYSUTCDATETIME()
);
GO

CREATE INDEX IX_Products_Status_Active ON dbo.Products(status,is_active,type);
CREATE INDEX IX_Products_Category ON dbo.Products(category_id);
CREATE INDEX IX_Orders_User_Created ON dbo.Orders(user_id,created_at DESC);
CREATE INDEX IX_Products_Stock ON dbo.Products(type,stock_quantity,low_stock_threshold);
CREATE INDEX IX_InventoryMovements_Product_Created ON dbo.InventoryMovements(product_id,created_at DESC);
CREATE INDEX IX_Submissions_Product ON dbo.Submissions(product_id);
GO
