import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, schema, url } from './support/db';
import { AlertsService } from '../src/cuyes/application/alerts.service';
import { AlertsRepository } from '../src/cuyes/infrastructure/persistence/alerts.repository';

/** #11: el destete se avisa a los 15 días; el 14 de fábrica se actualiza, uno elegido por la granja no. */
let pool: Pool;
let alertas: AlertsService;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  alertas = new AlertsService(new AlertsRepository(deps), deps);
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('A',1),('B',1),('C',1);`);
});

after(async () => {
  await cerrar?.();
});

const destete = async (granja: number) =>
  (await pool.query(`SELECT dias, editado FROM config_alertas WHERE id_granja = $1 AND tipo = 'destete_pendiente'`, [granja])).rows[0];

test('una granja nueva empieza con 15 días de destete', opts, async () => {
  const r: any = await alertas.getConfig(1);
  assert.equal(r.ok, true, r.error);
  assert.equal(r.data.find((c: any) => c.tipo === 'destete_pendiente').dias, 15);
  assert.deepEqual(await destete(1), { dias: 15, editado: false });
});

test('la migración pasa a 15 el valor de fábrica y respeta el que guardó un usuario', opts, async () => {
  // B tiene el 14 de fábrica; C eligió 14 desde Plazos (se guarda como editado).
  await pool.query(`INSERT INTO config_alertas (id_granja,tipo,dias) VALUES (2,'destete_pendiente',14)`);
  const r: any = await alertas.updateConfig({ farmId: 3, userId: 1, body: { items: [{ tipo: 'destete_pendiente', dias: 14, activo: true }] } });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(await destete(3), { dias: 14, editado: true });

  await pool.query(schema); // db:migrate al arrancar, otra vez
  assert.deepEqual(await destete(2), { dias: 15, editado: false });
  assert.deepEqual(await destete(3), { dias: 14, editado: true });
  await pool.query(schema); // repetirla no cambia nada
  assert.deepEqual([(await destete(2)).dias, (await destete(3)).dias], [15, 14]);
});
