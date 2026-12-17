import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { AuditService } from '../src/platform/application/audit.service';
import { AuditRepository } from '../src/platform/infrastructure/persistence/audit.repository';

/** #64: la auditoría se filtra por fechas en la base, no solo entre las 200 filas más recientes. */
let pool: Pool;
let audit: AuditService;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  let prisma: any;
  let shared: any;
  ({ pool, prisma, shared, cerrar } = await abrirBase());
  audit = new AuditService(new AuditRepository(prisma), shared);
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO audit_log (accion,entidad,id_granja,created_at) VALUES
      ('a','venta',1,'2026-03-01 08:00'),
      ('b','venta',1,'2026-03-02 23:59'),
      ('c','mortalidad',1,'2026-03-03 00:00'),
      ('d','venta',1,'2026-03-10 12:00');`);
});

after(async () => {
  await cerrar?.();
});

const acciones = async (query: Record<string, string>) => {
  const r: any = await audit.list(1, query);
  assert.equal(r.ok, true, r.error);
  return r.data.map((x: any) => x.accion).sort();
};

test('desde y hasta incluyen el día completo de cada extremo', opts, async () => {
  assert.deepEqual(await acciones({ desde: '2026-03-02', hasta: '2026-03-03' }), ['b', 'c']);
  assert.deepEqual(await acciones({ desde: '2026-03-03' }), ['c', 'd']);
  assert.deepEqual(await acciones({ hasta: '2026-03-01' }), ['a']);
  assert.deepEqual(await acciones({ entidad: 'venta', desde: '2026-03-02' }), ['b', 'd']);
});

test('una fecha imposible o un rango al revés responde 400', opts, async () => {
  const casos = [
    [{ desde: '2026-02-30' }, 'desde'],
    [{ hasta: 'ayer' }, 'hasta'],
    [{ desde: '2026-03-05', hasta: '2026-03-01' }, 'desde'],
  ] as const;
  for (const [query, campo] of casos) {
    const r: any = await audit.list(1, query as any);
    assert.deepEqual([r.status, r.campo], [400, campo], JSON.stringify(query));
  }
});
