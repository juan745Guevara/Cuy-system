'use client';

import React from 'react';
import Hub from '@/components/Hub';
import { seccion } from '@/lib/rutas';

const RegistroHub = () => (
  <Hub
    titulo="Animales y manejo"
    subtitulo="Altas de cuyes, fichas reproductivas y traslados entre jaulas. Áreas e inventario están en Estructura."
    tarjetas={seccion('/registro').tarjetas}
    desde="/registro"
    buscador="¿Qué deseas registrar? (ej: Cuy, Hembra, Macho, Traslado...)"
    accion="Abrir Registro"
  />
);

export default RegistroHub;
