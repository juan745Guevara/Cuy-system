'use client';

import React, { useEffect, useState, type CSSProperties } from 'react';
import { useNavigate } from '@/lib/navigation';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { mensajeDeError } from '@/lib/errores';
import { FASES, nombreDelMes, type Contador } from '@/lib/flujo';
import { SECCIONES } from '@/lib/rutas';
import { rutaPermitida } from '@/lib/permisos';
import { useAuth } from '../context/AuthContext';
import IconoRuta from '@/components/IconoRuta';

type Resumen = { mes?: string } & Record<string, Record<string, number> | string | undefined>;

const DESDE = '/flujo';

/** Título e ícono de cada pantalla, desde la lista única de rutas. */
const PANTALLAS: Record<string, { titulo: string; icono: string }> = {
  ...Object.fromEntries(SECCIONES.flatMap((sec) => sec.tarjetas).map((t) => [t.path, t])),
  '/ventas': { titulo: 'Ventas', icono: 'ventas' },
};

const soles = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

function valor(c: Contador, fase: unknown): string {
  const n = Number((fase as Record<string, unknown> | undefined)?.[c.campo] ?? 0);
  return c.moneda ? soles.format(n) : String(n);
}

/** Vista de flujo de procesos: las tres fases, sus números y dónde se registra cada paso (#12). */
const Flujo = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [vencidas, setVencidas] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/cuyes/procesos/resumen')
      .then((res) => setDatos(res.data || {}))
      .catch((err) => setError(mensajeDeError(err, 'No se pudo cargar el resumen del mes')));
    api
      .get('/cuyes/alerts')
      .then((res) => setVencidas(res.data?.vencidas?.length || 0))
      .catch(() => setVencidas(0));
  }, []);

  const mes = datos?.mes ? nombreDelMes(String(datos.mes)) : '';
  // La fase de ventas no se muestra a quien no tiene acceso a ventas.
  const fases = FASES.filter((f) => f.id !== 'fase_ventas' || rutaPermitida(user?.rol, '/ventas'));
  const ir = (path: string) => navigate(path, { state: { from: DESDE } });

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Flujo de procesos</h1>
      <p style={s.sub}>
        Las fases de la granja{mes ? `, con lo registrado en ${mes}` : ''}. Cada paso lleva a la pantalla donde se
        registra.
      </p>

      {error && <div style={s.error}>{error}</div>}

      {vencidas > 0 && (
        <div role="status" style={est.aviso}>
          <span>
            Hay <strong>{vencidas}</strong> {vencidas === 1 ? 'alerta vencida' : 'alertas vencidas'} del ciclo.
          </span>
          <button type="button" style={s.btnGhost} onClick={() => ir('/alertas')}>
            Ver alertas
          </button>
        </div>
      )}

      <ol style={est.fases}>
        {fases.map((fase, i) => (
          <li key={fase.id} style={{ ...est.fase, borderTop: `4px solid ${fase.color}` }}>
            <div style={est.cabecera}>
              <span aria-hidden style={{ ...est.numero, background: fase.color }}>
                {i + 1}
              </span>
              <div>
                <h2 style={{ ...est.tituloFase, color: fase.color }}>{fase.titulo}</h2>
                <p style={est.desc}>{fase.desc}</p>
              </div>
            </div>

            <dl style={est.contadores}>
              {fase.contadores.map((c) => (
                <div key={c.campo} style={est.contador}>
                  <dt style={est.etiqueta}>
                    {c.etiqueta}
                    <span style={est.periodo}>{c.periodo === 'mes' ? 'este mes' : 'hoy'}</span>
                  </dt>
                  <dd style={{ ...est.valor, color: datos ? theme.maroonDeep : theme.border }}>
                    {datos ? valor(c, datos[fase.id]) : '—'}
                  </dd>
                </div>
              ))}
            </dl>

            <h3 style={est.subtitulo}>Pasos</h3>
            <ul style={est.pasos}>
              {fase.pasos.filter((p) => rutaPermitida(user?.rol, p.path)).map((p) => {
                const pantalla = PANTALLAS[p.path];
                return (
                  <li key={p.path}>
                    <button
                      type="button"
                      className="fz-hub-card"
                      onClick={() => ir(p.path)}
                      style={{ ...est.paso, ['--acento' as string]: fase.color } as CSSProperties}
                    >
                      <span aria-hidden style={{ ...est.icono, color: fase.color, background: `${fase.color}1A` }}>
                        <IconoRuta nombre={pantalla?.icono ?? ''} />
                      </span>
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={est.pasoTitulo}>{pantalla?.titulo ?? p.path}</span>
                        <span style={est.pasoAccion}>{p.accion}</span>
                      </span>
                      <span aria-hidden style={{ color: fase.color, fontWeight: 700 }}>
                        →
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
};

const est: Record<string, CSSProperties> = {
  aviso: {
    ...s.card,
    display: 'flex',
    gap: '0.8rem',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    borderLeft: `4px solid ${theme.warning}`,
  },
  fases: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(310px, 100%), 1fr))',
    gap: '1.1rem',
    alignItems: 'start',
  },
  fase: {
    ...s.card,
    marginBottom: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
  },
  cabecera: { display: 'flex', gap: '0.8rem', alignItems: 'flex-start' },
  numero: {
    flex: '0 0 auto',
    width: 34,
    height: 34,
    borderRadius: '50%',
    color: theme.white,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontWeight: 750,
    fontFamily: theme.fontDisplay,
  },
  tituloFase: { margin: 0, fontFamily: theme.fontDisplay, fontSize: '1.3rem', lineHeight: 1.2 },
  desc: { margin: '0.2rem 0 0', color: theme.muted, fontSize: '0.9rem' },
  contadores: {
    margin: 0,
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
    gap: '0.6rem',
  },
  contador: {
    background: theme.creamSoft,
    border: `1px solid ${theme.border}`,
    borderRadius: theme.radiusSm,
    padding: '0.6rem 0.75rem',
  },
  etiqueta: { fontSize: '0.78rem', color: theme.muted, fontWeight: 650, lineHeight: 1.3 },
  periodo: { display: 'block', fontSize: '0.7rem', fontWeight: 500, textTransform: 'uppercase', letterSpacing: '0.04em' },
  valor: { margin: '0.3rem 0 0', fontSize: '1.45rem', fontWeight: 700, fontFamily: theme.fontDisplay, lineHeight: 1.1 },
  subtitulo: {
    margin: 0,
    fontSize: '0.75rem',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    color: theme.muted,
  },
  pasos: { listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '0.5rem' },
  paso: {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    padding: '0.65rem 0.8rem',
    minHeight: 48,
    textAlign: 'left',
    background: theme.white,
    border: `1px solid ${theme.border}`,
    borderRadius: theme.radiusSm,
    cursor: 'pointer',
    fontFamily: theme.fontBody,
    color: theme.ink,
  },
  icono: {
    flex: '0 0 auto',
    width: 36,
    height: 36,
    borderRadius: 10,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pasoTitulo: { display: 'block', fontWeight: 700, fontSize: '0.92rem', color: theme.maroonDeep },
  pasoAccion: { display: 'block', fontSize: '0.8rem', color: theme.muted, marginTop: 2 },
};

export default Flujo;
