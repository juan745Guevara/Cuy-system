import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';

const manana = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
let pool: Pool;
let svc: BreedingsService;
let cerrar: () => Promise<void>;
let empadreId: number;
let hembras: number[];

const resultado = (hembraId: number, body: Record<string, unknown>) =>
  // Como en la API: los ids llegan de la URL como texto.
  svc.updateFemaleBreedingResult({ farmId: 1, userId: 1, empadreId: String(empadreId), hembraId: String(hembraId), body }) as any;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  svc = new BreedingsService(new BreedingsRepository(deps), deps);
});

after(async () => {
  await cerrar?.();
});

beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'reproductora'),(1,'reproductor');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','gestacion_maternidad');
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'E-01',50);`);
  hembras = [];
  for (let i = 0; i < 2; i++) {
    const h: any = await svc.createBreedingFemale({ farmId: 1, userId: 1, body: { id_jaula: 1, fecha_nacimiento: '2025-06-01' } });
    hembras.push(h.data.id);
  }
  const e: any = await svc.createBreeding({ farmId: 1, userId: 1, body: { fecha_empadre: '2026-03-01', hembras, id_jaula: 1 } });
  assert.equal(e.ok, true, e.error);
  empadreId = e.data.id;
});

test('la fecha del resultado es obligatoria, válida, no futura y no anterior al empadre', opts, async () => {
  for (const fecha of [undefined, '', '2026-02-30', manana, '2026-02-28']) {
    const r = await resultado(hembras[0], { resultado: 'vacia', fecha });
    assert.equal(r.status, 400, String(fecha));
    assert.equal(r.campo, 'fecha', String(fecha));
  }
  const { rows } = await pool.query('SELECT resultado, fecha_resultado FROM empadre_hembras WHERE id_hembra = $1', [hembras[0]]);
  assert.deepEqual(rows[0], { resultado: 'abierto', fecha_resultado: null });
});

test('el resultado se guarda con su fecha y la ficha la muestra', opts, async () => {
  const r = await resultado(hembras[0], { resultado: 'aborto', fecha: '2026-04-10' });
  assert.equal(r.ok, true, r.error);
  const { rows } = await pool.query(`SELECT resultado, to_char(fecha_resultado, 'YYYY-MM-DD') AS fecha FROM empadre_hembras WHERE id_hembra = $1`, [hembras[0]]);
  assert.deepEqual(rows[0], { resultado: 'aborto', fecha: '2026-04-10' });

  const ficha: any = await svc.getFemaleBreedingProfile({ farmId: 1, hembraId: hembras[0] });
  assert.equal(String(ficha.data.ciclos[0].fecha_resultado).slice(0, 10), '2026-04-10');
});

test('«murió» registra la mortalidad con la fecha del resultado', opts, async () => {
  const r = await resultado(hembras[1], { resultado: 'murio', fecha: '2026-03-20' });
  assert.equal(r.ok, true, r.error);
  const { rows } = await pool.query(
    `SELECT to_char(m.fecha, 'YYYY-MM-DD') AS fecha, a.estado, to_char(a.fecha_baja, 'YYYY-MM-DD') AS baja
       FROM mortalidad m JOIN animales a ON a.id = m.id_animal WHERE a.id = $1`,
    [hembras[1]],
  );
  assert.deepEqual(rows[0], { fecha: '2026-03-20', estado: 'baja_muerte', baja: '2026-03-20' });
});
