import { DomainValidationError } from '../errors/domain-validation.error';
import { NormalizedCode } from '../value-objects/normalized-code.vo';
import { PastDate } from '../value-objects/past-date.vo';

export type Sex = 'M' | 'H';

/**
 * A validated intent to register a new animal (or reuse a discharged one's code).
 * Construction enforces every invariant that used to live as ad-hoc `if`s in
 * AnimalsService — an object of this type is, by construction, always valid.
 */
export class NewAnimal {
  private constructor(
    /** null: el sistema asigna el código al guardar (UM machos, UH hembras). */
    public readonly code: NormalizedCode | null,
    public readonly sex: Sex,
    public readonly cageId: number,
    public readonly breedId: number | null,
    public readonly categoryId: number | null,
    public readonly birthDate: PastDate | null,
    public readonly note: string | null,
    public readonly confirmCapacity: boolean,
    public readonly confirmReuse: boolean,
  ) {}

  static register(body: Record<string, unknown>): NewAnimal {
    if (!body.sexo) {
      throw new DomainValidationError('Indique el sexo', 'sexo');
    }
    if (!['M', 'H'].includes(String(body.sexo))) {
      throw new DomainValidationError('El sexo debe ser M (macho) o H (hembra)');
    }
    if (!body.id_recinto) {
      throw new DomainValidationError('Elija la jaula', 'id_recinto');
    }

    // El código se escribe solo al cargar históricos; si no viene, se asigna automáticamente.
    const code = body.codigo ? NormalizedCode.create(body.codigo) : null;
    const birthDate = PastDate.createOptional(
      body.fecha_nacimiento,
      'fecha_nacimiento',
      'Fecha de nacimiento',
    );

    return new NewAnimal(
      code,
      body.sexo as Sex,
      Number(body.id_recinto),
      body.id_raza ? Number(body.id_raza) : null,
      body.id_categoria ? Number(body.id_categoria) : null,
      birthDate,
      body.particularidad ? String(body.particularidad) : null,
      Boolean(body.confirmar_capacidad),
      Boolean(body.confirmar_reuso),
    );
  }
}
