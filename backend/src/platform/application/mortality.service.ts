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
    const { fecha, causa, id_jaula } = body || {};
    if (!fecha) return fail('date is required', 400, { campo: 'fecha' });
    if (!isValidDateStr(fecha)) return fail('Invalid date', 400, { campo: 'fecha' });
    if (esFechaFutura(fecha)) {
      return fail('date cannot be in the future', 400, { campo: 'fecha' });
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
          id_jaula,
        },
      });
      if (result.error === 'ANIMAL_NO_DISPONIBLE') {
        return fail('some animals are no longer in the population (sold or already dead)', 409, {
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
        detalle: `Mortality of ${ids.length} ${row.categoria || 'animals'}`,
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
