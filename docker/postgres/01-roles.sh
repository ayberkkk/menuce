#!/bin/sh
# Postgres konteyneri ilk kez başlarken (boş veri dizini) çalışır.
# - menuce_app: uygulamanın çalışma anı rolü. Süper kullanıcı değil, BYPASSRLS yok.
# - menuce_test: entegrasyon testleri için ayrı veritabanı (CREATE_TEST_DB=true ise).
set -eu

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_password="$APP_DB_PASSWORD" <<-'EOSQL'
	SELECT format('CREATE ROLE menuce_app LOGIN PASSWORD %L NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE', :'app_password')
	WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'menuce_app') \gexec
EOSQL

if [ "${CREATE_TEST_DB:-false}" = "true" ]; then
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-'EOSQL'
	SELECT 'CREATE DATABASE menuce_test'
	WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'menuce_test') \gexec
EOSQL
fi
