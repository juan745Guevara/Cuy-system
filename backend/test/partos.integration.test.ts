import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import { abrirBase, opts, url } from './support/db';
import { BirthsService } from '../src/cuyes/application/births.service';
import { BirthsRepository } from '../src/cuyes/infrastructure/persistence/births.repository';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { InventoryRepository } from '../src/cuyes/infrastructure/persistence/inventory.repository';
import { AlertsRepository } from '../src/cuyes/infrastructure/persistence/alerts.repository';
import { ReportsRepository } from '../src/cuyes/infrastructure/persistence/reports.repository';
import { AuditService } from '../src/platform/application/audit.service';
import { AuditRepository } from '../src/platform/infrastructure/persistence/audit.repository';

const hoy = new Date().toISOString().slice(0, 10);
const [anio, mes] = hoy.split('-').map(Number);
let pool: Pool;
let births: BirthsService;
let inventory: InventoryService;
let alerts: AlertsRepository;
let reports: ReportsRepository;
let audit: AuditService;
let cerrar: () => Promise<void>;

const parir = (extra = {}) =>
  births.register({ farmId: 1, userId: 1, body: { id_hembra: 1, fecha: hoy, ...extra } }) as any;
const resumen = async () =>
  ((await inventory.getMonthlySummary({ farmId: 1, query: { anio, mes } as any })) as any).data;
const mortalidad = async () => (await pool.query('SELECT * FROM mortalidades ORDER BY id')).rows;

before(async () => {
  if (!url) return;
  let deps: any;
  let shared: any;
  let prisma: any;
  ({ pool, prisma, shared, deps, cerrar } = await abrirBase());
  births = new BirthsService(new BirthsRepository(deps), deps);
  inventory = new InventoryService(new InventoryRepository(deps), deps);
  alerts = new AlertsRepository(deps);
  reports = new ReportsRepository(deps);
  audit = new AuditService(new AuditRepository(prisma), shared);
});

after(async () => {
  await cerrar?.();
});

/** Una madre de raza Perú en la jaula J1, en la granja desde hace 90 días. */
beforeEach(async () => {
  if (!url) return;
  await pool.query('TRUNCATE usuarios, especies, granjas RESTART IDENTITY CASCADE');
  await pool.query(`
    INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES ('t','t@test','x','admin');
    INSERT INTO especies (nombre) VALUES ('cuyes');
    INSERT INTO granjas (nombre,id_especie) VALUES ('G',1);
    INSERT INTO categorias (id_especie,nombre) VALUES (1,'gazapo'),(1,'reproductora');
    INSERT INTO razas (id_especie,nombre) VALUES (1,'Peru');
    INSERT INTO areas (id_granja,nombre,proposito) VALUES (1,'A','reproduccion');
    INSERT INTO recintos (id_granja,id_area,codigo) VALUES (1,1,'J1');
    INSERT INTO animales (id_granja,codigo,codigo_norm,sexo,id_raza,id_categoria,id_recinto,created_at)
      VALUES (1,'MADRE','MADRE','H',1,2,1,NOW() - INTERVAL '90 days');`);
});

test('cada peso al nacer queda en su cría y la camada conserva su lugar', opts, async () => {
  // El segundo macho no se pesó: el tercero sigue siendo el tercero.
  const r = await parir({ vivos_m: 4, vivos_h: 1, pesos_m: [120, null, '118.5', 90], pesos_h: [110] });
  assert.equal(r.status, 201);
  assert.equal(r.data.peso_promedio_nacimiento, 109.63);
  const [fila] = ((await births.list(1)) as any).data;
  assert.deepEqual(fila.pesos.map((p: any) => [p.sexo, p.orden, p.peso_gramos]), [['M', 1, 120], ['M', 3, 118.5], ['M', 4, 90], ['H', 1, 110]]);
  assert.equal(fila.peso_promedio_nacimiento, 109.63);
  const { rows } = await pool.query(
    `SELECT a.codigo, p.peso_gramos::float AS peso FROM animales a LEFT JOIN pesajes p ON p.id_animal = a.id
      WHERE a.id_parto_origen = 1 ORDER BY a.sexo DESC, a.id`);
  assert.deepEqual(rows.map((x) => x.peso), [120, null, 118.5, 90, 110]);
});

test('un peso de cría que no es mayor que cero responde 400 y no guarda el parto', opts, async () => {
  for (const [extra, campo, posicion] of [
    [{ pesos_m: [100, 0] }, 'pesos_m', 2],
    [{ pesos_h: ['abc'] }, 'pesos_h', 1],
    [{ pesos_m: 120 }, 'pesos_m', 1],
  ] as const) {
    const r = await parir({ vivos_m: 2, vivos_h: 1, ...extra });
    assert.deepEqual([r.status, r.campo, r.posicion], [400, campo, posicion]);
  }
  assert.equal((await pool.query('SELECT * FROM partos')).rowCount, 0);
});

test('los nacidos muertos crean su mortalidad y el balance cuadra', opts, async () => {
  assert.equal((await parir({ vivos_m: 1, vivos_h: 1, muertos: 2 })).status, 201);
  const [m, ...resto] = await mortalidad();
  assert.equal(resto.length, 0);
  assert.deepEqual(
    [m.tipo, m.categoria, m.cantidad, m.id_recinto, m.clasificacion, m.id_animal, m.causa],
    ['neonatal', 'gazapo', 2, 1, 'Peru', null, 'Nacidos muertos (parto #1)'],
  );
  const r = await resumen();
  assert.deepEqual(
    [r.nacimientos, r.nacimientos_m, r.nacimientos_h, r.nacimientos_muertos, r.mortalidad, r.poblacion_final],
    [4, 1, 1, 2, 2, 3],
  );
  assert.equal(r.continuidad_ok, true);
});

test('todos los reportes cuentan los nacimientos igual', opts, async () => {
  await parir({ vivos_m: 1, muertos: 2 });
  const consolidado: any = await inventory.getConsolidated({
    userFarms: [{ id: 1 }] as any, query: { anio, mes } as any,
  });
  assert.equal(consolidado.data.total.nacimientos, 3);
  assert.equal(await reports.getMonthlyBirths(1, anio, mes), 3);
  const metricas = await reports.getFarmMetrics(1, anio, mes, ' AND EXTRACT(MONTH FROM {{col}})=$3');
  assert.deepEqual([metricas.nacimientos, metricas.mortalidad], [3, 2]);
});

test('una camada que nació toda muerta se registra y no genera alerta de destete', opts, async () => {
  const r = await parir({ muertos: 3 });
  assert.equal(r.status, 201);
  assert.deepEqual(r.data.gazapos, []);
  assert.deepEqual(await alerts.findPendingWeanings(1), []);
  assert.equal((await resumen()).continuidad_ok, true);
});

test('la alerta de destete sigue para las camadas con crías y termina si mueren todas', opts, async () => {
  await parir({ vivos_h: 1 });
  assert.deepEqual(await mortalidad(), []);
  assert.equal((await alerts.findPendingWeanings(1)).length, 1);
  await pool.query(`UPDATE animales SET estado = 'baja_muerte' WHERE id_parto_origen = 1`);
  assert.equal((await alerts.findPendingWeanings(1)).length, 0);
});

test('el balance cuadra en partos antiguos y al anular la mortalidad neonatal', opts, async () => {
  await pool.query(`INSERT INTO partos (id_granja,id_hembra,fecha,muertos) VALUES (1,1,CURRENT_DATE,5)`);
  assert.deepEqual([(await resumen()).nacimientos, (await resumen()).continuidad_ok], [0, true]);

  await parir({ vivos_m: 1, muertos: 2 });
  const [m] = await mortalidad();
  const v: any = await audit.voidMortality({ farmId: 1, userId: 1, id: m.id, body: { motivo: 'error' } });
  assert.equal(v.ok, true);
  const r = await resumen();
  assert.deepEqual([r.nacimientos, r.mortalidad, r.continuidad_ok], [1, 0, true]);
});

test('si el parto falla, tampoco queda la mortalidad', opts, async () => {
  // La cría no se puede guardar (restricción temporal): el parto falla después de anotar la mortalidad.
  await pool.query(`ALTER TABLE animales ADD CONSTRAINT prueba_sin_crias CHECK (id_parto_origen IS NULL) NOT VALID`);
  try {
    await assert.rejects(parir({ vivos_m: 1, muertos: 1 }));
  } finally {
    await pool.query('ALTER TABLE animales DROP CONSTRAINT prueba_sin_crias');
  }
  assert.deepEqual(await mortalidad(), []);
  assert.equal((await pool.query('SELECT * FROM partos')).rowCount, 0);
});
