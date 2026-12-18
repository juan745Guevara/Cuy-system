import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';
import { WeighingsService } from '../src/platform/application/weighings.service';
import { WeighingsRepository } from '../src/platform/infrastructure/persistence/weighings.repository';

let pool: Pool;
let svc: BreedingsService;
let pesajes: WeighingsService;
let cerrar: () => Promise<void>;
let macho: number;
let hembra: number;

const empadrar = (extra: Record<string, unknown>) =>
  svc.createBreeding({
    farmId: 1,
    userId: 1,
    body: { id_macho: macho, hembras: [hembra], id_recinto: 1, fecha: '2026-03-01', ...extra },
  }) as any;

/** Historial de pesos del macho, como lo lee el gráfico de pesajes. */
const pesosMacho = async () =>
  (await pool.query(
    `SELECT to_char(fecha, 'YYYY-MM-DD') AS fecha, peso_gramos::float AS peso
       FROM pesajes WHERE id_animal = $1 ORDER BY fecha, id`,
    [macho],
  )).rows;

before(async () => {
  if (!url) return;
  let deps: any;
  let shared: any;
  ({ pool, deps, shared, cerrar } = await abrirBase());
  svc = new BreedingsService(new BreedingsRepository(deps), deps);
  pesajes = new WeighingsService(new WeighingsRepository(shared), shared);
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
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'E-01',50),(1,1,'RM-01',50);`);
  const m: any = await svc.createBreedingMale({ farmId: 1, userId: 1, body: { id_recinto: 2, fecha_nacimiento: '2025-05-01' } });
  const h: any = await svc.createBreedingFemale({ farmId: 1, userId: 1, body: { id_recinto: 1, fecha_nacimiento: '2025-06-01' } });
  macho = m.data.id;
  hembra = h.data.id;
});

test('registrar el empadre pasa los pesos del macho a su historial con su fecha', opts, async () => {
  const r = await empadrar({ peso_antes: 1250, peso_despues: 1180, fecha_peso_despues: '2026-03-20' });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(await pesosMacho(), [
    { fecha: '2026-03-01', peso: 1250 },
    { fecha: '2026-03-20', peso: 1180 },
  ]);
});

test('sin pesos no se crea ningún pesaje', opts, async () => {
  assert.equal((await empadrar({})).ok, true);
  assert.deepEqual(await pesosMacho(), []);
});

test('un peso imposible o una fecha fuera del empadre responde 400 y no guarda nada', opts, async () => {
  const casos = [
    [{ peso_antes: 5000 }, 'peso_antes'],
    [{ peso_despues: -3 }, 'peso_despues'],
    [{ peso_despues: 1180, fecha_peso_despues: '2026-02-28' }, 'fecha_peso_despues'],
    [{ peso_despues: 1180, fecha_peso_despues: '2026-02-30' }, 'fecha_peso_despues'],
  ] as const;
  for (const [extra, campo] of casos) {
    const r = await empadrar(extra);
    assert.deepEqual([r.status, r.campo], [400, campo], JSON.stringify(extra));
  }
  assert.equal((await pool.query('SELECT COUNT(*)::int AS n FROM empadres')).rows[0].n, 0);
  assert.deepEqual(await pesosMacho(), []);
});

test('cerrar el empadre con peso lo pasa al historial con la fecha del cierre', opts, async () => {
  const e = await empadrar({ peso_antes: 1250 });
  // Como en la API: el id del empadre llega de la URL como texto.
  const r: any = await svc.closeBreeding({
    farmId: 1,
    userId: 1,
    empadreId: String(e.data.id),
    body: { id_recinto_retorno: 2, peso_despues: 1190, fecha: '2026-04-02' },
  });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(await pesosMacho(), [
    { fecha: '2026-03-01', peso: 1250 },
    { fecha: '2026-04-02', peso: 1190 },
  ]);
  const { rows } = await pool.query('SELECT estado, notas FROM empadres WHERE id = $1', [e.data.id]);
  assert.deepEqual(rows, [{ estado: 'cerrado', notas: null }]);
  const [fila] = ((await svc.list(1)) as any).data;
  assert.deepEqual([Number(fila.peso_antes), Number(fila.peso_despues)], [1250, 1190]);
});

test('el gráfico de pesos del macho incluye los del empadre (id de la URL como texto)', opts, async () => {
  await empadrar({ peso_antes: 1250, peso_despues: 1180, fecha_peso_despues: '2026-03-20' });
  const r: any = await pesajes.animalTrend({ farmId: 1, animalId: String(macho) });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.data.map((p: any) => [Number(p.peso_gramos), p.ganancia_gramos]), [[1250, null], [1180, -70]]);
});

// La fecha de nacimiento y la del último parto llegan de la base como Date: las reglas
// de edad y de parto previo deben leerlas bien (antes String(date) las anulaba).
test('una hembra menor que la edad de empadre configurada no se empadra', opts, async () => {
  const joven: any = await svc.createBreedingFemale({ farmId: 1, userId: 1, body: { id_recinto: 1, fecha_nacimiento: '2026-02-01' } });
  const r = await empadrar({ hembras: [joven.data.id] });
  assert.equal(r.ok, false);
  assert.equal(r.status, 400);
  assert.match(r.error, /necesita al menos 90 días/);
  assert.equal(r.edad_minima_dias, 90);
});

test('después de un parto se puede volver a empadrar, pero no con fecha anterior al parto', opts, async () => {
  await pool.query(`INSERT INTO partos (id_granja, id_hembra, fecha) VALUES (1, $1, '2026-02-20')`, [hembra]);
  const antes = await empadrar({ fecha: '2026-02-10' });
  assert.equal(antes.ok, false);
  assert.match(antes.error, /anterior al último parto/);
  const despues = await empadrar({ fecha: '2026-03-01' });
  assert.equal(despues.ok, true, despues.error);
});

test('el listado de empadres trae las hembras de cada uno, para elegirlo al registrar un parto (#60)', opts, async () => {
  const e = await empadrar({});
  const r: any = await svc.list(1);
  assert.equal(r.ok, true, r.error);
  const fila = r.data.find((x: any) => x.id === e.data.id);
  assert.deepEqual(fila.ids_hembras, [hembra]);
  assert.equal(fila.estado, 'abierto');
});

test('las hembras y las preñadas se cuentan con el resultado de cada una', opts, async () => {
  const otra: any = await svc.createBreedingFemale({ farmId: 1, userId: 1, body: { id_recinto: 1, fecha_nacimiento: '2025-06-01' } });
  const e = await empadrar({ hembras: [hembra, otra.data.id] });
  const cuenta = async () => {
    const [fila] = ((await svc.list(1)) as any).data;
    const [ciclo] = ((await svc.getMaleBreedingProfile({ farmId: 1, machoId: macho })) as any).data.empadres;
    assert.deepEqual([ciclo.cantidad_hembras, ciclo.cantidad_prenadas], [fila.cantidad_hembras, fila.cantidad_prenadas]);
    return [fila.cantidad_hembras, fila.cantidad_prenadas];
  };
  assert.deepEqual(await cuenta(), [2, 0]);
  await svc.updateFemaleBreedingResult({
    farmId: 1, userId: 1, empadreId: e.data.id, hembraId: hembra, body: { resultado: 'prenez', fecha: '2026-03-20' },
  });
  assert.deepEqual(await cuenta(), [2, 1]);
});
