import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { AnimalsService } from '../src/platform/application/animals.service';
import { AnimalsRepository } from '../src/platform/infrastructure/persistence/animals.repository';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';
import { BirthsService } from '../src/cuyes/application/births.service';
import { BirthsRepository } from '../src/cuyes/infrastructure/persistence/births.repository';

const hoy = new Date().toISOString().slice(0, 10);
let pool: Pool;
let animales: AnimalsService;
let reproductores: BreedingsService;
let partos: BirthsService;
let cerrar: () => Promise<void>;

const alta = async (sexo: 'M' | 'H', extra: Record<string, unknown> = {}) => {
  const r: any = await animales.create({ farmId: 1, userId: 1, body: { sexo, id_recinto: 1, confirmar_capacidad: true, ...extra } });
  assert.equal(r.ok, true, r.error);
  return r.data.codigo as string;
};

before(async () => {
  if (!url) return;
  let deps: any;
  let shared: any;
  ({ pool, shared, deps, cerrar } = await abrirBase());
  animales = new AnimalsService(new AnimalsRepository(shared), shared);
  reproductores = new BreedingsService(new BreedingsRepository(deps), deps);
  partos = new BirthsService(new BirthsRepository(deps), deps);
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
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1),('G2',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'gazapo'),(1,'reproductora'),(1,'reproductor');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','gestacion_maternidad'),(2,'B','gestacion_maternidad');
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'J1',50),(2,2,'J2',50);`);
});

test('cada sexo tiene su numeración: UH01, UH02… y UM01…', opts, async () => {
  assert.equal(await alta('H'), 'UH01');
  assert.equal(await alta('H'), 'UH02');
  assert.equal(await alta('M'), 'UM01');
  assert.equal(await alta('H'), 'UH03');
});

test('la vista previa no reserva el número', opts, async () => {
  const previa = async () => ((await animales.nextCode({ farmId: 1, sexo: 'M' })) as any).data.codigo;
  assert.equal(await previa(), 'UM01');
  assert.equal(await previa(), 'UM01');
  assert.equal(await alta('M'), 'UM01');
  assert.equal(await previa(), 'UM02');
});

test('continúa desde el mayor código existente y cada granja numera aparte', opts, async () => {
  await pool.query(`INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_recinto) VALUES
    (1,'UM07','UM07','M',1),(1,'UH120','UH120','H',1),(2,'UM40','UM40','M',2)`);
  assert.equal(await alta('M'), 'UM08');
  assert.equal(await alta('H'), 'UH121');
  const otra: any = await animales.create({ farmId: 2, userId: 1, body: { sexo: 'M', id_recinto: 2 } });
  assert.equal(otra.data.codigo, 'UM41');
});

test('un número usado no se vuelve a asignar, aunque el animal ya no exista', opts, async () => {
  assert.equal(await alta('H'), 'UH01');
  assert.equal(await alta('H'), 'UH02');
  await pool.query(`UPDATE animales SET estado = 'baja_venta' WHERE codigo = 'UH01'`);
  await pool.query(`DELETE FROM animales WHERE codigo = 'UH02'`);
  assert.equal(await alta('H'), 'UH03');
});

test('altas simultáneas reciben códigos distintos', opts, async () => {
  const codigos = await Promise.all(Array.from({ length: 8 }, () => alta('H')));
  assert.deepEqual([...codigos].sort(), ['UH01', 'UH02', 'UH03', 'UH04', 'UH05', 'UH06', 'UH07', 'UH08']);
});

test('reproductoras, reproductores y crías reciben su código automático', opts, async () => {
  const h: any = await reproductores.createBreedingFemale({ farmId: 1, userId: 1, body: { id_recinto: 1, id_categoria: 2 } });
  const m: any = await reproductores.createBreedingMale({ farmId: 1, userId: 1, body: { id_recinto: 1 } });
  assert.deepEqual([h.data.codigo, m.data.codigo], ['UH01', 'UM01']);

  const p: any = await partos.register({ farmId: 1, userId: 1, body: { id_hembra: h.data.id, fecha: hoy, vivos_m: 2, vivos_h: 1 } });
  assert.equal(p.ok, true, p.error);
  const { rows } = await pool.query('SELECT codigo FROM animales WHERE id_parto_origen IS NOT NULL ORDER BY id');
  assert.deepEqual(rows.map((r) => r.codigo), ['UM02', 'UM03', 'UH02']);
});

test('el código escrito a mano se respeta para cargar históricos', opts, async () => {
  assert.equal(await alta('H', { codigo: 'uh 15' }), 'uh 15');
  assert.equal(await alta('H'), 'UH16');
});
