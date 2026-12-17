import { AuditRepositoryPort } from '../../domain/ports/audit.repository.port';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../shared/prisma/prisma.service';
import { restoreAnimals, SqlClient } from '../../../shared/animals/animal-discharge';

const rawClient = (tx: Prisma.TransactionClient): SqlClient => ({
  query: async (sql, params = []) => ({ rows: await tx.$queryRawUnsafe<any[]>(sql, ...params) }),
});

@Injectable()
export class AuditRepository extends AuditRepositoryPort {
  constructor(private readonly prisma: PrismaService) { super(); }

  list(
    farmId: number,
    filters: { entidad?: string; idEntidad?: number | null; desde?: string | null; hasta?: string | null },
  ) {
    const params: unknown[] = [farmId];
    let sql = `
      SELECT a.*, u.nombre AS usuario_nombre, u.email AS usuario_email
      FROM audit_log a
      LEFT JOIN usuarios u ON u.id = a.id_usuario
      WHERE (a.id_granja = $1 OR a.id_granja IS NULL)`;
    if (filters.entidad) {
      params.push(filters.entidad);
      sql += ` AND a.entidad = $${params.length}`;
    }
    if (filters.idEntidad) {
      params.push(filters.idEntidad);
      sql += ` AND a.id_entidad = $${params.length}`;
    }
    if (filters.desde) {
      params.push(filters.desde);
      sql += ` AND a.created_at >= $${params.length}::date`;
    }
    if (filters.hasta) {
      params.push(filters.hasta);
      sql += ` AND a.created_at < $${params.length}::date + 1`;
    }
    sql += ' ORDER BY a.created_at DESC LIMIT 200';
    return this.prisma.$queryRawUnsafe(sql, ...params);
  }

  findMortality(id: number, farmId: number) {
    return this.prisma.mortalidad.findFirst({
      where: { id, id_granja: farmId },
    });
  }

  findSale(id: number, farmId: number) {
    return this.prisma.venta.findFirst({
      where: { id, id_granja: farmId },
    });
  }

  voidMortality(id: number, farmId: number, motivo: string) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.mortalidad.updateMany({
        where: { id, id_granja: farmId, NOT: { anulado: true } },
        data: { anulado: true, motivo_anulacion: motivo },
      });
      if (!count) return null;
      const reactivados = await restoreAnimals(rawClient(tx), 'mortalidad', id);
      const registro = await tx.mortalidad.findFirst({ where: { id, id_granja: farmId } });
      return { registro, reactivados };
    });
  }

  voidSale(id: number, farmId: number, motivo: string) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.venta.updateMany({
        where: { id, id_granja: farmId, NOT: { anulado: true } },
        data: { anulado: true, motivo_anulacion: motivo },
      });
      if (!count) return null;
      const reactivados = await restoreAnimals(rawClient(tx), 'venta', id);
      const registro = await tx.venta.findFirst({ where: { id, id_granja: farmId } });
      return { registro, reactivados };
    });
  }
}
