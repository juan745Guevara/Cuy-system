import test from 'node:test';
import assert from 'node:assert/strict';
import { readAnimalSelection } from '../src/shared/animals/animal-selection';
import { commonValue } from '../src/shared/animals/animal-discharge';
import { SalesService } from '../src/cuyes/application/sales.service';
import { MortalityService } from '../src/platform/application/mortality.service';

const audit = { write: async () => undefined };
const comprobante = { tipo_comprobante: 'boleta', serie: 'b001', numero: '15' };

function ventas(create: (p: any) => any) {
  const llamadas: any[] = [];
  const repo: any = { create: async (p: any) => (llamadas.push(p), create(p)) };
  return { llamadas, service: new SalesService(repo, { toDeps: () => ({ audit }) } as any) };
}

test('la selección quita repetidos y acepta un solo animal', () => {
  assert.deepEqual(readAnimalSelection({ id_animales: [3, '3', 5] }), { ids: [3, 5] });
  assert.deepEqual(readAnimalSelection({ id_animal: 7, cantidad: 1 }), { ids: [7] });
});

test('la selección rechaza cantidad sin animales, cantidad distinta e ids inválidos', () => {
  assert.equal(readAnimalSelection({ cantidad: 10 }).campo, 'id_animales');
  assert.equal(readAnimalSelection({ id_animales: [1, 2], cantidad: 3 }).campo, 'cantidad');
  assert.equal(readAnimalSelection({ id_animales: [1, 'x'] }).campo, 'id_animales');
});

test('commonValue devuelve null si el lote mezcla valores', () => {
  const a = { id: 1, codigo: 'A', estado: 'activo', id_recinto: 1, categoria: 'recria', raza: 'Perú' };
  assert.equal(commonValue([a, { ...a, id: 2 }], 'categoria'), 'recria');
  assert.equal(commonValue([a, { ...a, id: 2, categoria: 'descarte' }], 'categoria'), null);
});

test('venta por cantidad sin animales: 400 y no llega al repositorio', async () => {
  const { service, llamadas } = ventas(() => assert.fail('no debe guardar'));
  const r: any = await service.create({
    farmId: 1, userId: 1, body: { fecha: '2026-01-10', cantidad: 5, categoria: 'recria', ...comprobante },
  });
  assert.equal(r.status, 400);
  assert.equal(r.campo, 'id_animales');
  assert.equal(llamadas.length, 0);
});

test('venta: pasa los animales elegidos y devuelve 409 si alguno ya salió', async () => {
  const { service, llamadas } = ventas(() => ({ error: 'ANIMAL_NO_DISPONIBLE', no_disponibles: [2] }));
  const r: any = await service.create({
    farmId: 1, userId: 1, body: { fecha: '2026-01-10', id_animales: [1, 2], ...comprobante },
  });
  assert.deepEqual(llamadas[0].data.ids, [1, 2]);
  assert.equal(r.status, 409);
  assert.deepEqual(r.no_disponibles, [2]);
});

test('mortalidad por cantidad sin animales: 400', async () => {
  const service = new MortalityService({} as any, { audit } as any);
  const r: any = await service.create({ farmId: 1, userId: 1, body: { fecha: '2026-01-10', cantidad: 4 } });
  assert.equal(r.status, 400);
  assert.equal(r.campo, 'id_animales');
});
