USE Bibliotheia;
GO

/* =====================================================
   1. CLEAN START (safe to run again and again)
   ===================================================== */
DROP PROCEDURE IF EXISTS usp_Checkout;
DROP PROCEDURE IF EXISTS usp_CalculateRoyalties;
DROP PROCEDURE IF EXISTS usp_UpdatePrintOrderStatus;

DROP TABLE IF EXISTS Royalties;
DROP TABLE IF EXISTS Submissions;
DROP TABLE IF EXISTS PrintOrders;
DROP TABLE IF EXISTS OrderItems;
DROP TABLE IF EXISTS Orders;
DROP TABLE IF EXISTS Reviews;
DROP TABLE IF EXISTS CartItems;
DROP TABLE IF EXISTS Carts;
DROP TABLE IF EXISTS MerchDetails;
DROP TABLE IF EXISTS PrintBookDetails;
DROP TABLE IF EXISTS EbookDetails;
DROP TABLE IF EXISTS Products;
DROP TABLE IF EXISTS Users;
DROP TABLE IF EXISTS Categories;
GO

/* =====================================================
   2. TABLES
   ===================================================== */
CREATE TABLE Categories (
    id    INT IDENTITY(1,1) PRIMARY KEY,
    name  NVARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE Users (
    id              INT IDENTITY(1,1) PRIMARY KEY,
    name            NVARCHAR(100)  NOT NULL,
    email           NVARCHAR(255)  NOT NULL UNIQUE,
    password_hash   NVARCHAR(255)  NOT NULL,
    role            NVARCHAR(10)   NOT NULL
                    CHECK (role IN ('READER', 'AUTHOR', 'ADMIN')),
    royalty_balance DECIMAL(10,2)  NOT NULL DEFAULT 0,
    created_at      DATETIME2      NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE Products (
    id           INT IDENTITY(1,1) PRIMARY KEY,
    title        NVARCHAR(200)  NOT NULL,
    description  NVARCHAR(MAX)  NULL,
    price        DECIMAL(10,2)  NOT NULL CHECK (price >= 0),
    type         NVARCHAR(10)   NOT NULL
                 CHECK (type IN ('EBOOK', 'PRINT', 'MERCH')),
    status       NVARCHAR(10)   NOT NULL
                 CHECK (status IN ('PENDING', 'PUBLISHED', 'REJECTED')),
    author_id    INT            NULL FOREIGN KEY REFERENCES Users(id),
    category_id  INT            NOT NULL FOREIGN KEY REFERENCES Categories(id),
    created_at   DATETIME2      NOT NULL DEFAULT SYSDATETIME(),
    is_active    BIT            NOT NULL DEFAULT 1
);

CREATE TABLE EbookDetails (
    product_id  INT PRIMARY KEY FOREIGN KEY REFERENCES Products(id),
    pdf_file    NVARCHAR(500) NOT NULL
);

CREATE TABLE PrintBookDetails (
    product_id  INT PRIMARY KEY FOREIGN KEY REFERENCES Products(id),
    page_count  INT           NOT NULL CHECK (page_count > 0),
    print_cost  DECIMAL(10,2) NOT NULL CHECK (print_cost >= 0)
);

CREATE TABLE MerchDetails (
    product_id  INT PRIMARY KEY FOREIGN KEY REFERENCES Products(id),
    size        NVARCHAR(20)  NULL,
    color       NVARCHAR(30)  NULL,
    print_cost  DECIMAL(10,2) NOT NULL CHECK (print_cost >= 0)
);

CREATE TABLE Carts (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    user_id     INT       NOT NULL UNIQUE FOREIGN KEY REFERENCES Users(id),
    created_at  DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE CartItems (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    cart_id     INT NOT NULL FOREIGN KEY REFERENCES Carts(id),
    product_id  INT NOT NULL FOREIGN KEY REFERENCES Products(id),
    quantity    INT NOT NULL CHECK (quantity > 0),
    UNIQUE (cart_id, product_id)
);

CREATE TABLE Reviews (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    product_id  INT NOT NULL FOREIGN KEY REFERENCES Products(id),
    user_id     INT NOT NULL FOREIGN KEY REFERENCES Users(id),
    rating      INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     NVARCHAR(1000) NULL,
    created_at  DATETIME2 NOT NULL DEFAULT SYSDATETIME(),
    UNIQUE (user_id, product_id)
);

CREATE TABLE Orders (
    id               INT IDENTITY(1,1) PRIMARY KEY,
    user_id          INT           NOT NULL FOREIGN KEY REFERENCES Users(id),
    total_amount     DECIMAL(10,2) NOT NULL CHECK (total_amount >= 0),
    status           NVARCHAR(15)  NOT NULL DEFAULT 'COMPLETED'
                     CHECK (status IN ('COMPLETED')),
    shipping_address NVARCHAR(500) NULL,
    created_at       DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);

CREATE TABLE OrderItems (
    id          INT IDENTITY(1,1) PRIMARY KEY,
    order_id    INT           NOT NULL FOREIGN KEY REFERENCES Orders(id),
    product_id  INT           NOT NULL FOREIGN KEY REFERENCES Products(id),
    quantity    INT           NOT NULL CHECK (quantity > 0),
    unit_price  DECIMAL(10,2) NOT NULL CHECK (unit_price >= 0),
    unit_cost   DECIMAL(10,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0)
);

CREATE TABLE PrintOrders (
    id             INT IDENTITY(1,1) PRIMARY KEY,
    order_item_id  INT          NOT NULL UNIQUE FOREIGN KEY REFERENCES OrderItems(id),
    status         NVARCHAR(20) NOT NULL DEFAULT 'QUEUED_FOR_PRINT'
                   CHECK (status IN ('QUEUED_FOR_PRINT', 'SHIPPED')),
    queued_at      DATETIME2    NOT NULL DEFAULT SYSDATETIME(),
    shipped_at     DATETIME2    NULL
);

CREATE TABLE Submissions (
    id                INT IDENTITY(1,1) PRIMARY KEY,
    product_id        INT           NOT NULL UNIQUE FOREIGN KEY REFERENCES Products(id),
    submitted_at      DATETIME2     NOT NULL DEFAULT SYSDATETIME(),
    reviewed_by       INT           NULL FOREIGN KEY REFERENCES Users(id),
    reviewed_at       DATETIME2     NULL,
    rejection_reason  NVARCHAR(500) NULL,
    manuscript_file   NVARCHAR(500) NOT NULL
);

CREATE TABLE Royalties (
    id             INT IDENTITY(1,1) PRIMARY KEY,
    author_id      INT           NOT NULL FOREIGN KEY REFERENCES Users(id),
    order_item_id  INT           NOT NULL UNIQUE FOREIGN KEY REFERENCES OrderItems(id),
    amount         DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
    created_at     DATETIME2     NOT NULL DEFAULT SYSDATETIME()
);
GO

/* =====================================================
   3. SAMPLE DATA
   ===================================================== */
INSERT INTO Categories (name) VALUES
    ('Philosophy'), ('Fiction'), ('Poetry'), ('Mugs'), ('Tote Bags');

INSERT INTO Users (name, email, password_hash, role) VALUES
    ('Admin Anna',  'admin@bibliotheia.com',  'fakehash_admin',  'ADMIN'),
    ('Alex Author', 'author@bibliotheia.com', 'fakehash_author', 'AUTHOR'),
    ('Rita Reader', 'reader@bibliotheia.com', 'fakehash_rita',   'READER'),
    ('Sam Reader',  'sam@bibliotheia.com',    'fakehash_sam',    'READER');

INSERT INTO Products (title, description, price, type, status, author_id, category_id) VALUES
    ('The Trial',              'A classic novel by Franz Kafka (public domain).',  0.00,  'EBOOK', 'PUBLISHED', NULL, 2),
    ('Notes from Underground', 'A classic by Fyodor Dostoevsky (public domain).',  0.00,  'EBOOK', 'PUBLISHED', NULL, 2),
    ('Ethics for Beginners',   'An easy introduction to moral philosophy.',        18.00, 'PRINT', 'PUBLISHED', 2,    1),
    ('Poems of the Night',     'A poetry collection waiting for approval.',        12.50, 'PRINT', 'PENDING',   2,    3),
    ('Bibliotheia Mug',        'A white mug with our logo.',                       9.99,  'MERCH', 'PUBLISHED', NULL, 4),
    ('Bibliotheia Tote Bag',   'A cotton tote bag for your books.',                14.00, 'MERCH', 'PUBLISHED', NULL, 5),
    ('The Art of Reading',     'A short paid e-book about reading well.',          4.99,  'EBOOK', 'PUBLISHED', NULL, 1);

INSERT INTO EbookDetails (product_id, pdf_file) VALUES
    (1, 'ebooks/the-trial.pdf'),
    (2, 'ebooks/notes-from-underground.pdf'),
    (7, 'ebooks/the-art-of-reading.pdf');

INSERT INTO PrintBookDetails (product_id, page_count, print_cost) VALUES
    (3, 220, 6.00),
    (4, 90,  3.50);

INSERT INTO MerchDetails (product_id, size, color, print_cost) VALUES
    (5, NULL,       'White',   3.00),
    (6, 'One size', 'Natural', 4.00);

INSERT INTO Submissions (product_id, reviewed_by, reviewed_at, manuscript_file) VALUES
    (3, 1, SYSDATETIME(), 'manuscripts/ethics-for-beginners.pdf');
INSERT INTO Submissions (product_id, manuscript_file) VALUES
    (4, 'manuscripts/poems-of-the-night.pdf');

INSERT INTO Reviews (product_id, user_id, rating, comment) VALUES
    (1, 3, 5, 'A haunting read.'),
    (3, 4, 4, 'Clear and useful.');

INSERT INTO Carts (user_id) VALUES (3);
INSERT INTO CartItems (cart_id, product_id, quantity) VALUES (1, 3, 1);
GO

/* =====================================================
   4. STORED PROCEDURE: POD status (endpoint #40)
   ===================================================== */
CREATE OR ALTER PROCEDURE usp_UpdatePrintOrderStatus
    @PrintOrderId INT,
    @NewStatus    NVARCHAR(20)
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @CurrentStatus NVARCHAR(20);

    SELECT @CurrentStatus = status
    FROM PrintOrders
    WHERE id = @PrintOrderId;

    IF @CurrentStatus IS NULL
        THROW 50001, 'Print order not found.', 1;

    IF @CurrentStatus <> 'QUEUED_FOR_PRINT' OR @NewStatus <> 'SHIPPED'
        THROW 50002, 'Only QUEUED_FOR_PRINT can move to SHIPPED.', 1;

    UPDATE PrintOrders
    SET status = 'SHIPPED',
        shipped_at = SYSDATETIME()
    WHERE id = @PrintOrderId;
END;
GO

/* =====================================================
   5. STORED PROCEDURE: Royalty split (50/50 of the profit)
   ===================================================== */
CREATE OR ALTER PROCEDURE usp_CalculateRoyalties
    @OrderId INT
AS
BEGIN
    SET NOCOUNT ON;

    -- One royalty row per sold author book: (price - cost) x quantity x 50%
    INSERT INTO Royalties (author_id, order_item_id, amount)
    SELECT p.author_id,
           oi.id,
           CASE WHEN oi.unit_price > oi.unit_cost
                THEN (oi.unit_price - oi.unit_cost) * oi.quantity * 0.5
                ELSE 0 END
    FROM OrderItems oi
    JOIN Products p ON p.id = oi.product_id
    WHERE oi.order_id = @OrderId
      AND p.type = 'PRINT'
      AND p.author_id IS NOT NULL;

    -- Add the new earnings to each author's running balance
    UPDATE u
    SET u.royalty_balance = u.royalty_balance + t.total
    FROM Users u
    JOIN (SELECT r.author_id, SUM(r.amount) AS total
          FROM Royalties r
          JOIN OrderItems oi2 ON oi2.id = r.order_item_id
          WHERE oi2.order_id = @OrderId
          GROUP BY r.author_id) t ON t.author_id = u.id;
END;
GO

/* =====================================================
   6. STORED PROCEDURE: Checkout (endpoint #21)
   ===================================================== */
CREATE OR ALTER PROCEDURE usp_Checkout
    @UserId          INT,
    @ShippingAddress NVARCHAR(500) = NULL,
    @OrderId         INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        DECLARE @CartId INT;
        DECLARE @Total  DECIMAL(10,2);

        SELECT @CartId = id FROM Carts WHERE user_id = @UserId;

        -- Rule 1: the cart must exist and have items
        IF @CartId IS NULL
           OR NOT EXISTS (SELECT 1 FROM CartItems WHERE cart_id = @CartId)
            THROW 50010, 'The cart is empty.', 1;

        -- Rule 2: every product must be published and active
        IF EXISTS (SELECT 1
                   FROM CartItems ci
                   JOIN Products p ON p.id = ci.product_id
                   WHERE ci.cart_id = @CartId
                     AND (p.status <> 'PUBLISHED' OR p.is_active = 0))
            THROW 50011, 'The cart contains a product that is not available.', 1;

        -- Rule 3: physical products need a shipping address
        IF EXISTS (SELECT 1
                   FROM CartItems ci
                   JOIN Products p ON p.id = ci.product_id
                   WHERE ci.cart_id = @CartId
                     AND p.type IN ('PRINT', 'MERCH'))
           AND (@ShippingAddress IS NULL OR LTRIM(RTRIM(@ShippingAddress)) = '')
            THROW 50012, 'A shipping address is required for physical products.', 1;

        -- Total price
        SELECT @Total = SUM(p.price * ci.quantity)
        FROM CartItems ci
        JOIN Products p ON p.id = ci.product_id
        WHERE ci.cart_id = @CartId;

        -- The receipt
        INSERT INTO Orders (user_id, total_amount, shipping_address)
        VALUES (@UserId, @Total, @ShippingAddress);

        SET @OrderId = SCOPE_IDENTITY();

        -- The receipt lines (price and cost are copied: the snapshot)
        INSERT INTO OrderItems (order_id, product_id, quantity, unit_price, unit_cost)
        SELECT @OrderId, ci.product_id, ci.quantity, p.price,
               COALESCE(pb.print_cost, md.print_cost, 0)
        FROM CartItems ci
        JOIN Products p ON p.id = ci.product_id
        LEFT JOIN PrintBookDetails pb ON pb.product_id = p.id
        LEFT JOIN MerchDetails md     ON md.product_id = p.id
        WHERE ci.cart_id = @CartId;

        -- Physical items go to the print queue
        INSERT INTO PrintOrders (order_item_id)
        SELECT oi.id
        FROM OrderItems oi
        JOIN Products p ON p.id = oi.product_id
        WHERE oi.order_id = @OrderId
          AND p.type IN ('PRINT', 'MERCH');

        -- Authors get their share
        EXEC usp_CalculateRoyalties @OrderId = @OrderId;

        -- Empty the cart
        DELETE FROM CartItems WHERE cart_id = @CartId;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH
END;
GO