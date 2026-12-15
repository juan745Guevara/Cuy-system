'use client';

import React from 'react';
import { useAuth } from '../context/AuthContext';
import Hub from '@/components/Hub';
import { seccion } from '@/lib/rutas';
import { isSuperadmin } from '@/lib/roles';

const ConfiguracionHub = () => {
  const { user } = useAuth();
  const admin = user?.rol === 'superadmin' || user?.rol === 'admin';
  const superadmin = isSuperadmin(user?.rol);

  // El superadmin solo administra cuentas; los demás ven lo que su rol permite.
  const tarjetas = seccion('/configuracion').tarjetas.filter((t) =>
    superadmin ? t.path === '/usuarios' : !t.soloAdmin || admin,
  );

  return (
    <Hub
      titulo="Configuración General"
      subtitulo="Gestión de usuarios, roles, catálogos de razas y categorías, plazos del ciclo biológico y auditoría institucional."
      tarjetas={tarjetas}
      desde="/configuracion"
      buscador="Buscar en configuración (usuarios, roles, razas, alertas, auditoría...)"
      accion="Abrir Configuración"
    />
  );
};

export default ConfiguracionHub;
