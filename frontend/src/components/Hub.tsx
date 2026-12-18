'use client';

import React, { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from '@/lib/navigation';
import { page as s, theme } from '@/lib/ui';
import type { Tarjeta } from '@/lib/rutas';
import { useAuth } from '@/context/AuthContext';
import { puedeVerRuta } from '@/lib/permisos';
import IconoRuta from './IconoRuta';

type Props = {
  titulo: string;
  subtitulo: ReactNode;
  tarjetas: Tarjeta[];
  /** Ruta del hub, para que la subpágina sepa a dónde volver. */
  desde: string;
  /** Texto del buscador. Sin él, el hub no muestra buscador. */
  buscador?: string;
  /** Muestra botones para filtrar por la categoría de las tarjetas. */
  conCategorias?: boolean;
  /** Texto del pie de cada tarjeta. */
  accion?: string;
  /** Aviso que va entre el buscador y las tarjetas (alertas, sobrecupo…). */
  aviso?: ReactNode;
};

const TODAS = 'Todos';

const normalizar = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

/** Pantalla de sección: título, buscador opcional y tarjetas que llevan a cada subpágina. */
const Hub = ({ titulo, subtitulo, tarjetas: todas, desde, buscador, conCategorias, accion = 'Abrir', aviso }: Props) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Solo las pantallas que el rol puede abrir (lib/permisos.ts).
  const tarjetas = useMemo(() => todas.filter((t) => puedeVerRuta(user?.rol, t.path)), [todas, user?.rol]);
  const [query, setQuery] = useState('');
  const [categoria, setCategoria] = useState(TODAS);

  const categorias = useMemo(
    () => [TODAS, ...new Set(tarjetas.map((t) => t.categoria).filter(Boolean) as string[])],
    [tarjetas],
  );

  const q = normalizar(query.trim());
  const visibles = tarjetas.filter((t) => {
    if (categoria !== TODAS && t.categoria !== categoria) return false;
    if (!q) return true;
    return [t.titulo, t.desc, ...t.palabras].some((x) => normalizar(x).includes(q));
  });

  const limpiar = () => {
    setQuery('');
    setCategoria(TODAS);
  };

  return (
    <div style={s.wrap}>
      <div style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ ...s.title, marginBottom: 6 }}>{titulo}</h1>
        <p style={{ ...s.sub, marginBottom: 0 }}>{subtitulo}</p>
      </div>

      {buscador && (
        <div style={est.panelBuscador}>
          <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 'min(260px, 100%)', position: 'relative' }}>
              <span style={est.lupa}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="text"
                aria-label="Buscar"
                placeholder={buscador}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                style={{ ...est.buscar, border: `1.5px solid ${query ? theme.maroon : theme.borderInput}` }}
                autoFocus
              />
            </div>
            {query && (
              <button type="button" onClick={() => setQuery('')} style={s.btnGhost}>
                Limpiar
              </button>
            )}
          </div>

          {conCategorias && categorias.length > 2 && (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '1rem' }}>
              {categorias.map((cat) => {
                const activa = categoria === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setCategoria(cat)}
                    style={{
                      ...est.chip,
                      border: activa ? `1.5px solid ${theme.maroon}` : `1px solid ${theme.border}`,
                      background: activa ? theme.maroon : theme.creamSoft,
                      color: activa ? theme.white : theme.ink,
                      fontWeight: activa ? 700 : 500,
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {aviso}

      <div style={est.grilla}>
        {visibles.map((t) => (
          <button
            type="button"
            key={t.path}
            className="fz-hub-card"
            onClick={() => navigate(t.path, { state: { from: desde } })}
            style={{ ...est.tarjeta, ['--acento' as string]: t.color } as CSSProperties}
          >
            <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', width: '100%' }}>
              <span style={{ ...est.icono, background: fondo(t.color), color: t.color }}><IconoRuta nombre={t.icono} /></span>
              {t.categoria && (
                <span style={{ ...est.categoria, background: fondo(t.color), color: t.color }}>{t.categoria}</span>
              )}
            </span>
            <span style={{ display: 'block', width: '100%' }}>
              <span style={est.titulo}>{t.titulo}</span>
              <span style={est.desc}>{t.desc}</span>
            </span>
            <span style={est.pie}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: t.color }}>{accion}</span>
              <span aria-hidden style={{ ...est.flecha, background: fondo(t.color), color: t.color }}>
                →
              </span>
            </span>
          </button>
        ))}
      </div>

      {visibles.length === 0 && (
        <div style={{ ...s.card, textAlign: 'center', padding: '3rem 2rem', color: theme.muted }}>
          <h3 style={{ color: theme.maroonDeep, margin: '0 0 0.5rem' }}>Sin resultados</h3>
          <p style={{ margin: '0 0 1rem', fontSize: '0.92rem' }}>
            Nada coincide con &ldquo;{query}&rdquo;{categoria !== TODAS ? ` en ${categoria}` : ''}.
          </p>
          <button type="button" onClick={limpiar} style={s.btn}>
            Ver todo
          </button>
        </div>
      )}
    </div>
  );
};

/** Fondo suave del color de acento (10 % de opacidad). */
const fondo = (hex: string) => `${hex}1A`;

const est: Record<string, CSSProperties> = {
  panelBuscador: {
    background: theme.creamSoft,
    padding: '1.25rem 1.4rem',
    borderRadius: theme.radiusLg,
    border: `1px solid ${theme.border}`,
    boxShadow: theme.shadow,
    marginBottom: '1.5rem',
  },
  lupa: {
    position: 'absolute',
    left: 14,
    top: '50%',
    transform: 'translateY(-50%)',
    color: theme.muted,
    display: 'flex',
    alignItems: 'center',
  },
  buscar: {
    ...s.input,
    width: '100%',
    boxSizing: 'border-box',
    paddingLeft: '2.6rem',
    fontSize: '0.98rem',
    borderRadius: theme.radiusSm,
    background: theme.white,
  },
  chip: {
    padding: '0.4rem 0.85rem',
    fontSize: '0.82rem',
    borderRadius: 20,
    cursor: 'pointer',
    transition: 'all 150ms ease',
  },
  grilla: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(min(320px, 100%), 1fr))',
    gap: '1.25rem',
  },
  tarjeta: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '0.85rem',
    width: '100%',
    textAlign: 'left',
    background: theme.creamSoft,
    border: `1.5px solid ${theme.border}`,
    borderRadius: theme.radiusLg,
    padding: '1.35rem 1.4rem',
    cursor: 'pointer',
    boxShadow: theme.shadowSoft,
    fontFamily: theme.fontBody,
    color: theme.ink,
  },
  icono: {
    width: 46,
    height: 46,
    borderRadius: theme.radius,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoria: {
    display: 'inline-block',
    padding: '0.25rem 0.6rem',
    borderRadius: 12,
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.04em',
  },
  titulo: {
    display: 'block',
    margin: '0 0 0.45rem',
    color: theme.maroonDeep,
    fontSize: '1.2rem',
    fontFamily: theme.fontDisplay,
    fontWeight: 700,
  },
  desc: { display: 'block', color: theme.muted, fontSize: '0.88rem', lineHeight: 1.45 },
  pie: {
    width: '100%',
    borderTop: `1px solid ${theme.border}`,
    paddingTop: '0.85rem',
    marginTop: 'auto',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  flecha: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
    borderRadius: '50%',
  },
};

export default Hub;
