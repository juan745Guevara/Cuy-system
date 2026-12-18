import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { InventoryRepository } from '../src/cuyes/infrastructure/persistence/inventory.repository';

const hoy = new Date().toISOString().slice(0, 10);
let pool: Pool;
let inventario: InventoryService;
let cerrar: () => Promise<void>;

/** Población total de la granja al cierre de la fecha. */
const poblacion = async (farmId: number, fecha: string) => {
  const r: any = await inventario.getPopulation({ farmId, query: { fecha } });
  assert.equal(r.ok, true, r.error);
  return r.data.total as number;
};

/** Carga un animal hoy (created_at = ahora), como se cargan los históricos. */
const cargar = async (granja: number, codigo: string, extra: Record<string, unknown> = {}) => {
  const c = { fecha_nacimiento: null, estado: 'activo', fecha_baja: null, ...extra };
  const { rows } = await pool.query(
    `INSERT INTO animales (id_granja, codigo, codigo_norm, sexo, id_recinto, fecha_nacimiento, estado, fecha_baja)
     VALUES ($1, $2, $2, 'H', $1, $3::date, $4, $5::date) RETURNING id`,
    [granja, codigo, c.fecha_nacimiento, c.estado, c.fecha_baja],
  );
  return rows[0].id as number;
};

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  inventario = new InventoryService(new InventoryRepository(deps), deps);
});

after(async () => {
  await cerrar?.();
});

beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1),('G2',1);
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','recria'),(2,'B','recria');
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'J1',50),(2,2,'J2',50);`);
});

test('un animal cargado hoy cuenta desde su nacimiento, no desde su carga', opts, async () => {
  await cargar(1, 'UH01', { fecha_nacimiento: '2025-06-01' });
  assert.equal(await poblacion(1, '2025-05-31'), 0);
  assert.equal(await poblacion(1, '2025-12-31'), 1);
  assert.equal(await poblacion(1, hoy), 1);
});

test('sin fecha de nacimiento cuenta desde el día en que se cargó', opts, async () => {
  await cargar(1, 'UH01');
  assert.equal(await poblacion(1, '2025-12-31'), 0);
  assert.equal(await poblacion(1, hoy), 1);
});

test('las muertes, ventas y descartes salen desde su fecha de baja', opts, async () => {
  await cargar(1, 'UH01', { fecha_nacimiento: '2025-01-10', estado: 'baja_muerte', fecha_baja: '2026-03-01' });
  await cargar(1, 'UH02', { fecha_nacimiento: '2025-01-10', estado: 'baja_venta', fecha_baja: '2026-04-15' });
  await cargar(1, 'UH03', { fecha_nacimiento: '2025-01-10', estado: 'descarte', fecha_baja: '2026-05-20' });
  await cargar(1, 'UH04', { fecha_nacimiento: '2025-01-10' });
  assert.equal(await poblacion(1, '2025-12-31'), 4);
  assert.equal(await poblacion(1, '2026-03-01'), 3);
  assert.equal(await poblacion(1, '2026-04-30'), 2);
  assert.equal(await poblacion(1, '2026-05-31'), 1);
});

test('una transferencia cambia la granja solo desde su fecha', opts, async () => {
  const id = await cargar(1, 'UH01', { fecha_nacimiento: '2025-01-10' });
  // La transferencia mueve el registro a la granja 2 y deja el movimiento.
  await pool.query(`UPDATE animales SET id_granja = 2, id_recinto = 2 WHERE id = $1`, [id]);
  await pool.query(
    `INSERT INTO movimientos (tipo, id_animal, id_granja_origen, id_granja_destino, id_recinto_origen, id_recinto_destino, fecha, motivo)
     VALUES ('transfer', $1, 1, 2, 1, 2, '2026-02-01', 'prueba')`,
    [id],
  );
  assert.deepEqual([await poblacion(1, '2026-01-31'), await poblacion(2, '2026-01-31')], [1, 0]);
  assert.deepEqual([await poblacion(1, '2026-02-01'), await poblacion(2, '2026-02-01')], [0, 1]);
  assert.deepEqual([await poblacion(1, hoy), await poblacion(2, hoy)], [0, 1]);
});

test('una fecha imposible responde 400', opts, async () => {
  const r: any = await inventario.getPopulation({ farmId: 1, query: { fecha: '2025-02-29' } });
  assert.equal(r.status, 400);
});
