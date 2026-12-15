import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { PrismaClient } from '@prisma/client';
import { createSqlBridge } from '../../src/shared/database/sql-bridge';
import { cuyesAreaRules } from '../../src/shared/species/cuyes/cuyes-area-rules';

/**
 * Base para las pruebas de integración. Borran y recrean el esquema, por eso solo se
 * ejecutan con TEST_DATABASE_URL y exigen que el nombre de la base contenga «test».
 */
export const url = process.env.TEST_DATABASE_URL;
export const opts = { skip: url ? false : 'define TEST_DATABASE_URL para ejecutarlas' };

if (url && !/test/i.test(new URL(url).pathname)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base cuyo nombre contenga «test»');
}

export const schema = fs.readFileSync(path.join(__dirname, '../../database/schema.sql'), 'utf8');

export async function abrirBase() {
  const pool = new Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await pool.query(schema);
  const prisma = new PrismaClient({ datasourceUrl: url });
  const shared: any = {
    db: createSqlBridge(prisma),
    audit: { write: async () => undefined },
    areaRules: cuyesAreaRules,
  };
  const deps: any = { toDeps: () => shared };
  const cerrar = async () => {
    await prisma.$disconnect();
    await pool.end();
  };
  return { pool, prisma, shared, deps, cerrar };
}
