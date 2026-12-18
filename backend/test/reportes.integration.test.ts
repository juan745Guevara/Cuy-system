import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { ReportsService, filtrosListaAnimales } from '../src/cuyes/application/reports.service';
import { ReportsRepository } from '../src/cuyes/infrastructure/persistence/reports.repository';

const anio = new Date().getFullYear();
let pool: Pool;
let reports: ReportsService;
let repo: ReportsRepository;
let cerrar: () => Promise<void>;

const libro = async (r: any) => {
  assert.equal(r.ok, true, r.error);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(r.data.buffer);
  return wb;
};
const codigos = async (query: Record<string, string>) =>
  (await repo.listAnimalsForExport(1, filtrosListaAnimales(query))).map((a: any) => a.codigo);

/** Dos jaulas; tres activos (H1, H2, M1) y un macho muerto (M2). */
before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  repo = new ReportsRepository(deps);
  reports = new ReportsService(repo);
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO usuario_granjas (id_granja,id_usuario) VALUES (1,1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'reproductora'),(1,'reproductor');
    INSERT INTO razas (id_especie,nombre) VALUES (1,'Peru');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','reproduccion');
    INSERT INTO recintos (id_granja,id_area,codigo) VALUES (1,1,'J1'),(1,1,'J2');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_raza,id_categoria,id_recinto,estado) VALUES
      (1,'H1','H1','H',1,1,1,'activo'),
      (1,'H2','H2','H',1,1,2,'activo'),
      (1,'M1','M1','M',1,2,1,'activo'),
      (1,'M2','M2','M',1,2,2,'baja_muerte');`);
});

after(async () => {
  await cerrar?.();
});

test('el Excel de animales respeta sexo, jaula, búsqueda y estado', opts, async () => {
  assert.deepEqual(await codigos({}), ['H1', 'H2', 'M1']);
  assert.deepEqual(await codigos({ estado: 'todos' }), ['H1', 'H2', 'M1', 'M2']);
  assert.deepEqual(await codigos({ sexo: 'H' }), ['H1', 'H2']);
  assert.deepEqual(await codigos({ id_recinto: '1' }), ['H1', 'M1']);
  assert.deepEqual(await codigos({ q: 'h 2' }), ['H2']);
  assert.deepEqual(await codigos({ estado: 'baja_muerte', sexo: 'M' }), ['M2']);

  const wb = await libro(await reports.exportAnimals({ farmId: 1, query: { sexo: 'H' } }));
  const filas = wb.worksheets[0].getColumn(1).values.filter((v) => v === 'H1' || v === 'H2' || v === 'M1');
  assert.deepEqual(filas, ['H1', 'H2']);
});

test('sin animales que cumplan los filtros responde 400 en español', opts, async () => {
  const r: any = await reports.exportAnimals({ farmId: 1, query: { q: 'ZZZ' } });
  assert.equal(r.ok, false);
  assert.equal(r.status, 400);
  assert.match(r.error, /No hay animales/);
});

test('el inventario exporta un mes o el año completo', opts, async () => {
  const mes = await libro(await reports.exportMonthlyInventory({ farmId: 1, query: { anio: String(anio), mes: '3' } }));
  assert.equal(mes.worksheets.length, 1);
  const anual = await libro(await reports.exportMonthlyInventory({ farmId: 1, query: { anio: String(anio) } }));
  assert.equal(anual.worksheets.length, 12);
});

test('los registros de hembras, machos y el consolidado generan su archivo', opts, async () => {
  await libro(await reports.exportFemales({ farmId: 1, query: {} }));
  await libro(await reports.exportMales(1));
  await libro(
    await reports.exportConsolidated({ user: { id: 1, rol: 'admin' }, query: { anio: String(anio) } }),
  );
});

test('las fichas muestran los pesos y los conteos calculados (#67)', opts, async () => {
  await pool.query(`
    INSERT INTO pesajes (id_granja,id_animal,fecha,peso_gramos) VALUES (1,3,'2026-01-05',1250.5),(1,3,'2026-01-25',1180);
    INSERT INTO empadres (id_granja,id_macho,fecha,id_pesaje_antes,id_pesaje_despues) VALUES (1,3,'2026-01-05',1,2);
    INSERT INTO empadre_hembras (id_empadre,id_hembra,resultado) VALUES (1,1,'prenez'),(1,2,'abierto');
    INSERT INTO partos (id_granja,id_hembra,id_empadre,fecha,vivos_m,vivos_h,muertos) VALUES (1,1,1,'2026-03-10',4,1,1);
    INSERT INTO parto_pesos VALUES (1,'M',1,120),(1,'M',3,118),(1,'H',1,110);
    INSERT INTO destetes (id_parto,fecha,destetados_m,destetados_h) VALUES (1,'2026-03-25',4,1);
    INSERT INTO destete_pesos VALUES (1,'M',1,200),(1,'M',2,210),(1,'M',3,220),(1,'M',4,380),(1,'H',1,290);`);
  const fila = (wb: ExcelJS.Workbook, n: number) => (wb.worksheets[0].getRow(n).values as unknown[]).slice(1);

  const hembras = await libro(await reports.exportFemales({ farmId: 1, query: { id_animal: '1' } }));
  assert.deepEqual(fila(hembras, 7), [
    1, 'M1', '2026-01-05', '2026-03-10', 5, 1, 120, '', 118, 110, '', '', 116,
    '2026-03-25', 5, 0, 200, 210, 220, 290, '', '', 260,
  ]);
  const machos = await libro(await reports.exportMales(1));
  assert.deepEqual(fila(machos, 7), [1, '2026-01-05', 'H1, H2', 2, 1, 5, 4, 1, 1250.5, 1180]);
});

test('cada Excel indica en su encabezado la granja y la especie (NUC-37)', opts, async () => {
  const fila3 = (wb: ExcelJS.Workbook) => String(wb.worksheets[0].getCell('A3').value);
  const deUnaGranja = [
    await reports.exportAnimals({ farmId: 1, query: {} }),
    await reports.exportFemales({ farmId: 1, query: {} }),
    await reports.exportMales(1),
    await reports.exportMonthlyInventory({ farmId: 1, query: { anio: String(anio), mes: '3' } }),
  ];
  for (const r of deUnaGranja) assert.equal(fila3(await libro(r)), 'Granja: G · Especie: Cuyes');

  const inv = await libro(await reports.exportMonthlyInventory({ farmId: 1, query: { anio: String(anio), mes: '3' } }));
  assert.equal(inv.worksheets[0].getCell('A4').value, `MES MARZO ${anio}`);

  const todas = await libro(await reports.exportConsolidated({ user: { id: 1, rol: 'admin' }, query: { anio: String(anio) } }));
  assert.equal(fila3(todas), 'Granjas: 1 (las de su acceso) · Especie: Todas');
  const cuyes = await libro(
    await reports.exportConsolidated({ user: { id: 1, rol: 'admin' }, query: { anio: String(anio), id_especie: '1' } }),
  );
  assert.equal(fila3(cuyes), 'Granjas: 1 (las de su acceso) · Especie: Cuyes');
});
