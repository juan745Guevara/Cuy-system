/** Plazos por defecto si la granja no configuró los suyos (config_alertas). */
export const EDAD_RECRIA_DEFAULT = 21;
export const EDAD_EMPADRE_DEFAULT = 90;

export type TipoCategoria = 'gazapo' | 'recria' | 'reproductora' | 'reproductor' | 'otra';

/**
 * Tipo de una categoría por su nombre. «recría» se mira antes que «cría»
 * y «reproductora» antes que «reproductor», porque una contiene a la otra.
 */
export function tipoCategoria(nombre: unknown): TipoCategoria {
  const n = String(nombre || '').toLowerCase();
  if (n.includes('recr') || n.includes('reemplazo')) return 'recria';
  if (n.includes('gazapo') || n.includes('cria') || n.includes('cría')) return 'gazapo';
  if (n.includes('reproductora')) return 'reproductora';
  if (n.includes('reproductor')) return 'reproductor';
  return 'otra';
}

/** Días entre dos fechas YYYY-MM-DD (hasta - desde), sin depender de la zona horaria. */
export function diasEntre(desde: string, hasta: string): number {
  const utc = (f: string) => {
    const [y, m, d] = f.slice(0, 10).split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(hasta) - utc(desde)) / 86400000);
}
