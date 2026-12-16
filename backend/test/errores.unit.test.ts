import test from 'node:test';
import assert from 'node:assert/strict';
import { unwrapServiceResult } from '../src/shared/http/service-result';
import { comoErrorPg } from '../src/shared/database/sql-bridge';
import { fromError } from '../src/shared/kernel/service-result.kernel';

test('el error HTTP conserva los detalles que usan las pantallas', () => {
  for (const campo of ['venta_previa', 'no_disponibles', 'destete_previo']) {
    try {
      unwrapServiceResult({ ok: false, status: 409, error: 'x', [campo]: { id: 1 } });
      assert.fail('debía lanzar');
    } catch (err: any) {
      assert.equal(err.getStatus?.(), 409);
      assert.deepEqual(err.getResponse()[campo], { id: 1 });
    }
  }
});

test('una clave duplicada informada por Prisma llega como 23505 y responde 409', () => {
  const err = comoErrorPg({ code: 'P2010', meta: { code: '23505', message: 'duplicate key' } });
  assert.equal(err.code, '23505');
  assert.equal(err.prismaCode, 'P2010');
  assert.deepEqual(fromError(err), { ok: false, status: 409, error: 'Ya existe un registro con esos datos' });
  // El modelo de Prisma informa el duplicado como P2002.
  assert.equal(fromError({ code: 'P2002' }).status, 409);
  // Los demás errores no cambian.
  assert.equal(comoErrorPg({ code: 'P2025' }).code, 'P2025');
});

test('el error HTTP lleva todos los detalles que manda el servicio, no los internos', () => {
  try {
    unwrapServiceResult({ ok: false, status: 400, error: 'Edad insuficiente', data: { x: 1 }, campo: 'hembras', id_hembra: 3, edad_minima_dias: 90, omitidos: [1], vacio: null });
    assert.fail('debía lanzar');
  } catch (err: any) {
    assert.equal(err.getStatus?.(), 400);
    assert.deepEqual(err.getResponse(), { error: 'Edad insuficiente', campo: 'hembras', id_hembra: 3, edad_minima_dias: 90, omitidos: [1] });
  }
});
