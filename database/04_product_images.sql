USE Bibliotheia;
GO

IF COL_LENGTH(N'dbo.Products', N'image_url') IS NULL
BEGIN
    ALTER TABLE dbo.Products ADD image_url NVARCHAR(1000) NULL;
END;
GO

-- Existing products are preserved. Their image_url stays NULL until an administrator uploads a photo.
