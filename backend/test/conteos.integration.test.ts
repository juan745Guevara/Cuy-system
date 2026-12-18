import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { InventoryRepository } from '../src/cuyes/infrastructure/persistence/inventory.repository';

/** Conteo físico de una jaula (CU-06) con sus pesos de muestra en filas (#67). */
let pool: Pool;
let inventario: InventoryService;
let cerrar: () => Promise<void>;

const contar = (extra: Record<string, unknown> = {}) =>
  inventario.registerCount({
    farmId: 1,
    userId: 1,
    body: { fecha: '2026-06-01', id_recinto: 1, contados_m: 1, contados_h: 2, ...extra },
  }) as any;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  inventario = new InventoryService(new InventoryRepository(deps), deps);
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','empadre');
    INSERT INTO recintos (id_granja,id_area,codigo) VALUES (1,1,'J1');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_recinto) VALUES (1,'M1','M1','M',1),(1,'H1','H1','H',1);`);
});

after(async () => {
  await cerrar?.();
});

test('guarda lo contado, lo registrado y los pesos de muestra, y calcula la diferencia y el promedio', opts, async () => {
  const r = await contar({ pesos_muestra: ['800', null, '850.5'] });
  assert.equal(r.status, 201, r.error);
  assert.equal(r.data.diferencia, 1);
  const [c] = ((await inventario.listCounts({ farmId: 1, query: {} })) as any).data;
  assert.deepEqual(
    [c.contados_m, c.contados_h, c.registrados_m, c.registrados_h, c.total_contado, c.total_registrado, c.diferencia, Number(c.peso_promedio)],
    [1, 2, 1, 1, 3, 2, 1, 825.25],
  );
  assert.deepEqual((await pool.query('SELECT orden, peso_gramos::float AS peso FROM conteo_pesos ORDER BY orden')).rows, [
    { orden: 1, peso: 800 },
    { orden: 3, peso: 850.5 },
  ]);
});

test('sin pesos de muestra el promedio queda vacío; un peso inválido no guarda nada', opts, async () => {
  assert.equal((await contar()).status, 201);
  const [c] = ((await inventario.listCounts({ farmId: 1, query: {} })) as any).data;
  assert.equal(c.peso_promedio, null);
  const malo = await contar({ pesos_muestra: [800, -1] });
  assert.deepEqual([malo.status, malo.campo, malo.posicion], [400, 'pesos_muestra', 2]);
  assert.equal((await pool.query('SELECT * FROM conteos_inventario')).rowCount, 2);
});
