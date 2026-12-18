/** Peso de una cría en su parto o destete, como lo devuelve la API; `orden` es su lugar dentro de su sexo. */
export type PesoCria = { sexo: string; orden: number; peso_gramos: number };

/** Pesos de un sexo, en orden y separados por comas («120, 118»); vacío si no se pesó ninguna cría. */
export function pesosDe(pesos: PesoCria[] | undefined, sexo: 'M' | 'H'): string {
  return (pesos || [])
    .filter((p) => p.sexo === sexo)
    .map((p) => p.peso_gramos)
    .join(', ');
}
