import { BadRequestException, PipeTransform, ArgumentMetadata, Injectable } from '@nestjs/common';

/** Mayor entero que cabe en una columna INTEGER de PostgreSQL. */
const MAX_INT = 2147483647;

/**
 * Convierte un parámetro de ruta (siempre texto) en un id entero positivo.
 * Sin esta conversión la consulta compara una columna entera con texto y
 * PostgreSQL responde `integer = text` (500). Un id inválido responde 400.
 */
@Injectable()
export class IdPipe implements PipeTransform<unknown, number> {
  transform(value: unknown, metadata: ArgumentMetadata): number {
    const texto = String(value ?? '');
    const id = Number(texto);
    if (!/^\d+$/.test(texto) || id <= 0 || id > MAX_INT) {
      throw new BadRequestException({ error: 'id inválido', campo: metadata.data || 'id' });
    }
    return id;
  }
}
