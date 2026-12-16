import { HttpException, StreamableFile } from '@nestjs/common';

export type ServiceResult = {
  ok: boolean;
  status?: number;
  data?: unknown;
  error?: string;
  [key: string]: unknown;
};

/** Maps application ServiceResult to JSON body or HTTP exception. */
export function unwrapServiceResult(result: ServiceResult) {
  if (result.ok) {
    if (result.status === 204) return null;
    return result.data;
  }

  // Todo lo que el servicio agrega en fail(error, status, extra) llega al cliente:
  // el campo con error, la confirmación pedida, el registro existente, etc.
  const { ok: _ok, status: _status, data: _data, error, ...extra } = result;
  const body: Record<string, unknown> = { error };
  for (const [key, value] of Object.entries(extra)) {
    if (value != null) body[key] = value;
  }

  throw new HttpException(body, (result.status as number) || 400);
}

/** Excel/binary exports as Nest StreamableFile (no Express response object). */
export function exportToStreamableFile(result: ServiceResult): StreamableFile {
  if (!result.ok) {
    unwrapServiceResult(result);
  }
  const data = result.data as {
    buffer: Buffer;
    filename: string;
    contentType: string;
  };
  return new StreamableFile(data.buffer, {
    type: data.contentType,
    disposition: `attachment; filename="${data.filename}"`,
  });
}
