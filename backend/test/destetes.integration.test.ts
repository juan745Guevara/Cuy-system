import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, schema, url } from './support/db';
import { WeaningsService } from '../src/cuyes/application/weanings.service';
import { WeaningsRepository } from '../src/cuyes/infrastructure/persistence/weanings.repository';

const hoy = new Date().toISOString().slice(0, 10);
let pool: Pool;
let service: WeaningsService;
let cerrar: () => Promise<void>;

const destetar = (extra = {}) =>
  service.register({
    farmId: 1,
    userId: 1,
    body: { id_parto: 1, fecha_destete: hoy, destetados_m: 1, destetados_h: 1, peso_m1: 250, peso_h1: 240, ...extra },
  }) as any;

/** Todo lo que un segundo destete podría alterar. */
const foto = async () => {
  const q = async (sql: string) => (await pool.query(sql)).rows;
  return {
    destetes: await q('SELECT * FROM destetes ORDER BY id'),
    pesajes: await q('SELECT * FROM pesajes ORDER BY id'),
    mortalidad: await q('SELECT * FROM mortalidad ORDER BY id'),
    notas: await q('SELECT * FROM animal_particularidades ORDER BY id'),
    animales: await q('SELECT id, estado, id_categoria, id_jaula FROM animales ORDER BY id'),
  };
};

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  service = new WeaningsService(new WeaningsRepository(deps), deps);
});

after(async () => {
  await cerrar?.();
});

/** Una madre con un parto de hace 20 días y dos crías vivas. */
beforeEach(async () => {
  if (!url) return;
  await pool.query('CREATE UNIQUE INDEX IF NOT EXISTS destetes_id_parto_key ON destetes(id_parto)');
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'recria'),(1,'gazapo');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo) VALUES (1,'MADRE','MADRE','H');
    INSERT INTO partos (id_granja,id_hembra,fecha_parto,vivos_m,vivos_h) VALUES (1,1,CURRENT_DATE-20,1,1);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_parto_origen)
      VALUES (1,'C1','C1','M',2,1),(1,'C2','C2','H',2,1);`);
});

test('el segundo destete responde 409 y no cambia ningún dato', opts, async () => {
  assert.equal((await destetar()).status, 201);
  const antes = await foto();
  const r = await destetar({ destetados_m: 0, muertos: 1 });
  assert.equal(r.status, 409);
  assert.equal(r.campo, 'id_parto');
  assert.ok(r.destete_previo.fecha_destete);
  assert.deepEqual(await foto(), antes);
});

test('dos envíos simultáneos: solo uno se guarda', opts, async () => {
  const r = await Promise.all([destetar(), destetar()]);
  assert.deepEqual(r.map((x: any) => x.status).sort(), [201, 409]);
  const f = await foto();
  assert.equal(f.destetes.length, 1);
  assert.equal(f.pesajes.length, 2);
});

test('el bloqueo funciona aunque falte el índice único', opts, async () => {
  await pool.query('DROP INDEX destetes_id_parto_key');
  const r = await Promise.all([destetar(), destetar()]);
  assert.deepEqual(r.map((x: any) => x.status).sort(), [201, 409]);
});

test('la base también rechaza un destete repetido', opts, async () => {
  const insertar = () => pool.query('INSERT INTO destetes (id_parto, fecha_destete) VALUES (1, CURRENT_DATE)');
  await insertar();
  await assert.rejects(insertar, { code: '23505' });
});

test('la migración avisa de los duplicados antiguos sin borrarlos', opts, async () => {
  await pool.query(`DROP INDEX destetes_id_parto_key;
    INSERT INTO destetes (id_parto, fecha_destete) VALUES (1, CURRENT_DATE), (1, CURRENT_DATE)`);
  const avisos: string[] = [];
  const client = await pool.connect();
  const indice = async () =>
    (await client.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'destetes_id_parto_key'`)).rowCount;
  client.on('notice', (n: any) => n.severity === 'WARNING' && avisos.push(n.message));
  try {
    await client.query(schema);
    assert.match(avisos.join(), /Partos con más de un destete: #1\./);
    assert.equal((await client.query('SELECT * FROM destetes')).rowCount, 2);
    assert.equal(await indice(), 0);

    await client.query('DELETE FROM destetes WHERE id = 2');
    await client.query(schema);
    assert.equal(await indice(), 1);
  } finally {
    client.release();
  }
});
