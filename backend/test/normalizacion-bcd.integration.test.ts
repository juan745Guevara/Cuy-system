import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import { abrirBase, opts, schema, url } from './support/db';

/**
 * #67 partes B, C y D. Una base con la forma anterior se migra a la nueva sin perder datos:
 * lo derivado se calcula, los grupos repetidos pasan a tablas hijas y los nombres se unifican.
 */
const anterior = fs.readFileSync(path.join(__dirname, 'support/schema-parte-a.sql'), 'utf8');
let pool: Pool;
let cerrar: () => Promise<void>;
let nueva: string[];

const filas = async (sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows;

/** Tablas, columnas, restricciones, índices y secuencias, sin depender del orden de las columnas. */
const forma = async () =>
  (await filas(`
    SELECT 'columna ' || table_name || '.' || column_name || ' ' || data_type || ' '
           || COALESCE(character_maximum_length::text, numeric_precision || ',' || numeric_scale, '')
           || ' nulo=' || is_nullable || ' def=' || COALESCE(column_default, '') AS x
      FROM information_schema.columns WHERE table_schema = 'public'
    UNION ALL
    SELECT 'restriccion ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid)
      FROM pg_constraint WHERE connamespace = 'public'::regnamespace
    UNION ALL
    SELECT 'indice ' || indexdef FROM pg_indexes WHERE schemaname = 'public'
    UNION ALL
    SELECT 'secuencia ' || sequencename FROM pg_sequences WHERE schemaname = 'public'
    ORDER BY 1`)).map((r) => r.x as string);

/** Todo el contenido de la base, para comprobar que repetir la migración no cambia nada. */
const contenido = async () => {
  const tablas = (await filas(`SELECT tablename AS t FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`)).map((r) => r.t);
  const out: Record<string, unknown[]> = {};
  for (const t of tablas) out[t] = (await filas(`SELECT to_jsonb(x)::text AS x FROM ${t} x ORDER BY 1`)).map((r) => r.x);
  return out;
};

const migrados = async (entidad: string) =>
  (await filas(`SELECT antes FROM audit_log WHERE accion = 'migrar' AND entidad = $1 ORDER BY id`, [entidad])).map((r) => r.antes);

before(async () => {
  if (!url) return;
  ({ pool, cerrar } = await abrirBase());
  nueva = await forma();

  // Base con la forma anterior y los casos que ya se guardaron en ella.
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await pool.query(anterior);
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie,activa) VALUES ('G1',1,true),('G2',1,false);
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','empadre');
    INSERT INTO recintos (id_granja,id_area,codigo,activa) VALUES (1,1,'E-01',true),(1,1,'E-02',false);
    INSERT INTO razas (id_especie,nombre,activa) VALUES (1,'Perú',false);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'reproductora');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_jaula)
      VALUES (1,'UM01','UM01','M',1),(1,'UH01','UH01','H',1),(1,'UH02','UH02','H',1);
    INSERT INTO codigo_secuencias VALUES (1,'UM',1),(1,'UH',2);

    -- #1 lo registró el sistema actual: sus dos pesos ya están en pesajes. Se cerró dos veces.
    INSERT INTO empadres (id_granja,id_macho,id_jaula,fecha_empadre,peso_antes,peso_despues,cantidad_hembras,cantidad_prenadas,notas,created_by,created_at)
      VALUES (1,1,1,'2026-03-01',1250,1180,2,1,'lote A [cerrado] [cerrado]',1,'2026-03-01 08:00');
    INSERT INTO pesajes (id_granja,id_animal,fecha,peso_gramos,created_by,created_at) VALUES
      (1,1,'2026-03-01',1250,1,'2026-03-01 08:00'),
      (1,1,'2026-03-20',1180,1,'2026-03-20 09:00'),
      (1,1,'2026-05-05',1180,1,'2026-05-05 09:00');
    INSERT INTO movimientos (tipo,id_animal,id_jaula_origen,id_jaula_destino,fecha,motivo)
      VALUES ('relocate',1,1,2,'2026-03-20','Retorno macho tras empadre #1');
    -- #2 es antiguo: sus pesos no llegaron al historial y las cifras a mano no cuadran.
    INSERT INTO empadres (id_granja,id_macho,fecha_empadre,peso_antes,peso_despues,cantidad_hembras,cantidad_prenadas,notas)
      VALUES (1,1,'2025-06-01',900,900,5,5,' [cerrado]');
    -- #3 no tiene macho; #4 sigue abierto y no guardó pesos ni cifras.
    INSERT INTO empadres (id_granja,fecha_empadre,peso_antes,notas) VALUES (1,'2025-07-01',950,'sin macho');
    INSERT INTO empadres (id_granja,id_macho,fecha_empadre) VALUES (1,1,'2026-10-01');
    INSERT INTO empadre_hembras (id_empadre,id_hembra,resultado) VALUES
      (1,2,'prenez'),(1,3,'vacia'),(2,2,'prenez'),(4,2,'abierto');

    INSERT INTO partos (id_granja,id_hembra,id_empadre,fecha_parto,vivos_m,vivos_h,peso_m1,peso_m3,peso_h2)
      VALUES (1,2,1,'2026-05-08',4,1,120.5,118,110),(1,2,2,'2025-08-10',1,1,NULL,NULL,NULL),(1,3,NULL,'2025-09-10',2,0,NULL,NULL,NULL);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_parto_origen) VALUES
      (1,'C1','C1','M',1),(1,'C2','C2','M',1),(1,'C3','C3','M',1),(1,'C4','C4','M',1),(1,'C5','C5','H',1);
    -- Destete 1: cuatro machos y una hembra; la cuarta cría solo está en pesajes, pero el promedio la cuenta.
    INSERT INTO destetes (id_parto,fecha_destete,destetados_m,destetados_h,peso_promedio,id_jaula_m,peso_m1,peso_m2,peso_m3,peso_h1,created_at)
      VALUES (1,'2026-05-23',4,1,260,1,200,210,220,290,'2026-05-23 10:00');
    INSERT INTO pesajes (id_granja,id_animal,fecha,peso_gramos,created_at) VALUES
      (1,4,'2026-05-23',200,'2026-05-23 10:00'),(1,5,'2026-05-23',210,'2026-05-23 10:00'),
      (1,6,'2026-05-23',220,'2026-05-23 10:00'),(1,7,'2026-05-23',380,'2026-05-23 10:00'),
      (1,8,'2026-05-23',290,'2026-05-23 10:00'),(1,7,'2026-05-23',999,'2026-05-23 18:00');
    -- Destete 2: antiguo, un solo peso para toda la camada. Destete 3: promedio a mano que no cuadra.
    INSERT INTO destetes (id_parto,fecha_destete,destetados_m,peso_promedio) VALUES (2,'2025-08-25',1,245.5);
    INSERT INTO destetes (id_parto,fecha_destete,destetados_m,peso_promedio,peso_m1,peso_m2) VALUES (3,'2025-09-25',2,300,240,250);

    INSERT INTO conteos_inventario (id_granja,id_jaula,fecha,machos_contados,hembras_contadas,machos_sistema,hembras_sistema,peso_muestra1,peso_muestra3)
      VALUES (1,1,'2026-06-01',1,2,3,4,800,850.25);
    INSERT INTO mortalidad (id_granja,id_jaula,fecha,cantidad,tipo) VALUES (1,1,'2026-05-08',1,'neonatal');
    INSERT INTO mortalidad_animales (id_mortalidad,id_animal) VALUES (1,8);
    INSERT INTO tratamientos (id_granja,id_jaula,tipo,producto,fecha_inicio,duracion_dias,fecha_termino)
      VALUES (1,1,'preventivo','x','2026-01-01',5,'2026-01-06');
    INSERT INTO alerta_config (id_granja,tipo,dias,editado) VALUES (1,'destete_pendiente',20,true);
    INSERT INTO peso_rangos (id_granja,categoria,min,max) VALUES (1,'gazapo',55,255);
    INSERT INTO ranking_config (id_granja,peso_partos,peso_peso_nac,peso_peso_dest) VALUES (1,21,11,12);`);
  await pool.query(schema); // db:migrate al arrancar
});

after(async () => {
  await cerrar?.();
});

test('una base anterior queda con la misma forma que una nueva', opts, async () => {
  assert.deepEqual(await forma(), nueva);
});

test('ninguna restricción queda duplicada ni con el nombre de una columna vieja', opts, async () => {
  const { rows: repetidas } = await pool.query(`
    SELECT conrelid::regclass::text AS tabla, pg_get_constraintdef(oid) AS def
      FROM pg_constraint WHERE connamespace = 'public'::regnamespace
     GROUP BY 1, 2 HAVING COUNT(*) > 1`);
  assert.deepEqual(repetidas, []);
  const { rows: viejas } = await pool.query(`
    SELECT conname::text FROM pg_constraint
     WHERE connamespace = 'public'::regnamespace AND conname ~ 'jaula'`);
  assert.deepEqual(viejas, []);
});

test('repetir la migración no cambia nada', opts, async () => {
  const antes = await contenido();
  await pool.query(schema);
  assert.deepEqual(await contenido(), antes);
  assert.deepEqual(await forma(), nueva);
});

test('B: el cierre del empadre sale de las notas y pasa a su propia columna', opts, async () => {
  assert.deepEqual(await filas('SELECT id, estado, notas FROM empadres ORDER BY id'), [
    { id: 1, estado: 'cerrado', notas: 'lote A' },
    { id: 2, estado: 'cerrado', notas: null },
    { id: 3, estado: 'abierto', notas: 'sin macho' },
    { id: 4, estado: 'abierto', notas: null },
  ]);
  await assert.rejects(pool.query(`UPDATE empadres SET estado = 'otro' WHERE id = 4`), /check/);
});

test('B: los pesos del macho quedan solo en pesajes, sin duplicar los que ya estaban', opts, async () => {
  assert.deepEqual(
    await filas(`SELECT e.id, a.peso_gramos::float AS antes, a.fecha::text AS f_antes, d.peso_gramos::float AS despues, d.fecha::text AS f_despues
                   FROM empadres e LEFT JOIN pesajes a ON a.id = e.id_pesaje_antes LEFT JOIN pesajes d ON d.id = e.id_pesaje_despues
                  ORDER BY e.id`),
    [
      { id: 1, antes: 1250, f_antes: '2026-03-01', despues: 1180, f_despues: '2026-03-20' },
      { id: 2, antes: 900, f_antes: '2025-06-01', despues: 900, f_despues: '2025-06-01' },
      { id: 3, antes: null, f_antes: null, despues: null, f_despues: null },
      { id: 4, antes: null, f_antes: null, despues: null, f_despues: null },
    ],
  );
  const [{ n }] = await filas('SELECT COUNT(*)::int AS n FROM pesajes WHERE id_animal = 1');
  assert.equal(n, 5); // los 3 que había y los 2 del empadre antiguo
});

test('B: lo que no se puede recalcular queda en la auditoría', opts, async () => {
  assert.deepEqual(await migrados('empadre'), [
    [{ id: 3, peso_antes: 950, peso_despues: null }],
    [{ id: 2, cantidad_hembras: 5, cantidad_prenadas: 5 }],
  ]);
  assert.deepEqual(await migrados('destete'), [[{ id: 3, peso_promedio: 300 }]]);
});

test('C: los pesos de las crías y de las muestras pasan a una fila cada uno', opts, async () => {
  assert.deepEqual(
    await filas('SELECT id_parto, sexo, orden, peso_gramos::float AS peso FROM parto_pesos ORDER BY id_parto, sexo DESC, orden'),
    [
      { id_parto: 1, sexo: 'M', orden: 1, peso: 120.5 },
      { id_parto: 1, sexo: 'M', orden: 3, peso: 118 },
      { id_parto: 1, sexo: 'H', orden: 2, peso: 110 },
    ],
  );
  assert.deepEqual(
    await filas('SELECT id_destete, sexo, orden, peso_gramos::float AS peso FROM destete_pesos ORDER BY id_destete, sexo, orden'),
    [
      { id_destete: 1, sexo: 'H', orden: 1, peso: 290 },
      { id_destete: 1, sexo: 'M', orden: 1, peso: 200 },
      { id_destete: 1, sexo: 'M', orden: 2, peso: 210 },
      { id_destete: 1, sexo: 'M', orden: 3, peso: 220 },
      { id_destete: 1, sexo: 'M', orden: 4, peso: 380 },
      { id_destete: 2, sexo: 'X', orden: 1, peso: 245.5 },
      { id_destete: 3, sexo: 'M', orden: 1, peso: 240 },
      { id_destete: 3, sexo: 'M', orden: 2, peso: 250 },
    ],
  );
  // El promedio de la camada completa es el mismo que estaba guardado.
  assert.deepEqual(
    await filas('SELECT id_destete AS id, ROUND(AVG(peso_gramos), 2)::float AS prom FROM destete_pesos WHERE id_destete < 3 GROUP BY 1 ORDER BY 1'),
    [{ id: 1, prom: 260 }, { id: 2, prom: 245.5 }],
  );
  assert.deepEqual(await filas('SELECT id_conteo, orden, peso_gramos::float AS peso FROM conteo_pesos ORDER BY orden'), [
    { id_conteo: 1, orden: 1, peso: 800 },
    { id_conteo: 1, orden: 3, peso: 850.25 },
  ]);
});

test('D: las tablas y columnas renombradas conservan sus datos y sus identificadores', opts, async () => {
  assert.deepEqual(await filas('SELECT id, activo FROM granjas ORDER BY id'), [{ id: 1, activo: true }, { id: 2, activo: false }]);
  assert.deepEqual(await filas('SELECT codigo, activo FROM recintos ORDER BY id'), [{ codigo: 'E-01', activo: true }, { codigo: 'E-02', activo: false }]);
  assert.deepEqual(await filas('SELECT activo FROM razas'), [{ activo: false }]);
  assert.deepEqual(await filas(`SELECT id_recinto FROM animales WHERE codigo = 'UM01'`), [{ id_recinto: 1 }]);
  assert.deepEqual(await filas('SELECT id_recinto_origen AS o, id_recinto_destino AS d FROM movimientos'), [{ o: 1, d: 2 }]);
  assert.deepEqual(await filas('SELECT id_recinto, tipo FROM mortalidades'), [{ id_recinto: 1, tipo: 'neonatal' }]);
  assert.deepEqual(await filas('SELECT fecha::text FROM partos ORDER BY id LIMIT 1'), [{ fecha: '2026-05-08' }]);
  assert.deepEqual(await filas('SELECT id_recinto_m, fecha::text FROM destetes WHERE id = 1'), [{ id_recinto_m: 1, fecha: '2026-05-23' }]);
  assert.deepEqual(await filas('SELECT contados_m, contados_h, registrados_m, registrados_h FROM conteos_inventario'), [
    { contados_m: 1, contados_h: 2, registrados_m: 3, registrados_h: 4 },
  ]);
  assert.deepEqual(await filas(`SELECT dias FROM config_alertas WHERE tipo = 'destete_pendiente'`), [{ dias: 20 }]);
  assert.deepEqual(await filas('SELECT min_gramos, max_gramos FROM rangos_peso'), [{ min_gramos: 55, max_gramos: 255 }]);
  assert.deepEqual(
    await filas('SELECT ponderacion_partos::float AS a, ponderacion_peso_nacimiento::float AS b, ponderacion_peso_destete::float AS c FROM config_ranking'),
    [{ a: 21, b: 11, c: 12 }],
  );
  assert.deepEqual(await filas(`SELECT prefijo, ultimo FROM secuencias_codigo ORDER BY prefijo`), [{ prefijo: 'UH', ultimo: 2 }, { prefijo: 'UM', ultimo: 1 }]);
  // La numeración sigue donde iba.
  assert.deepEqual(await filas(`INSERT INTO mortalidades (id_granja, fecha, cantidad) VALUES (1, '2026-06-02', 1) RETURNING id`), [{ id: 2 }]);
});
