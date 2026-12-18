/**
 * Pantallas del sistema agrupadas por sección. Es la única lista de rutas:
 * de aquí salen las tarjetas de cada hub, qué entrada del menú queda marcada
 * y a dónde lleva el botón «Volver a…». Una pantalla nueva se agrega aquí y, si no la
 * ven todos los roles, también en RUTAS_RESTRINGIDAS (lib/permisos.ts).
 */
export type Tarjeta = {
  path: string;
  titulo: string;
  categoria?: string;
  /** Color de acento de la tarjeta. */
  color: string;
  desc: string;
  /** Nombre del ícono en components/IconoRuta.tsx. */
  icono: string;
  /** Palabras que encuentra el buscador del hub, además del título y la descripción. */
  palabras: string[];
};

export type Seccion = {
  path: string;
  /** Nombre en el menú y en «Volver a…». */
  titulo: string;
  tarjetas: Tarjeta[];
};

export const SECCIONES: Seccion[] = [
  { path: '/dashboard', titulo: 'Panel', tarjetas: [] },
  { path: '/flujo', titulo: 'Flujo de procesos', tarjetas: [] },
  {
    path: '/eventos',
    titulo: 'Eventos',
    tarjetas: [
      {
        path: '/empadres',
        titulo: 'Monta / Empadre',
        categoria: 'Reproducción',
        color: '#7A1216',
        desc: 'Registro de empadres y asignación de hembras.',
        icono: 'empadres',
        palabras: ['monta', 'empadre', 'cruce', 'macho', 'hembras', 'reproduccion', 'preñez'],
      },
      {
        path: '/partos',
        titulo: 'Partos y Camadas',
        categoria: 'Reproducción',
        color: '#9C27B0',
        desc: 'Registro de partos, camada y pesos al nacer.',
        icono: 'partos',
        palabras: ['parto', 'camada', 'nacimiento', 'crias', 'gazapos', 'peso nacimiento'],
      },
      {
        path: '/destetes',
        titulo: 'Destetes',
        categoria: 'Reproducción',
        color: '#E65100',
        desc: 'Destete de crías y paso a recría.',
        icono: 'destetes',
        palabras: ['destete', 'separacion', 'recria', 'camada destete', 'peso destete'],
      },
      {
        path: '/mortalidad',
        titulo: 'Mortalidad y Bajas',
        categoria: 'Sanidad & Control',
        color: '#C62828',
        desc: 'Registro de mortalidad y causa.',
        icono: 'mortalidad',
        palabras: ['mortalidad', 'muerte', 'baja', 'deceso', 'causa', 'enfermedad'],
      },
      {
        path: '/pesajes',
        titulo: 'Pesajes y Crecimiento',
        categoria: 'Manejo',
        color: '#2E7D32',
        desc: 'Pesaje individual o por lote.',
        icono: 'pesajes',
        palabras: ['pesaje', 'peso', 'gramos', 'lote', 'crecimiento', 'balanza'],
      },
      {
        path: '/sanidad',
        titulo: 'Sanidad y Tratamientos',
        categoria: 'Sanidad & Control',
        color: '#00838F',
        desc: 'Tratamientos y seguimiento sanitario.',
        icono: 'sanidad',
        palabras: ['sanidad', 'tratamiento', 'medicamento', 'dosis', 'vacuna', 'antibiotico', 'enfermedad'],
      },
      {
        path: '/alertas',
        titulo: 'Alertas del Ciclo',
        categoria: 'Planificación',
        color: '#D84315',
        desc: 'Avisos de partos y destetes pendientes.',
        icono: 'alertas',
        palabras: ['alertas', 'parto proximo', 'destete pendiente', 'plazos', 'vencidos', 'avisos'],
      },
      {
        path: '/ranking',
        titulo: 'Ranking de Reproductores',
        categoria: 'Genética',
        color: '#6A1B9A',
        desc: 'Ranking de desempeño y descarte.',
        icono: 'ranking',
        palabras: ['ranking', 'elite', 'reproductores', 'rendimiento', 'descarte', 'fertilidad', 'mejoramiento'],
      },
    ],
  },
  { path: '/ventas', titulo: 'Ventas', tarjetas: [] },
  {
    path: '/registro',
    titulo: 'Animales y manejo',
    tarjetas: [
      {
        path: '/animales',
        titulo: 'Registro de Cuy (General)',
        categoria: 'Población',
        color: '#7A1216',
        desc: 'Alta individual de cuyes.',
        icono: 'animales',
        palabras: ['cuy', 'animal', 'codigo', 'genero', 'raza', 'categoria', 'jaula', 'alta', 'ingreso'],
      },
      {
        path: '/reproductoras',
        titulo: 'Hembras Reproductoras',
        categoria: 'Reproducción',
        color: '#AD1457',
        desc: 'Fichas de hembras y su historial.',
        icono: 'reproductoras',
        palabras: ['hembras', 'reproductoras', 'madres', 'partos', 'fichas hembras'],
      },
      {
        path: '/reproductores',
        titulo: 'Machos Reproductores',
        categoria: 'Reproducción',
        color: '#1565C0',
        desc: 'Fichas de machos y control de empadres.',
        icono: 'reproductores',
        palabras: ['machos', 'reproductores', 'padres', 'empadres', 'fichas machos'],
      },
      {
        path: '/cambios-categoria',
        titulo: 'Cambios de Categoría',
        categoria: 'Manejo',
        color: '#6D4C41',
        desc: 'Propuestas por edad: gazapo a recría y recría a reproductor.',
        icono: 'cambios-categoria',
        palabras: ['categoria', 'edad', 'recria', 'reproductora', 'reproductor', 'transicion', 'empadre'],
      },
      {
        path: '/movimientos',
        titulo: 'Traslados y Reubicación',
        categoria: 'Manejo',
        color: '#00838F',
        desc: 'Traslado de animales entre jaulas.',
        icono: 'movimientos',
        palabras: ['traslado', 'movimiento', 'cambio jaula', 'reubicacion'],
      },
    ],
  },
  {
    path: '/granjas-panel',
    titulo: 'Estructura',
    tarjetas: [
      {
        path: '/areas',
        titulo: 'Áreas',
        color: '#2E7D32',
        desc: 'Agrupación de jaulas por zona.',
        icono: 'areas',
        palabras: [],
      },
      {
        path: '/jaulas',
        titulo: 'Jaulas',
        color: '#E65100',
        desc: 'Capacidad y animales por jaula.',
        icono: 'jaulas',
        palabras: [],
      },
      {
        path: '/inventario',
        titulo: 'Inventario',
        color: '#7A1216',
        desc: 'Población por categoría y área.',
        icono: 'inventario',
        palabras: [],
      },
    ],
  },
  { path: '/buscar', titulo: 'Buscar', tarjetas: [] },
  {
    path: '/configuracion',
    titulo: 'Configuración',
    tarjetas: [
      {
        path: '/usuarios',
        titulo: 'Usuarios y Cuentas',
        categoria: 'Seguridad',
        color: '#1565C0',
        desc: 'Usuarios, roles y granjas asignadas.',
        icono: 'usuarios',
        palabras: ['usuarios', 'cuentas', 'roles', 'permisos', 'personal', 'operadores', 'granjas asignadas'],
      },
      {
        path: '/granjas',
        titulo: 'Granjas',
        categoria: 'Seguridad',
        color: '#E65100',
        desc: 'Granjas, su especie y ubicación.',
        icono: 'granjas',
        palabras: ['granjas', 'criaderos', 'especie', 'ubicacion', 'alcance'],
      },
      {
        path: '/catalogos',
        titulo: 'Catálogo de Razas y Categorías',
        categoria: 'Zootecnia',
        color: '#7A1216',
        desc: 'Razas y categorías biológicas.',
        icono: 'catalogos',
        palabras: ['catalogos', 'razas', 'lineas', 'categorias', 'especies', 'clasificacion'],
      },
      {
        path: '/alertas/plazos',
        titulo: 'Plazos de Alertas y Ciclo Biológico',
        categoria: 'Alertas',
        color: '#D84315',
        desc: 'Días de gestación, destete y avisos.',
        icono: 'plazos-alertas',
        palabras: ['plazos', 'dias destete', 'dias gestacion', 'alertas', 'ciclo biologico', 'tiempos'],
      },
      {
        path: '/auditoria',
        titulo: 'Registro de Auditoría',
        categoria: 'Seguridad',
        color: '#455A64',
        desc: 'Historial de cambios y anulaciones.',
        icono: 'auditoria',
        palabras: ['auditoria', 'logs', 'historial', 'trazabilidad', 'quien modifico', 'seguridad'],
      },
    ],
  },
];

export function seccion(path: string): Seccion {
  const s = SECCIONES.find((x) => x.path === path);
  if (!s) throw new Error(`Sección no declarada: ${path}`);
  return s;
}

/** Pantallas principales: las secciones mismas, sin botón «Volver». */
export const RUTAS_PRINCIPALES = SECCIONES.map((s) => s.path);

/** Sección a la que pertenece cada subpágina, para el botón «Volver a…». */
export const SECCION_DE: Record<string, string> = Object.fromEntries(
  SECCIONES.flatMap((s) => s.tarjetas.map((t) => [t.path, s.path])),
);

/**
 * Sección de la ruta actual. Gana la ruta declarada más larga, así /alertas/plazos
 * es de Configuración aunque /alertas sea de Eventos.
 */
export function seccionDeRuta(pathname: string): string | null {
  if (RUTAS_PRINCIPALES.includes(pathname)) return pathname;
  const candidatas = [...RUTAS_PRINCIPALES, ...Object.keys(SECCION_DE)]
    .filter((p) => pathname === p || pathname.startsWith(`${p}/`))
    .sort((a, b) => b.length - a.length);
  const p = candidatas[0];
  if (!p) return null;
  return SECCION_DE[p] ?? p;
}
