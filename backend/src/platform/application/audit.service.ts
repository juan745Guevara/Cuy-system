import { Injectable } from '@nestjs/common';
import { ok, fail } from '../../shared/kernel/service-result.kernel';
import { AuditRepositoryPort } from '../domain/ports/audit.repository.port';
import { SharedDepsService } from '../../shared/deps/shared-deps.service';
import { isValidDateStr } from '../../shared/utils/helpers';

@Injectable()
export class AuditService {
  constructor(
    private readonly repository: AuditRepositoryPort,
    private readonly sharedDeps: SharedDepsService,
  ) {}

  private get audit() {
    return this.sharedDeps.audit;
  }

  async list(farmId: number, query: Record<string, string>, rol?: string) {
    // Rango de fechas (ambos extremos incluidos), para que el filtro no dependa de las 200 filas más recientes.
    for (const campo of ['desde', 'hasta'] as const) {
      if (query[campo] && !isValidDateStr(query[campo])) return fail('Fecha inválida', 400, { campo });
    }
    if (query.desde && query.hasta && query.desde > query.hasta) {
      return fail('La fecha «desde» es posterior a «hasta»', 400, { campo: 'desde' });
    }
    const rows = await this.repository.list(farmId, {
      entidad: query.entidad,
      idEntidad: query.id_entidad ? Number(query.id_entidad) : null,
      desde: query.desde || null,
      hasta: query.hasta || null,
      // Los registros sin granja (sesiones, cuentas, granjas) pueden ser de cuentas ajenas al alcance.
      sinGranja: rol === 'superadmin',
    });
    return ok(rows);
  }

  async voidMortality({
    farmId,
    userId,
    id,
    body,
  }: {
    farmId: number;
    userId: number;
    id: number | string;
    body: Record<string, unknown>;
  }) {
    const { motivo } = body || {};
    if (!(String(motivo || '')).trim()) {
      return fail('Indique el motivo de la anulación');
    }
    const idRegistro = Number(id);
    if (!Number.isInteger(idRegistro)) return fail('id inválido', 400, { campo: 'id' });
    const before = await this.repository.findMortality(idRegistro, farmId);
    if (!before) return fail('Registro no encontrado', 404);
    if ((before as any).anulado) return fail('El registro ya está anulado', 409);

    const result = await this.repository.voidMortality(
      idRegistro,
      farmId,
      String(motivo).trim(),
    );
    if (!result) return fail('El registro ya está anulado', 409);
    const row = { ...result.registro, animales_reactivados: result.reactivados };
    await this.audit.write({
      userId,
      farmId,
      accion: 'anular',
      entidad: 'mortalidad',
      idEntidad: row.id,
      antes: before,
      despues: row,
      detalle: String(motivo).trim(),
    });
    return ok(row);
  }

  async voidSale({
    farmId,
    userId,
    id,
    body,
  }: {
    farmId: number;
    userId: number;
    id: number | string;
    body: Record<string, unknown>;
  }) {
    const { motivo } = body || {};
    if (!(String(motivo || '')).trim()) {
      return fail('Indique el motivo de la anulación');
    }
    const idRegistro = Number(id);
    if (!Number.isInteger(idRegistro)) return fail('id inválido', 400, { campo: 'id' });
    const before = await this.repository.findSale(idRegistro, farmId);
    if (!before) return fail('Registro no encontrado', 404);

    if ((before as any).anulado) return fail('El registro ya está anulado', 409);

    const result = await this.repository.voidSale(idRegistro, farmId, String(motivo).trim());
    if (!result) return fail('El registro ya está anulado', 409);
    const row = { ...result.registro, animales_reactivados: result.reactivados };
    await this.audit.write({
      userId,
      farmId,
      accion: 'anular',
      entidad: 'venta',
      idEntidad: row.id,
      antes: before,
      despues: row,
      detalle: String(motivo).trim(),
    });
    return ok(row);
  }
}
