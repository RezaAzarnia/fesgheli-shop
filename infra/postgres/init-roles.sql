-- Roles and one database for Docker and CI. The Windows script creates the same roles itself.
-- Needs psql variables: db, app_password, migrator_password. Role names start with the database name.
\set ON_ERROR_STOP on
\set app :db '_app'
\set migrator :db '_migrator'
CREATE ROLE fesgheli_runtime NOLOGIN;
CREATE ROLE :"migrator" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'migrator_password';
CREATE ROLE :"app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD :'app_password';
GRANT fesgheli_runtime TO :"app";
ALTER ROLE :"app" SET statement_timeout = '10s';
ALTER ROLE :"app" SET idle_in_transaction_session_timeout = '15s';
CREATE DATABASE :"db" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8' LOCALE 'C';
ALTER DATABASE :"db" SET timezone = 'UTC';
REVOKE ALL ON DATABASE :"db" FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres FROM PUBLIC;
GRANT CONNECT ON DATABASE :"db" TO :"app", :"migrator";
\connect :"db"
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO :"migrator";
GRANT USAGE ON SCHEMA public TO fesgheli_runtime;
-- Queue tables (pg-boss). Created here so that the migration role needs no right on the database.
CREATE SCHEMA pgboss AUTHORIZATION :"migrator";
