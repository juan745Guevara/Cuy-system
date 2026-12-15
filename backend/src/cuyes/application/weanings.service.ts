import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { WeaningsRepositoryPort } from '../domain/ports/weanings.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';

import { PupDestination, WeaningMove, readPupDestinations } from '../domain/weaning-pups';
import { areaConflict, capacityConflict, excedeCapacidad, fueraDeArea } from './cage-checks';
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

  private get areaRules() {
    return this.cuyesDeps.toDeps().areaRules;
  }

  /**
   * CUY-09: las crías destetadas pasan a la jaula elegida para su sexo. Revisa cada jaula
   * con las reglas de Movimientos (capacidad, sexo y categoría del área) antes de guardar.
   */
  private async planMoves(
    farmId: number,
    idParto: number,
    destinos: PupDestination[],
    jaulaPorSexo: Record<'M' | 'H', unknown>,
  ) {
    const destetadas = new Set(destinos.filter((d) => d.destino === 'destetado').map((d) => d.id_animal));
    const crias = (await this.repository.listActivePups(farmId, idParto)).filter((c) =>
      destetadas.has(Number(c.id)),
    );
    const categoria = await this.repository.weaningCategory(farmId);
    const grupos = new Map<number, { jaula: any; crias: any[] }>();
    for (const sexo of ['M', 'H'] as const) {
      if (!jaulaPorSexo[sexo]) continue;
      const id = Number(jaulaPorSexo[sexo]);
      const campo = sexo === 'M' ? 'id_jaula_m' : 'id_jaula_h';
      const jaula = Number.isInteger(id) && id > 0 ? await this.repository.findCage(farmId, id) : null;
      if (!jaula) return { error: fail('La jaula de destino no existe en esta granja', 400, { campo }) };
      const grupo = grupos.get(id) || { jaula, crias: [] };
      grupo.crias.push(
        ...crias
          .filter((c) => (c.sexo === 'M' ? 'M' : 'H') === sexo && c.id_jaula !== id)
          .map((c) => ({ ...c, id: Number(c.id), proposito_area: categoria?.proposito_area })),
      );
      grupos.set(id, grupo);
    }

    const excedidas: { jaula: any; aMover: number }[] = [];
    const fueraArea: { jaula: any; crias: any[] }[] = [];
    const traslados: WeaningMove[] = [];
    for (const [id, { jaula, crias: aMover }] of grupos) {
      if (!aMover.length) continue;
      const excedio = excedeCapacidad(jaula, aMover.length);
      if (excedio) excedidas.push({ jaula, aMover: aMover.length });
      const avisos = fueraDeArea(this.areaRules, aMover, jaula);
      if (avisos.length) fueraArea.push({ jaula, crias: avisos });
      for (const c of aMover) {
        traslados.push({
          id_animal: c.id,
          id_jaula_destino: id,
          excedio,
          aviso_area: avisos.includes(c),
        });
      }
    }
    return { traslados, excedidas, fueraArea };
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
      confirmar_capacidad,
      confirmar_area,
    } = body || {};
    if (!id_parto || !fecha_destete) {
      return fail('Indique el parto y la fecha de destete');
    }
    if (!isValidDateStr(fecha_destete)) {
      return fail('Fecha de destete inválida', 400, { campo: 'fecha_destete' });
    }
    if (esFechaFutura(fecha_destete)) {
      return fail('La fecha de destete no puede ser futura', 400, {
        campo: 'fecha_destete',
      });
    }

    const parto = await this.repository.findBirth(farmId, Number(id_parto));
    if (!parto) return fail('Parto no encontrado', 404);
    const fechaPartoISO = new Date(parto.fecha_parto).toISOString().slice(0, 10);
    if (String(fecha_destete) <= fechaPartoISO) {
      return fail('La fecha de destete debe ser posterior al parto', 400, {
        campo: 'fecha_destete',
      });
    }

    const { destinos, error } = readPupDestinations(crias);
    if (error) return fail(error, 400, { campo: 'crias' });

    try {
      const plan = await this.planMoves(farmId, Number(id_parto), destinos, {
        M: id_jaula_m,
        H: id_jaula_h,
      });
      if ('error' in plan) return plan.error;
      const { traslados, excedidas, fueraArea } = plan;
      if (excedidas.length && !confirmar_capacidad) {
        const [{ jaula, aMover }] = excedidas;
        return capacityConflict(jaula, aMover, excedidas.map((e) => e.jaula.codigo));
      }
      if (fueraArea.length && !confirmar_area) {
        const [{ jaula }] = fueraArea;
        return areaConflict(
          this.areaRules,
          fueraArea.flatMap((f) => f.crias),
          jaula,
          fueraArea.map((f) => f.jaula.codigo),
        );
      }

      const result = await this.repository.createWeaning({
        farmId,
        userId,
        parto,
        data: {
          fecha_destete,
          destinos,
          traslados,
          id_jaula_m,
          id_jaula_h,
        },
      });
      if (result.error === 'DESTETE_DUPLICADO') {
        return fail('Este parto ya tiene un destete registrado', 409, {
          campo: 'id_parto',
          destete_previo: result.destete_previo,
        });
      }
      if (result.error === 'CRIAS_NO_COINCIDEN') {
        return fail('Cada cría viva de la camada necesita una jaula de destino', 409, {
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
        detalle: `Destete #${destete.id}: ${destete.destetados_m}M/${destete.destetados_h}H, ${destete.muertos} muertos, del parto #${id_parto}`,
      });
      return ok(
        {
          ...destete,
          peso_promedio_destete: promedioDestete(destete),
          crias_actualizadas: destinos.length,
          trasladadas: traslados.length,
          excedio_capacidad: excedidas.length > 0,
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
    if (!parto) return fail('Parto no encontrado', 404);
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
