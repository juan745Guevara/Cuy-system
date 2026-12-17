/**
 * Reglas de negocio con repositorios falsos (RNF-21): no necesitan base de datos.
 * Las cifras y las fechas salen de las planillas reales de la unidad (issue #13).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidDateStr } from '../src/shared/utils/helpers';
import { SalesService } from '../src/cuyes/application/sales.service';
import { MortalityService } from '../src/platform/application/mortality.service';
import { BirthsService } from '../src/cuyes/application/births.service';
import { WeaningsService } from '../src/cuyes/application/weanings.service';
import { BreedingsService } from '../src/cuyes/application/breedings.service';
import { InventoryService } from '../src/cuyes/application/inventory.service';
import { MovementsService } from '../src/cuyes/application/movements.service';
import { WeighingsService } from '../src/platform/application/weighings.service';
import { cuyesAreaRules } from '../src/shared/species/cuyes/cuyes-area-rules';

const hoy = new Date().toISOString().slice(0, 10);
const manana = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const auditados: any[] = [];
const deps: any = { toDeps: () => ({ audit: { write: async (e: any) => auditados.push(e) }, areaRules: cuyesAreaRules }) };
const comprobante = { tipo_comprobante: 'boleta', serie: 'B001', numero: '1' };

/** Repositorio falso: registra cada llamada y responde lo indicado. */
function falso(respuestas: Record<string, (...args: any[]) => any>) {
  const llamadas: Record<string, any[][]> = {};
  const repo: any = new Proxy({}, {
    get: (_t, nombre: string) => async (...args: any[]) => {
      (llamadas[nombre] ||= []).push(args);
      if (!respuestas[nombre]) throw new Error(`no se esperaba ${nombre}`);
      return respuestas[nombre](...args);
    },
  });
  return { repo, llamadas };
}

/* ----------------------------- Fechas ----------------------------- */

test('rechaza las fechas imposibles encontradas en los Excel', () => {
  // 27/20/2025, 29/2/2025, 09/10/205 y 28/112025, escritas como las recibe la API.
  for (const f of ['2025-20-27', '2025-02-29', '205-10-09', '2025-112-28', '28/11/2025', '']) {
    assert.equal(isValidDateStr(f), false, f);
  }
  for (const f of ['2025-11-28', '2024-02-29']) assert.equal(isValidDateStr(f), true, f);
});

test('ningún registro acepta una fecha imposible ni futura, y no llega a guardarse', async () => {
  const { repo, llamadas } = falso({});
  // Los pesajes leen los rangos de peso antes de validar; leer no guarda nada.
  const { repo: repoPesajes, llamadas: llamadasPesajes } = falso({ getRangeRows: () => [{ categoria: 'default', min: 100, max: 3000 }] });
  const casos: [string, (fecha: string) => Promise<any>][] = [
    ['venta', (fecha) => new SalesService(repo, deps).create({ farmId: 1, userId: 1, body: { fecha, id_animales: [1], ...comprobante } })],
    ['mortalidad', (fecha) => new MortalityService(repo, deps.toDeps()).create({ farmId: 1, userId: 1, body: { fecha, id_animales: [1] } })],
    ['parto', (fecha) => new BirthsService(repo, deps).register({ farmId: 1, userId: 1, body: { id_hembra: 1, fecha_parto: fecha, vivos_m: 1 } })],
    ['destete', (fecha) => new WeaningsService(repo, deps).register({ farmId: 1, userId: 1, body: { id_parto: 1, fecha_destete: fecha, crias: [] } })],
    ['empadre', (fecha) => new BreedingsService(repo, deps).createBreeding({ farmId: 1, userId: 1, body: { fecha_empadre: fecha, hembras: [1] } })],
    ['traslado', (fecha) => new MovementsService(repo, deps).relocate({ farmId: 1, userId: 1, body: { fecha, id_jaula_destino: 1, ids_animales: [1] } })],
    ['transferencia', (fecha) => new MovementsService(repo, deps).transfer({ farmId: 1, userId: 1, user: { rol: 'superadmin' }, userFarms: [], body: { fecha, id_granja_destino: 2, id_jaula_destino: 1, ids_animales: [1], motivo: 'venta a otra granja' } })],
    ['pesaje', (fecha) => new WeighingsService(repoPesajes, deps.toDeps()).create({ farmId: 1, userId: 1, body: { id_animal: 1, fecha, peso_gramos: 900 } })],
    ['pesaje por lote', (fecha) => new WeighingsService(repoPesajes, deps.toDeps()).createBatch({ farmId: 1, userId: 1, body: { fecha, pesajes: [{ id_animal: 1, peso_gramos: 900 }] } })],
  ];
  for (const [nombre, registrar] of casos) {
    for (const fecha of ['2025-02-29', manana]) {
      const r = await registrar(fecha);
      assert.equal(r.status, 400, `${nombre} ${fecha}`);
      assert.match(String(r.campo), /^fecha/, nombre);
    }
  }
  assert.deepEqual(llamadas, {});
  assert.deepEqual(Object.keys(llamadasPesajes).filter((n) => n !== 'getRangeRows'), []);
});

/* ----------------------------- Venta ----------------------------- */

test('venta: exige el comprobante de caja y registra la salida', async () => {
  const { repo, llamadas } = falso({ create: () => ({ venta: { id: 9, cantidad: 2 } }) });
  const ventas = new SalesService(repo, deps);
  const base = { fecha: hoy, id_animales: [1, 2] };
  const sin: any = await ventas.create({ farmId: 1, userId: 1, body: base });
  assert.equal(sin.status, 400);
  assert.equal(llamadas.create, undefined);

  const r: any = await ventas.create({ farmId: 1, userId: 1, body: { ...base, ...comprobante, precio: 60 } });
  assert.equal(r.status, 201);
  assert.deepEqual(llamadas.create[0][0].data.ids, [1, 2]);
});

/* --------------------------- Mortalidad --------------------------- */

test('mortalidad: responde 409 si un animal ya no está en la población', async () => {
  const { repo } = falso({ create: () => ({ error: 'ANIMAL_NO_DISPONIBLE', no_disponibles: [4] }) });
  const r: any = await new MortalityService(repo, deps.toDeps()).create({
    farmId: 1, userId: 1, body: { fecha: hoy, id_animales: [3, 4] },
  });
  assert.deepEqual([r.status, r.no_disponibles], [409, [4]]);
});

/* ----------------------------- Parto ----------------------------- */

const partos = () =>
  falso({
    findActiveFemale: (_f: number, id: number) => (id === 1 ? { id: 1, codigo: 'H1' } : null),
    createBirth: ({ data }: any) => ({ parto: { id: 5, ...data }, crias: [] }),
  });

test('parto: se registra una camada con todas las crías muertas (19 casos en las fichas)', async () => {
  const { repo, llamadas } = partos();
  const r: any = await new BirthsService(repo, deps).register({
    farmId: 1, userId: 1, body: { id_hembra: 1, fecha_parto: hoy, muertos: 3 },
  });
  assert.equal(r.status, 201);
  const { vm, vh, mu } = llamadas.createBirth[0][0].data;
  assert.deepEqual([vm, vh, mu], [0, 0, 3]);
});

test('parto: rechaza camadas vacías, cantidades negativas y hembras inactivas', async () => {
  const { repo, llamadas } = partos();
  const parir = (body: any) =>
    new BirthsService(repo, deps).register({ farmId: 1, userId: 1, body: { id_hembra: 1, fecha_parto: hoy, ...body } }) as any;
  assert.equal((await parir({})).status, 400);
  assert.equal((await parir({ vivos_m: 2, muertos: -1 })).status, 400);
  assert.equal((await parir({ id_hembra: 2, vivos_h: 1 })).ok, false);
  assert.equal(llamadas.createBirth, undefined);
});

/* ----------------------------- Destete ----------------------------- */

const destetes = (extra: Record<string, any> = {}) =>
  falso({
    findBirth: () => ({ id: 1, fecha_parto: '2026-01-01', id_hembra: 1 }),
    listActivePups: () => [{ id: 2, codigo: 'C1', sexo: 'M', id_jaula: 1 }],
    weaningCategory: () => ({ id: 3, nombre: 'recria', proposito_area: 'recria_hembras' }),
    createWeaning: () => ({ destete: { id: 1, destetados_m: 1, destetados_h: 0, muertos: 0 } }),
    ...extra,
  });
const destetar = (repo: any, body: any) =>
  new WeaningsService(repo, deps).register({
    farmId: 1, userId: 1,
    body: { id_parto: 1, fecha_destete: '2026-01-21', crias: [{ id_animal: 2, destino: 'destetado', peso: 250 }], ...body },
  }) as any;

test('destete: la fecha debe ser posterior al parto', async () => {
  const { repo, llamadas } = destetes();
  const r = await destetar(repo, { fecha_destete: '2026-01-01' });
  assert.deepEqual([r.status, r.campo], [400, 'fecha_destete']);
  assert.equal(llamadas.createWeaning, undefined);
});

test('destete: el segundo destete del mismo parto responde 409', async () => {
  const { repo } = destetes({ createWeaning: () => ({ error: 'DESTETE_DUPLICADO', destete_previo: { id: 1 } }) });
  const r = await destetar(repo, {});
  assert.deepEqual([r.status, r.campo], [409, 'id_parto']);
});

test('destete: una jaula llena pide confirmación antes de guardar', async () => {
  const jaula = { id: 8, codigo: 'RM1', ocupacion: 1, capacidad_maxima: 1, proposito: 'recria_machos' };
  const { repo, llamadas } = destetes({ findCage: () => jaula });
  const r = await destetar(repo, { id_jaula_m: 8 });
  assert.deepEqual([r.status, r.requiere_confirmacion], [409, 'capacidad']);
  assert.equal(llamadas.createWeaning, undefined);

  assert.equal((await destetar(repo, { id_jaula_m: 8, confirmar_capacidad: true })).status, 201);
  const [traslado] = llamadas.createWeaning[0][0].data.traslados;
  assert.deepEqual(traslado, { id_animal: 2, id_jaula_destino: 8, excedio: true, aviso_area: false });
});

/* -------------------- Alta de reproductores -------------------- */

test('alta: la reproductora y el reproductor quedan en su categoría, envíe lo que envíe el formulario', async () => {
  const categorias = [
    { id: 1, nombre: 'gazapo' },
    { id: 2, nombre: 'recria' },
    { id: 3, nombre: 'reproductora' },
    { id: 4, nombre: 'reproductor' },
  ];
  const { repo, llamadas } = falso({
    listFarmCategories: () => categorias,
    insertBreedingMale: (d: any) => ({ id: 10, codigo: d.sexo === 'H' ? 'UH01' : 'UM01', ...d }),
  });
  const svc = new BreedingsService(repo, deps);
  // El formulario manda «recria» (2) o ninguna categoría: se ignora.
  const h: any = await svc.createBreedingFemale({ farmId: 1, userId: 1, body: { id_jaula: 1, id_categoria: 2 } });
  const m: any = await svc.createBreedingMale({ farmId: 1, userId: 1, body: { id_jaula: 1 } });
  assert.deepEqual([h.status, h.data.categoria], [201, 'reproductora']);
  assert.deepEqual([m.status, m.data.categoria], [201, 'reproductor']);
  assert.deepEqual(llamadas.insertBreedingMale.map(([d]: any) => [d.sexo, d.id_categoria]), [['H', 3], ['M', 4]]);
});

test('alta: sin la categoría en el catálogo responde 400 y no guarda', async () => {
  const { repo, llamadas } = falso({ listFarmCategories: () => [{ id: 3, nombre: 'reproductora' }] });
  const r: any = await new BreedingsService(repo, deps).createBreedingMale({ farmId: 1, userId: 1, body: {} });
  assert.equal(r.status, 400);
  assert.match(r.error, /reproductor/);
  assert.equal(llamadas.insertBreedingMale, undefined);
});

/* ----------------------------- Empadre ----------------------------- */

const MACHO_ADULTO = { codigo: 'UM09', fecha_nacimiento: '2025-01-01' };
const empadres = (hembra: Record<string, any>, extra: Record<string, any> = {}, macho: Record<string, any> = MACHO_ADULTO) =>
  falso({
    findAnimal: (_f: number, id: number, sexo: string) => ({ id, sexo, ...(sexo === 'H' ? hembra : macho) }),
    getBirthsByFemale: () => [],
    getLastBirthDate: () => null,
    getConfigDays: () => null,
    createBreeding: () => ({ id: 1 }),
    ...extra,
  });
const empadrar = (repo: any, body: any = {}) =>
  new BreedingsService(repo, deps).createBreeding({
    farmId: 1, userId: 1, body: { id_macho: 9, fecha_empadre: '2026-06-01', hembras: [1], ...body },
  }) as any;

const ADULTA = { codigo: 'UH01', fecha_nacimiento: '2025-06-01' };

test('empadre: el macho también necesita la edad mínima (#61)', async () => {
  const joven = await empadrar(empadres(ADULTA, {}, { codigo: 'UM30', fecha_nacimiento: '2026-03-04' }).repo);
  assert.deepEqual([joven.status, joven.campo, joven.edad_minima_dias], [400, 'id_macho', 90]);
  assert.match(joven.error, /macho UM30 necesita al menos 90 días/);
  assert.equal((await empadrar(empadres(ADULTA, {}, { codigo: 'UM30', fecha_nacimiento: '2026-03-03' }).repo)).status, 201);
});

test('empadre: sin fecha de nacimiento pide confirmar la edad y lo anota en la auditoría (#61)', async () => {
  const { repo, llamadas } = empadres({ codigo: 'UH02' }, {}, { codigo: 'UM40' });
  const r = await empadrar(repo);
  assert.deepEqual([r.status, r.requiere_confirmacion, r.animales], [409, 'sin_edad', ['UM40', 'UH02']]);
  assert.equal(llamadas.createBreeding, undefined, 'sin confirmar no se guarda');
  auditados.length = 0;
  assert.equal((await empadrar(repo, { confirmar_sin_edad: true })).status, 201);
  assert.match(auditados[0].detalle, /edad sin registrar confirmada: UM40, UH02/);
  // Confirmar no salta la regla para quien sí tiene fecha y es joven.
  const joven = await empadrar(empadres({ fecha_nacimiento: '2026-05-01' }, {}, { codigo: 'UM40' }).repo, { confirmar_sin_edad: true });
  assert.equal(joven.status, 400);
});

test('empadre: sin plazo configurado, la hembra necesita 90 días de edad', async () => {
  // Empadre el 2026-06-01: nacida el 2026-03-04 tiene 89 días; el 2026-03-03, 90.
  const joven = await empadrar(empadres({ fecha_nacimiento: '2026-03-04' }).repo);
  assert.deepEqual([joven.status, joven.edad_minima_dias], [400, 90]);
  assert.equal((await empadrar(empadres({ fecha_nacimiento: '2026-03-03' }).repo)).status, 201);
});

test('empadre: usa la edad_empadre configurada en la granja (120 días)', async () => {
  const config = { getConfigDays: (_f: number, tipo: string) => (tipo === 'edad_empadre' ? 120 : null) };
  // 2026-02-01 → 2026-06-01 son 120 días; 2026-02-02, 119.
  const joven = await empadrar(empadres({ codigo: 'UH07', fecha_nacimiento: '2026-02-02' }, config).repo);
  assert.deepEqual([joven.status, joven.edad_minima_dias], [400, 120]);
  assert.match(joven.error, /UH07 necesita al menos 120 días/);
  // Con el plazo fijo anterior (3 meses) esta hembra de 119 días habría pasado.
  assert.equal((await empadrar(empadres({ fecha_nacimiento: '2026-02-01' }, config).repo)).status, 201);
});

test('empadre: con 6 partos la hembra pasa a descarte', async () => {
  const { repo, llamadas } = empadres(ADULTA, { getBirthsByFemale: () => Array(6).fill({}) });
  const r = await empadrar(repo);
  assert.deepEqual([r.status, r.requiere_descarte], [400, true]);
  assert.equal(llamadas.createBreeding, undefined);
});

test('empadre: no antes del último parto ni con más preñadas que hembras', async () => {
  const { repo } = empadres(ADULTA, { getLastBirthDate: () => '2026-06-10' });
  assert.equal((await empadrar(repo)).campo, 'fecha_empadre');
  assert.equal((await empadrar(empadres(ADULTA).repo, { cantidad_prenadas: 2 })).campo, 'cantidad_prenadas');
});

/* ------------------------- Resumen mensual ------------------------- */

/** Inventario falso con la población al cierre de cada mes y los movimientos del mes pedido. */
function inventario(poblacion: Record<string, number>, mes: { nac: number; muertes: number; ventas: number }) {
  const { repo } = falso({
    populationAt: (_f: number, fecha: string) => [{ categoria: 'recria', sexo: 'H', cantidad: poblacion[fecha.slice(0, 7)] }],
    birthsInPeriod: () => ({ nacimientos: mes.nac, nac_m: 0, nac_h: 0, nac_muertos: 0 }),
    mortalityInPeriod: () => [{ categoria: 'recria', mortalidad: mes.muertes }],
    salesInPeriod: () => [{ categoria: 'recria', ventas: mes.ventas }],
    transfersInPeriod: () => ({ tin: 0, tout: 0 }),
  });
  return new InventoryService(repo, deps);
}

test('resumen: el cierre 2025 de la unidad cuadra (244 + 929 − 327 − 352 = 494)', async () => {
  // Movimientos de todo 2025 vistos como un solo periodo: de dic. 2024 a dic. 2025.
  const r: any = await inventario({ '2025-11': 244, '2025-12': 494 }, { nac: 929, muertes: 352, ventas: 327 })
    .getMonthlySummary({ farmId: 1, query: { anio: '2025', mes: '12' } });
  assert.deepEqual(
    [r.data.poblacion_inicial, r.data.continuidad_esperada, r.data.poblacion_final, r.data.continuidad_ok],
    [244, 494, 494, true],
  );
});

test('resumen: julio 2026 cuadra (494 + 949 − 633 − 238 = 572)', async () => {
  const r: any = await inventario({ '2026-06': 494, '2026-07': 572 }, { nac: 949, muertes: 238, ventas: 633 })
    .getMonthlySummary({ farmId: 1, query: { anio: '2026', mes: '7' } });
  assert.deepEqual([r.data.continuidad_esperada, r.data.continuidad_ok], [572, true]);
});

test('resumen: avisa si la población no coincide con los movimientos', async () => {
  const r: any = await inventario({ '2026-06': 494, '2026-07': 570 }, { nac: 949, muertes: 238, ventas: 633 })
    .getMonthlySummary({ farmId: 1, query: { anio: '2026', mes: '7' } });
  assert.deepEqual([r.data.continuidad_esperada, r.data.poblacion_final, r.data.continuidad_ok], [572, 570, false]);
});
