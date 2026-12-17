/**
 * Filtros de las listas (#64). Funciones puras: las usan `useFiltros` y las pantallas,
 * y se prueban sin navegador.
 */

export type Filtros = Record<string, string>;

/** Cuántos filtros difieren de su valor inicial (lo que muestra «Limpiar filtros (n)»). */
export function filtrosActivos(filtros: Filtros, iniciales: Filtros): number {
  return Object.keys(iniciales).filter((k) => (filtros[k] ?? '') !== iniciales[k]).length;
}

/** Texto sin tildes ni mayúsculas, para buscar «perú» y encontrar «Peru». */
export function normalizar(texto: unknown): string {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** ¿Alguno de los textos contiene lo buscado? Sin búsqueda, todo coincide. */
export function contieneTexto(buscado: string, ...textos: unknown[]): boolean {
  const b = normalizar(buscado);
  return !b || textos.some((t) => normalizar(t).includes(b));
}

/**
 * ¿La fecha cae entre desde y hasta (ambos incluidos, AAAA-MM-DD)? Acepta fechas ISO completas.
 * Sin rango, todo coincide; con rango, un registro sin fecha queda fuera.
 */
export function enRango(fecha: unknown, desde: string, hasta: string): boolean {
  if (!desde && !hasta) return true;
  const d = String(fecha ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  return (!desde || d >= desde) && (!hasta || d <= hasta);
}

/** Mensaje del contador: «1 resultado», «12 resultados». */
export function textoResultados(n: number): string {
  return `${n} ${n === 1 ? 'resultado' : 'resultados'}`;
}
