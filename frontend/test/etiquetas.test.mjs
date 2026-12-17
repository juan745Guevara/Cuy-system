import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/**
 * Issue #60: todo campo de un formulario tiene etiqueta. Vale cualquiera de estas:
 *   - estar dentro de <label> o de <Campo> (components/Campo.tsx);
 *   - aria-label o aria-labelledby;
 *   - un id con su <label htmlFor> igual en el mismo archivo.
 */
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const CAMPOS = new Set(['input', 'select', 'textarea']);
const ENVOLTORIOS = new Set(['label', 'Campo']);

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return archivos(p);
    return n.endsWith('.tsx') ? [p] : [];
  });
}

const nombre = (n) => n.tagName.getText();
const atributo = (n, a) => n.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === a);
/** Valor de un atributo: el texto si es literal; si no, la expresión tal cual (`{id}`). */
const valor = (attr) => literal(attr) ?? attr?.initializer?.getText() ?? null;
const literal = (attr) => {
  const v = attr?.initializer;
  if (!v) return null;
  if (ts.isStringLiteral(v)) return v.text;
  if (ts.isJsxExpression(v) && v.expression && ts.isStringLiteralLike(v.expression)) return v.expression.text;
  return null;
};

export function camposSinEtiqueta(ruta) {
  const texto = readFileSync(ruta, 'utf8');
  const sf = ts.createSourceFile(ruta, texto, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const htmlFor = new Set();
  const campos = [];
  const visitar = (n, envuelto) => {
    if (ts.isJsxElement(n) && ENVOLTORIOS.has(nombre(n.openingElement))) envuelto = true;
    const abre = ts.isJsxSelfClosingElement(n) ? n : ts.isJsxElement(n) ? n.openingElement : null;
    if (abre) {
      const f = valor(atributo(abre, 'htmlFor'));
      if (f) htmlFor.add(f);
      if (CAMPOS.has(nombre(abre))) campos.push({ n: abre, envuelto });
    }
    ts.forEachChild(n, (h) => visitar(h, envuelto));
  };
  visitar(sf, false);
  return campos
    .filter(({ n, envuelto }) => {
      if (envuelto) return false;
      if (literal(atributo(n, 'type')) === 'hidden') return false;
      if (atributo(n, 'aria-label') || atributo(n, 'aria-labelledby')) return false;
      const id = valor(atributo(n, 'id'));
      return !(id && htmlFor.has(id));
    })
    .map(({ n }) => {
      const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
      const pista = literal(atributo(n, 'placeholder')) || literal(atributo(n, 'type')) || nombre(n);
      return `${ruta.slice(SRC.length)}:${line + 1} <${nombre(n)}> ${pista}`;
    });
}

test('todo campo de las pantallas tiene etiqueta (#60)', () => {
  const sin = [...archivos(join(SRC, 'views')), ...archivos(join(SRC, 'components'))].flatMap(camposSinEtiqueta);
  assert.deepEqual(sin, [], `${sin.length} campo(s) sin etiqueta`);
});
