'use client';

import React, { useEffect, useState } from 'react';
import { Link } from '@/lib/navigation';
import api from '@/lib/api';
import { useAuth } from '../context/AuthContext';
import { theme } from '@/lib/ui';
import Hub from '@/components/Hub';
import { seccion } from '@/lib/rutas';

const GranjasHub = () => {
  const { granjas, granjaActiva } = useAuth();
  const [ocupacion, setOcupacion] = useState(null);
  const granja = (granjas || []).find((g) => g.id === granjaActiva);

  useEffect(() => {
    api
      .get('/recintos/occupancy')
      .then((o) => setOcupacion(o.data))
      .catch(() => setOcupacion(null));
  }, []);

  const aviso = ocupacion?.sobrecupo?.length > 0 && (
    <div
      style={{
        background: 'linear-gradient(135deg, #FFEBEE 0%, #FFCDD2 100%)',
        border: '1px solid #EF9A9A',
        borderRadius: theme.radius,
        padding: '1rem 1.25rem',
        marginBottom: '1.5rem',
      }}
    >
      <strong style={{ color: '#C62828', display: 'block', marginBottom: 4 }}>
        ⚠️ Alerta: Jaulas que superan su capacidad máxima ({ocupacion.sobrecupo.length})
      </strong>
      <div style={{ fontSize: '0.84rem', color: '#B71C1C' }}>
        {ocupacion.sobrecupo.map((j) => (
          <span key={j.id} style={{ display: 'inline-block', marginRight: 12 }}>
            • {j.codigo}: {j.ocupacion}/{j.capacidad_maxima} cuyes
          </span>
        ))}
      </div>
      <Link to="/jaulas" style={{ display: 'inline-block', marginTop: 8, color: '#C62828', fontWeight: 700, fontSize: '0.84rem' }}>
        Gestionar jaulas →
      </Link>
    </div>
  );

  return (
    <Hub
      titulo="Estructura e inventario"
      subtitulo={`Áreas, jaulas y censo de la granja activa: ${granja?.nombre ?? ''} (${granja?.especie ?? ''}). El panel general está en Inicio → Panel.`}
      tarjetas={seccion('/granjas-panel').tarjetas}
      desde="/granjas-panel"
      aviso={aviso}
    />
  );
};

export default GranjasHub;
