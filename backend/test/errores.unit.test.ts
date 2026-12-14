import test from 'node:test';
import assert from 'node:assert/strict';
import { unwrapServiceResult } from '../src/shared/http/service-result';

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
