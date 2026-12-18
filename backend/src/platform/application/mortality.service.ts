import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { MortalityRepositoryPort } from '../domain/ports/mortality.repository.port';
import { SharedDepsService } from '../../shared/deps/shared-deps.service';

import { isValidDateStr, esFechaFutura } from '../../shared/utils/helpers';
import { readAnimalSelection } from '../../shared/animals/animal-selection';

@Injectable()
export class MortalityService {
  constructor(
    private readonly repository: MortalityRepositoryPort,
    private readonly sharedDeps: SharedDepsService,
  ) {}

  private get audit() {
    return this.sharedDeps.audit;
  }

  async create({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const { fecha, causa, id_recinto } = body || {};
    if (!fecha) return fail('Indique la fecha', 400, { campo: 'fecha' });
    if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo: 'fecha' });
    if (esFechaFutura(fecha)) {
      return fail('La fecha no puede ser futura', 400, { campo: 'fecha' });
    }
    const seleccion = readAnimalSelection(body);
    if (seleccion.error) return fail(seleccion.error, 400, { campo: seleccion.campo });
    const { ids } = seleccion;

    try {
      const result = await this.repository.create({
        farmId,
        userId,
        data: {
          ids,
          fecha,
          causa,
          id_recinto,
        },
      });
      if (result.error === 'ANIMAL_NO_DISPONIBLE') {
        return fail('Algunos animales ya no están en la población (vendidos o ya muertos)', 409, {
          campo: 'id_animales',
          no_disponibles: result.no_disponibles,
        });
      }
      const row = result.registro;
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'mortalidad',
        idEntidad: row.id,
        despues: { ...row, id_animales: ids },
        detalle: `Mortalidad de ${ids.length} ${row.categoria || 'animals'}`,
      });
      return ok(row, 201);
    } catch (err) {
      return fromError(err);
    }
  }

  async list(farmId: number) {
    return ok(await this.repository.list(farmId));
  }
}
