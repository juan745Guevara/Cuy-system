import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiJsonBody } from '../../../shared/http/api-json-body.decorator';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { FarmId } from '../../../shared/decorators/farm-id.decorator';
import { AuthUser } from '../../../shared/auth/auth-user.types';
import { unwrapServiceResult } from '../../../shared/http/service-result';
import { FarmScope } from '../../../shared/decorators/farm-scope.decorator';
import { RANKING_SERVICE } from '../../cuyes.tokens';
import { IdPipe } from '../../../shared/http/id.pipe';
import { PERMISOS } from '../../../shared/auth/permisos';

@ApiTags('Cuyes · Ranking')
@Controller('cuyes/ranking')
@FarmScope()
export class RankingController {
  constructor(@Inject(RANKING_SERVICE) private readonly service: any) {}

  @Get('config')
  @ApiOperation({ summary: 'Ponderación de los criterios del ranking' })
  async getConfig(@FarmId() farmId: number) {
    return unwrapServiceResult(await this.service.getConfig(farmId));
  }

  @Get()
  @ApiOperation({ summary: 'Ranking de reproductores' })
  async list(@FarmId() farmId: number, @Query() query: Record<string, string>) {
    return unwrapServiceResult(await this.service.list({ farmId, query }));
  }

  @Put('config')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.configurar)
  @ApiOperation({ summary: 'Actualizar la ponderación de los criterios del ranking' })
  @ApiJsonBody({
    ponderacion_partos: { type: 'number', example: 20 },
    ponderacion_camada: { type: 'number', example: 25 },
    ponderacion_destete: { type: 'number', example: 20 },
    ponderacion_mortalidad: { type: 'number', example: 15 },
    ponderacion_peso_nacimiento: { type: 'number', example: 10 },
    ponderacion_peso_destete: { type: 'number', example: 10 },
    ponderacion_prenez_macho: { type: 'number', example: 30 },
  })
  async updateConfig(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.updateConfig({ farmId, userId: user.id, body }),
    );
  }

  @Post(':id_animal/mark')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.alertas_atender)
  @ApiOperation({ summary: 'Marcar un reproductor para descarte o reemplazo' })
  @ApiJsonBody(
    { accion: { type: 'string', enum: ['descarte', 'reemplazo'] } },
    ['accion'],
  )
  async mark(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Param('id_animal', IdPipe) animalId: number,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.mark({
        farmId,
        userId: user.id,
        animalId,
        body,
      }),
    );
  }
}
