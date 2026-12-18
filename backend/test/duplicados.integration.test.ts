import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';
import { CatalogsService } from '../src/cuyes/application/catalogs.service';
import { CatalogsRepository } from '../src/cuyes/infrastructure/persistence/catalogs.repository';

let pool: Pool;
let shared: any;
let reproductores: BreedingsService;
let catalogos: CatalogsService;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  let deps: any;
  let prisma: any;
  ({ pool, shared, deps, prisma, cerrar } = await abrirBase());
  shared.prisma = prisma; // razas y categorías se guardan con el modelo de Prisma (duplicado = P2002)
  reproductores = new BreedingsService(new BreedingsRepository(deps), deps);
  catalogos = new CatalogsService(new CatalogsRepository(deps), deps);
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'reproductora'),(1,'reproductor');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','empadre');
    INSERT INTO recintos (id_granja,id_area,codigo,capacidad_maxima) VALUES (1,1,'J1',20);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_recinto) VALUES (1,'UM05','UM05','M',1);`);
});

after(async () => {
  await cerrar?.();
});

const duplicar = (sql: string) => `INSERT INTO animales (id_granja,codigo,codigo_norm,sexo) VALUES (1,'UM05','UM05','M')${sql}`;

test('el puente SQL entrega el código de PostgreSQL ante una clave duplicada', opts, async () => {
  await assert.rejects(shared.db.query(duplicar('')), (err: any) => err.code === '23505');
  // También dentro de una transacción.
  const client = await shared.db.connect();
  await client.query('BEGIN');
  await assert.rejects(client.query(duplicar('')), (err: any) => err.code === '23505');
  await client.query('ROLLBACK');
  client.release();
});

test('un código repetido de reproductor responde 409 e indica qué animal lo tiene', opts, async () => {
  for (const crear of [
    (body: any) => reproductores.createBreedingMale({ farmId: 1, userId: 1, body }),
    (body: any) => reproductores.createBreedingFemale({ farmId: 1, userId: 1, body }),
  ]) {
    const r: any = await crear({ codigo: 'um 05', id_recinto: 1 });
    assert.equal(r.ok, false);
    assert.equal(r.status, 409);
    assert.match(r.error, /UM05 ya está usado en la granja por un macho \(activo\)/);
    assert.equal(r.animal.codigo, 'UM05');
  }
});

test('una raza o categoría repetida responde 409', opts, async () => {
  assert.equal(((await catalogos.createBreed({ farmId: 1, userId: 1, body: { nombre: 'Perú' } })) as any).ok, true);
  const raza: any = await catalogos.createBreed({ farmId: 1, userId: 1, body: { nombre: 'Perú' } });
  assert.deepEqual([raza.status, raza.error], [409, 'Ya existe una raza con ese nombre']);

  assert.equal(((await catalogos.createCategory({ farmId: 1, userId: 1, body: { nombre: 'recria' } })) as any).ok, true);
  const cat: any = await catalogos.createCategory({ farmId: 1, userId: 1, body: { nombre: 'recria' } });
  assert.deepEqual([cat.status, cat.error], [409, 'Ya existe una categoría con ese nombre']);
});
