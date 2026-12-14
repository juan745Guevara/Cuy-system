/**
 * Pruebas contra PostgreSQL. Borran y recrean el esquema, por eso solo se ejecutan con
 * TEST_DATABASE_URL y exigen que el nombre de la base contenga «test».
 */
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { PrismaClient } from '@prisma/client';
import { createSqlBridge } from '../src/shared/database/sql-bridge';
import { SalesService } from '../src/cuyes/application/sales.service';
import { SalesRepository } from '../src/cuyes/infrastructure/persistence/sales.repository';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { InventoryRepository } from '../src/cuyes/infrastructure/persistence/inventory.repository';
import { ReportsRepository } from '../src/cuyes/infrastructure/persistence/reports.repository';
import { ProcesosRepository } from '../src/cuyes/infrastructure/persistence/procesos.repository';
import { BreedingsRepository } from '../src/cuyes/infrastructure/persistence/breedings.repository';
import { WeaningsRepository } from '../src/cuyes/infrastructure/persistence/weanings.repository';
import { MortalityService } from '../src/platform/application/mortality.service';
import { MortalityRepository } from '../src/platform/infrastructure/persistence/mortality.repository';
import { AuditService } from '../src/platform/application/audit.service';
import { AuditRepository } from '../src/platform/infrastructure/persistence/audit.repository';
import { AnimalsRepository } from '../src/platform/infrastructure/persistence/animals.repository';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'define TEST_DATABASE_URL para ejecutarlas' };

if (url && !/test/i.test(new URL(url).pathname)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base cuyo nombre contenga «test»');
}

const hoy = new Date().toISOString().slice(0, 10);
const [anio, mes] = hoy.split('-').map(Number);
const FARM = 1;
const USER = 1;
let pool: Pool;
let prisma: PrismaClient;
let sales: SalesService;
let mortality: MortalityService;
let audit: AuditService;
let inventory: any;
let reports: ReportsRepository;
let procesos: ProcesosRepository;
let deps: any;
let n = 0;

const schema = fs.readFileSync(path.join(__dirname, '../database/schema.sql'), 'utf8');
const boleta = () => ({ tipo_comprobante: 'boleta', serie: 'B001', numero: String(++n) });
const vender = (id_animales: number[], extra = {}) =>
  sales.create({ farmId: FARM, userId: USER, body: { fecha: hoy, id_animales, ...boleta(), ...extra } }) as any;
const estados = async (ids: number[]) =>
  (await pool.query('SELECT estado FROM animales WHERE id = ANY($1) ORDER BY id', [ids])).rows.map((r) => r.estado);
const resumen = async () => ((await inventory.getMonthlySummary({ farmId: FARM, query: { anio, mes } })) as any).data;

before(async () => {
  if (!url) return;
  pool = new Pool({ connectionString: url });
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await pool.query(schema);
  prisma = new PrismaClient({ datasourceUrl: url });
  const writes = { write: async () => undefined };
  const shared: any = { db: createSqlBridge(prisma), audit: writes };
  deps = { toDeps: () => shared };
  sales = new SalesService(new SalesRepository(deps), deps);
  mortality = new MortalityService(new MortalityRepository(shared), shared);
  audit = new AuditService(new AuditRepository(prisma as any), shared);
  inventory = new InventoryService(new InventoryRepository(deps), deps);
  reports = new ReportsRepository(deps);
  procesos = new ProcesosRepository(deps);
});

after(async () => {
  await prisma?.$disconnect();
  await pool?.end();
});

/** Granja con 6 recrías y 4 reproductoras que ya estaban desde antes de este mes. */
beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'recria'),(1,'reproductora'),(1,'descarte'),(1,'gazapo');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_categoria,created_at)
      SELECT 1,'A'||i,'A'||i,'H',CASE WHEN i<=6 THEN 1 ELSE 2 END, NOW() - INTERVAL '90 days'
        FROM generate_series(1,10) i;`);
});

test('el esquema se puede aplicar dos veces', opts, async () => {
  await pool.query(schema);
});

test('vender 3 da de baja a 3 con un solo comprobante y el resumen cuadra', opts, async () => {
  const r = await vender([1, 2, 3], { precio: 60 });
  assert.equal(r.status, 201);
  assert.equal(r.data.cantidad, 3);
  assert.equal(r.data.categoria, 'recria');
  assert.equal(Number(r.data.precio), 60);
  assert.deepEqual(await estados([1, 2, 3, 4]), ['baja_venta', 'baja_venta', 'baja_venta', 'activo']);
  const m = await resumen();
  assert.equal(m.poblacion_inicial, 10);
  assert.equal(m.ventas, 3);
  assert.equal(m.poblacion_final, 7);
  assert.equal(m.continuidad_ok, true);
});

test('si un animal ya salió, no se guarda nada y el comprobante queda libre', opts, async () => {
  await vender([1]);
  const doc = boleta();
  const r = await vender([1, 2], doc);
  assert.equal(r.status, 409);
  assert.deepEqual(r.no_disponibles, [1]);
  assert.deepEqual(await estados([2]), ['activo']);
  assert.equal((await pool.query('SELECT * FROM ventas')).rowCount, 1);
  assert.equal((await vender([2], doc)).status, 201);
});

test('dos ventas simultáneas del mismo animal: solo una se guarda', opts, async () => {
  const r = await Promise.all([vender([4, 5]), vender([5, 4])]);
  assert.deepEqual(r.map((x: any) => x.status).sort(), [201, 409]);
  assert.equal((await pool.query('SELECT * FROM ventas')).rowCount, 1);
});

test('no vende animales de otra granja', opts, async () => {
  await pool.query(`INSERT INTO granjas (nombre,id_especie) VALUES ('Otra',1);
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo) VALUES (2,'Z','Z','M')`);
  assert.equal((await vender([11])).status, 409);
});

test('un lote mixto se reparte por categoría en los resúmenes', opts, async () => {
  const r = await vender([1, 2, 7]);
  assert.equal(r.data.categoria, null);
  const m = await resumen();
  const porCat = Object.fromEntries(m.ventas_por_categoria.map((x: any) => [x.categoria, x.ventas]));
  assert.deepEqual(porCat, { recria: 2, reproductora: 1 });
  const rep = await reports.getMonthlySales(FARM, anio, mes);
  assert.equal(rep.reduce((s: number, x: any) => s + x.n, 0), 3);
});

test('mortalidad de varios, incluido uno en descarte', opts, async () => {
  await pool.query(`UPDATE animales SET estado='descarte', fecha_baja=CURRENT_DATE, motivo_baja='Baja fertilidad' WHERE id=8`);
  const r: any = await mortality.create({ farmId: FARM, userId: USER, body: { fecha: hoy, id_animales: [1, 2, 8], causa: 'Salmonelosis' } });
  assert.equal(r.status, 201);
  assert.deepEqual(await estados([1, 2, 8]), ['baja_muerte', 'baja_muerte', 'baja_muerte']);
  assert.equal((await resumen()).continuidad_ok, true);

  const v: any = await audit.voidMortality({ farmId: FARM, userId: USER, id: String(r.data.id) as any, body: { motivo: 'error' } });
  assert.deepEqual([...v.data.animales_reactivados].sort(), [1, 2, 8]);
  assert.deepEqual(await estados([1, 2, 8]), ['activo', 'activo', 'descarte']);
  const { rows } = await pool.query('SELECT motivo_baja FROM animales WHERE id=8');
  assert.equal(rows[0].motivo_baja, 'Baja fertilidad');
});

test('anular una venta reactiva los animales y deja de sumar en todos los resúmenes', opts, async () => {
  const r = await vender([1, 2, 3], { precio: 90 });
  const v: any = await audit.voidSale({ farmId: FARM, userId: USER, id: String(r.data.id) as any, body: { motivo: 'error' } });
  assert.equal(v.ok, true);
  assert.equal(v.data.anulado, true);
  assert.deepEqual(await estados([1, 2, 3]), ['activo', 'activo', 'activo']);
  const m = await resumen();
  assert.deepEqual([m.ventas, m.poblacion_final, m.continuidad_ok], [0, 10, true]);
  assert.deepEqual(await reports.getMonthlySales(FARM, anio, mes), []);
  const f: any = await procesos.resumenFases(FARM);
  assert.equal(f.fase_ventas.cuyes_vendidos_mes, 0);
  assert.equal(Number(f.fase_ventas.ingresos_mes), 0);
  const otra: any = await audit.voidSale({ farmId: FARM, userId: USER, id: r.data.id, body: { motivo: 'x' } });
  assert.equal(otra.status, 409);
});

test('anular una venta antigua no reactiva un animal que volvió a venderse', opts, async () => {
  const primera = await vender([1]);
  await pool.query(`UPDATE animales SET estado='activo', fecha_baja=NULL WHERE id=1`); // código reutilizado
  await vender([1]);
  const v: any = await audit.voidSale({ farmId: FARM, userId: USER, id: primera.data.id, body: { motivo: 'x' } });
  assert.deepEqual(v.data.animales_reactivados, []);
  assert.deepEqual(await estados([1]), ['baja_venta']);
});

test('venta agrupada de descartes: se anula y vuelve a descarte', opts, async () => {
  await pool.query(`UPDATE animales SET estado='descarte', fecha_baja=CURRENT_DATE WHERE id IN (7,8)`);
  const r: any = await sales.sellDiscards({ farmId: FARM, userId: USER, body: { fecha: hoy, id_animales: [7, 8], ...boleta() } });
  assert.equal(r.data.registradas, 2);
  await audit.voidSale({ farmId: FARM, userId: USER, id: r.data.ventas[0].id, body: { motivo: 'x' } });
  assert.deepEqual(await estados([7, 8]), ['descarte', 'baja_venta']);
});

test('el historial y el listado muestran la venta en lote', opts, async () => {
  await vender([1, 2]);
  const historial = await new AnimalsRepository({ db: deps.toDeps().db } as any).getHistory(2);
  assert.equal(historial.filter((h: any) => h.tipo === 'venta').length, 1);
  const lista: any = await sales.list(FARM);
  assert.deepEqual(lista.data[0].animales, ['A1', 'A2']);
});

test('hembra muerta en empadre: una sola mortalidad aunque se repita', opts, async () => {
  const repo = new BreedingsRepository(deps);
  await repo.markFemaleDeceased({ farmId: FARM, hembraId: '9', fechaRes: hoy, userId: USER });
  await repo.markFemaleDeceased({ farmId: FARM, hembraId: '9', fechaRes: hoy, userId: USER });
  assert.equal((await pool.query('SELECT * FROM mortalidad')).rowCount, 1);
  assert.equal((await resumen()).continuidad_ok, true);
});

test('muertos al destete: la mortalidad queda ligada a la cría', opts, async () => {
  await pool.query(`INSERT INTO partos (id_granja,id_hembra,fecha_parto,vivos_h) VALUES (1,9,CURRENT_DATE - 20,2);
    UPDATE animales SET id_parto_origen=1, id_categoria=4 WHERE id IN (1,2)`);
  await new WeaningsRepository(deps).createWeaning({
    farmId: FARM, userId: USER, parto: { id_hembra: 9 }, data: { id_parto: 1, fecha_destete: hoy, dm: 0, dh: 1, mu: 1 },
  });
  assert.equal((await pool.query('SELECT * FROM mortalidad_animales')).rowCount, 1);
  assert.deepEqual((await estados([1, 2])).sort(), ['activo', 'baja_muerte']);
  assert.equal((await resumen()).mortalidad, 1);
});

test('la migración completa el detalle de ventas individuales antiguas', opts, async () => {
  await pool.query(`INSERT INTO ventas (id_granja,id_animal,fecha,cantidad) VALUES (1,3,CURRENT_DATE,1);
    UPDATE animales SET estado='baja_venta', fecha_baja=CURRENT_DATE WHERE id=3`);
  await pool.query(schema);
  const v: any = await audit.voidSale({ farmId: FARM, userId: USER, id: 1, body: { motivo: 'x' } });
  assert.deepEqual(v.data.animales_reactivados, [3]);
});
