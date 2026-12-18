import { Injectable } from '@nestjs/common';
import { ok, fail, fromError, esClaveDuplicada } from '../../shared/kernel/service-result.kernel';
import { BreedingsRepositoryPort } from '../domain/ports/breedings.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';
import { diasEntre, EDAD_EMPADRE_DEFAULT, tipoCategoria } from './edades';
import { ESPECIE_ABS } from '../../platform/domain/weighings.constants';
import {
  normalizeCodigo,
  isValidDateStr,
  todayISO,
  promedioCamada,
  fechaISO,
} from '../../shared/utils/helpers';

/** Peso opcional en gramos: null si no viene; error si no es un peso posible para la especie. */
function pesoEmpadre(v: unknown, campo: string) {
  if (v === undefined || v === null || v === '') return { peso: null };
  const n = Number(v);
  if (!Number.isFinite(n) || n < ESPECIE_ABS.min || n > ESPECIE_ABS.max) {
    return { error: fail(`Peso inválido (${ESPECIE_ABS.min}-${ESPECIE_ABS.max} g)`, 400, { campo }) };
  }
  return { peso: n };
}

/** Fecha de un peso posterior al empadre: válida, no futura y no anterior al empadre. */
function fechaPesoDespues(fecha: unknown, fechaEmpadre: string, campo: string) {
  if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo });
  if (String(fecha) > todayISO()) return fail('La fecha no puede ser futura', 400, { campo });
  if (String(fecha) < fechaEmpadre) {
    return fail(`La fecha no puede ser anterior al empadre (${fechaEmpadre})`, 400, { campo });
  }
  return null;
}

/** La fecha de nacimiento es opcional; si viene, debe existir y no ser futura. */
function fechaNacimientoInvalida(fecha) {
  if (fecha == null || fecha === '') return null;
  if (!isValidDateStr(fecha)) return fail('Fecha de nacimiento inválida', 400, { campo: 'fecha_nacimiento' });
  if (fecha > todayISO()) return fail('La fecha de nacimiento no puede ser futura', 400, { campo: 'fecha_nacimiento' });
  return null;
}

@Injectable()
export class BreedingsService {
  constructor(
    private readonly repository: BreedingsRepositoryPort,
    private readonly cuyesDeps: CuyesDepsService,
  ) {}

  private get audit() {
    return this.cuyesDeps.toDeps().audit;
  }

  private async assertAnimal(farmId: number, id: number, sexo?: string) {
    const animal = await this.repository.findAnimal(farmId, id, sexo);
    if (!animal) return { error: 'El animal no existe o ya no está activo' };
    if (sexo && animal.sexo !== sexo) return { error: `El animal debe ser ${sexo === 'H' ? 'hembra' : 'macho'}` };
    return { animal };
  }

    /** Código repetido: indica qué animal ya lo tiene, como el registro general de animales. */
    private async codigoDuplicado(farmId, codigoNorm) {
      const ex = await this.repository.findByCode(farmId, codigoNorm);
      const quien = ex ? ` por ${ex.sexo === 'H' ? 'una hembra' : 'un macho'} (${ex.estado})` : '';
      return fail(`El código ${ex?.codigo || codigoNorm} ya está usado en la granja${quien}`, 409, { animal: ex });
    }
    async createBreedingFemale({ farmId, userId, body }) {
      return this.altaReproductor({ farmId, userId, body, sexo: 'H' });
    }
    async createBreedingMale({ farmId, userId, body }) {
      return this.altaReproductor({ farmId, userId, body, sexo: 'M' });
    }
    /**
     * Alta de reproductora (H) o reproductor (M). La categoría la asigna el sistema
     * (reproductora o reproductor de la especie), sin importar lo que envíe el formulario.
     */
    private async altaReproductor({ farmId, userId, body, sexo }: { farmId: number; userId: number; body: any; sexo: 'H' | 'M' }) {
      const { codigo, id_raza, id_recinto, fecha_nacimiento, particularidad } = body || {};
      if (sexo === 'H' && !id_recinto) return fail('Elija la jaula', 400, { campo: 'id_recinto' });
      const errFecha = fechaNacimientoInvalida(fecha_nacimiento);
      if (errFecha) return errFecha;
      const tipo = sexo === 'H' ? 'reproductora' : 'reproductor';
      const categorias = ((await this.repository.listFarmCategories(farmId)) || []) as Array<{ id: number; nombre: string }>;
      const categoria = categorias.find((c) => tipoCategoria(c.nombre) === tipo);
      if (!categoria) {
        return fail(`La especie de la granja no tiene la categoría «${tipo}». Créela en Catálogos.`, 400, {
          campo: 'id_categoria',
        });
      }
      // Sin código escrito, el repositorio asigna el siguiente UM/UH.
      const codigoNorm = codigo ? normalizeCodigo(codigo) : null;
      try {
        const animal = await this.repository.insertBreedingMale({
          farmId,
          codigo: codigo ? String(codigo).trim() : null,
          codigoNorm,
          sexo,
          id_raza,
          id_categoria: categoria.id,
          id_recinto,
          fecha_nacimiento,
          userId,
        });
        if (particularidad) {
          await this.repository.insertNote(animal.id, particularidad, userId);
        }
        return ok({ ...animal, categoria: categoria.nombre }, 201);
      } catch (err: any) {
        if (esClaveDuplicada(err)) return this.codigoDuplicado(farmId, codigoNorm);
        return fromError(err);
      }
    }
    async createBreeding({ farmId, userId, body }) {
      const {
        id_macho,
        hembras = [],
        id_recinto,
        fecha,
        peso_antes,
        peso_despues,
        fecha_peso_despues,
        notas,
        confirmar_sin_edad,
      } = body || {};
      if (!fecha || !Array.isArray(hembras) || hembras.length === 0) {
        return fail('Indique la fecha de empadre y al menos una hembra');
      }
      if (!isValidDateStr(fecha)) {
        return fail('Fecha de empadre inválida', 400, { campo: 'fecha' });
      }
      if (fecha > todayISO()) {
        return fail('La fecha de empadre no puede ser futura', 400, { campo: 'fecha' });
      }
      // Pesos del macho: el de antes se toma el día del empadre; el de después, en su propia fecha.
      const antesPeso = pesoEmpadre(peso_antes, 'peso_antes');
      if (antesPeso.error) return antesPeso.error;
      const despuesPeso = pesoEmpadre(peso_despues, 'peso_despues');
      if (despuesPeso.error) return despuesPeso.error;
      if (!id_macho && (antesPeso.peso != null || despuesPeso.peso != null)) {
        return fail('Elija el macho para registrar su peso', 400, { campo: 'id_macho' });
      }
      const fechaDespues = despuesPeso.peso != null ? String(fecha_peso_despues || todayISO()) : null;
      if (fechaDespues) {
        const errFecha = fechaPesoDespues(fechaDespues, String(fecha), 'fecha_peso_despues');
        if (errFecha) return errFecha;
      }

      // Edad mínima de empadre configurada en la granja (config_alertas.edad_empadre).
      // Vale para el macho y las hembras (#61). Sin fecha de nacimiento no se puede comprobar:
      // se pide confirmación (409) y queda constancia en la auditoría.
      const edadEmpadre = Number(await this.repository.getConfigDays(farmId, 'edad_empadre')) || EDAD_EMPADRE_DEFAULT;
      const sinEdad: string[] = [];
      if (id_macho) {
        const m = await this.assertAnimal(farmId, id_macho, 'M');
        if (m.error) return fail(m.error);
        const fechaNacMacho = fechaISO(m.animal?.fecha_nacimiento);
        if (!fechaNacMacho) sinEdad.push(m.animal?.codigo || String(id_macho));
        else if (diasEntre(fechaNacMacho, String(fecha)) < edadEmpadre) {
          return fail(
            `El macho ${m.animal?.codigo || id_macho} necesita al menos ${edadEmpadre} días de edad para el empadre`,
            400,
            { campo: 'id_macho', edad_minima_dias: edadEmpadre },
          );
        }
      }
      for (const hid of hembras) {
        const h = await this.assertAnimal(farmId, hid, 'H');
        if (h.error) return fail(h.error);
        const fechaNac = fechaISO(h.animal?.fecha_nacimiento);
        if (!fechaNac) sinEdad.push(h.animal?.codigo || String(hid));
        if (fechaNac && diasEntre(fechaNac, String(fecha)) < edadEmpadre) {
          return fail(
            `La hembra ${h.animal?.codigo || hid} necesita al menos ${edadEmpadre} días de edad para el empadre`,
            400,
            { campo: 'hembras', id_hembra: hid, edad_minima_dias: edadEmpadre },
          );
        }
        const partos = await this.repository.getBirthsByFemale(hid);
        if (Array.isArray(partos) && partos.length >= 6) {
          return fail(
            'La hembra ya tiene 6 partos y debe pasar a descarte (no puede volver a empadrarse)',
            400,
            { campo: 'hembras', id_hembra: hid, partos: partos.length, requiere_descarte: true },
          );
        }
        const lastParto = await this.repository.getLastBirthDate(hid);
        const ultimoParto = fechaISO(lastParto);
        if (ultimoParto && String(fecha) < ultimoParto) {
          return fail('La fecha de empadre no puede ser anterior al último parto de la hembra', 400, {
            campo: 'fecha',
            id_hembra: hid,
          });
        }
      }
      if (sinEdad.length && confirmar_sin_edad !== true) {
        return fail(
          `No se conoce la fecha de nacimiento de ${sinEdad.join(', ')}. Confirme que ${sinEdad.length > 1 ? 'tienen' : 'tiene'} al menos ${edadEmpadre} días.`,
          409,
          { requiere_confirmacion: 'sin_edad', animales: sinEdad, edad_minima_dias: edadEmpadre },
        );
      }

      try {
        const emp = await this.repository.createBreeding({
          farmId,
          userId,
          id_macho,
          id_recinto,
          fecha,
          peso_antes: antesPeso.peso,
          peso_despues: despuesPeso.peso,
          fecha_peso_despues: fechaDespues,
          hembras,
          notas,
        });
        await this.audit.write({
          userId,
          farmId,
          accion: 'crear',
          entidad: 'empadre',
          idEntidad: emp.id,
          despues: { ...emp, hembras },
          detalle:
            `Empadre #${emp.id} registrado con ${hembras.length} hembra(s)` +
            (sinEdad.length ? `; edad sin registrar confirmada: ${sinEdad.join(', ')}` : ''),
        });
        return ok({ ...emp, hembras, cantidad_hembras: hembras.length }, 201);
      } catch (err) {
        return fromError(err);
      }
    }
    async list(farmId) {
      return ok(await this.repository.listBreedings(farmId));
    }
    async updateFemaleBreedingResult({ farmId, userId, empadreId: idEmpadre, hembraId: idHembra, body }) {
      // Llegan de la URL como texto; las consultas comparan con columnas enteras.
      const empadreId = Number(idEmpadre);
      const hembraId = Number(idHembra);
      if (!Number.isInteger(empadreId) || !Number.isInteger(hembraId)) return fail('Registro no encontrado', 404);
      const { resultado, fecha } = body || {};
      if (!['prenez', 'vacia', 'aborto', 'murio'].includes(resultado)) {
        return fail('Resultado inválido');
      }
      // La fecha del resultado es obligatoria: válida, no futura y no anterior al empadre.
      if (!fecha) return fail('La fecha del resultado es obligatoria', 400, { campo: 'fecha' });
      if (!isValidDateStr(fecha)) return fail('Fecha inválida', 400, { campo: 'fecha' });
      if (fecha > todayISO()) return fail('La fecha no puede ser futura', 400, { campo: 'fecha' });
      const fechaRes = String(fecha);
      const antes = await this.repository.findBreedingFemale(farmId, empadreId, hembraId);
      if (!antes) return fail('Registro no encontrado', 404);
      const fechaEmpadre = fechaISO(antes.fecha_empadre);
      if (fechaEmpadre && fechaRes < fechaEmpadre) {
        return fail(`La fecha del resultado no puede ser anterior al empadre (${fechaEmpadre})`, 400, { campo: 'fecha' });
      }
      const row = await this.repository.updateBreedingFemaleResult(
        farmId,
        empadreId,
        hembraId,
        resultado,
        fechaRes
      );
      if (!row) return fail('Registro no encontrado', 404);

      if (resultado === 'murio') {
        await this.repository.markFemaleDeceased({ farmId, hembraId, fechaRes, userId });
      }
      await this.audit.write({
        userId,
        farmId,
        accion: 'editar',
        entidad: 'empadre',
        idEntidad: Number(empadreId),
        antes,
        despues: row,
        detalle: `Resultado ${resultado} en el empadre #${empadreId} (hembra ${hembraId})`,
      });
      return ok(row);
    }
    async getFemaleBreedingProfile({ farmId, hembraId }) {
      let h = await this.assertAnimal(farmId, hembraId, 'H');
      let animal = h.animal;
      if (h.error) {
        animal = await this.repository.findFemaleAnyState(farmId, hembraId);
        if (!animal) return fail('Hembra no encontrada', 404);
      }

      const ciclos = await this.repository.getFemaleBreedingCycles(hembraId, farmId);
      const partosAll = await this.repository.getBirthsByFemale(hembraId);
      const numPartos = partosAll.length;
      const avgCamada =
        numPartos > 0
          ? partosAll.reduce((s, p) => s + (p.vivos_m || 0) + (p.vivos_h || 0), 0) / numPartos
          : 0;
      const criasDestetadas = partosAll.reduce(
        (s, p) => s + (p.destetados_m || 0) + (p.destetados_h || 0),
        0
      );

      const ciclosOut = ciclos.map((c) => ({
        ...c,
        partos: (c.partos || []).map((p) => ({ ...p, peso_promedio: promedioCamada(p.pesos) })),
      }));

      return ok({
        animal,
        ciclos: ciclosOut,
        indicadores: {
          numero_partos: numPartos,
          promedio_camada: Math.round(avgCamada * 100) / 100,
          crias_destetadas: criasDestetadas,
        },
      });
    }
    async getFemalesInCage({ farmId, jaulaId }) {
      return ok(await this.repository.getFemalesByCage(jaulaId, farmId));
    }
    async getMaleBreedingProfile({ farmId, machoId }) {
      const macho = await this.repository.findMale(farmId, machoId);
      if (!macho) return fail('Macho no encontrado', 404);

      const ciclos = await this.repository.getMaleBreedingCycles(machoId, farmId);
      let totalEmpadres = ciclos.length;
      let totalPrenadas = 0;
      let totalHembras = 0;
      let sumCamada = 0;
      let nPartos = 0;
      for (const c of ciclos) {
        totalPrenadas += Number(c.cantidad_prenadas) || 0;
        totalHembras += Number(c.cantidad_hembras) || 0;
        const partos = Array.isArray(c.partos) ? c.partos : [];
        for (const p of partos) {
          sumCamada += Number(p.tamano_camada) || 0;
          nPartos += 1;
        }
      }

      return ok({
        animal: macho,
        empadres: ciclos,
        indicadores: {
          empadres: totalEmpadres,
          porcentaje_prenez:
            totalHembras > 0 ? Math.round((totalPrenadas / totalHembras) * 1000) / 10 : null,
          promedio_camada: nPartos > 0 ? Math.round((sumCamada / nPartos) * 100) / 100 : null,
          partos: nPartos,
        },
      });
    }
    async closeBreeding({ farmId, userId, empadreId, body }) {
      const { id_recinto_retorno, peso_despues, fecha } = body || {};
      // El id llega de la URL como texto; la consulta compara con una columna entera.
      const id = Number(empadreId);
      if (!Number.isInteger(id) || id <= 0) return fail('Empadre no encontrado', 404);
      const emp = await this.repository.findBreeding(farmId, id);
      if (!emp) return fail('Empadre no encontrado', 404);
      if (!emp.id_macho) return fail('El empadre no tiene un macho asignado');
      if (!id_recinto_retorno) return fail('Indique la jaula a la que vuelve el macho');
      const despuesPeso = pesoEmpadre(peso_despues, 'peso_despues');
      if (despuesPeso.error) return despuesPeso.error;
      const fechaCierre = String(fecha || todayISO());
      const fechaEmpadre = fechaISO(emp.fecha) || '';
      const errFecha = fechaPesoDespues(fechaCierre, fechaEmpadre, 'fecha');
      if (errFecha) return errFecha;

      const result = await this.repository.closeBreeding({
        farmId,
        userId,
        emp,
        id_recinto_retorno: Number(id_recinto_retorno),
        fecha: fechaCierre,
        peso_despues: despuesPeso.peso,
      });
      if (result.error) return fail(result.error);
      await this.audit.write({
        userId,
        farmId,
        accion: 'editar',
        entidad: 'empadre',
        idEntidad: emp.id,
        despues: result,
        detalle: `Empadre #${emp.id} cerrado (macho → jaula ${id_recinto_retorno})`,
      });
      return ok(result);
    }
}
