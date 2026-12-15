export type AnimalSelection = { ids: number[]; error?: string; campo?: string };

/**
 * Lee qué animales salen en una venta o mortalidad (`id_animales[]` o `id_animal`).
 * Una cantidad sin animales se rechaza: no habría a quién descontar de la población.
 */
export function readAnimalSelection(body: Record<string, unknown>): AnimalSelection {
  const { id_animales, id_animal, cantidad } = body || {};
  const raw = Array.isArray(id_animales) && id_animales.length
    ? id_animales
    : id_animal
      ? [id_animal]
      : [];
  if (!raw.length) {
    return { ids: [], error: 'Seleccione los animales que salen de la población', campo: 'id_animales' };
  }
  const ids = [...new Set(raw.map(Number))];
  if (ids.some((n) => !Number.isInteger(n) || n <= 0)) {
    return { ids: [], error: 'Los animales seleccionados no son válidos', campo: 'id_animales' };
  }
  if (cantidad != null && cantidad !== '' && Number(cantidad) !== ids.length) {
    return {
      ids: [],
      error: `La cantidad (${cantidad}) no coincide con los animales seleccionados (${ids.length})`,
      campo: 'cantidad',
    };
  }
  return { ids };
}
