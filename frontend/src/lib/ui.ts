import type { CSSProperties } from 'react';

/**
 * Tema institucional — Facultad de Zootecnia · UNAS
 * Crema + rojo oscuro, formas suaves y sombras en capas (no “caja recta”).
 */
export const theme = {
  cream: '#F4EDE2',
  creamSoft: '#FFFCFA',
  creamDeep: '#E6DCCB',
  maroon: '#7A1216',
  maroonDeep: '#4F0C10',
  maroonSoft: '#A33A3E',
  ink: '#2C181A',
  muted: '#705A4F',
  border: '#E0D3BF',
  /** Borde de campos y selectores: 3:1 frente al blanco y la crema (WCAG 1.4.11). */
  borderInput: '#96806E',
  white: '#FFFFFF',
  danger: '#9B1C1F',
  okBg: '#EFE8DA',
  errorBg: '#FBECEC',
  success: '#166534',
  warning: '#9A4A0B',
  fontDisplay: 'var(--font-display), "Libre Baskerville", Georgia, serif',
  fontBody: 'var(--font-body), "Segoe UI", system-ui, sans-serif',
  shadow: '0 1px 2px rgba(79, 12, 16, 0.05), 0 10px 26px rgba(79, 12, 16, 0.09), 0 28px 60px rgba(79, 12, 16, 0.06)',
  shadowSoft: '0 1px 2px rgba(79, 12, 16, 0.04), 0 6px 18px rgba(79, 12, 16, 0.07)',
  ring: '0 0 0 4px rgba(122, 18, 22, 0.12)',
  radius: 12,
  radiusSm: 9,
  radiusLg: 16,
  ease: 'cubic-bezier(0.22, 1, 0.36, 1)',
};

const focusRing = { boxShadow: theme.ring, borderColor: theme.maroon };

/** Estilos compartidos de pantallas operativas */
export const page: Record<string, CSSProperties> = {
  wrap: {
    fontFamily: theme.fontBody,
    color: theme.ink,
  },
  title: {
    margin: '0 0 0.35rem',
    color: theme.maroonDeep,
    fontSize: 'clamp(1.5rem, 1.1rem + 1.6vw, 2rem)',
    fontFamily: theme.fontDisplay,
    fontWeight: 700,
    letterSpacing: '-0.025em',
    lineHeight: 1.12,
  },
  sub: {
    margin: '0 0 1.5rem',
    color: theme.muted,
    fontSize: '1.02rem',
    lineHeight: 1.5,
    letterSpacing: '-0.005em',
  },
  row: {
    display: 'flex',
    gap: '0.7rem',
    flexWrap: 'wrap',
    marginBottom: '1.1rem',
    alignItems: 'center',
  },
  input: {
    padding: '0.66rem 0.95rem',
    border: `1px solid ${theme.borderInput}`,
    borderRadius: theme.radiusSm,
    minWidth: 'min(160px, 100%)',
    // Igual de alto que un <select> o un campo de fecha: en una fila con etiquetas quedan alineados.
    minHeight: 47,
    background: theme.white,
    color: theme.ink,
    fontFamily: theme.fontBody,
    fontSize: '0.95rem',
    boxShadow: 'inset 0 1px 2px rgba(79,12,16,0.05)',
    transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
  },
  select: {
    padding: '0.66rem 0.95rem',
    border: `1px solid ${theme.borderInput}`,
    borderRadius: theme.radiusSm,
    minWidth: 'min(140px, 100%)',
    minHeight: 42,
    background: theme.white,
    color: theme.ink,
    fontFamily: theme.fontBody,
    fontSize: '0.95rem',
    boxShadow: 'inset 0 1px 2px rgba(79,12,16,0.05)',
    transition: 'border-color 0.16s ease, box-shadow 0.16s ease',
  },
  btn: {
    padding: '0.66rem 1.3rem',
    background: `linear-gradient(180deg, ${theme.maroonSoft} 0%, ${theme.maroon} 60%, ${theme.maroonDeep} 100%)`,
    color: theme.creamSoft,
    border: `1px solid ${theme.maroonDeep}`,
    borderRadius: theme.radiusSm,
    cursor: 'pointer',
    fontFamily: theme.fontBody,
    fontWeight: 650,
    fontSize: '0.95rem',
    letterSpacing: '0.005em',
    boxShadow: '0 1px 0 rgba(255,255,255,0.18) inset, 0 6px 16px rgba(122, 18, 22, 0.24)',
    textDecoration: 'none',
    display: 'inline-block',
  },
  btnGhost: {
    padding: '0.64rem 1.25rem',
    background: `linear-gradient(180deg, ${theme.white} 0%, ${theme.creamSoft} 100%)`,
    color: theme.maroon,
    border: `1px solid ${theme.border}`,
    borderRadius: theme.radiusSm,
    cursor: 'pointer',
    fontFamily: theme.fontBody,
    fontWeight: 650,
    fontSize: '0.95rem',
    boxShadow: '0 1px 2px rgba(79,12,16,0.05)',
    textDecoration: 'none',
    display: 'inline-block',
  },
  btnDanger: {
    padding: '0.52rem 0.95rem',
    minWidth: 92,
    background: `linear-gradient(180deg, #B32428 0%, ${theme.danger} 100%)`,
    color: '#fff',
    border: `1px solid ${theme.danger}`,
    borderRadius: theme.radiusSm,
    cursor: 'pointer',
    fontSize: '0.85rem',
    fontWeight: 650,
    fontFamily: theme.fontBody,
    textAlign: 'center',
    lineHeight: 1.25,
    boxSizing: 'border-box',
    display: 'inline-block',
  },
  /** Botones compactos en filas de tabla (misma caja para outline y danger). */
  btnRow: {
    padding: '0.5rem 0.95rem',
    minWidth: 92,
    fontSize: '0.85rem',
    fontWeight: 650,
    borderRadius: theme.radiusSm,
    cursor: 'pointer',
    fontFamily: theme.fontBody,
    textAlign: 'center' as const,
    lineHeight: 1.25,
    boxSizing: 'border-box' as const,
    display: 'inline-block',
  },
  btnRowOutline: {
    background: theme.white,
    color: theme.maroon,
    border: `1px solid ${theme.border}`,
  },
  btnRowDanger: {
    background: `linear-gradient(180deg, #B32428 0%, ${theme.danger} 100%)`,
    color: '#fff',
    border: `1px solid ${theme.danger}`,
  },
  tableWrap: {
    marginTop: '0.25rem',
    borderRadius: theme.radiusLg,
    border: `1px solid ${theme.border}`,
    overflow: 'hidden',
    boxShadow: theme.shadowSoft,
    background: theme.creamSoft,
  },
  /** Contenedor con scroll horizontal para tablas anchas en pantallas pequeñas. */
  tableScroll: {
    width: '100%',
    overflowX: 'auto',
    WebkitOverflowScrolling: 'touch',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    borderSpacing: 0,
  },
  th: {
    textAlign: 'left',
    padding: '0.9rem 1rem',
    background: `linear-gradient(180deg, ${theme.creamDeep} 0%, #DED2BE 100%)`,
    color: theme.maroonDeep,
    fontFamily: theme.fontBody,
    fontWeight: 750,
    fontSize: '0.78rem',
    letterSpacing: '0.045em',
    textTransform: 'uppercase',
    borderBottom: `1px solid ${theme.border}`,
  },
  td: {
    padding: '0.8rem 1rem',
    borderBottom: `1px solid ${theme.border}`,
    color: theme.ink,
    background: 'transparent',
    fontSize: '0.93rem',
  },
  card: {
    background: `linear-gradient(180deg, ${theme.white} 0%, ${theme.creamSoft} 100%)`,
    border: `1px solid ${theme.border}`,
    padding: 'clamp(1rem, 3vw, 1.3rem) clamp(1rem, 3vw, 1.4rem)',
    marginBottom: '1.15rem',
    borderRadius: theme.radiusLg,
    boxShadow: theme.shadowSoft,
  },
  error: {
    background: `linear-gradient(180deg, #FDF1F1 0%, ${theme.errorBg} 100%)`,
    color: theme.danger,
    padding: '0.85rem 1rem',
    marginBottom: '1rem',
    borderRadius: theme.radiusSm,
    border: '1px solid rgba(155,28,31,0.2)',
    borderLeft: `4px solid ${theme.danger}`,
    fontWeight: 550,
  },
  ok: {
    background: `linear-gradient(180deg, #F5F0E6 0%, ${theme.okBg} 100%)`,
    color: theme.maroonDeep,
    padding: '0.85rem 1rem',
    marginBottom: '1rem',
    borderRadius: theme.radiusSm,
    border: `1px solid ${theme.border}`,
    borderLeft: `4px solid ${theme.success}`,
    fontWeight: 550,
  },
  /** Tarjeta con su contenido en fila (filtros, formularios cortos). */
  cardRow: {},
  /** Texto secundario. */
  muted: { color: theme.muted },
  /** Etiqueta encima de un campo. */
  etiqueta: { display: 'block', marginBottom: 6, color: theme.maroonDeep, fontWeight: 650 },
  /** Enlace pequeño de acción («Ver todos», «Gestionar…»). */
  enlace: { color: theme.maroon, fontSize: '0.85rem', fontWeight: 700 },
};

page.cardRow = { ...page.card, ...page.row };
/** Fila de campos con etiqueta: los botones quedan alineados con los campos, no con las etiquetas. */
page.rowCampos = { ...page.row, alignItems: 'flex-end' };

/** Estilo de foco reutilizable para inputs controlados por eventos JS. */
export { focusRing };
