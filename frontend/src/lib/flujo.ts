/**
 * Fases del proceso productivo para la vista /flujo (plan BPMN, sección 4.3).
 * Cada contador sale de GET /cuyes/procesos/resumen y cada paso lleva a la
 * pantalla donde se registra; el título y el ícono del paso salen de lib/rutas.ts.
 */
export type Contador = {
  /** Campo de la fase en la respuesta del resumen. */
  campo: string;
  etiqueta: string;
  /** «mes»: lo registrado en el mes; «hoy»: lo que hay ahora. */
  periodo: 'mes' | 'hoy';
  moneda?: boolean;
};

export type Paso = {
  path: string;
  /** Qué se hace en esa pantalla dentro de la fase. */
  accion: string;
};

export type Fase = {
  id: 'fase_crianza' | 'fase_reproduccion' | 'fase_ventas';
  titulo: string;
  desc: string;
  color: string;
  contadores: Contador[];
  pasos: Paso[];
};

export const FASES: Fase[] = [
  {
    id: 'fase_crianza',
    titulo: 'Crianza',
    desc: 'De las crías al destete y al cambio de categoría.',
    color: '#2E7D32',
    contadores: [
      { campo: 'nacimientos_mes', etiqueta: 'Crías nacidas vivas', periodo: 'mes' },
      { campo: 'destetes_mes', etiqueta: 'Destetes', periodo: 'mes' },
      { campo: 'mortalidad_mes', etiqueta: 'Bajas por mortalidad', periodo: 'mes' },
      { campo: 'crias_en_crianza', etiqueta: 'Animales en crianza', periodo: 'hoy' },
    ],
    pasos: [
      { path: '/destetes', accion: 'Destetar la camada y pasarla a recría' },
      { path: '/pesajes', accion: 'Pesar por animal o por lote' },
      { path: '/cambios-categoria', accion: 'Pasar de categoría según la edad' },
      { path: '/sanidad', accion: 'Registrar tratamientos' },
      { path: '/mortalidad', accion: 'Registrar bajas y su causa' },
    ],
  },
  {
    id: 'fase_reproduccion',
    titulo: 'Reproducción',
    desc: 'Del empadre al parto de cada hembra.',
    color: '#7A1216',
    contadores: [
      { campo: 'empadres_mes', etiqueta: 'Empadres', periodo: 'mes' },
      { campo: 'partos_mes', etiqueta: 'Partos', periodo: 'mes' },
      { campo: 'hembras_prenadas', etiqueta: 'Preñadas por parir', periodo: 'hoy' },
      { campo: 'reproductoras', etiqueta: 'Reproductoras', periodo: 'hoy' },
      { campo: 'reproductores', etiqueta: 'Reproductores', periodo: 'hoy' },
    ],
    pasos: [
      { path: '/empadres', accion: 'Formar el empadre y anotar el resultado' },
      { path: '/partos', accion: 'Registrar el parto y la camada' },
      { path: '/alertas', accion: 'Ver partos y destetes pendientes' },
    ],
  },
  {
    id: 'fase_ventas',
    titulo: 'Ventas',
    desc: 'Del descarte a la venta con comprobante.',
    color: '#1565C0',
    contadores: [
      { campo: 'ventas_mes', etiqueta: 'Ventas', periodo: 'mes' },
      { campo: 'cuyes_vendidos_mes', etiqueta: 'Cuyes vendidos', periodo: 'mes' },
      { campo: 'ingresos_mes', etiqueta: 'Ingresos', periodo: 'mes', moneda: true },
      { campo: 'descartes_pendientes', etiqueta: 'Descartes por vender', periodo: 'hoy' },
    ],
    pasos: [
      { path: '/ranking', accion: 'Elegir los reproductores que pasan a descarte' },
      { path: '/ventas', accion: 'Vender con boleta o factura' },
    ],
  },
];

/** Sin acceso a ventas, el resumen no trae `fase_ventas`: la fase se oculta en vez de mostrar ceros. */
export function fasesVisibles(conVentas: boolean): Fase[] {
  return conVentas ? FASES : FASES.filter((f) => f.id !== 'fase_ventas');
}

/** «2026-12» → «diciembre de 2026». */
export function nombreDelMes(mes: string): string {
  const [anio, m] = mes.split('-').map(Number);
  if (!anio || !m) return '';
  return new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(anio, m - 1, 1)),
  );
}
