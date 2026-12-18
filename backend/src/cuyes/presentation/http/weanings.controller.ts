import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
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
import { WEANINGS_SERVICE } from '../../cuyes.tokens';
import { IdPipe } from '../../../shared/http/id.pipe';
import { PERMISOS } from '../../../shared/auth/permisos';

@ApiTags('Cuyes · Destetes')
@Controller('cuyes/weanings')
@FarmScope()
export class WeaningsController {
  constructor(@Inject(WEANINGS_SERVICE) private readonly service: any) {}

  @Get()
  @ApiOperation({ summary: 'Listar destetes' })
  async list(@FarmId() farmId: number) {
    return unwrapServiceResult(await this.service.list(farmId));
  }

  @Get('births/:id/pups')
  @ApiOperation({ summary: 'Crías activas de un parto, para elegir su destino al destete' })
  async pups(@FarmId() farmId: number, @Param('id', IdPipe) id: number) {
    return unwrapServiceResult(await this.service.listPups(farmId, id));
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.reproduccion_registrar)
  @ApiOperation({ summary: 'Registrar destete de un parto' })
  @ApiJsonBody(
    {
      id_parto: 'integer',
      fecha: 'date',
      crias: {
        type: 'object[]',
        description:
          'Una entrada por cada cría activa del parto. El peso (g) es opcional y solo va en las destetadas.',
        example: [
          { id_animal: 101, destino: 'destetado', peso: 250 },
          { id_animal: 102, destino: 'muerto' },
        ],
      },
      id_recinto_m: 'integer',
      id_recinto_h: 'integer',
      confirmar_capacidad: {
        type: 'boolean',
        description: 'Confirma el traslado aunque la jaula quede sobre su capacidad.',
      },
      confirmar_area: {
        type: 'boolean',
        description: 'Confirma el traslado aunque el área no corresponda al sexo o la categoría.',
      },
    },
    ['id_parto', 'fecha', 'crias'],
  )
  async register(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.register({ farmId, userId: user.id, body }),
    );
  }
}
