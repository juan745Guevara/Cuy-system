import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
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
import { BREEDINGS_SERVICE } from '../../cuyes.tokens';
import { IdPipe } from '../../../shared/http/id.pipe';

const BREEDER_BODY = ApiJsonBody(
  {
    codigo: 'string',
    id_recinto: 'integer',
    id_raza: 'integer',
    id_categoria: 'integer',
    fecha_nacimiento: 'date',
    particularidad: 'string',
  },
  ['codigo', 'id_recinto'],
);

@ApiTags('Cuyes · Empadres')
@Controller('cuyes/breedings')
@FarmScope()
export class BreedingsController {
  constructor(@Inject(BREEDINGS_SERVICE) private readonly service: any) {}

  @Get('breeding-females/:id')
  @ApiOperation({ summary: 'Perfil reproductivo de una hembra' })
  async femaleProfile(@FarmId() farmId: number, @Param('id', IdPipe) id: number) {
    return unwrapServiceResult(
      await this.service.getFemaleBreedingProfile({
        farmId,
        hembraId: id,
      }),
    );
  }

  @Get('breeding-males/:id')
  @ApiOperation({ summary: 'Perfil reproductivo de un macho' })
  async maleProfile(@FarmId() farmId: number, @Param('id', IdPipe) id: number) {
    return unwrapServiceResult(
      await this.service.getMaleBreedingProfile({ farmId, machoId: id }),
    );
  }

  @Get('cage/:id/females')
  @ApiOperation({ summary: 'Hembras disponibles en una jaula' })
  async femalesInCage(@FarmId() farmId: number, @Param('id', IdPipe) id: number) {
    return unwrapServiceResult(
      await this.service.getFemalesInCage({ farmId, jaulaId: id }),
    );
  }

  @Get()
  @ApiOperation({ summary: 'Listar empadres' })
  async list(@FarmId() farmId: number) {
    return unwrapServiceResult(await this.service.list(farmId));
  }

  @Post('breeding-females')
  @UseGuards(RolesGuard)
  @Roles('superadmin', 'admin', 'encargado', 'auxiliar')
  @ApiOperation({ summary: 'Registrar hembra reproductora' })
  @BREEDER_BODY
  async createBreedingFemale(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.createBreedingFemale({
        farmId,
        userId: user.id,
        body,
      }),
    );
  }

  @Post('breeding-males')
  @UseGuards(RolesGuard)
  @Roles('superadmin', 'admin', 'encargado', 'auxiliar')
  @ApiOperation({ summary: 'Registrar macho reproductor' })
  @BREEDER_BODY
  async createBreedingMale(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.createBreedingMale({
        farmId,
        userId: user.id,
        body,
      }),
    );
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('superadmin', 'admin', 'encargado', 'auxiliar')
  @ApiOperation({ summary: 'Crear empadre' })
  @ApiJsonBody(
    {
      id_macho: 'integer',
      hembras: { type: 'integer[]', description: 'IDs de las hembras' },
      id_recinto: 'integer',
      fecha: 'date',
      peso_antes: { type: 'number', description: 'Peso del macho (g); pasa a su historial de pesos' },
      peso_despues: { type: 'number', description: 'Peso del macho (g); pasa a su historial de pesos' },
      fecha_peso_despues: { type: 'date', description: 'Fecha del peso después (por defecto, hoy)' },
      notas: 'string',
    },
    ['fecha', 'hembras'],
  )
  async createBreeding(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.createBreeding({ farmId, userId: user.id, body }),
    );
  }

  @Post(':id/close')
  @UseGuards(RolesGuard)
  @Roles('superadmin', 'admin', 'encargado', 'auxiliar')
  @ApiOperation({ summary: 'Cerrar empadre y devolver el macho a una jaula' })
  @ApiJsonBody({ id_recinto_retorno: 'integer', peso_despues: 'number', fecha: 'date' }, ['id_recinto_retorno'])
  async closeBreeding(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Param('id', IdPipe) empadreId: number,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.closeBreeding({
        farmId,
        userId: user.id,
        empadreId,
        body,
      }),
    );
  }

  @Patch(':id/females/:femaleId')
  @UseGuards(RolesGuard)
  @Roles('superadmin', 'admin', 'encargado', 'auxiliar')
  @ApiOperation({ summary: 'Registrar resultado de una hembra en el empadre' })
  @ApiJsonBody({ resultado: 'string', fecha: 'date' }, ['resultado', 'fecha'])
  async updateFemaleResult(
    @FarmId() farmId: number,
    @CurrentUser() user: AuthUser,
    @Param('id', IdPipe) empadreId: number,
    @Param('femaleId', IdPipe) hembraId: number,
    @Body() body: Record<string, unknown>,
  ) {
    return unwrapServiceResult(
      await this.service.updateFemaleBreedingResult({
        farmId,
        userId: user.id,
        empadreId,
        hembraId,
        body,
      }),
    );
  }
}
