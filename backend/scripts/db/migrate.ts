import fs from 'fs';
import { createPgPool } from './pg-pool';

async function migrate() {
  const pool = createPgPool();
  const sql = fs.readFileSync(
    `${process.cwd()}/database/schema.sql`,
    'utf8',
  );
  // Los avisos importantes del esquema (RAISE WARNING) se muestran en la consola.
  pool.on('connect', (client) => {
    client.on('notice', (n: any) => {
      if (n.severity === 'WARNING') console.warn(`AVISO: ${n.message}`);
    });
  });
  try {
    await pool.query(sql);
    console.log('Migration OK');
  } finally {
    await pool.end();
  }
}

migrate().catch(async (err: Error) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
