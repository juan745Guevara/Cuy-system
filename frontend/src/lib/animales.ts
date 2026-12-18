import api from './api';

/** Lo que muestran los formularios; el backend manda más campos. */
export type AnimalListado = {
  id: number;
  codigo: string;
  sexo?: string;
  id_recinto?: number | null;
  [campo: string]: unknown;
};

export type FiltroAnimales = {
  /** M (macho) o H (hembra). Sin él, ambos. */
  sexo?: 'M' | 'H';
  /** Por defecto solo los activos; «todos» no filtra por estado. */
  estado?: 'activo' | 'todos';
};

/** Animales de la granja activa, para los formularios que eligen animales. */
export async function listarAnimales({ sexo, estado = 'activo' }: FiltroAnimales = {}) {
  const params: Record<string, string> = {};
  if (sexo) params.sexo = sexo;
  if (estado !== 'todos') params.estado = estado;
  const { data } = await api.get('/animals', { params });
  return (data?.data || data || []) as AnimalListado[];
}
