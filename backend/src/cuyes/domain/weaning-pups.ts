import { ESPECIE_ABS } from '../../platform/domain/weighings.constants';

/** Traslado de una cría al destetar, ya revisado contra las reglas de Movimientos. */
export type WeaningMove = {
  id_animal: number;
  id_jaula_destino: number;
  excedio: boolean;
  aviso_area: boolean;
};

export type PupDestination = {
  id_animal: number;
  destino: 'destetado' | 'muerto';
  peso: number | null;
};

/** Lee el destino de cada cría al destete (`crias[]`): destetada, con su peso, o muerta. */
export function readPupDestinations(crias: unknown): {
  destinos: PupDestination[];
  error?: string;
} {
  const falla = (error: string) => ({ destinos: [], error });
  if (!Array.isArray(crias)) return falla('crias must list the destination of each pup');

  const destinos: PupDestination[] = [];
  const vistos = new Set<number>();
  for (const c of crias) {
    const id = Number(c?.id_animal);
    if (!Number.isInteger(id) || id <= 0) return falla('crias must contain valid animal ids');
    if (vistos.has(id)) return falla(`pup ${id} is repeated`);
    vistos.add(id);
    if (c.destino !== 'destetado' && c.destino !== 'muerto') {
      return falla(`pup ${id} needs a destination: destetado or muerto`);
    }
    const peso = c.peso == null || c.peso === '' ? null : Number(c.peso);
    if (peso !== null && c.destino === 'muerto') {
      return falla(`pup ${id} is dead and cannot have a weaning weight`);
    }
    if (peso !== null && !(peso >= ESPECIE_ABS.min && peso <= ESPECIE_ABS.max)) {
      return falla(`invalid weight for pup ${id} (${ESPECIE_ABS.min}-${ESPECIE_ABS.max} g)`);
    }
    destinos.push({ id_animal: id, destino: c.destino, peso });
  }
  return { destinos };
}
