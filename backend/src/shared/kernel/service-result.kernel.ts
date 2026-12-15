export type ServiceResult<T = unknown> = {
  ok: boolean;
  status?: number;
  data?: T;
  error?: string;
  [key: string]: unknown;
};

export function ok<T>(data: T, status = 200): ServiceResult<T> {
  return { ok: true, status, data };
}

export function fail(
  error: string,
  status = 400,
  extra: Record<string, unknown> = {},
): ServiceResult {
  return { ok: false, status, error, ...extra };
}

/**
 * Clave única repetida, venga de PostgreSQL (23505), del modelo de Prisma (P2002)
 * o de una consulta cruda de Prisma (P2010 con el código de PostgreSQL en meta).
 */
export function esClaveDuplicada(err: any): boolean {
  return err?.code === '23505' || err?.code === 'P2002' || (err?.code === 'P2010' && err?.meta?.code === '23505');
}

export function fromError(err: any, _fallbackStatus = 500): ServiceResult {
  if (err.status) return fail(err.message, err.status);
  if (esClaveDuplicada(err)) return fail('Ya existe un registro con esos datos', 409);
  throw err;
}
