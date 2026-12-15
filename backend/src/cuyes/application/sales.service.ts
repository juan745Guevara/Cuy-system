import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { SalesRepositoryPort } from '../domain/ports/sales.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';

import { isValidDateStr, esFechaFutura } from '../../shared/utils/helpers';
import { readAnimalSelection } from '../../shared/animals/animal-selection';

type Comprobante = { tipo: string; serie: string; numero: string };

/**
 * CU-03: toda venta se respalda con el comprobante emitido por la caja UNAS.
 * Devuelve el comprobante normalizado o el campo que falta.
 */
function leerComprobante(body: Record<string, unknown>): { comprobante?: Comprobante; campo?: string } {
  const limpio = (v: unknown) => (v == null ? '' : String(v).trim());
  const tipo = limpio(body?.tipo_comprobante);
  const serie = limpio(body?.serie).toUpperCase();
  const numero = limpio(body?.numero);
  if (!tipo) return { campo: 'tipo_comprobante' };
  if (!serie) return { campo: 'serie' };
  if (!numero) return { campo: 'numero' };
  return { comprobante: { tipo, serie, numero } };
}

const comprobanteDuplicado = (c: Comprobante, previa: { id: number; fecha: unknown; granja: string }) =>
  fail(`El comprobante ${c.serie}-${c.numero} ya se usó en la venta #${previa.id}`, 409, {
    campo: 'numero',
    venta_previa: previa,
  });

@Injectable()
export class SalesService {
  constructor(
    private readonly repository: SalesRepositoryPort,
    private readonly cuyesDeps: CuyesDepsService,
  ) {}

  private get audit() {
    return this.cuyesDeps.toDeps().audit;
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
    const {
      fecha,
      comprador,
      precio,
      observaciones,
    } = body || {};
    if (!fecha) return fail('Indique la fecha', 400, { campo: 'fecha' });
    if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo: 'fecha' });
    if (esFechaFutura(fecha)) {
      return fail('La fecha no puede ser futura', 400, { campo: 'fecha' });
    }
    const seleccion = readAnimalSelection(body);
    if (seleccion.error) return fail(seleccion.error, 400, { campo: seleccion.campo });
    const { ids } = seleccion;
    const { comprobante, campo } = leerComprobante(body);
    if (!comprobante) {
      return fail(`Indique ${campo} (comprobante emitido por la caja de la UNAS)`, 400, { campo });
    }

    try {
      const result = await this.repository.create({
        farmId,
        userId,
        data: {
          ids,
          fecha,
          comprador,
          precio,
          tipo_comprobante: comprobante.tipo,
          serie: comprobante.serie,
          numero: comprobante.numero,
          observaciones,
        },
      });
      if (result.error === 'COMPROBANTE_DUPLICADO') {
        return comprobanteDuplicado(comprobante, result.venta_previa);
      }
      if (result.error === 'ANIMAL_NO_DISPONIBLE') {
        return fail('Algunos animales ya no están activos (vendidos, muertos o descartados)', 409, {
          campo: 'id_animales',
          no_disponibles: result.no_disponibles,
        });
      }
      const row = result.venta;
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'venta',
        idEntidad: row.id,
        despues: { ...row, id_animales: ids },
        detalle: `Venta de ${ids.length} ${row.categoria || 'animals'} - ${comprobante.tipo} ${comprobante.serie}-${comprobante.numero}`,
      });
      return ok(row, 201);
    } catch (err) {
      return fromError(err);
    }
  }

  async listDiscards(farmId: number) {
    return ok(await this.repository.listDiscards(farmId));
  }

  async sellDiscards({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const { fecha, comprador, precio, id_animales } = body || {};
    if (!fecha) return fail('Indique la fecha', 400, { campo: 'fecha' });
    if (!Array.isArray(id_animales) || !id_animales.length) {
      return fail('Seleccione al menos un animal', 400, { campo: 'id_animales' });
    }
    if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo: 'fecha' });
    if (esFechaFutura(fecha)) {
      return fail('La fecha no puede ser futura', 400, { campo: 'fecha' });
    }
    const { comprobante, campo } = leerComprobante(body);
    if (!comprobante) {
      return fail(`Indique ${campo} (comprobante emitido por la caja de la UNAS)`, 400, { campo });
    }
    const ids = [...new Set((id_animales as number[]).map(Number).filter((n) => Number.isFinite(n)))];

    try {
      const result = await this.repository.sellDiscards({
        farmId,
        userId,
        fecha: String(fecha),
        comprador: comprador ? String(comprador) : undefined,
        precio: precio != null ? Number(precio) : undefined,
        ids,
        comprobante,
      });
      if (result.error === 'COMPROBANTE_DUPLICADO') {
        return comprobanteDuplicado(comprobante, result.venta_previa);
      }
      if (result.error) {
        return fail(result.error, 400, { animales: result.animales });
      }
      const ventas = result.ventas as any[];
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'venta',
        idEntidad: ventas[0]?.id,
        despues: ventas,
        detalle: `Venta agrupada de ${ventas.length} descarte(s) - ${comprobante.tipo} ${comprobante.serie}-${comprobante.numero}`,
      });
      return ok({ registradas: ventas.length, ventas }, 201);
    } catch (err) {
      return fromError(err);
    }
  }

  async list(farmId: number) {
    return ok(await this.repository.list(farmId));
  }
}
