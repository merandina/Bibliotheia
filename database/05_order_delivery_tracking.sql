/*
  Upgrade existing Bibliotheia databases with customer-visible print and delivery tracking.
  Safe to run more than once. Existing print-order rows and statuses are preserved.
*/
USE Bibliotheia;
GO

IF COL_LENGTH(N'dbo.PrintOrders', N'delivered_at') IS NULL
    ALTER TABLE dbo.PrintOrders ADD delivered_at DATETIME2 NULL;
GO
IF COL_LENGTH(N'dbo.PrintOrders', N'carrier') IS NULL
    ALTER TABLE dbo.PrintOrders ADD carrier NVARCHAR(80) NULL;
GO
IF COL_LENGTH(N'dbo.PrintOrders', N'tracking_number') IS NULL
    ALTER TABLE dbo.PrintOrders ADD tracking_number NVARCHAR(120) NULL;
GO

DECLARE @statusCheck sysname;
SELECT TOP (1) @statusCheck = cc.name
FROM sys.check_constraints cc
WHERE cc.parent_object_id = OBJECT_ID(N'dbo.PrintOrders')
  AND cc.definition LIKE N'%QUEUED_FOR_PRINT%'
  AND cc.definition LIKE N'%SHIPPED%';
IF @statusCheck IS NOT NULL
BEGIN
    DECLARE @dropSql nvarchar(max) = N'ALTER TABLE dbo.PrintOrders DROP CONSTRAINT ' + QUOTENAME(@statusCheck) + N';';
    EXEC sys.sp_executesql @dropSql;
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE parent_object_id=OBJECT_ID(N'dbo.PrintOrders') AND name=N'CK_PrintOrders_Status_Tracking'
)
BEGIN
    ALTER TABLE dbo.PrintOrders ADD CONSTRAINT CK_PrintOrders_Status_Tracking
      CHECK (status IN ('QUEUED_FOR_PRINT','PRINTING','SHIPPED','DELIVERED'));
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
