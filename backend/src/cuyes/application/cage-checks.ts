import { fail } from '../../shared/kernel/service-result.kernel';
import { AreaRulesPort } from '../../shared/species/area-rules.port';

/**
 * Reglas para trasladar animales a una jaula (NUC-18, CU-04 FA-4.1). Las usan Movimientos
 * y el destete; cada una responde 409 para que el usuario confirme y quede constancia.
 */
type Destino = { codigo: string; ocupacion: number; capacidad_maxima: number | null; proposito: string | null };
type Animal = { codigo: string; sexo?: string; proposito_area?: unknown };

export const excedeCapacidad = (destino: Destino, aMover: number) =>
  destino.capacidad_maxima != null && destino.ocupacion + aMover > destino.capacidad_maxima;

export const capacityConflict = (destino: Destino, aMover: number, jaulas = [destino.codigo]) =>
  fail('La jaula de destino supera su capacidad', 409, {
    requiere_confirmacion: 'capacidad',
    jaulas,
    ocupacion_actual: destino.ocupacion,
    capacidad_maxima: destino.capacidad_maxima,
    a_mover: aMover,
  });

/** Animales cuyo sexo o categoría no corresponde al propósito del área de destino. */
export const fueraDeArea = <A extends Animal>(rules: AreaRulesPort, animales: A[], destino: Destino) =>
  animales.filter((a) =>
    rules.isAnimalOutOfArea({ sexo: a.sexo, proposito_area: a.proposito_area }, destino.proposito),
  );

export const areaConflict = (
  rules: AreaRulesPort,
  animales: Animal[],
  destino: Destino,
  jaulas = [destino.codigo],
) =>
  fail('Algunos animales no corresponden al propósito del área de destino', 409, {
    requiere_confirmacion: 'area',
    jaulas,
    animales: animales.map((a) => a.codigo),
    proposito_area: destino.proposito,
    proposito_normalizado: rules.normalizePurpose(destino.proposito),
  });
