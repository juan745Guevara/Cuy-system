import api from './api';
import { ErrorParaUsuario } from './errores';

/** Lee el cuerpo JSON de un error que llegó como Blob (las descargas piden `responseType: 'blob'`). */
async function errorDesdeBlob(err: unknown) {
  const e = err as { response?: { data?: unknown } };
  const resp = e?.response;
  const data = resp?.data;
  if (resp && typeof Blob !== 'undefined' && data instanceof Blob) {
    try {
      resp.data = JSON.parse(await data.text());
    } catch {
      resp.data = undefined;
    }
  }
  return err;
}

/**
 * Descarga un archivo de la API (Excel) con el nombre dado.
 * Si no hay datos lanza `ErrorParaUsuario`; si la API responde error, lo lanza ya
 * legible por `mensajeDeError`.
 */
export async function descargarArchivo(
  path: string,
  nombre: string,
  params?: Record<string, unknown>,
): Promise<void> {
  let res;
  try {
    res = await api.get(path, { responseType: 'blob', params });
  } catch (err) {
    throw await errorDesdeBlob(err);
  }
  if (res.status === 204 || !res.data || (res.data as Blob).size === 0) {
    throw new ErrorParaUsuario('No hay datos para exportar');
  }
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  window.URL.revokeObjectURL(url);
}
