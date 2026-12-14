import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { WeaningsRepositoryPort } from '../domain/ports/weanings.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';

import { readPupDestinations } from '../domain/weaning-pups';
import { isValidDateStr, promedioPesos, esFechaFutura } from '../../shared/utils/helpers';

/** El guardado cuenta a todas las crías; las seis columnas solo alcanzan a tres por sexo. */
const promedioDestete = (d: any) =>
  d.peso_promedio != null
    ? Number(d.peso_promedio)
    : promedioPesos(d.peso_m1, d.peso_m2, d.peso_m3, d.peso_h1, d.peso_h2, d.peso_h3);

@Injectable()
export class WeaningsService {
  constructor(
    private readonly repository: WeaningsRepositoryPort,
    private readonly cuyesDeps: CuyesDepsService,
  ) {}

  private get audit() {
    return this.cuyesDeps.toDeps().audit;
  }

  async register({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const {
      id_parto,
      fecha_destete,
      crias,
      id_jaula_m,
      id_jaula_h,
    } = body || {};
    if (!id_parto || !fecha_destete) {
      return fail('id_parto and fecha_destete are required');
    }
    if (!isValidDateStr(fecha_destete)) {
      return fail('Invalid weaning date', 400, { campo: 'fecha_destete' });
    }
    if (esFechaFutura(fecha_destete)) {
      return fail('fecha_destete cannot be in the future', 400, {
        campo: 'fecha_destete',
      });
    }

    const parto = await this.repository.findBirth(farmId, Number(id_parto));
    if (!parto) return fail('Birth record not found', 404);
    const fechaPartoISO = new Date(parto.fecha_parto).toISOString().slice(0, 10);
    if (String(fecha_destete) <= fechaPartoISO) {
      return fail('fecha_destete must be after the birth date', 400, {
        campo: 'fecha_destete',
      });
    }

    const { destinos, error } = readPupDestinations(crias);
    if (error) return fail(error, 400, { campo: 'crias' });

    try {
      const result = await this.repository.createWeaning({
        farmId,
        userId,
        parto,
        data: {
          fecha_destete,
          destinos,
          id_jaula_m,
          id_jaula_h,
        },
      });
      if (result.error === 'DESTETE_DUPLICADO') {
        return fail('this birth already has a weaning record', 409, {
          campo: 'id_parto',
          destete_previo: result.destete_previo,
        });
      }
      if (result.error === 'CRIAS_NO_COINCIDEN') {
        return fail('every active pup of the litter needs one destination', 409, {
          campo: 'crias',
          sin_destino: result.sin_destino,
          no_disponibles: result.no_disponibles,
        });
      }
      const { destete } = result;
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'destete',
        idEntidad: destete.id,
        despues: destete,
        detalle: `Weaning #${destete.id}: ${destete.destetados_m}M/${destete.destetados_h}H, ${destete.muertos} dead, from birth #${id_parto}`,
      });
      return ok(
        {
          ...destete,
          peso_promedio_destete: promedioDestete(destete),
          crias_actualizadas: destinos.length,
        },
        201,
      );
    } catch (err) {
      return fromError(err);
    }
  }

  /** Crías que siguen vivas del parto: son las que necesitan destino al destetar. */
  async listPups(farmId: number, idParto: number) {
    const parto = await this.repository.findBirth(farmId, idParto);
    if (!parto) return fail('Birth record not found', 404);
    return ok(await this.repository.listActivePups(farmId, idParto));
  }

  async list(farmId: number) {
    const rows = await this.repository.listWeanings(farmId);
    return ok(
      (rows as any[]).map((d) => ({
        ...d,
        peso_promedio_destete: promedioDestete(d),
      })),
    );
  }
}
