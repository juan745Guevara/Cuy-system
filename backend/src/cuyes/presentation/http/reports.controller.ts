import { Controller, Get, Inject, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { FarmId } from '../../../shared/decorators/farm-id.decorator';
import { AuthUser } from '../../../shared/auth/auth-user.types';
import { exportToStreamableFile } from '../../../shared/http/service-result';
import { FarmScope } from '../../../shared/decorators/farm-scope.decorator';
import { REPORTS_SERVICE } from '../../cuyes.tokens';
import { PERMISOS } from '../../../shared/auth/permisos';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { Roles } from '../../../shared/decorators/roles.decorator';

@ApiTags('Cuyes · Reportes')
@ApiProduces('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
@Controller('cuyes/reports')
@FarmScope()
export class ReportsController {
  constructor(@Inject(REPORTS_SERVICE) private readonly service: any) {}

  @Get('females')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.reportes_exportar)
  @ApiOperation({ summary: 'Exportar hembras reproductoras (Excel)' })
  async exportFemales(
    @FarmId() farmId: number,
    @Query() query: Record<string, string>,
  ) {
    return exportToStreamableFile(
      await this.service.exportFemales({ farmId, query }),
    );
  }

  @Get('males')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.reportes_exportar)
  @ApiOperation({ summary: 'Exportar machos reproductores (Excel)' })
  async exportMales(@FarmId() farmId: number) {
    return exportToStreamableFile(await this.service.exportMales(farmId));
  }

  @Get('monthly-inventory')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.reportes_exportar)
  @ApiOperation({ summary: 'Exportar inventario mensual (Excel)' })
  async exportMonthlyInventory(
    @FarmId() farmId: number,
    @Query() query: Record<string, string>,
  ) {
    return exportToStreamableFile(
      await this.service.exportMonthlyInventory({ farmId, query }),
    );
  }

  @Get('animals')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.reportes_exportar)
  @ApiOperation({ summary: 'Exportar animales (Excel)' })
  async exportAnimals(
    @FarmId() farmId: number,
    @Query() query: Record<string, string>,
  ) {
    return exportToStreamableFile(
      await this.service.exportAnimals({ farmId, query }),
    );
  }

  @Get('consolidated')
  @UseGuards(RolesGuard)
  @Roles(...PERMISOS.consolidado_consultar)
  @ApiOperation({ summary: 'Exportar consolidado multigranja (Excel)' })
  async exportConsolidated(
    @CurrentUser() user: AuthUser,
    @Query() query: Record<string, string>,
  ) {
    return exportToStreamableFile(
      await this.service.exportConsolidated({ user, query }),
    );
  }
}
