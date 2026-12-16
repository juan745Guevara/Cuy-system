import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { ProcesosRepository } from '../src/cuyes/infrastructure/persistence/procesos.repository';

/** Resumen de la vista de flujo (issue #12): contadores del mes de «hoy». */
const HOY = '2026-03-15';
let pool: Pool;
let procesos: ProcesosRepository;
let cerrar: () => Promise<void>;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  procesos = new ProcesosRepository(deps);
});

after(async () => {
  await cerrar?.();
});

/**
 * 2 reproductoras, 1 reproductor, 3 recrías y 1 animal en categoría descarte.
 * Hembras 1 y 2 quedaron preñadas en el empadre de febrero; la 1 ya parió (2 + 1 vivos).
 * Un parto de enero (otro mes) no debe contarse.
 */
beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'reproductora'),(1,'reproductor'),(1,'recria'),(1,'descarte');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria) VALUES
      (1,'H1','H1','H',1),(1,'H2','H2','H',1),(1,'M1','M1','M',2),
      (1,'R1','R1','H',3),(1,'R2','R2','M',3),(1,'R3','R3','H',3),(1,'D1','D1','M',4);
    INSERT INTO empadres (id_granja,id_macho,fecha_empadre) VALUES (1,3,'2026-01-05');
    INSERT INTO empadre_hembras (id_empadre,id_hembra,resultado) VALUES (1,1,'prenez'),(1,2,'prenez');
    INSERT INTO partos (id_granja,id_hembra,id_empadre,fecha_parto,vivos_m,vivos_h,muertos)
      VALUES (1,1,1,'2026-03-10',2,1,1),(1,2,NULL,'2026-01-02',3,0,0);`);
});

test('cuenta crías vivas, preñadas que aún no paren y reproductores por sexo', opts, async () => {
  const r: any = await procesos.resumenFases(1, HOY);
  assert.equal(r.mes, '2026-03');
  assert.deepEqual(r.fase_crianza, {
    nacimientos_mes: 3,
    destetes_mes: 0,
    mortalidad_mes: 0,
    crias_en_crianza: 3,
  });
  assert.deepEqual(
    [r.fase_reproduccion.reproductoras, r.fase_reproduccion.reproductores],
    [2, 1],
  );
  // La 1 parió después del empadre; la 2 solo tiene un parto anterior al empadre.
  assert.equal(r.fase_reproduccion.hembras_prenadas, 1);
  assert.equal(r.fase_reproduccion.partos_mes, 1);
  assert.equal(r.fase_reproduccion.empadres_mes, 0);
});

test('el mes sale de la fecha que se pasa, no de la base', opts, async () => {
  const enero: any = await procesos.resumenFases(1, '2026-01-31');
  assert.equal(enero.fase_crianza.nacimientos_mes, 3);
  assert.equal(enero.fase_reproduccion.partos_mes, 1);
  assert.equal(enero.fase_reproduccion.empadres_mes, 1);
});

test('una preñada que se vendió o murió ya no se cuenta', opts, async () => {
  await pool.query(`UPDATE animales SET estado = 'baja_venta' WHERE id = 2`);
  const r: any = await procesos.resumenFases(1, HOY);
  assert.equal(r.fase_reproduccion.hembras_prenadas, 0);
  assert.equal(r.fase_reproduccion.reproductoras, 1);
});
