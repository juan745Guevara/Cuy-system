import { Injectable } from '@nestjs/common';
import { ok, fromError } from '../../shared/kernel/service-result.kernel';
import { hoyEnZona } from '../../shared/kernel/hoy.kernel';
import { ProcesosRepositoryPort } from '../domain/ports/procesos.repository.port';

@Injectable()
export class ProcesosService {
  constructor(private readonly repository: ProcesosRepositoryPort) {}

  async resumen(farmId: number, conVentas = true) {
    try {
      return ok(await this.repository.resumenFases(farmId, hoyEnZona(), conVentas));
    } catch (err) {
      return fromError(err);
    }
  }
}
