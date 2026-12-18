import { Injectable } from '@nestjs/common';
import { ok, fail, fromError } from '../../shared/kernel/service-result.kernel';
import { BirthsRepositoryPort } from '../domain/ports/births.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';
import type { PesoCria } from '../../shared/database/pesos.sql';

import {
  normalizeCodigo,
  isValidDateStr,
  promedioCamada,
  leerPesos,
  esFechaFutura,
} from '../../shared/utils/helpers';

@Injectable()
export class BirthsService {
  constructor(
    private readonly repository: BirthsRepositoryPort,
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
      id_hembra,
      id_empadre,
      fecha,
      vivos_m = 0,
      vivos_h = 0,
      muertos = 0,
      pesos_m,
      pesos_h,
    } = body || {};
    if (!id_hembra || !fecha) {
      return fail('Indique la hembra y la fecha de parto', 400, {
        campo: 'fecha',
      });
    }
    if (!isValidDateStr(fecha)) {
      return fail('Fecha de parto inválida', 400, { campo: 'fecha' });
    }
    if (esFechaFutura(fecha)) {
      return fail('La fecha de parto no puede ser futura', 400, {
        campo: 'fecha',
      });
    }
    const vm = Number(vivos_m) || 0;
    const vh = Number(vivos_h) || 0;
    const mu = Number(muertos) || 0;
    if (vm < 0 || vh < 0 || mu < 0) {
      return fail('Las cantidades no pueden ser negativas');
    }
    const tamanoCamada = vm + vh + mu;
    if (tamanoCamada <= 0) {
      return fail('Indique cuántas crías nacieron vivas o muertas');
    }
    if (mu > tamanoCamada) {
      return fail('Los muertos no pueden superar el tamaño de la camada', 400, { campo: 'muertos' });
    }
    const pesos: PesoCria[] = [];
    for (const [sexo, campo, valor] of [['M', 'pesos_m', pesos_m], ['H', 'pesos_h', pesos_h]] as const) {
      const leidos = leerPesos(valor);
      if (leidos.invalido) {
        return fail('El peso de cada cría debe ser mayor que cero', 400, { campo, posicion: leidos.invalido });
      }
      leidos.pesos.forEach((p, i) => {
        if (p !== null) pesos.push({ sexo, orden: i + 1, peso_gramos: p });
      });
    }

    const madre = await this.repository.findActiveFemale(
      farmId,
      Number(id_hembra),
    );
    if (!madre) return fail('Hembra inválida');

    try {
      const { parto, crias } = await this.repository.createBirth({
        farmId,
        userId,
        data: {
          id_hembra,
          id_empadre,
          fecha,
          vm,
          vh,
          mu,
          pesos,
          madre,
          normalizeCodigo,
        },
      });
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'parto',
        idEntidad: parto.id,
        despues: { ...parto, crias },
        detalle: `Parto #${parto.id}: ${vm}M/${vh}H (${(crias as any[]).length} crías), ${mu} nacidos muertos`,
      });
      return ok(
        {
          ...parto,
          peso_promedio_nacimiento: promedioCamada(pesos),
          gazapos: crias,
        },
        201,
      );
    } catch (err) {
      return fromError(err);
    }
  }

  async list(farmId: number) {
    const rows = await this.repository.listBirths(farmId);
    return ok(
      (rows as any[]).map((p) => ({
        ...p,
        peso_promedio_nacimiento: promedioCamada(p.pesos),
      })),
    );
  }
}
