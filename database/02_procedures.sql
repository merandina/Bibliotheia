USE Bibliotheia;
GO
/* Checkout is simulated. One transaction creates order rows, queues POD,
   computes the physical author-book royalty share, updates balance, empties cart. */
CREATE OR ALTER PROCEDURE dbo.sp_Checkout
 @UserId INT,
 @ShippingAddress NVARCHAR(500)=NULL
AS
BEGIN
 SET NOCOUNT ON;
 SET XACT_ABORT ON;
 BEGIN TRY
  BEGIN TRANSACTION;
  DECLARE @CartId INT;
  SELECT @CartId=id FROM dbo.Carts WITH (UPDLOCK,HOLDLOCK) WHERE user_id=@UserId;
  IF @CartId IS NULL THROW 50001,'Cart not found.',1;
  IF NOT EXISTS(SELECT 1 FROM dbo.CartItems WHERE cart_id=@CartId) THROW 50002,'Your cart is empty.',1;
  IF EXISTS (
    SELECT 1 FROM dbo.CartItems ci JOIN dbo.Products p ON p.id=ci.product_id
    WHERE ci.cart_id=@CartId AND (p.status<>'PUBLISHED' OR p.is_active=0)
  ) THROW 50003,'One or more products are unavailable.',1;
  IF EXISTS (
    SELECT 1 FROM dbo.CartItems ci JOIN dbo.Products p WITH (UPDLOCK,HOLDLOCK) ON p.id=ci.product_id
    WHERE ci.cart_id=@CartId AND p.type IN ('PRINT','MERCH')
      AND (p.stock_quantity IS NULL OR p.stock_quantity<ci.quantity)
  ) THROW 50005,'Insufficient stock. Review the quantities in your cart or contact the store.',1;
  IF EXISTS (
    SELECT 1 FROM dbo.CartItems ci JOIN dbo.Products p ON p.id=ci.product_id
    WHERE ci.cart_id=@CartId AND p.type IN ('PRINT','MERCH')
  ) AND (NULLIF(LTRIM(RTRIM(@ShippingAddress)),'') IS NULL)
    THROW 50004,'A shipping address is required for physical products.',1;

  DECLARE @Total DECIMAL(10,2);
  SELECT @Total=SUM(p.price*ci.quantity)
  FROM dbo.CartItems ci JOIN dbo.Products p ON p.id=ci.product_id
  WHERE ci.cart_id=@CartId;

  INSERT INTO dbo.Orders(user_id,total_amount,status,shipping_address)
  VALUES(@UserId,@Total,'COMPLETED',@ShippingAddress);
  DECLARE @OrderId INT=SCOPE_IDENTITY();

  INSERT INTO dbo.InventoryMovements(product_id,quantity_change,movement_type,reference_order_id)
  SELECT p.id,-ci.quantity,'SALE',@OrderId
  FROM dbo.CartItems ci JOIN dbo.Products p ON p.id=ci.product_id
  WHERE ci.cart_id=@CartId AND p.type IN ('PRINT','MERCH');

  UPDATE p SET stock_quantity=p.stock_quantity-ci.quantity
  FROM dbo.Products p JOIN dbo.CartItems ci ON ci.product_id=p.id
  WHERE ci.cart_id=@CartId AND p.type IN ('PRINT','MERCH');

  INSERT INTO dbo.OrderItems(order_id,product_id,quantity,unit_price,unit_cost)
  SELECT @OrderId,p.id,ci.quantity,p.price,
         CASE p.type WHEN 'PRINT' THEN ISNULL(pb.print_cost,0)
                     WHEN 'MERCH' THEN ISNULL(md.print_cost,0)
                     ELSE 0 END
  FROM dbo.CartItems ci
  JOIN dbo.Products p ON p.id=ci.product_id
  LEFT JOIN dbo.PrintBookDetails pb ON pb.product_id=p.id
  LEFT JOIN dbo.MerchDetails md ON md.product_id=p.id
  WHERE ci.cart_id=@CartId;

  INSERT INTO dbo.PrintOrders(order_item_id,status)
  SELECT oi.id,'QUEUED_FOR_PRINT'
  FROM dbo.OrderItems oi JOIN dbo.Products p ON p.id=oi.product_id
  WHERE oi.order_id=@OrderId AND p.type IN ('PRINT','MERCH');

  INSERT INTO dbo.Royalties(author_id,order_item_id,amount)
  SELECT p.author_id,oi.id,
         CAST(CASE WHEN (oi.unit_price-oi.unit_cost)>0
                   THEN (oi.unit_price-oi.unit_cost)*oi.quantity*0.50 ELSE 0 END AS DECIMAL(10,2))
  FROM dbo.OrderItems oi JOIN dbo.Products p ON p.id=oi.product_id
  WHERE oi.order_id=@OrderId AND p.type='PRINT' AND p.author_id IS NOT NULL;

  UPDATE u SET royalty_balance=u.royalty_balance+x.amount
  FROM dbo.Users u
  JOIN (SELECT author_id,SUM(amount) amount FROM dbo.Royalties r
        JOIN dbo.OrderItems oi ON oi.id=r.order_item_id WHERE oi.order_id=@OrderId GROUP BY author_id) x
    ON x.author_id=u.id;

  DELETE FROM dbo.CartItems WHERE cart_id=@CartId;
  COMMIT TRANSACTION;
  SELECT @OrderId orderId,@Total totalAmount,'COMPLETED' status,
         'Checkout is simulated; no payment was collected.' message;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
  THROW;
 END CATCH
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_UpdatePrintOrderStatus
 @PrintOrderId INT,
 @Status NVARCHAR(20),
 @Carrier NVARCHAR(80)=NULL,
 @TrackingNumber NVARCHAR(120)=NULL
AS
BEGIN
 SET NOCOUNT ON;
 IF @Status NOT IN ('QUEUED_FOR_PRINT','PRINTING','SHIPPED','DELIVERED')
   THROW 50010,'Invalid print-order status.',1;
 UPDATE dbo.PrintOrders
 SET status=@Status,
     carrier=COALESCE(NULLIF(@Carrier,N''),carrier),
     tracking_number=COALESCE(NULLIF(@TrackingNumber,N''),tracking_number),
     shipped_at=CASE WHEN @Status IN ('SHIPPED','DELIVERED') THEN COALESCE(shipped_at,SYSUTCDATETIME())
                     WHEN @Status IN ('QUEUED_FOR_PRINT','PRINTING') THEN NULL ELSE shipped_at END,
     delivered_at=CASE WHEN @Status='DELIVERED' THEN COALESCE(delivered_at,SYSUTCDATETIME())
                       WHEN @Status<>'DELIVERED' THEN NULL ELSE delivered_at END
 WHERE id=@PrintOrderId;
 IF @@ROWCOUNT=0 THROW 50011,'Print order not found.',1;
 SELECT @PrintOrderId id,@Status status,@Carrier carrier,@TrackingNumber trackingNumber;
END;
GO

CREATE OR ALTER PROCEDURE dbo.sp_CancelOrder
 @OrderId INT,
 @AdminId INT
AS
BEGIN
 SET NOCOUNT ON;
 SET XACT_ABORT ON;
 BEGIN TRY
  BEGIN TRANSACTION;
  DECLARE @CurrentStatus NVARCHAR(15);
  SELECT @CurrentStatus=status FROM dbo.Orders WITH (UPDLOCK,HOLDLOCK) WHERE id=@OrderId;
  IF @CurrentStatus IS NULL THROW 50020,'Order not found.',1;
  IF @CurrentStatus<>'COMPLETED' THROW 50021,'Only completed orders can be cancelled.',1;
  IF EXISTS (SELECT 1 FROM dbo.PrintOrders po JOIN dbo.OrderItems oi ON oi.id=po.order_item_id
             WHERE oi.order_id=@OrderId AND po.status IN ('SHIPPED','DELIVERED'))
    THROW 50022,'An order cannot be cancelled after a physical item has shipped.',1;

  INSERT INTO dbo.InventoryMovements(product_id,quantity_change,movement_type,reference_order_id,note,created_by)
  SELECT p.id,oi.quantity,'CANCELLATION',@OrderId,'Stock restored after order cancellation',@AdminId
  FROM dbo.OrderItems oi JOIN dbo.Products p ON p.id=oi.product_id
  JOIN dbo.InventoryMovements sale ON sale.reference_order_id=@OrderId AND sale.product_id=p.id AND sale.movement_type='SALE'
  WHERE oi.order_id=@OrderId AND p.type IN ('PRINT','MERCH');

  UPDATE p SET stock_quantity=p.stock_quantity+x.qty
  FROM dbo.Products p
  JOIN (SELECT oi.product_id,SUM(oi.quantity) qty FROM dbo.OrderItems oi JOIN dbo.Products px ON px.id=oi.product_id
        JOIN dbo.InventoryMovements sale ON sale.reference_order_id=@OrderId AND sale.product_id=px.id AND sale.movement_type='SALE'
        WHERE oi.order_id=@OrderId AND px.type IN ('PRINT','MERCH') GROUP BY oi.product_id) x ON x.product_id=p.id;

  UPDATE u SET royalty_balance=u.royalty_balance-x.amount
  FROM dbo.Users u
  JOIN (SELECT r.author_id,SUM(r.amount) amount FROM dbo.Royalties r JOIN dbo.OrderItems oi ON oi.id=r.order_item_id
        WHERE oi.order_id=@OrderId GROUP BY r.author_id) x ON x.author_id=u.id;
  DELETE r FROM dbo.Royalties r JOIN dbo.OrderItems oi ON oi.id=r.order_item_id WHERE oi.order_id=@OrderId;

  UPDATE dbo.PrintOrders SET status='CANCELLED' WHERE order_item_id IN (SELECT id FROM dbo.OrderItems WHERE order_id=@OrderId);
  UPDATE dbo.Orders SET status='CANCELLED' WHERE id=@OrderId;
  COMMIT TRANSACTION;
  SELECT @OrderId orderId,'CANCELLED' status,'Physical stock restored where applicable.' message;
 END TRY
 BEGIN CATCH
  IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
  THROW;
 END CATCH
END;
GO
