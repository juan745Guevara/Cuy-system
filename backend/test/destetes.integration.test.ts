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

const viva = (id_animal: number, peso?: number) => ({ id_animal, destino: 'destetado', peso });
const muerta = (id_animal: number) => ({ id_animal, destino: 'muerto' });
const destetar = (extra = {}) =>
  service.register({
    farmId: 1,
    userId: 1,
    body: { id_parto: 1, fecha_destete: hoy, crias: [viva(2, 250), viva(3, 240)], ...extra },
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
  const r = await destetar({ crias: [muerta(2), viva(3)] });
  assert.equal(r.status, 409);
  assert.equal(r.campo, 'id_parto');
  assert.ok(r.destete_previo.fecha_destete);
  assert.deepEqual(await foto(), antes);
});

test('cada cría recibe su destino y su peso, y solo mueren las marcadas', opts, async () => {
  // Machos: C1 (2) y C3 (4). Hembras: C2 (3) y C4 (5).
  await pool.query(`INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_parto_origen)
    VALUES (1,'C3','C3','M',2,1),(1,'C4','C4','H',2,1)`);
  await pool.query(`INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','recria');
    INSERT INTO recintos (id_granja,id_area,codigo) VALUES (1,1,'J1'),(1,1,'J2'),(1,1,'J3');
    UPDATE animales SET id_jaula = 1`);
  const r = await destetar({
    crias: [viva(5, 260), muerta(3), viva(2, 310), muerta(4)], id_jaula_m: 2, id_jaula_h: 3,
  });
  assert.equal(r.status, 201);
  const { destetados_m, destetados_h, muertos, peso_m1, peso_m2, peso_h1 } = r.data;
  assert.deepEqual(
    [destetados_m, destetados_h, muertos, Number(peso_m1), peso_m2, Number(peso_h1), r.data.peso_promedio_destete],
    [1, 1, 2, 310, null, 260, 285],
  );
  const f = await foto();
  assert.deepEqual(f.animales.slice(1), [
    { id: 2, estado: 'activo', id_categoria: 1, id_jaula: 2 },
    { id: 3, estado: 'baja_muerte', id_categoria: 2, id_jaula: 1 },
    { id: 4, estado: 'baja_muerte', id_categoria: 2, id_jaula: 1 },
    { id: 5, estado: 'activo', id_categoria: 1, id_jaula: 3 },
  ]);
  assert.deepEqual(
    f.pesajes.map((p) => [p.id_animal, Number(p.peso_gramos)]).sort(),
    [[2, 310], [5, 260]],
  );
  assert.deepEqual(
    (await pool.query('SELECT id_animal FROM mortalidad_animales ORDER BY 1')).rows.map((m) => m.id_animal),
    [3, 4],
  );
  assert.deepEqual(f.mortalidad.map((m) => [m.cantidad, m.categoria]), [[2, 'gazapo']]);
});

test('no se guarda si una cría queda sin destino o no está disponible', opts, async () => {
  const antes = await foto();
  const falta = await destetar({ crias: [viva(2)] });
  assert.equal(falta.status, 409);
  assert.deepEqual(falta.sin_destino, ['C2']);

  const ajena = await destetar({ crias: [viva(2), viva(3), muerta(1)] });
  assert.equal(ajena.status, 409);
  assert.deepEqual(ajena.no_disponibles, [1]);
  assert.deepEqual(await foto(), antes);
});

test('rechaza destinos incompletos, repetidos o con pesos inválidos', opts, async () => {
  const antes = await foto();
  for (const crias of [
    undefined,
    [viva(2), { id_animal: 3 }],
    [viva(2), viva(2), viva(3)],
    [viva(2, -5), viva(3)],
    [viva(2, 25000), viva(3)],
    [{ ...muerta(2), peso: 200 }, viva(3)],
  ]) {
    const r = await destetar({ crias });
    assert.equal(r.status, 400);
    assert.equal(r.campo, 'crias');
  }
  assert.deepEqual(await foto(), antes);
});

test('una cría muerta antes del destete no se lista ni necesita destino', opts, async () => {
  await pool.query(`UPDATE animales SET estado = 'baja_muerte' WHERE id = 2`);
  const lista: any = await service.listPups(1, 1);
  assert.deepEqual(lista.data, [{ id: 3, codigo: 'C2', sexo: 'H' }]);
  const r = await destetar({ crias: [viva(3, 240)] });
  assert.equal(r.status, 201);
  assert.equal(r.data.muertos, 0);
});

test('el promedio cuenta a todas aunque haya más de tres por sexo', opts, async () => {
  await pool.query(`INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,id_parto_origen)
    VALUES (1,'C3','C3','M',2,1),(1,'C4','C4','M',2,1),(1,'C5','C5','M',2,1)`);
  const r = await destetar({ crias: [viva(2, 200), viva(3), viva(4, 200), viva(5, 200), viva(6, 400)] });
  assert.equal(r.data.peso_promedio_destete, 250);
  assert.equal(((await service.list(1)) as any).data[0].peso_promedio_destete, 250);
  assert.equal((await foto()).pesajes.length, 4);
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
