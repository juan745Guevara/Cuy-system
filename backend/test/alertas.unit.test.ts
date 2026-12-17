import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AlertsService } from '../src/cuyes/application/alerts.service';

const PAGINAS = path.join(__dirname, '../../frontend/src/app/(app)');
const TIPOS = ['parto_proximo', 'destete_pendiente', 'sin_prenez', 'empadre_disponible'];

/** Repositorio con una fila de cada tipo de alerta. */
const fila = { id: 7, id_hembra: 3, id_empadre: 5, codigo: 'H3', fecha_empadre: '2026-01-01', fecha_parto: '2026-01-01', ultimo_evento: '2026-01-01' };
const repositorio: any = {
  findConfig: async () => TIPOS.map((tipo) => ({ tipo, dias: 10, activo: true })),
  findDiscards: async () => [],
  findUpcomingBirths: async () => [fila],
  findPendingWeanings: async () => [fila],
  findWithoutPregnancy: async () => [fila],
  findAvailableBreeding: async () => [fila],
};

test('los cuatro tipos de alerta llevan a páginas que existen', async () => {
  const r: any = await new AlertsService(repositorio, { toDeps: () => ({}) } as any).list(1);
  const alertas = r.data.pendientes;
  assert.deepEqual(alertas.map((a: any) => a.tipo).sort(), [...TIPOS].sort());
  for (const a of alertas) {
    const ruta = new URL(a.ruta, 'http://x').pathname;
    assert.ok(fs.existsSync(path.join(PAGINAS, ruta, 'page.tsx')), `${a.tipo} lleva a ${a.ruta}, que no existe`);
  }
});

test('la alerta «sin preñez» abre la ficha de la reproductora', async () => {
  const r: any = await new AlertsService(repositorio, { toDeps: () => ({}) } as any).list(1);
  const alerta = r.data.pendientes.find((a: any) => a.tipo === 'sin_prenez');
  assert.equal(alerta.ruta, '/reproductoras?hembra=3');
});

test('una alerta descartada pasa a «descartadas» con su motivo y no cuenta como pendiente', async () => {
  const conDescarte = {
    ...repositorio,
    findDiscards: async () => [{ tipo: 'parto_proximo', id_animal: 3, id_referencia: 5, motivo: 'se vendió', created_at: '2026-12-01' }],
  };
  const r: any = await new AlertsService(conDescarte, { toDeps: () => ({}) } as any).list(1);
  assert.ok(!r.data.pendientes.some((a: any) => a.tipo === 'parto_proximo'));
  assert.equal(r.data.descartadas.length, 1);
  assert.equal(r.data.descartadas[0].tipo, 'parto_proximo');
  assert.equal(r.data.descartadas[0].motivo_descarte, 'se vendió');
});

test('los mensajes de las alertas están en español', async () => {
  const r: any = await new AlertsService(repositorio, { toDeps: () => ({}) } as any).list(1);
  const mensajes = r.data.pendientes.map((a: any) => a.mensaje).sort();
  assert.deepEqual(mensajes, [
    'Confirmar preñez de H3 (empadre sin resultado)',
    'Destete pendiente de la camada de H3',
    'H3 disponible para empadre',
    'Parto próximo de H3',
  ]);
});

test('los plazos deben ser días enteros entre 1 y 365', async () => {
  let guardado = false;
  const repo: any = { ...repositorio, upsertConfig: async () => { guardado = true; } };
  const svc = new AlertsService(repo, { toDeps: () => ({ audit: { write: async () => undefined } }) } as any);
  for (const dias of [0, -3, '', 2.5, 400, 'abc']) {
    const r: any = await svc.updateConfig({ farmId: 1, userId: 1, body: [{ tipo: 'destete_pendiente', dias, activo: true }] });
    assert.equal(r.status, 400, `dias=${JSON.stringify(dias)}`);
    assert.equal(r.tipo, 'destete_pendiente');
  }
  assert.equal(guardado, false);
  const bien: any = await svc.updateConfig({ farmId: 1, userId: 1, body: [{ tipo: 'destete_pendiente', dias: 21, activo: true }] });
  assert.equal(bien.ok, true);
  assert.equal(guardado, true);
});
