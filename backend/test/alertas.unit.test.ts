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
