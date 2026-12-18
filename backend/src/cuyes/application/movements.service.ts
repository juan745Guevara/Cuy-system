import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { MovementsRepositoryPort } from '../domain/ports/movements.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';
import { areaConflict, capacityConflict, excedeCapacidad, fueraDeArea } from './cage-checks';
import { isValidDateStr, todayISO as hoyISO } from '../../shared/utils/helpers';

/** Rechaza fechas imposibles (2025-02-29, 2026-13-01) y futuras antes de llegar a la base. */
function validarFecha(fecha: unknown) {
  if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo: 'fecha' });
  if (String(fecha) > hoyISO()) return fail('La fecha no puede ser futura', 400, { campo: 'fecha' });
  return null;
}

@Injectable()
export class MovementsService {
  constructor(
    private readonly repository: MovementsRepositoryPort,
    private readonly cuyesDeps: CuyesDepsService,
  ) {}

  private areaRules() {
    return this.cuyesDeps.toDeps().areaRules;
  }

  private get audit() {
    return this.cuyesDeps.toDeps().audit;
  }


    async relocate({ farmId, userId, body }) {
      const {
        fecha,
        id_recinto_destino,
        motivo,
        ids_animales,
        id_recinto_origen_completa,
        confirmar_capacidad,
        confirmar_area
      } = body || {};

      if (!fecha || !id_recinto_destino) {
        return fail('Indique la fecha y la jaula de destino');
      }
      const errorFecha = validarFecha(fecha);
      if (errorFecha) return errorFecha;

      try {
        const destino = await this.repository.getCage(null, id_recinto_destino, farmId);
        if (!destino) return fail('La jaula de destino no existe en esta granja');

        let animalIds = Array.isArray(ids_animales) ? ids_animales.map(Number) : [];
        if (id_recinto_origen_completa) {
          animalIds = await this.repository.getAnimalsFromCage(
            null,
            id_recinto_origen_completa,
            farmId
          );
        }
        if (!animalIds.length) return fail('Seleccione al menos un animal');

        const animales = await this.repository.getActiveAnimals(null, animalIds, farmId);
        if (animales.length !== animalIds.length) {
          return fail('Algunos animales ya no están activos en esta granja');
        }

        for (const a of animales) {
          if (a.fecha_nacimiento && fecha < new Date(a.fecha_nacimiento).toISOString().slice(0, 10)) {
            return fail(`La fecha es anterior al nacimiento de ${a.codigo}`);
          }
        }

        const excedio = excedeCapacidad(destino, animales.length);
        if (excedio && !confirmar_capacidad) return capacityConflict(destino, animales.length);

        const avisosArea = fueraDeArea(this.areaRules(), animales, destino);
        if (avisosArea.length && !confirmar_area) {
          return areaConflict(this.areaRules(), avisosArea, destino);
        }
        if (avisosArea.length && confirmar_area && !(motivo || '').trim()) {
          return fail('Indique el motivo para confirmar un animal fuera de su área', 400, {
            campo: 'motivo'
          });
        }

        const creados = await this.repository.executeRelocation({
          farmId,
          userId,
          fecha,
          idJaulaDestino: id_recinto_destino,
          motivo,
          animales,
          excedio,
          avisosArea
        });

        await this.audit.write({
          userId,
          farmId,
          accion: 'crear',
          entidad: 'movimiento',
          idEntidad: creados[0].id,
          despues: creados,
          detalle: `${creados.length} animal(es) trasladado(s) a la jaula ${id_recinto_destino}`
        });

        return ok(
          {
            trasladados: creados.length,
            excedio_capacidad: excedio,
            movimientos: creados
          },
          201
        );
      } catch (err) {
        return fromError(err);
      }
    }
    async destinationCages({ farmId, farmIdDestino, user, userFarms }) {
      const idDest = Number(farmIdDestino);
      const enAlcance =
        user.rol === 'superadmin' ||
        (userFarms || []).some((g) => Number(g.id) === idDest);
      if (!enAlcance) return fail('No tiene acceso a la granja de destino', 403);

      const origen = await this.repository.getFarmSpecies(farmId);
      const dest = await this.repository.getActiveFarm(idDest);
      if (!origen || !dest) return fail('Granja inválida');
      if (origen.id_especie !== dest.id_especie) {
        return fail('La granja de destino es de otra especie');
      }

      return ok(await this.repository.listDestinationCages(idDest));
    }
    async transfer({ farmId, userId, user, userFarms, body }) {
      const {
        fecha,
        id_granja_destino,
        id_recinto_destino,
        ids_animales,
        motivo,
        confirmar_capacidad
      } = body || {};

      if (!fecha || !id_granja_destino || !id_recinto_destino || !ids_animales?.length) {
        return fail(
          'Indique la fecha, la granja y la jaula de destino y los animales'
        );
      }
      if (!(motivo || '').trim()) {
        return fail('Indique el motivo de la transferencia');
      }
      const errorFecha = validarFecha(fecha);
      if (errorFecha) return errorFecha;

      const enAlcance =
        user.rol === 'superadmin' ||
        (userFarms || []).some((g) => Number(g.id) === Number(id_granja_destino));
      if (!enAlcance) return fail('No tiene acceso a la granja de destino', 403);

      const origen = await this.repository.getFarmSpecies(farmId);
      const dest = await this.repository.getActiveFarm(id_granja_destino);
      if (!origen || !dest) return fail('Granja de origen o de destino inválida');
      if (origen.id_especie !== dest.id_especie) {
        return fail('Solo se puede transferir entre granjas de la misma especie');
      }
      if (Number(id_granja_destino) === Number(farmId)) {
        return fail('Para mover dentro de la misma granja use el traslado');
      }

      try {
        const jaulaDest = await this.repository.getCage(null, id_recinto_destino, id_granja_destino);
        if (!jaulaDest) return fail('Jaula de destino inválida');

        const animalIds = ids_animales.map(Number);
        const animales = await this.repository.getTransferAnimals(null, animalIds, farmId);
        if (animales.length !== animalIds.length) {
          return fail('Algunos animales ya no están activos en la granja de origen');
        }

        for (const a of animales) {
          if (a.fecha_nacimiento && fecha < new Date(a.fecha_nacimiento).toISOString().slice(0, 10)) {
            return fail(`La fecha es anterior al nacimiento de ${a.codigo}`);
          }
          const clash = await this.repository.codeExistsInFarm(
            null,
            id_granja_destino,
            a.codigo_norm,
            a.id
          );
          if (clash) {
            return fail(`El código ${a.codigo} ya existe en la granja de destino`, 409, {
              codigo: a.codigo
            });
          }
        }

        const excedio = excedeCapacidad(jaulaDest, animales.length);
        if (excedio && !confirmar_capacidad) return capacityConflict(jaulaDest, animales.length);

        const creados = await this.repository.executeTransfer({
          granjaOrigen: farmId,
          granjaDestino: id_granja_destino,
          userId,
          fecha,
          idJaulaDestino: id_recinto_destino,
          motivo,
          animales,
          excedio
        });

        await this.audit.write({
          userId,
          farmId,
          accion: 'crear',
          entidad: 'movimiento',
          idEntidad: creados[0].id,
          despues: creados,
          detalle: `${creados.length} animal(es) transferido(s) a la granja ${id_granja_destino}`
        });

        return ok(
          {
            transferidos: creados.length,
            excedio_capacidad: excedio,
            movimientos: creados
          },
          201
        );
      } catch (err) {
        return fromError(err);
      }
    }
    async animalHistory({ farmId, animalId, conTransferencias = true }) {
      return ok(await this.repository.animalHistory(animalId, farmId, conTransferencias));
    }
    async cageHistory({ farmId, jaulaId, query, conTransferencias = true }) {
      const fecha = query?.fecha || hoyISO();
      const jaula = await this.repository.findCageInFarm(jaulaId, farmId);
      if (!jaula) return fail('Jaula no encontrada', 404);

      const [actuales, enFecha, historial] = await Promise.all([
        this.repository.currentAnimalsInCage(jaulaId, farmId),
        this.repository.animalsOnDate(jaulaId, fecha, farmId),
        this.repository.cageHistory(jaulaId, fecha, farmId, conTransferencias),
      ]);

      return ok({
        fecha,
        jaula,
        actuales,
        en_fecha: enFecha,
        historial
      });
    }
    async list(farmId, conTransferencias = true) {
      return ok(await this.repository.listRecent(farmId, conTransferencias));
    }
    async listOvercapacity(farmId) {
      return ok(await this.repository.listOvercapacity(farmId));
    }
    async listOutOfArea(farmId) {
      const rows = await this.repository.listAnimalsWithArea(farmId);
      return ok(
        rows.filter((r) =>
          this.areaRules().isAnimalOutOfArea(
            { sexo: r.sexo, proposito_area: r.proposito_area },
            r.proposito_actual
          )
        )
      );
    }
}
