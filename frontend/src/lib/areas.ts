const LEGACY_PURPOSE_LABELS: Record<string, string> = {
  empadre: 'Empadre',
  gestacion_maternidad: 'Gestación / maternidad',
  recria_hembras: 'Recría hembras',
  recria_machos: 'Recría machos',
  reproductores_machos: 'Reproductores machos',
  engorde_descarte: 'Engorde / descarte',
  cuarentena: 'Cuarentena',
  otro: 'Otro',
};

/** Propósito de área legible (las áreas antiguas guardan códigos como `recria_hembras`). */
export const propositoLabel = (p?: string | null) => (p ? LEGACY_PURPOSE_LABELS[p] || p : '—');

/** «Engorde (Engorde / descarte)»; sin paréntesis si el propósito repite el nombre del área. */
export function nombreConProposito(nombre: string, proposito?: string | null): string {
  if (!proposito) return nombre;
  const etiqueta = propositoLabel(proposito);
  return etiqueta.toLowerCase() === String(nombre).toLowerCase() ? nombre : `${nombre} (${etiqueta})`;
}
