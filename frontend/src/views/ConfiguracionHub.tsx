'use client';

import React from 'react';
import Hub from '@/components/Hub';
import { seccion } from '@/lib/rutas';

const ConfiguracionHub = () => (
  <Hub
    titulo="Configuración General"
    subtitulo="Gestión de usuarios, roles, catálogos de razas y categorías, plazos del ciclo biológico y auditoría institucional."
    tarjetas={seccion('/configuracion').tarjetas}
    desde="/configuracion"
    buscador="Buscar en configuración (usuarios, roles, razas, alertas, auditoría...)"
    accion="Abrir Configuración"
  />
);

export default ConfiguracionHub;
