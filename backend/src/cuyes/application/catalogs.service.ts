import { Injectable } from '@nestjs/common';
import { ok, fail, fromError, esClaveDuplicada } from '../../shared/kernel/service-result.kernel';
import { CatalogsRepositoryPort } from '../domain/ports/catalogs.repository.port';
import { CuyesDepsService } from './cuyes-deps.service';
import { todayISO } from '../../shared/utils/helpers';
import { EDAD_EMPADRE_DEFAULT, EDAD_RECRIA_DEFAULT, diasEntre, tipoCategoria, TipoCategoria } from './edades';

type Propuesta = {
  id_animal: number;
  codigo: string;
  sexo: string;
  jaula: string | null;
  categoria_actual: string | null;
  categoria_propuesta_id: number;
  categoria_propuesta: string;
  edad_dias: number;
  plazo_dias: number;
};

@Injectable()
export class CatalogsService {
  constructor(
    private readonly repository: CatalogsRepositoryPort,
    private readonly cuyesDeps: CuyesDepsService,
  ) {}

  private get audit() {
    return this.cuyesDeps.toDeps().audit;
  }

  private async especieDeGranja(farmId: number) {
    return this.repository.getFarmSpecies(farmId);
  }

  async listBreeds(farmId: number) {
    const idEspecie = await this.especieDeGranja(farmId);
    return ok(await this.repository.listBreeds(idEspecie!));
  }

  async createBreed({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const { nombre } = body || {};
    if (!nombre) return fail('Indique el nombre');
    const idEspecie = await this.especieDeGranja(farmId);
    try {
      const raza = await this.repository.insertBreed(idEspecie!, String(nombre));
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'raza',
        idEntidad: raza.id,
        despues: raza,
        detalle: `Raza creada: ${raza.nombre}`,
      });
      return ok(raza, 201);
    } catch (err: any) {
      if (esClaveDuplicada(err)) return fail('Ya existe una raza con ese nombre', 409);
      return fromError(err);
    }
  }

  async listCategories(farmId: number) {
    const idEspecie = await this.especieDeGranja(farmId);
    return ok(await this.repository.listCategories(idEspecie!));
  }

  async createCategory({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const { nombre, proposito_area } = body || {};
    if (!nombre) return fail('Indique el nombre');
    const idEspecie = await this.especieDeGranja(farmId);
    try {
      const categoria = await this.repository.insertCategory(
        idEspecie!,
        String(nombre),
        proposito_area ? String(proposito_area) : undefined,
      );
      await this.audit.write({
        userId,
        farmId,
        accion: 'crear',
        entidad: 'categoria',
        idEntidad: categoria.id,
        despues: categoria,
        detalle: `Categoría creada: ${categoria.nombre}`,
      });
      return ok(categoria, 201);
    } catch (err: any) {
      if (esClaveDuplicada(err)) return fail('Ya existe una categoría con ese nombre', 409);
      return fromError(err);
    }
  }

  async deactivateBreed({
    farmId,
    userId,
    id,
  }: {
    farmId: number;
    userId: number;
    id: string;
  }) {
    const idEspecie = await this.especieDeGranja(farmId);
    const raza = await this.repository.deactivateBreed(Number(id), idEspecie!);
    if (!raza) return fail('Raza no encontrada', 404);
    await this.audit.write({
      userId,
      farmId,
      accion: 'deactivate',
      entidad: 'raza',
      idEntidad: raza.id,
      despues: raza,
      detalle: `Raza desactivada: ${raza.nombre}`,
    });
    return ok(raza);
  }

  async deactivateCategory({
    farmId,
    userId,
    id,
  }: {
    farmId: number;
    userId: number;
    id: string;
  }) {
    const idEspecie = await this.especieDeGranja(farmId);
    const categoria = await this.repository.deactivateCategory(
      Number(id),
      idEspecie!,
    );
    if (!categoria) return fail('Categoría no encontrada', 404);
    await this.audit.write({
      userId,
      farmId,
      accion: 'deactivate',
      entidad: 'categoria',
      idEntidad: categoria.id,
      despues: categoria,
      detalle: `Categoría desactivada: ${categoria.nombre}`,
    });
    return ok(categoria);
  }

  /**
   * Animales que por su edad deberían cambiar de categoría:
   * gazapo → recría desde `edad_recria` días y recría → reproductora/reproductor
   * desde `edad_empadre` días (plazos de la granja en config_alertas).
   */
  private async calcularPropuestas(farmId: number) {
    const conf = await this.repository.getAlertConfig(farmId);
    const byTipo = Object.fromEntries(conf.map((c) => [c.tipo, c.dias]));
    const edadRecria = Number(byTipo.edad_recria) || EDAD_RECRIA_DEFAULT;
    const edadEmpadre = Number(byTipo.edad_empadre) || EDAD_EMPADRE_DEFAULT;

    const idEspecie = await this.especieDeGranja(farmId);
    const cats = ((await this.repository.listCategories(idEspecie!)) as any[]).filter(
      (c) => c.activo !== false,
    );
    const catDe = (tipo: TipoCategoria) => cats.find((c) => tipoCategoria(c.nombre) === tipo) || null;
    const recria = catDe('recria');
    const destino = { H: catDe('reproductora'), M: catDe('reproductor') };

    const rows = (await this.repository.getAnimalsWithCategory(farmId)) as any[];
    const hoy = todayISO();
    const propuestas: Propuesta[] = [];

    for (const an of rows) {
      const edadDias = diasEntre(String(an.fecha_nacimiento instanceof Date ? an.fecha_nacimiento.toISOString() : an.fecha_nacimiento).slice(0, 10), hoy);
      const tipo = tipoCategoria(an.categoria);
      let cat: { id: number; nombre: string } | null = null;
      let plazo = 0;
      if (tipo === 'gazapo' && recria && edadDias >= edadRecria) {
        cat = recria;
        plazo = edadRecria;
      } else if (tipo === 'recria' && edadDias >= edadEmpadre) {
        cat = destino[an.sexo as 'H' | 'M'];
        plazo = edadEmpadre;
      }
      if (cat) {
        propuestas.push({
          id_animal: an.id,
          codigo: an.codigo,
          sexo: an.sexo,
          jaula: an.jaula,
          categoria_actual: an.categoria,
          categoria_propuesta_id: cat.id,
          categoria_propuesta: cat.nombre,
          edad_dias: edadDias,
          plazo_dias: plazo,
        });
      }
    }
    propuestas.sort((a, b) => b.edad_dias - a.edad_dias || String(a.codigo).localeCompare(String(b.codigo)));
    return { plazos: { edad_recria: edadRecria, edad_empadre: edadEmpadre }, propuestas };
  }

  async getTransitions(farmId: number) {
    const { plazos, propuestas } = await this.calcularPropuestas(farmId);
    return ok({ plazos, total: propuestas.length, propuestas });
  }

  /**
   * Confirma las propuestas elegidas: cada animal pasa a su categoría propuesta.
   * Solo se aplican las que siguen vigentes; las demás vuelven en `omitidos`.
   */
  async applyTransitions({
    farmId,
    userId,
    body,
  }: {
    farmId: number;
    userId: number;
    body: Record<string, unknown>;
  }) {
    const ids = Array.isArray(body?.ids_animales) ? body.ids_animales.map(Number) : [];
    if (!ids.length || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      return fail('Elija al menos un animal', 400, { campo: 'ids_animales' });
    }
    const { propuestas } = await this.calcularPropuestas(farmId);
    const vigentes = new Map(propuestas.map((p) => [p.id_animal, p]));
    const aplicar = [...new Set(ids)].filter((id) => vigentes.has(id)).map((id) => vigentes.get(id)!);
    const omitidos = [...new Set(ids)].filter((id) => !vigentes.has(id));
    if (!aplicar.length) {
      return fail('Ninguno de los animales elegidos tiene un cambio de categoría pendiente', 409, {
        omitidos,
      });
    }
    try {
      await this.repository.updateAnimalCategories(
        farmId,
        aplicar.map((p) => ({ id: p.id_animal, id_categoria: p.categoria_propuesta_id })),
      );
    } catch (err) {
      return fromError(err);
    }
    await this.audit.write({
      userId,
      farmId,
      accion: 'actualizar',
      entidad: 'animal',
      idEntidad: aplicar[0].id_animal,
      despues: aplicar.map((p) => ({
        id_animal: p.id_animal,
        codigo: p.codigo,
        de: p.categoria_actual,
        a: p.categoria_propuesta,
      })),
      detalle: `Cambio de categoría por edad confirmado para ${aplicar.length} animal(es)`,
    });
    return ok({
      actualizados: aplicar.length,
      animales: aplicar.map((p) => ({ id_animal: p.id_animal, codigo: p.codigo, categoria: p.categoria_propuesta })),
      omitidos,
    });
  }
}
