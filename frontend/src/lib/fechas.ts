/**
 * Fechas de los formularios en la hora local de quien usa el sistema.
 *
 * `new Date().toISOString().slice(0, 10)` da la fecha en UTC: en Perú (UTC−5),
 * después de las 19:00 devuelve la fecha de mañana. Usar siempre `hoyLocal()`.
 */

const dosDigitos = (n: number) => String(n).padStart(2, '0');

/** Fecha local en formato YYYY-MM-DD (el que usan los `<input type="date">` y la API). */
export function hoyLocal(ahora: Date = new Date()): string {
  return `${ahora.getFullYear()}-${dosDigitos(ahora.getMonth() + 1)}-${dosDigitos(ahora.getDate())}`;
}

/** YYYY-MM-DD (o una fecha ISO completa) → dd/mm/aaaa. Devuelve '' si no hay fecha. */
export function fechaCorta(iso: unknown): string {
  const texto = String(iso ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return '';
  return texto.split('-').reverse().join('/');
}
