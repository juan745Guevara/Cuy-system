'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from '@/lib/navigation';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { useAuth } from '../context/AuthContext';
import { mensajeDeError } from '@/lib/errores';
import { nombrePlazo } from '@/lib/plazos';
import { pedirMotivo } from '@/components/Confirmaciones';
import { fechaCorta } from '@/lib/fechas';
import { BarraFiltros, FiltroTexto } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto } from '@/lib/filtros';

import { puede } from '@/lib/permisos';
import { usePuede } from '@/components/SoloSi';
type Alerta = {
  key: string;
  tipo: string;
  id_animal?: number | null;
  id_referencia?: number | null;
  codigo?: string;
  jaula?: string;
  fecha_prevista?: string;
  vencida?: boolean;
  ruta?: string;
  mensaje?: string;
  motivo_descarte?: string | null;
  fecha_descarte?: string | null;
};

type Respuesta = { pendientes?: Alerta[]; descartadas?: Alerta[] };

/** Lo que hay que hacer para cerrar cada tipo de alerta; el nombre sale de lib/plazos.ts. */
const TIPOS: Record<string, { accion: string }> = {
  parto_proximo: { accion: 'Registrar parto' },
  destete_pendiente: { accion: 'Registrar destete' },
  sin_prenez: { accion: 'Registrar resultado' },
  empadre_disponible: { accion: 'Registrar empadre' },
};

const nombreTipo = nombrePlazo;

const FILTROS = { tipo: '', texto: '' };

const Alertas = () => {
  const { user } = useAuth();
  const admin = puede(user?.rol, 'configurar');
  const p = usePuede();
  const [datos, setDatos] = useState<Respuesta>({});
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const { filtros, poner, limpiar, activos } = useFiltros(FILTROS, 'alertas');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/cuyes/alerts');
      setDatos(data || {});
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar alertas'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const descartar = async (alerta: Alerta) => {
    const motivo = await pedirMotivo({
      titulo: 'Descartar alerta',
      mensaje: alerta.mensaje,
      aceptar: 'Descartar',
      placeholder: 'Por ejemplo: ya se revisó a la hembra',
    });
    if (motivo === null) return;
    setError('');
    setOk('');
    try {
      await api.post('/cuyes/alerts/discard', {
        tipo: alerta.tipo,
        id_animal: alerta.id_animal,
        id_referencia: alerta.id_referencia,
        motivo,
      });
      setOk('Alerta descartada');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo descartar'));
    }
  };

  const pendientes = useMemo(() => datos.pendientes || [], [datos.pendientes]);
  const tipos = useMemo(
    () => [...new Set([...pendientes, ...(datos.descartadas || [])].map((a) => a.tipo))],
    [pendientes, datos.descartadas],
  );
  const delTipo = (lista: Alerta[]) =>
    lista.filter(
      (a) => (!filtros.tipo || a.tipo === filtros.tipo) && contieneTexto(filtros.texto, a.codigo, a.mensaje, a.jaula),
    );

  const columnas = [
    { key: 'vencidas', titulo: 'Vencidas', alertas: delTipo(pendientes.filter((a) => a.vencida)), vacio: 'Nada vencido' },
    { key: 'proximas', titulo: 'Próximas', alertas: delTipo(pendientes.filter((a) => !a.vencida)), vacio: 'Nada próximo' },
    { key: 'descartadas', titulo: 'Descartadas', alertas: delTipo(datos.descartadas || []), vacio: 'Sin descartes' },
  ];

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Alertas</h1>
      <p style={s.sub}>
        Avisos del ciclo reproductivo. La alerta se cierra sola al registrar el evento.{' '}
        {admin && <Link to="/alertas/plazos">Configurar plazos</Link>}
      </p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <BarraFiltros
        activos={activos}
        onLimpiar={limpiar}
        resultados={columnas.reduce((n, c) => n + c.alertas.length, 0)}
        style={{ ...s.card, marginBottom: '1.1rem' }}
      >
        <FiltroTexto etiqueta="Buscar animal o jaula" placeholder="Buscar código o jaula…" valor={filtros.texto} onCambio={(v) => poner('texto', v)} />
        <select style={s.select} aria-label="Tipo de alerta" value={filtros.tipo} onChange={(e) => poner('tipo', e.target.value)}>
          <option value="">Todos los tipos</option>
          {tipos.map((t) => (
            <option key={t} value={t}>
              {nombreTipo(t)}
            </option>
          ))}
        </select>
      </BarraFiltros>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '1rem' }}>
        {columnas.map((col) => (
          <section key={col.key} aria-label={col.titulo}>
            <h3 style={{ margin: '0 0 0.5rem', color: col.key === 'vencidas' ? theme.danger : theme.maroonDeep }}>
              {col.titulo} ({col.alertas.length})
            </h3>
            <div style={est.columna}>
              {col.alertas.length === 0 && <p style={{ ...s.muted, textAlign: 'center' }}>{col.vacio}</p>}
              {col.alertas.map((a) => (
                <article key={a.key} style={est.tarjeta}>
                  <span style={est.tipo}>{nombreTipo(a.tipo)}</span>
                  <div style={{ fontWeight: 700, margin: '0.35rem 0 0.25rem' }}>{a.mensaje || a.codigo}</div>
                  <div style={{ fontSize: '0.9rem', color: theme.muted }}>
                    {a.fecha_prevista && <span>Fecha prevista: {fechaCorta(a.fecha_prevista)}</span>}
                    {a.jaula && <span> · Jaula {a.jaula}</span>}
                  </div>
                  {col.key === 'descartadas' ? (
                    <div style={{ fontSize: '0.88rem', color: theme.muted, marginTop: '0.4rem' }}>
                      Descartada{a.fecha_descarte ? ` el ${fechaCorta(a.fecha_descarte)}` : ''}
                      {a.motivo_descarte ? `: ${a.motivo_descarte}` : ' sin motivo'}
                    </div>
                  ) : (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
                      {a.ruta && (
                        <Link to={a.ruta} style={{ ...s.btnRow, ...s.btnRowOutline, textDecoration: 'none' }}>
                          {TIPOS[a.tipo]?.accion || 'Abrir'} →
                        </Link>
                      )}
                      {p('alertas_atender') && (
                        <button type="button" style={{ ...s.btnRow, ...s.btnRowDanger }} onClick={() => descartar(a)}>
                          Descartar
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

const est: Record<string, React.CSSProperties> = {
  columna: {
    background: theme.creamSoft,
    border: `1px solid ${theme.border}`,
    borderRadius: theme.radius,
    padding: '0.75rem',
    minHeight: 200,
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  tarjeta: {
    background: theme.white,
    border: `1px solid ${theme.border}`,
    borderRadius: theme.radiusSm,
    padding: '0.75rem',
    boxShadow: theme.shadowSoft,
  },
  tipo: {
    display: 'inline-block',
    padding: '0.15rem 0.55rem',
    borderRadius: 12,
    background: theme.okBg,
    color: theme.maroonDeep,
    fontSize: '0.74rem',
    fontWeight: 700,
  },
};

export default Alertas;
