/** Error con un mensaje pensado para mostrarse tal cual al usuario. */
export class ErrorParaUsuario extends Error {}

type ErrorDeApi = {
  response?: { status?: number; data?: unknown };
  request?: unknown;
};

/**
 * Mensaje que se muestra al usuario ante un error de la API.
 * Usa el `error` (o `message`) que manda el backend; si no hay, el respaldo.
 * Los errores de descargas llegan como Blob: `descargarArchivo` los convierte antes.
 */
export function mensajeDeError(err: unknown, respaldo: string): string {
  if (err instanceof ErrorParaUsuario) return err.message;
  const e = err as ErrorDeApi;
  const data = e?.response?.data as { error?: unknown; message?: unknown } | undefined;
  const delBackend = data?.error ?? data?.message;
  if (typeof delBackend === 'string' && delBackend.trim()) return delBackend;
  if (Array.isArray(delBackend) && delBackend.length) return delBackend.join('. ');
  if (e?.request && !e?.response) return 'No hay conexión con el servidor. Revise su red e intente de nuevo.';
  return respaldo;
}
