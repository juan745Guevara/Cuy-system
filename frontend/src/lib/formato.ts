/**
 * Números y moneda con la configuración regional del Perú (es-PE).
 * Usar siempre estas funciones: `toLocaleString()` sin argumentos toma el idioma del
 * navegador y la misma cifra se vería distinta según el equipo.
 */

const NUMERO = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 });
const SOLES = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

const aNumero = (valor: unknown): number | null => {
  if (valor == null || valor === '') return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
};

/** 1250.5 → «1,250.5». Devuelve «—» si no hay número. */
export function numero(valor: unknown): string {
  const n = aNumero(valor);
  return n == null ? '—' : NUMERO.format(n);
}

/** 105 → «S/ 105.00». Devuelve «—» si no hay monto. */
export function soles(valor: unknown): string {
  const n = aNumero(valor);
  return n == null ? '—' : SOLES.format(n);
}
