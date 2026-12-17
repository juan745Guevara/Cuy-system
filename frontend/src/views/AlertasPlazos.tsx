'use client';

import React, { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Link } from '@/lib/navigation';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { useAuth } from '../context/AuthContext';
import { mensajeDeError } from '@/lib/errores';
import { DIAS_MAX, DIAS_MIN, PLAZOS, nombrePlazo } from '@/lib/plazos';

type Config = { tipo: string; dias: number | string; activo?: boolean };

/** Configuración de plazos del ciclo biológico (admin). */
const AlertasPlazos = () => {
  const { user } = useAuth();
  const admin = user?.rol === 'superadmin' || user?.rol === 'admin' || user?.rol === 'supervisor';
  const [config, setConfig] = useState<Config[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/cuyes/alerts/config');
      setConfig(data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar plazos'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const guardarConfig = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const { data } = await api.put(
        '/cuyes/alerts/config',
        config.map((c) => ({ ...c, dias: Number(c.dias) })),
      );
      setConfig(data);
      setOk('Plazos actualizados');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo guardar'));
    }
  };

  const updateCfg = (i, field, value) => {
    setConfig((prev) =>
      prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)),
    );
  };

  if (!admin) {
    return (
      <div style={s.wrap}>
        <h1 style={s.title}>Plazos del ciclo</h1>
        <p style={s.sub}>No tiene permiso para editar esta configuración.</p>
        <Link to="/configuracion" style={s.btnGhost}>
          Volver a configuración
        </Link>
      </div>
    );
  }

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Plazos del ciclo</h1>
      <p style={s.sub}>
        Días que usa el sistema para avisar y para aplicar las reglas de edad.{' '}
        <Link to="/alertas">Ver alertas</Link>
      </p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <form onSubmit={guardarConfig} style={s.card}>
        <h2 style={est.seccion}>Alertas</h2>
        <p style={est.ayuda}>Una alerta desactivada no aparece en la lista de alertas.</p>
        {config
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => PLAZOS[c.tipo]?.esAlerta !== false)
          .map(({ c, i }) => {
            const info = PLAZOS[c.tipo];
            const id = `plazo-${c.tipo}`;
            return (
              <div key={c.tipo} style={est.fila}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <label htmlFor={id} style={{ fontWeight: 700, color: theme.maroonDeep }}>
                    {nombrePlazo(c.tipo)}
                  </label>
                  {info && <div style={est.ayuda}>{info.explicacion}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    id={id}
                    style={{ ...s.input, width: 110, minWidth: 0 }}
                    type="number"
                    inputMode="numeric"
                    required
                    min={DIAS_MIN}
                    max={DIAS_MAX}
                    step={1}
                    value={c.dias}
                    onChange={(e) => updateCfg(i, 'dias', e.target.value)}
                  />
                  <span style={s.muted}>días</span>
                </div>
                {info?.esAlerta === false ? (
                  <span aria-hidden style={{ minWidth: 90 }} />
                ) : (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 90 }}>
                    <input
                      type="checkbox"
                      checked={c.activo !== false}
                      onChange={(e) => updateCfg(i, 'activo', e.target.checked)}
                    />
                    Activa
                  </label>
                )}
              </div>
            );
          })}

        <h2 style={{ ...est.seccion, marginTop: '1.4rem' }}>Reglas de edad</h2>
        <p style={est.ayuda}>Se aplican siempre: al registrar un empadre y en los cambios de categoría.</p>
        {config
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => PLAZOS[c.tipo]?.esAlerta === false)
          .map(({ c, i }) => {
            const info = PLAZOS[c.tipo];
            const id = `plazo-${c.tipo}`;
            return (
              <div key={c.tipo} style={est.fila}>
                <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                  <label htmlFor={id} style={{ fontWeight: 700, color: theme.maroonDeep }}>
                    {nombrePlazo(c.tipo)}
                  </label>
                  {info && <div style={est.ayuda}>{info.explicacion}</div>}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    id={id}
                    style={{ ...s.input, width: 110, minWidth: 0 }}
                    type="number"
                    inputMode="numeric"
                    required
                    min={DIAS_MIN}
                    max={DIAS_MAX}
                    step={1}
                    value={c.dias}
                    onChange={(e) => updateCfg(i, 'dias', e.target.value)}
                  />
                  <span style={s.muted}>días</span>
                </div>
                {info?.esAlerta === false ? (
                  <span aria-hidden style={{ minWidth: 90 }} />
                ) : (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 90 }}>
                    <input
                      type="checkbox"
                      checked={c.activo !== false}
                      onChange={(e) => updateCfg(i, 'activo', e.target.checked)}
                    />
                    Activa
                  </label>
                )}
              </div>
            );
          })}

        <button type="submit" style={{ ...s.btn, marginTop: '1.2rem' }}>
          Guardar plazos
        </button>
      </form>
    </div>
  );
};

const est: Record<string, CSSProperties> = {
  seccion: { margin: '0 0 0.2rem', fontSize: '1.05rem', color: theme.maroonDeep },
  ayuda: { fontSize: '0.84rem', color: theme.muted, margin: '0.15rem 0 0', lineHeight: 1.4 },
  fila: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: '0.6rem 1.2rem',
    padding: '0.85rem 0',
    borderBottom: `1px solid ${theme.border}`,
  },
};

export default AlertasPlazos;
