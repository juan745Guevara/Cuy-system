'use client';

import React, { useEffect, useState } from 'react';
import { Link } from '@/lib/navigation';
import api from '@/lib/api';
import { theme } from '@/lib/ui';
import Hub from '@/components/Hub';
import { seccion } from '@/lib/rutas';

const EventosHub = () => {
  const [alertas, setAlertas] = useState({ vencidas: 0, proximas: 0 });

  useEffect(() => {
    api
      .get('/cuyes/alerts')
      .then(({ data }) =>
        setAlertas({ vencidas: data?.vencidas?.length || 0, proximas: data?.proximas?.length || 0 }),
      )
      .catch(() => undefined);
  }, []);

  const aviso = (alertas.vencidas > 0 || alertas.proximas > 0) && (
    <div
      style={{
        background: 'linear-gradient(135deg, #FFF3E0 0%, #FFE0B2 100%)',
        border: '1px solid #FFB74D',
        borderRadius: theme.radius,
        padding: '0.85rem 1.15rem',
        marginBottom: '1.5rem',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <span style={{ color: '#E65100', display: 'flex' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
        </span>
        <div>
          <strong style={{ color: '#BF360C', fontSize: '0.92rem' }}>Atención: Hay eventos reproductivos pendientes</strong>
          <div style={{ fontSize: '0.82rem', color: '#E65100' }}>
            {alertas.vencidas} vencidas · {alertas.proximas} próximas en los próximos días
          </div>
        </div>
      </div>
      <Link
        to="/alertas"
        style={{
          padding: '0.45rem 0.9rem',
          background: '#E65100',
          color: theme.white,
          borderRadius: theme.radiusSm,
          textDecoration: 'none',
          fontWeight: 700,
          fontSize: '0.82rem',
        }}
      >
        Ver Alertas →
      </Link>
    </div>
  );

  return (
    <Hub
      titulo="Registro y Control de Eventos"
      subtitulo="Selecciona o busca el evento productivo que deseas realizar según las normas técnicas de la Facultad de Zootecnia."
      tarjetas={seccion('/eventos').tarjetas}
      desde="/eventos"
      buscador="¿Qué evento deseas realizar? (ej: Monta, Parto, Destete, Mortalidad, Pesaje, Sanidad...)"
      conCategorias
      accion="Registrar / Consultar"
      aviso={aviso}
    />
  );
};

export default EventosHub;
