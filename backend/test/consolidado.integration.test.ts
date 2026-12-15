import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { InventoryRepository } from '../src/cuyes/infrastructure/persistence/inventory.repository';
import { ReportsService } from '../src/cuyes/application/reports.service';
import { ReportsRepository } from '../src/cuyes/infrastructure/persistence/reports.repository';

let pool: Pool;
let inventario: InventoryService;
let reportes: ReportsService;
let cerrar: () => Promise<void>;

// Granjas del usuario como las entrega el login: 1 y 2 de cuyes, 3 de conejos.
const granjas = [
  { id: 1, nombre: 'Cuyes A', id_especie: 1, especie: 'cuyes', ubicacion: null },
  { id: 2, nombre: 'Cuyes B', id_especie: 1, especie: 'cuyes', ubicacion: null },
  { id: 3, nombre: 'Conejos', id_especie: 2, especie: 'conejos', ubicacion: null },
];
const consolidado = async (query: Record<string, string> = {}) =>
  (await inventario.getConsolidated({ userFarms: granjas, query })) as any;

before(async () => {
  if (!url) return;
  let deps: any;
  ({ pool, deps, cerrar } = await abrirBase());
  inventario = new InventoryService(new InventoryRepository(deps), deps);
  reportes = new ReportsService(new ReportsRepository(deps));
});

after(async () => {
  await cerrar?.();
});

beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','superadmin');
    INSERT INTO especies (nombre) VALUES ('cuyes'),('conejos');
    INSERT INTO granjas (nombre,id_especie) VALUES ('Cuyes A',1),('Cuyes B',1),('Conejos',2);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo) VALUES
      (1,'UH01','UH01','H'),(1,'UH02','UH02','H'),(2,'UM01','UM01','M'),(3,'C01','C01','H');`);
});

test('sin filtro muestra todas las granjas y las especies para elegir', opts, async () => {
  const r = await consolidado();
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.data.granjas.map((g: any) => g.nombre), ['Conejos', 'Cuyes A', 'Cuyes B']);
  assert.deepEqual(r.data.especies, [{ id: 2, nombre: 'conejos' }, { id: 1, nombre: 'cuyes' }]);
  assert.equal(r.data.total.poblacion, 4);
});

test('el filtro por especie deja solo sus granjas y sus totales', opts, async () => {
  const r = await consolidado({ id_especie: '1' });
  assert.deepEqual(r.data.granjas.map((g: any) => [g.id, g.id_especie, g.poblacion]), [[1, 1, 2], [2, 1, 1]]);
  assert.equal(r.data.total.poblacion, 3);
  assert.deepEqual(r.data.por_especie.map((e: any) => e.especie), ['cuyes']);
  // El selector sigue ofreciendo todas las especies.
  assert.equal(r.data.especies.length, 2);
});

test('una especie inválida responde 400', opts, async () => {
  for (const id_especie of ['abc', '0', '-1']) {
    const r = await consolidado({ id_especie });
    assert.equal(r.status, 400, id_especie);
  }
});

test('el Excel del consolidado respeta el filtro por especie', opts, async () => {
  const user = { id: 1, rol: 'superadmin' };
  const todas: any = await reportes.exportConsolidated({ user, query: { anio: '2026' } });
  const conejos: any = await reportes.exportConsolidated({ user, query: { anio: '2026', id_especie: '2' } });
  assert.equal(todas.ok, true, todas.error);
  assert.equal(conejos.ok, true, conejos.error);
  const ExcelJS = (await import('exceljs')).default;
  const filas = async (buffer: any) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const nombres: string[] = [];
    wb.worksheets[0].eachRow((row) => nombres.push(String(row.getCell(1).value ?? '')));
    return nombres;
  };
  const nombresTodas = await filas(todas.data.buffer);
  const nombresConejos = await filas(conejos.data.buffer);
  assert.ok(nombresTodas.includes('Cuyes A') && nombresTodas.includes('Conejos'));
  assert.ok(nombresConejos.includes('Conejos'));
  assert.ok(!nombresConejos.includes('Cuyes A') && !nombresConejos.includes('Cuyes B'));
});
