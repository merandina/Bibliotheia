/* Run once in SSMS. Creates the login that the Java app uses.
   Before this: enable "SQL Server and Windows Authentication mode"
   (server Properties > Security) and turn on TCP/IP, then restart SQL Server. */
USE master;
GO
IF NOT EXISTS (SELECT 1 FROM sys.server_principals WHERE name = 'bibliotheia_app')
    CREATE LOGIN bibliotheia_app WITH PASSWORD = 'Bibliotheia#2026', CHECK_POLICY = OFF;
GO
USE Bibliotheia;
GO
IF NOT EXISTS (SELECT 1 FROM sys.database_principals WHERE name = 'bibliotheia_app')
    CREATE USER bibliotheia_app FOR LOGIN bibliotheia_app;
ALTER ROLE db_owner ADD MEMBER bibliotheia_app;
GO
