import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));

function archivos(dir = SRC) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return /\.(tsx?|jsx?)$/.test(n) ? [p] : [];
  });
}

/** Código sin comentarios, para no contar las menciones en la documentación. */
const codigo = (p) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

test('no se usan las ventanas nativas del navegador (confirm, prompt, alert)', () => {
  const nativas = /(^|[^\w.])(window\.)?(confirm|prompt|alert)\s*\(/m;
  const con = archivos().filter((p) => nativas.test(codigo(p))).map((p) => p.slice(SRC.length));
  assert.deepEqual(con, [], 'use confirmar() o pedirMotivo() de components/Confirmaciones.tsx');
});

test('todos los diálogos usan la base de components/Dialogo.tsx', () => {
  const propios = archivos()
    .filter((p) => !p.endsWith('Dialogo.tsx'))
    .filter((p) => /role=["{']*(alert)?dialog|aria-modal/.test(codigo(p)))
    .map((p) => p.slice(SRC.length));
  assert.deepEqual(propios, []);
});
