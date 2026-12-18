import {
  Body,
  Controller,
  Get,
  Inject,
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
import { SALES_SERVICE } from '../../cuyes.tokens';
import { PERMISOS } from '../../../shared/auth/permisos';

@ApiTags('Cuyes · Ventas')
@Controller('cuyes/sales')
@FarmScope()
export class SalesController {
  constructor(@Inject(SALES_SERVICE) private readonly service: any) {}

  @Get('discards')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.ventas_consultar)
  @ApiOperation({ summary: 'Animales marcados para descarte (vendibles)' })
  async listDiscards(@FarmId() farmId: number) {
    return unwrapServiceResult(await this.service.listDiscards(farmId));
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.ventas_consultar)
  @ApiOperation({ summary: 'Listar ventas' })
  async list(@FarmId() farmId: number) {
    return unwrapServiceResult(await this.service.list(farmId));
  }

  @Post('discards')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.ventas_registrar)
  @ApiOperation({ summary: 'Vender animales de descarte con un comprobante de la caja UNAS' })
  @ApiJsonBody(
    {
      fecha: 'date',
      id_animales: 'integer[]',
      comprador: 'string',
      precio: 'number',
      tipo_comprobante: 'string',
      serie: 'string',
      numero: 'string',
    },
    ['fecha', 'id_animales', 'tipo_comprobante', 'serie', 'numero'],
  )
  async sellDiscards(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.sellDiscards({ farmId, userId: user.id, body }),
    );
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.ventas_registrar)
  @ApiOperation({ summary: 'Registrar venta de uno o varios animales con un comprobante de la caja UNAS' })
  @ApiJsonBody(
    {
      fecha: 'date',
      id_animales: 'integer[]',
      comprador: 'string',
      precio: 'number',
      tipo_comprobante: 'string',
      serie: 'string',
      numero: 'string',
      observaciones: 'string',
    },
    ['fecha', 'id_animales', 'tipo_comprobante', 'serie', 'numero'],
  )
  async create(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.create({ farmId, userId: user.id, body }),
    );
  }
}
