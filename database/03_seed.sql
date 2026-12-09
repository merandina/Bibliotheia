USE Bibliotheia;
GO
INSERT INTO dbo.Categories(name)
SELECT v.name FROM (VALUES
 (N'Fiction'),(N'Poetry'),(N'Philosophy'),(N'History'),
 (N'Art & Design'),(N'Academic'),(N'Merchandise')
) v(name)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Categories c WHERE c.name=v.name);
GO
/*
 Create the first ADMIN through the application's register endpoint, then
 promote that account in SQL Server:
 UPDATE dbo.Users SET role='ADMIN' WHERE email='your-email@example.com';
 Never deploy with a publicly known admin password.
*/
