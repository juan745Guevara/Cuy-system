'use client';

import React, { useEffect, useState } from 'react';
import { theme } from '@/lib/ui';
import api from '@/lib/api';

/**
 * Muestra el código que el sistema asignará al guardar (UM machos, UH hembras).
 * Es una vista previa: si otra persona registra antes, el código final es el siguiente.
 * `version` cambia después de cada alta para volver a consultar.
 */
export default function CodigoAsignado({ sexo, version = 0 }: { sexo: 'M' | 'H'; version?: number }) {
  const [codigo, setCodigo] = useState('');

  useEffect(() => {
    let vigente = true;
    api
      .get('/animals/next-code', { params: { sexo, v: version } })
      .then((r) => vigente && setCodigo(r.data?.codigo || ''))
      .catch(() => vigente && setCodigo(''));
    return () => {
      vigente = false;
    };
  }, [sexo, version]);

  return (
    <div
      aria-live="polite"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '0.55rem 0.9rem',
        borderRadius: 10,
        border: '1px dashed #C9B8A8',
        background: '#FBF7F2',
        color: theme.maroonDeep,
        minHeight: 44,
      }}
    >
      <span style={{ color: theme.muted }}>Código</span>
      <strong style={{ letterSpacing: 0.5 }}>{codigo || '…'}</strong>
      <span style={{ color: theme.muted, fontSize: '0.85em' }}>se asigna al guardar</span>
    </div>
  );
}
