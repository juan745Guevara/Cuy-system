import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { WeighingsService } from '../src/platform/application/weighings.service';
import { WeighingsRepository } from '../src/platform/infrastructure/persistence/weighings.repository';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';

const hoy = new Date().toISOString().slice(0, 10);
let pool: Pool;
let pesajes: WeighingsService;
let reproductores: BreedingsService;
let cerrar: () => Promise<void>;

/** Una granja con una jaula y un animal de recría. */
before(async () => {
  if (!url) return;
  let deps: any;
  let shared: any;
  ({ pool, shared, deps, cerrar } = await abrirBase());
  pesajes = new WeighingsService(new WeighingsRepository(shared), shared);
  reproductores = new BreedingsService(new BreedingsRepository(deps), deps);
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'recria'),(1,'reproductora'),(1,'reproductor');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','recria_hembras');
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'J1',20);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_recinto) VALUES (1,'R1','R1','H',1,1);`);
});

after(async () => {
  await cerrar?.();
});

test('un pesaje individual se registra y usa los rangos de la granja', opts, async () => {
  const r: any = await pesajes.create({ farmId: 1, userId: 1, body: { id_animal: 1, fecha: hoy, peso_gramos: 600 } });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.status, 201);
  const { rows } = await pool.query('SELECT peso_gramos FROM pesajes');
  assert.deepEqual(rows.map((x) => Number(x.peso_gramos)), [600]);
  // La primera consulta deja sembrados los rangos por defecto.
  assert.ok(Number((await pool.query('SELECT COUNT(*) FROM rangos_peso')).rows[0].count) > 0);
});

test('los rangos de peso se guardan y se vuelven a leer', opts, async () => {
  const r: any = await pesajes.updateRangos({ farmId: 1, userId: 1, body: { recria: { min: 400, max: 950 } } });
  assert.equal(r.ok, true, r.error);
  const leidos: any = await pesajes.getRanges(1);
  assert.deepEqual(leidos.data.categorias.recria, { min: 400, max: 950 });
  // Un peso fuera del rango guardado pide confirmación.
  const fuera: any = await pesajes.create({ farmId: 1, userId: 1, body: { id_animal: 1, fecha: hoy, peso_gramos: 1200 } });
  assert.equal(fuera.ok, false);
});

test('reproductoras y reproductores se registran con su fecha de nacimiento', opts, async () => {
  const h: any = await reproductores.createBreedingFemale({
    farmId: 1, userId: 1, body: { codigo: 'H-01', id_categoria: 2, id_recinto: 1, fecha_nacimiento: '2025-06-01' } });
  assert.equal(h.ok, true, h.error);
  const m: any = await reproductores.createBreedingMale({
    farmId: 1, userId: 1, body: { codigo: 'M-01', id_categoria: 3, id_recinto: 1, fecha_nacimiento: '2025-05-15' } });
  assert.equal(m.ok, true, m.error);
  const { rows } = await pool.query(
    `SELECT codigo, sexo, to_char(fecha_nacimiento,'YYYY-MM-DD') AS f FROM animales WHERE codigo IN ('H-01','M-01') ORDER BY codigo`);
  assert.deepEqual(rows, [
    { codigo: 'H-01', sexo: 'H', f: '2025-06-01' },
    { codigo: 'M-01', sexo: 'M', f: '2025-05-15' },
  ]);
});

test('una fecha de nacimiento imposible o futura se rechaza con 400', opts, async () => {
  for (const fecha_nacimiento of ['2025-02-30', '2999-01-01']) {
    const r: any = await reproductores.createBreedingMale({
      farmId: 1, userId: 1, body: { codigo: `X-${fecha_nacimiento}`, id_recinto: 1, fecha_nacimiento } });
    assert.equal(r.ok, false);
    assert.equal(r.status, 400);
    assert.equal(r.campo, 'fecha_nacimiento');
  }
});
