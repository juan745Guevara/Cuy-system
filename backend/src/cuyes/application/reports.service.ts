// @ts-nocheck
import { Injectable } from '@nestjs/common';
import { ok, fail } from '../../shared/kernel/service-result.kernel';
import { ReportsRepositoryPort } from '../domain/ports/reports.repository.port';
import { normalizeCodigo, promedioPesos, especieDelFiltro } from '../../shared/utils/helpers';
import ExcelJS from 'exceljs';

const MONTH_NAMES = [
  '',
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SETIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE',
];

/**
 * Los mismos filtros que GET /animals, para que el Excel coincida con la lista
 * que se ve en pantalla. Sin estado se exportan los activos; «todos» no filtra.
 */
export function filtrosListaAnimales(query) {
  const num = (v) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
  const estado = query?.estado || 'activo';
  const q = query?.q ? normalizeCodigo(query.q) : '';
  return {
    estado: estado === 'todos' ? null : estado,
    sexo: query?.sexo === 'M' || query?.sexo === 'H' ? query.sexo : null,
    idArea: num(query?.id_area),
    idJaula: num(query?.id_jaula),
    idRaza: num(query?.id_raza),
    idCategoria: num(query?.id_categoria),
    q: q || null,
    sort: query?.sort || 'codigo',
  };
}

const conMayuscula = (t) => (t ? String(t).charAt(0).toUpperCase() + String(t).slice(1) : '');

/** Texto de la fila 3 del encabezado: de qué granja y especie es el archivo (NUC-37). */
function contextoGranja(info) {
  return `Granja: ${info?.granja || '—'} · Especie: ${conMayuscula(info?.especie) || '—'}`;
}

/** Encabezado oficial: institución, título y, en la fila 3, granja y especie. */
function headerUnidad(ws, titulo, contexto) {
  ws.mergeCells('A1:V1');
  ws.getCell('A1').value = 'UNIDAD DE CUYES Y CONEJOS - FACULTAD DE ZOOTECNIA - UNAS';
  ws.getCell('A1').font = { bold: true, size: 12 };
  ws.mergeCells('A2:V2');
  ws.getCell('A2').value = titulo;
  ws.getCell('A2').font = { bold: true, size: 11 };
  ws.mergeCells('A3:V3');
  ws.getCell('A3').value = contexto;
  ws.getCell('A3').font = { italic: true };
}

async function buildWorkbookBuffer(build) {
  const wb = new ExcelJS.Workbook();
  await build(wb);
  if (wb.worksheets.length === 0) return null;
  const buffer = await wb.xlsx.writeBuffer();
  return buffer;
}

@Injectable()
export class ReportsService {
  constructor(private readonly repository: ReportsRepositoryPort) {}

private async hojaMensual(wb, farmId, year, month, contexto) {
    const mesNombre = MONTH_NAMES[month] || String(month);
    const pob = await this.repository.getActivePopulation(farmId);
    if (!pob.length) return false;

    const nac = await this.repository.getMonthlyBirths(farmId, year, month);
    const mort = await this.repository.getMonthlyMortality(farmId, year, month);
    const vent = await this.repository.getMonthlySales(farmId, year, month);
    const mortMap = Object.fromEntries(mort.map((r) => [r.categoria, r.n]));
    const ventMap = Object.fromEntries(vent.map((r) => [r.categoria, r.n]));

    const ws = wb.addWorksheet(mesNombre);
    headerUnidad(ws, 'REGISTRO MENSUAL DE MORTALIDAD Y VENTAS', contexto);
    ws.getCell('A4').value = `MES ${mesNombre} ${year}`;
    ws.getCell('A4').font = { bold: true };

    ws.getCell('A5').value = 'CLASIFICACIÓN';
    ws.getCell('B5').value = 'HEMBRAS';
    ws.getCell('C5').value = 'MACHOS';
    ws.getCell('D5').value = 'GAZAPOS';
    ws.getCell('E5').value = 'TOTAL';
    ['A', 'B', 'C', 'D', 'E'].forEach((c) => {
      ws.getCell(`${c}5`).font = { bold: true };
    });

    const byRaza = {};
    for (const r of pob) {
      if (!byRaza[r.raza]) byRaza[r.raza] = { H: 0, M: 0, gazapos: 0 };
      const cat = String(r.categoria).toLowerCase();
      if (cat.includes('gazapo')) byRaza[r.raza].gazapos += r.n;
      else if (r.sexo === 'H') byRaza[r.raza].H += r.n;
      else byRaza[r.raza].M += r.n;
    }
    let row = 6;
    for (const [raza, v] of Object.entries(byRaza)) {
      ws.getCell(row, 1).value = raza;
      ws.getCell(row, 2).value = v.H;
      ws.getCell(row, 3).value = v.M;
      ws.getCell(row, 4).value = v.gazapos;
      ws.getCell(row, 5).value = v.H + v.M + v.gazapos;
      row += 1;
    }

    row += 2;
    ws.getCell(row, 1).value = 'Movimiento del mes';
    ws.getCell(row, 1).font = { bold: true };
    row += 1;
    ws.getCell(row, 1).value = 'Nacimientos (cuyes)';
    ws.getCell(row, 2).value = nac;
    row += 1;
    ws.getCell(row, 1).value = 'Mortalidad de gazapos';
    ws.getCell(row, 2).value = mortMap.gazapo || 0;
    row += 1;
    ws.getCell(row, 1).value = 'Mortalidad de recría';
    ws.getCell(row, 2).value = (mortMap.recria || 0) + (mortMap.reemplazo || 0);
    row += 1;
    ws.getCell(row, 1).value = 'Mortalidad de reproductores';
    ws.getCell(row, 2).value = (mortMap.reproductor || 0) + (mortMap.reproductora || 0);
    row += 1;
    ws.getCell(row, 1).value = 'Venta de recría';
    ws.getCell(row, 2).value = (ventMap.recria || 0) + (ventMap.reemplazo || 0);
    row += 1;
    ws.getCell(row, 1).value = 'Venta de descarte';
    ws.getCell(row, 2).value = ventMap.descarte || 0;

    row += 2;
    ws.getCell(row, 1).value = 'Población por categoría';
    ws.getCell(row, 1).font = { bold: true };
    row += 1;
    const cats = {};
    for (const r of pob) {
      const k = r.categoria;
      if (!cats[k]) cats[k] = { H: 0, M: 0 };
      cats[k][r.sexo] += r.n;
    }
    ws.getCell(row, 1).value = 'Categoría';
    ws.getCell(row, 2).value = 'Hembras';
    ws.getCell(row, 3).value = 'Machos';
    row += 1;
    for (const [cat, v] of Object.entries(cats)) {
      ws.getCell(row, 1).value = cat;
      ws.getCell(row, 2).value = v.H;
      ws.getCell(row, 3).value = v.M;
      row += 1;
    }
    return true;
  }


    async exportFemales({ farmId, query }) {
      const idAnimal = query?.id_animal ? Number(query.id_animal) : null;
      const hembras = await this.repository.getFemales(farmId, idAnimal);
      if (!hembras.length) {
        return fail('No hay hembras reproductoras para exportar');
      }
      const contexto = contextoGranja(await this.repository.getFarmHeader(farmId));

      const ids = hembras.map((h) => h.id);
      const ciclos = await this.repository.getFemaleCycles(ids);
      const byHembra = {};
      for (const c of ciclos) {
        if (!byHembra[c.id_hembra]) byHembra[c.id_hembra] = [];
        byHembra[c.id_hembra].push(c);
      }

      const buffer = await buildWorkbookBuffer(async (wb) => {
        const ws = wb.addWorksheet('Ficha hembra');
        headerUnidad(ws, 'Ficha individual de la reproductora', contexto);
        let row = 4;
        for (const h of hembras) {
          ws.getCell(row, 1).value = 'Código de la reproductora:';
          ws.getCell(row, 3).value = h.codigo;
          ws.getCell(row, 5).value = h.jaula ? `Jaula: ${h.jaula}` : '';
          ws.getCell(row, 7).value = 'Raza';
          ws.getCell(row, 9).value = h.raza || '';
          ws.getCell(row, 15).value = 'Fecha de nacimiento:';
          ws.getCell(row, 17).value = h.fecha_nacimiento
            ? new Date(h.fecha_nacimiento).toISOString().slice(0, 10)
            : '';
          row += 1;
          ws.getCell(row, 1).value = 'Observaciones:';
          ws.getCell(row, 3).value = h.particularidades || '';
          row += 1;
          const headers = [
            'Parto',
            'Código del macho',
            'Fecha de empadre',
            'Fecha de parto',
            'Tamaño de camada al nacer',
            'Nacidos muertos',
            'Peso M1',
            'Peso M2',
            'Peso M3',
            'Peso H1',
            'Peso H2',
            'Peso H3',
            'Peso promedio al nacer',
            'Fecha de destete',
            'Tamaño de camada al destete',
            'Muertos al destete',
            'Peso destete M1',
            'Peso destete M2',
            'Peso destete M3',
            'Peso destete H1',
            'Peso destete H2',
            'Peso destete H3',
            'Peso promedio al destete',
          ];
          headers.forEach((t, i) => {
            ws.getCell(row, i + 1).value = t;
            ws.getCell(row, i + 1).font = { bold: true };
          });
          row += 1;
          const ciclosH = byHembra[h.id] || [];
          let n = 1;
          for (const c of ciclosH) {
            if (c.resultado === 'vacia' || c.resultado === 'aborto') {
              ws.getCell(row, 1).value = n;
              ws.getCell(row, 2).value = c.macho_codigo || '';
              ws.getCell(row, 3).value = c.fecha_empadre
                ? new Date(c.fecha_empadre).toISOString().slice(0, 10)
                : '';
              ws.getCell(row, 4).value = String(c.resultado).toUpperCase();
              row += 1;
              n += 1;
              continue;
            }
            if (!c.id_parto && c.resultado === 'abierto') continue;
            const vivos = (c.vivos_m || 0) + (c.vivos_h || 0);
            const promN = promedioPesos(
              c.peso_m1,
              c.peso_m2,
              c.peso_m3,
              c.peso_h1,
              c.peso_h2,
              c.peso_h3
            );
            const promD =
              c.promedio_destete != null
                ? Number(c.promedio_destete)
                : promedioPesos(c.dm1, c.dm2, c.dm3, c.dh1, c.dh2, c.dh3);
            const vals = [
              n,
              c.macho_codigo || '',
              c.fecha_empadre ? new Date(c.fecha_empadre).toISOString().slice(0, 10) : '',
              c.fecha_parto ? new Date(c.fecha_parto).toISOString().slice(0, 10) : '',
              vivos || '',
              c.muertos ?? '',
              c.peso_m1,
              c.peso_m2,
              c.peso_m3,
              c.peso_h1,
              c.peso_h2,
              c.peso_h3,
              promN,
              c.fecha_destete ? new Date(c.fecha_destete).toISOString().slice(0, 10) : '',
              c.fecha_destete ? (c.destetados_m || 0) + (c.destetados_h || 0) : '',
              c.muertos_destete ?? '',
              c.dm1,
              c.dm2,
              c.dm3,
              c.dh1,
              c.dh2,
              c.dh3,
              promD,
            ];
            vals.forEach((v, i) => {
              ws.getCell(row, i + 1).value = v == null ? '' : v;
            });
            row += 1;
            n += 1;
          }
          row += 2;
        }
      });

      return ok({
        buffer,
        filename: 'registro-hembras.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }
    async exportMales(farmId) {
      const machos = await this.repository.getMales(farmId);
      if (!machos.length) return fail('No hay machos reproductores para exportar');
      const contexto = contextoGranja(await this.repository.getFarmHeader(farmId));

      const ids = machos.map((m) => m.id);
      const ev = await this.repository.getMaleBreedings(ids);
      const byMacho = {};
      for (const e of ev) {
        if (!byMacho[e.id_macho]) byMacho[e.id_macho] = [];
        byMacho[e.id_macho].push(e);
      }

      const buffer = await buildWorkbookBuffer(async (wb) => {
        const ws = wb.addWorksheet('Ficha macho');
        headerUnidad(ws, 'Ficha individual del reproductor', contexto);
        let row = 4;
        for (const m of machos) {
          ws.getCell(row, 1).value = 'Código del reproductor:';
          ws.getCell(row, 3).value = m.codigo;
          ws.getCell(row, 5).value = 'Raza';
          ws.getCell(row, 6).value = m.raza || '';
          ws.getCell(row, 8).value = 'Fecha de nacimiento:';
          ws.getCell(row, 10).value = m.fecha_nacimiento
            ? new Date(m.fecha_nacimiento).toISOString().slice(0, 10)
            : '';
          row += 1;
          ws.getCell(row, 1).value = 'Observaciones:';
          ws.getCell(row, 3).value = m.particularidades || '';
          row += 1;
          [
            'Empadre',
            'Fecha de empadre',
            'Códigos de las hembras',
            'N.º de hembras',
            'N.º de preñadas',
            'Tamaño de camada al nacer',
            'Nacidos M',
            'Nacidos H',
            'Peso antes del empadre',
            'Peso después del empadre',
          ].forEach((t, i) => {
            ws.getCell(row, i + 1).value = t;
            ws.getCell(row, i + 1).font = { bold: true };
          });
          row += 1;
          const list = byMacho[m.id] || [];
          list.forEach((e, idx) => {
            const vals = [
              idx + 1,
              e.fecha_empadre ? new Date(e.fecha_empadre).toISOString().slice(0, 10) : '',
              e.hembras_codigos || '',
              e.cantidad_hembras ?? e.cant_hembras,
              e.cantidad_prenadas ?? e.cant_prenadas,
              e.camada,
              e.nac_m,
              e.nac_h,
              e.peso_antes,
              e.peso_despues,
            ];
            vals.forEach((v, i) => {
              ws.getCell(row, i + 1).value = v == null ? '' : v;
            });
            row += 1;
          });
          row += 2;
        }
      });

      return ok({
        buffer,
        filename: 'registro-machos.xlsx',
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }
    async exportMonthlyInventory({ farmId, query }) {
      const year = Number(query?.anio) || new Date().getFullYear();
      const mes =
        query?.mes != null && query?.mes !== '' ? Number(query.mes) : null;

      const contexto = contextoGranja(await this.repository.getFarmHeader(farmId));
      let filename;
      let buffer;
      if (mes == null || Number.isNaN(mes)) {
        buffer = await buildWorkbookBuffer(async (wb) => {
          for (let m = 1; m <= 12; m++) await this.hojaMensual(wb, farmId, year, m, contexto);
        });
        filename = `inventario-anual-${year}.xlsx`;
      } else {
        buffer = await buildWorkbookBuffer(async (wb) => {
          await this.hojaMensual(wb, farmId, year, mes, contexto);
        });
        filename = `inventario-${year}-${mes}.xlsx`;
      }

      if (!buffer) return fail('No hay datos de inventario para exportar');

      return ok({
        buffer,
        filename,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }
    async exportAnimals({ farmId, query }) {
      const year = Number(query?.anio) || new Date().getFullYear();
      const month = Number(query?.mes) || new Date().getMonth() + 1;
      const rows = await this.repository.listAnimalsForExport(farmId, filtrosListaAnimales(query));
      if (!rows.length) {
        return fail('No hay animales que cumplan los filtros elegidos');
      }
      const contexto = contextoGranja(await this.repository.getFarmHeader(farmId));

      const buffer = await buildWorkbookBuffer(async (wb) => {
        const ws = wb.addWorksheet('Animales');
        headerUnidad(ws, `Lista de animales — ${month}/${year}`, contexto);
        ws.addRow([]);
        ws.addRow(['Código', 'Sexo', 'Raza', 'Categoría', 'Área', 'Jaula', 'Nacimiento', 'Estado']);
        for (const r of rows) {
          ws.addRow([
            r.codigo,
            r.sexo,
            r.raza,
            r.categoria,
            r.area,
            r.jaula,
            r.fecha_nacimiento,
            r.estado,
          ]);
        }
      });

      return ok({
        buffer,
        filename: `animales-${year}-${month}.xlsx`,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    }
    async exportConsolidated({ user, query }) {
      const year = Number(query?.anio) || new Date().getFullYear();
      const mes =
        query?.mes != null && query?.mes !== '' ? Number(query.mes) : null;
      const isSuper = user?.rol === 'superadmin';
      const especieId = especieDelFiltro(query?.id_especie);
      if (Number.isNaN(especieId)) return fail('Especie inválida', 400, { campo: 'id_especie' });
      const granjas = await this.repository.getUserFarms(isSuper, user.id, especieId);
      if (!granjas.length) return fail('No tiene granjas para consolidar');
      const especie = especieId ? conMayuscula(await this.repository.getSpeciesName(especieId)) : 'Todas';
      const contexto = `Granjas: ${granjas.length} (las de su acceso) · Especie: ${especie || '—'}`;

      const filas = [];
      let totH = 0,
        totM = 0,
        totG = 0,
        totNac = 0,
        totMort = 0,
        totVent = 0;
      const mesFilter = mes && !Number.isNaN(mes) ? ` AND EXTRACT(MONTH FROM {{col}})=$3` : '';

      for (const g of granjas) {
        const pob = await this.repository.getFarmPopulation(g.id);
        let H = 0,
          M = 0,
          G = 0;
        for (const r of pob) {
          const cat = String(r.categoria).toLowerCase();
          if (cat.includes('gazapo')) G += r.n;
          else if (r.sexo === 'H') H += r.n;
          else M += r.n;
        }
        const metricas = await this.repository.getFarmMetrics(
          g.id,
          year,
          mes,
          mesFilter
        );
        filas.push({
          granja: g.nombre,
          H,
          M,
          G,
          total: H + M + G,
          nacimientos: metricas.nacimientos,
          mortalidad: metricas.mortalidad,
          ventas: metricas.ventas,
        });
        totH += H;
        totM += M;
        totG += G;
        totNac += metricas.nacimientos;
        totMort += metricas.mortalidad;
        totVent += metricas.ventas;
      }

      const buffer = await buildWorkbookBuffer(async (wb) => {
        const ws = wb.addWorksheet('Consolidado');
        headerUnidad(ws, 'REPORTE CONSOLIDADO DE GRANJAS', contexto);
        ws.getCell('A4').value = `PERIODO ${mes && !Number.isNaN(mes) ? MONTH_NAMES[mes] + ' ' : 'AÑO '}${year}`;
        ws.getCell('A4').font = { bold: true };

        const headers = [
          'GRANJA',
          'HEMBRAS',
          'MACHOS',
          'GAZAPOS',
          'POBLACIÓN TOTAL',
          'NACIMIENTOS',
          'MORTALIDAD',
          'VENTAS',
        ];
        let row = 5;
        headers.forEach((t, i) => {
          ws.getCell(row, i + 1).value = t;
          ws.getCell(row, i + 1).font = { bold: true };
        });
        row += 1;
        for (const f of filas) {
          [f.granja, f.H, f.M, f.G, f.total, f.nacimientos, f.mortalidad, f.ventas].forEach(
            (v, i) => {
              ws.getCell(row, i + 1).value = v;
            }
          );
          row += 1;
        }
        [
          'TOTAL',
          totH,
          totM,
          totG,
          filas.reduce((s, f) => s + f.total, 0),
          totNac,
          totMort,
          totVent,
        ].forEach((v, i) => {
          ws.getCell(row, i + 1).value = v;
          ws.getCell(row, i + 1).font = { bold: true };
        });
        ws.getColumn(1).width = 30;
        for (let c = 2; c <= 8; c++) ws.getColumn(c).width = 16;
      });

      if (!buffer) return fail('No hay datos para consolidar');

      return ok({
        buffer,
        filename: `consolidado-${year}.xlsx`,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
  }
}
