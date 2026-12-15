/**
 * Fecha de hoy (YYYY-MM-DD) en la zona horaria de la granja, no en UTC.
 * Con `toISOString()` a las 19:00 de Lima ya era «mañana» y una fecha de hoy
 * podía rechazarse como futura. La zona se cambia con APP_TZ.
 */
const ZONA_POR_DEFECTO = 'America/Lima';

function formateador(zona: string): Intl.DateTimeFormat {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_POR_DEFECTO, year: 'numeric', month: '2-digit', day: '2-digit' });
  }
}

export function hoyEnZona(ahora: Date = new Date(), zona: string = process.env.APP_TZ || ZONA_POR_DEFECTO): string {
  return formateador(zona).format(ahora);
}
