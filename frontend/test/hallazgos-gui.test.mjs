// Hallazgos de la sección 5 del informe (issue #68): contraste, formatos es-PE y campo con error.
// Node 24 ejecuta los .ts directamente.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { theme } from '../src/lib/ui.ts';
import { numero, soles } from '../src/lib/formato.ts';
import { campoDelError, marcarCampo } from '../src/lib/campoConError.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const fuentes = (dir = SRC) =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return fuentes(p);
    return /\.(tsx?|css)$/.test(n) ? [p] : [];
  });
const buscar = (re) =>
  fuentes().flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .flatMap((l, i) => (re.test(l) ? [`${f.slice(SRC.length)}:${i + 1}: ${l.trim()}`] : [])),
  );

// --- Contraste (WCAG 2.1) --------------------------------------------------------------
const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contraste = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const FONDOS = ['white', 'cream', 'creamSoft', 'creamDeep', 'okBg'];

test('el texto de color del tema tiene al menos 4,5:1 sobre todos los fondos (WCAG 1.4.3)', () => {
  for (const texto of ['ink', 'muted', 'maroon', 'maroonDeep', 'danger', 'success', 'warning']) {
    for (const fondo of FONDOS) {
      const c = contraste(theme[texto], theme[fondo]);
      assert.ok(c >= 4.5, `${texto} sobre ${fondo}: ${c.toFixed(2)}:1`);
    }
  }
  assert.ok(contraste(theme.danger, theme.errorBg) >= 4.5);
  assert.ok(contraste(theme.white, theme.maroon) >= 4.5);
});

test('el borde de los campos tiene al menos 3:1 frente al campo y al fondo (WCAG 1.4.11)', () => {
  for (const fondo of ['white', 'cream', 'creamSoft']) {
    const c = contraste(theme.borderInput, theme[fondo]);
    assert.ok(c >= 3, `borderInput sobre ${fondo}: ${c.toFixed(2)}:1`);
  }
  const ui = readFileSync(join(SRC, 'lib/ui.ts'), 'utf8');
  for (const bloque of ['input', 'select']) {
    const cuerpo = ui.slice(ui.indexOf(`  ${bloque}: {`), ui.indexOf('\n  },', ui.indexOf(`  ${bloque}: {`)));
    assert.match(cuerpo, /theme\.borderInput/, `page.${bloque} debe usar theme.borderInput`);
  }
});

test('globals.css usa los mismos colores que el tema', () => {
  const css = readFileSync(join(SRC, 'app/globals.css'), 'utf8').toLowerCase();
  assert.ok(css.includes(`--fz-muted: ${theme.muted.toLowerCase()}`));
  assert.ok(css.includes(`--fz-danger: ${theme.danger.toLowerCase()}`));
});

// --- Localización es-PE -----------------------------------------------------------------
test('ninguna pantalla muestra una fecha recortada en formato aaaa-mm-dd', () => {
  // Como texto de la página (no como atributo, p. ej. min= de un <input type="date">).
  assert.deepEqual(buscar(/(?<![=\w])\{String\([^)]*\)\.slice\(0, ?10\)\}/), []);
});

test('no se formatean números ni fechas con el idioma del navegador', () => {
  assert.deepEqual(buscar(/\.toLocale(String|DateString|TimeString)\(\)/), []);
});

test('la moneda se escribe «S/», nunca «S/.»', () => {
  assert.deepEqual(buscar(/S\/\./), []);
});

test('numero y soles usan es-PE y aceptan valores vacíos', () => {
  assert.equal(numero(1250.5), '1,250.5');
  assert.equal(numero('21'), '21');
  assert.equal(numero(null), '—');
  // Intl separa «S/» del monto con un espacio no separable (U+00A0): no se parten en dos líneas.
  assert.equal(soles(105), 'S/\u00a0105.00');
  assert.equal(soles('25.5').replace(/\s/g, ' '), 'S/ 25.50');
  assert.equal(soles(undefined), '—');
});

// --- Campo con error (WCAG 3.3.1) -------------------------------------------------------
function formulario(nombres) {
  const controles = nombres.map((name) => {
    const attrs = new Map([['name', name]]);
    return {
      enfocado: false,
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: (k) => attrs.delete(k),
      focus() { this.enfocado = true; },
      attrs,
    };
  });
  return {
    controles,
    querySelectorAll: (sel) =>
      sel === '[name]' ? controles : controles.filter((c) => c.attrs.get('aria-invalid') === 'true'),
  };
}

test('campoDelError lee el campo que devuelve el backend', () => {
  assert.equal(campoDelError({ response: { data: { error: 'x', campo: 'fecha' } } }), 'fecha');
  assert.equal(campoDelError({ response: { data: { error: 'x' } } }), null);
  assert.equal(campoDelError(new Error('red')), null);
});

test('marcarCampo marca y enfoca solo el campo indicado y limpia el anterior', () => {
  const f = formulario(['fecha', 'muertos']);
  assert.equal(marcarCampo(f, 'muertos'), true);
  assert.equal(f.controles[1].attrs.get('aria-invalid'), 'true');
  assert.equal(f.controles[1].enfocado, true);
  assert.equal(marcarCampo(f, 'fecha'), true);
  assert.equal(f.controles[1].attrs.has('aria-invalid'), false);
  assert.equal(f.controles[0].attrs.get('aria-invalid'), 'true');
  assert.equal(marcarCampo(f, 'no_existe'), false);
  assert.equal(f.controles[0].attrs.has('aria-invalid'), false);
});

test('los formularios de partos, animales y ventas nombran sus campos y marcan el error', () => {
  for (const [vista, campos] of [
    ['Partos', ['fecha', 'muertos', 'pesos_m', 'pesos_h']],
    ['Animales', ['sexo', 'id_recinto', 'fecha_nacimiento']],
    ['Ventas', ['fecha', 'tipo_comprobante', 'serie', 'numero']],
  ]) {
    const src = readFileSync(join(SRC, `views/${vista}.tsx`), 'utf8');
    for (const c of campos) assert.ok(src.includes(`name="${c}"`), `${vista}: falta name="${c}"`);
    assert.match(src, /marcarCampo\(formEl, campoDelError\(err\)\)/, `${vista}: no marca el campo del error`);
  }
});

test('el alta de animales pide confirmación si la jaula está llena y reenvía con confirmar_capacidad', () => {
  const src = readFileSync(join(SRC, 'views/Animales.tsx'), 'utf8');
  assert.match(src, /requiere_confirmacion === 'capacidad'/);
  assert.match(src, /confirmar_capacidad: confirmarCapacidad/);
  assert.match(src, /return registrar\(null, true\)/);
});
