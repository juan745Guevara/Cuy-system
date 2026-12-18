/**
 * Plazos de la granja (tabla config_alertas). Los cuatro primeros generan alertas y se pueden
 * apagar; los dos de edad son reglas: el empadre y los cambios de categoría siempre los usan.
 */
export type Plazo = {
  nombre: string;
  /** Qué cuenta el número de días. */
  explicacion: string;
  /** Si es una alerta que se puede activar o desactivar. */
  esAlerta: boolean;
};

export const PLAZOS: Record<string, Plazo> = {
  parto_proximo: {
    nombre: 'Parto próximo',
    explicacion: 'Días de gestación: del empadre a la fecha prevista del parto.',
    esAlerta: true,
  },
  destete_pendiente: {
    nombre: 'Destete pendiente',
    explicacion: 'Días del parto al destete de la camada.',
    esAlerta: true,
  },
  sin_prenez: {
    nombre: 'Preñez sin confirmar',
    explicacion: 'Días desde el empadre para anotar si la hembra quedó preñada.',
    esAlerta: true,
  },
  empadre_disponible: {
    nombre: 'Disponible para empadre',
    explicacion: 'Días de descanso tras el último parto o empadre antes de volver a empadrar.',
    esAlerta: true,
  },
  edad_recria: {
    nombre: 'Edad para pasar a recría',
    explicacion: 'Edad en días a la que un gazapo pasa a recría.',
    esAlerta: false,
  },
  edad_empadre: {
    nombre: 'Edad mínima de empadre',
    explicacion: 'Edad en días desde la que un animal puede empadrarse y pasar a reproductor.',
    esAlerta: false,
  },
};

export const nombrePlazo = (tipo: string) => PLAZOS[tipo]?.nombre || tipo;

/** Mismo límite que valida el backend. */
export const DIAS_MIN = 1;
export const DIAS_MAX = 365;
