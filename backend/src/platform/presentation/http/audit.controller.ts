import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiJsonBody } from '../../../shared/http/api-json-body.decorator';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { LoadUserFarmsGuard } from '../../../shared/guards/load-user-farms.guard';
import { FarmAccessGuard } from '../../../shared/guards/farm-access.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { FarmId } from '../../../shared/decorators/farm-id.decorator';
import { AuthUser } from '../../../shared/auth/auth-user.types';
import { unwrapServiceResult } from '../../../shared/http/service-result';
import { AUDIT_SERVICE } from '../../platform.tokens';
import { IdPipe } from '../../../shared/http/id.pipe';
import { PERMISOS } from '../../../shared/auth/permisos';

@ApiTags('Auditoría')
@ApiBearerAuth('jwt')
@ApiHeader({ name: 'x-farm-id', description: 'ID de la granja activa', required: true })
@Controller('audit')
@UseGuards(JwtAuthGuard, LoadUserFarmsGuard, FarmAccessGuard, RolesGuard)
export class AuditController {
  constructor(@Inject(AUDIT_SERVICE) private readonly auditService: any) {}

  @Get()
  @Roles(...PERMISOS.auditoria)
  @ApiOperation({ summary: 'Bitácora de auditoría de la granja' })
  async list(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, string>,
  ) {
    return unwrapServiceResult(await this.auditService.list(farmId, query, user.rol));
  }

  @Post('void/mortality/:id')
  @Roles(...PERMISOS.auditoria)
  @ApiOperation({ summary: 'Anular un registro de mortalidad' })
  @ApiJsonBody({ motivo: 'string' }, ['motivo'])
  async voidMortality(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Param('id', IdPipe) id: number,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.auditService.voidMortality({
        farmId,
        userId: user.id,
        id,
        body,
      }),
    );
  }

  @Post('void/sale/:id')
  @Roles(...PERMISOS.auditoria)
  @ApiOperation({ summary: 'Anular una venta' })
  @ApiJsonBody({ motivo: 'string' }, ['motivo'])
  async voidSale(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Param('id', IdPipe) id: number,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.auditService.voidSale({
        farmId,
        userId: user.id,
        id,
        body,
      }),
    );
  }
}
