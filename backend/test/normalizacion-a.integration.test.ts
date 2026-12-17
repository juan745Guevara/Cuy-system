import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, schema, url } from './support/db';

/** #67 parte A: se quitan columnas sin uso y las tablas puente usan la pareja como clave. */
let pool: Pool;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  ({ pool, cerrar } = await abrirBase());
});

after(async () => {
  await cerrar?.();
});

const columnas = async (tabla: string) =>
  (await pool.query(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1`,
    [tabla],
  )).rows.map((r) => r.column_name);

const restricciones = async (tabla: string) =>
  (await pool.query(
    `SELECT conname, contype, pg_get_constraintdef(oid) AS def FROM pg_constraint
      WHERE conrelid = $1::regclass AND contype IN ('p','u') ORDER BY conname`,
    [tabla],
  )).rows.map((r) => `${r.contype} ${r.def}`);

const forma = async () => ({
  animales: (await columnas('animales')).includes('destino_descarte'),
  ventas: (await columnas('ventas')).includes('estado'),
  partos: (await columnas('partos')).includes('updated_at'),
  rangos: (await columnas('peso_rangos')).includes('updated_by'),
  ug: await restricciones('usuario_granjas'),
  eh: await restricciones('empadre_hembras'),
});

const esperada = {
  animales: false,
  ventas: false,
  partos: false,
  rangos: false,
  ug: ['p PRIMARY KEY (id_usuario, id_granja)'],
  eh: ['p PRIMARY KEY (id_empadre, id_hembra)'],
};

test('una base nueva ya tiene la forma normalizada', opts, async () => {
  assert.deepEqual(await forma(), esperada);
});

test('una base antigua se migra sin perder datos y la migración se puede repetir', opts, async () => {
  // Se reconstruye la forma anterior, con datos.
  await pool.query(`
    ALTER TABLE animales ADD COLUMN destino_descarte VARCHAR(100);
    ALTER TABLE ventas ADD COLUMN estado VARCHAR(20) DEFAULT 'registrada';
    ALTER TABLE partos ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
    ALTER TABLE peso_rangos ADD COLUMN updated_by INTEGER REFERENCES usuarios(id);
    ALTER TABLE usuario_granjas DROP CONSTRAINT usuario_granjas_pkey;
    ALTER TABLE usuario_granjas ADD COLUMN id SERIAL PRIMARY KEY;
    ALTER TABLE usuario_granjas ADD CONSTRAINT usuario_granjas_id_usuario_id_granja_key UNIQUE (id_usuario, id_granja);
    ALTER TABLE empadre_hembras DROP CONSTRAINT empadre_hembras_pkey;
    ALTER TABLE empadre_hembras ADD COLUMN id SERIAL PRIMARY KEY;
    ALTER TABLE empadre_hembras ADD CONSTRAINT empadre_hembras_id_empadre_id_hembra_key UNIQUE (id_empadre, id_hembra);
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre, id_especie) VALUES ('G', 1);
    INSERT INTO usuarios (nombre, email, password_hash, rol) VALUES ('U', 'u@x.pe', 'x', 'admin');
    INSERT INTO usuario_granjas (id_usuario, id_granja) VALUES (1, 1);
    INSERT INTO animales (id_granja, codigo, codigo_norm, sexo) VALUES (1,'M1','M1','M'), (1,'H1','H1','H');
    INSERT INTO empadres (id_granja, id_macho, fecha_empadre) VALUES (1, 1, '2026-01-10');
    INSERT INTO empadre_hembras (id_empadre, id_hembra, resultado) VALUES (1, 2, 'prenez');`);
  assert.notDeepEqual(await forma(), esperada);

  await pool.query(schema); // db:migrate al arrancar
  assert.deepEqual(await forma(), esperada);
  assert.deepEqual(
    (await pool.query('SELECT id_usuario, id_granja FROM usuario_granjas')).rows,
    [{ id_usuario: 1, id_granja: 1 }],
  );
  assert.deepEqual(
    (await pool.query('SELECT id_empadre, id_hembra, resultado FROM empadre_hembras')).rows,
    [{ id_empadre: 1, id_hembra: 2, resultado: 'prenez' }],
  );
  await assert.rejects(
    pool.query('INSERT INTO empadre_hembras (id_empadre, id_hembra) VALUES (1, 2)'),
    /duplicate key/,
  );

  await pool.query(schema); // repetirla no cambia nada
  assert.deepEqual(await forma(), esperada);
});
