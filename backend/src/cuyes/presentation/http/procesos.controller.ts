import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { puede } from '../../../shared/auth/permisos';
import { AuthUser } from '../../../shared/auth/auth-user.types';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { FarmId } from '../../../shared/decorators/farm-id.decorator';
import { FarmScope } from '../../../shared/decorators/farm-scope.decorator';
import { unwrapServiceResult } from '../../../shared/http/service-result';
import { PROCESOS_SERVICE } from '../../cuyes.tokens';

@ApiTags('Cuyes · Procesos BPMN')
@Controller('cuyes/procesos')
@FarmScope()
export class ProcesosController {
  constructor(@Inject(PROCESOS_SERVICE) private readonly service: any) {}

  @Get('resumen')
  @ApiOperation({
    summary: 'Resumen por fase del flujo BPMN (Crianza → Reproducción → Ventas)',
    description: 'La fase de ventas se omite para los roles sin acceso a ventas.',
  })
  async resumen(@FarmId() farmId: number, @CurrentUser() user: AuthUser) {
    return unwrapServiceResult(await this.service.resumen(farmId, puede(user.rol, 'ventas_consultar')));
  }
}
