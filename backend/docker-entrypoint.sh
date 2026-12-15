#!/bin/sh
# Arranque de la API en Docker. Cada paso se puede repetir sin perder datos:
#   1. migración idempotente (database/schema.sql)
#   2. datos iniciales solo si la base no tiene usuarios
#   3. servidor
set -e
node dist-scripts/scripts/db/migrate.js
node dist-scripts/scripts/db/seed.js --si-vacia
exec node dist/main.js
