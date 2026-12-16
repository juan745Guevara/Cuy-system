'use client';

import React, { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { page as s, theme } from '@/lib/ui';

/** Diálogos abiertos, el último arriba: solo ese responde a Esc y a Tab. */
const abiertos: string[] = [];

const ENFOCABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type Props = {
  titulo: string;
  subtitulo?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** Botones del pie. Sin pie, el diálogo solo tiene el botón de cerrar. */
  pie?: ReactNode;
  /** Con onSubmit el diálogo es un formulario y Enter lo envía. */
  onSubmit?: (e: FormEvent<HTMLFormElement>) => void;
  /** «alertdialog» para confirmaciones que piden una decisión. */
  rol?: 'dialog' | 'alertdialog';
  ancho?: number;
};

/**
 * Base de todos los diálogos del sistema: fondo, caja, encabezado con cerrar y pie.
 * Bloquea el scroll de la página, cierra con Esc, lleva el foco adentro al abrir,
 * no deja que Tab salga del diálogo y devuelve el foco al botón que lo abrió.
 */
export function Dialogo({ titulo, subtitulo, onClose, children, pie, onSubmit, rol = 'dialog', ancho = 580 }: Props) {
  const id = useId();
  const caja = useRef<HTMLElement | null>(null);
  const cerrar = useRef(onClose);
  cerrar.current = onClose;
  const [montado, setMontado] = useState(false);

  useEffect(() => setMontado(true), []);

  useEffect(() => {
    if (!montado) return;
    const previo = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    abiertos.push(id);

    const el = caja.current;
    // Un campo con autoFocus ya tiene el foco; si no, el marcado, el primero del cuerpo o la caja.
    if (el && !el.contains(document.activeElement)) {
      const inicial =
        el.querySelector<HTMLElement>('[data-autofocus]') ||
        el.querySelector('[data-cuerpo]')?.querySelector<HTMLElement>(ENFOCABLES) ||
        el;
      inicial.focus();
    }

    const onKey = (e: KeyboardEvent) => {
      if (abiertos[abiertos.length - 1] !== id || !el) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        cerrar.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const lista = [...el.querySelectorAll<HTMLElement>(ENFOCABLES)].filter((n) => n.offsetParent !== null);
      if (lista.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      const actual = document.activeElement;
      if (e.shiftKey && (actual === primero || !el.contains(actual))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (actual === ultimo || !el.contains(actual))) {
        e.preventDefault();
        primero.focus();
      }
    };
    // En la fase de burbuja: la lista desplegable de un campo frena su propio Esc antes.
    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      const i = abiertos.lastIndexOf(id);
      if (i >= 0) abiertos.splice(i, 1);
      if (abiertos.length === 0) document.body.style.overflow = scroll;
      if (previo && document.contains(previo)) previo.focus();
    };
  }, [montado, id]);

  if (!montado) return null;

  const contenido = (
    <>
      <header style={est.cabecera}>
        <div style={{ minWidth: 0 }}>
          <h2 id={`${id}-titulo`} style={est.titulo}>
            {titulo}
          </h2>
          {subtitulo && <div style={est.subtitulo}>{subtitulo}</div>}
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" style={est.cerrar}>
          ✕
        </button>
      </header>
      {children != null && children !== false && (
        <div data-cuerpo style={est.cuerpo}>
          {children}
        </div>
      )}
      {pie && <footer style={est.pie}>{pie}</footer>}
    </>
  );

  const atributos = {
    role: rol,
    'aria-modal': true,
    'aria-labelledby': `${id}-titulo`,
    tabIndex: -1,
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
    style: { ...est.caja, maxWidth: ancho },
  };

  return createPortal(
    <div onClick={onClose} style={est.fondo}>
      {onSubmit ? (
        <form {...atributos} ref={(n) => { caja.current = n; }} onSubmit={onSubmit}>
          {contenido}
        </form>
      ) : (
        <div {...atributos} ref={(n) => { caja.current = n; }}>
          {contenido}
        </div>
      )}
    </div>,
    document.body,
  );
}

/** Botones del pie: «Cancelar» a la izquierda del principal; rojo si borra o da de baja. */
export function BotonesDialogo({
  onCancel,
  aceptar,
  onAceptar,
  peligro = false,
  cancelar = 'Cancelar',
  enfocarCancelar = false,
}: {
  onCancel?: () => void;
  aceptar: string;
  /** Sin onAceptar el botón principal envía el formulario. */
  onAceptar?: () => void;
  peligro?: boolean;
  cancelar?: string;
  /** El foco inicial va a «Cancelar», para que Enter no confirme por descuido. */
  enfocarCancelar?: boolean;
}) {
  return (
    <div style={{ display: 'flex', gap: '0.65rem', marginLeft: 'auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          data-autofocus={enfocarCancelar ? true : undefined}
          style={{ ...s.btnGhost, minWidth: 108, textAlign: 'center', background: theme.creamSoft }}>
          {cancelar}
        </button>
      )}
      <button
        type={onAceptar ? 'button' : 'submit'}
        onClick={onAceptar}
        style={{ ...s.btn, ...(peligro ? est.peligro : null), minWidth: 132, textAlign: 'center' }}
      >
        {aceptar}
      </button>
    </div>
  );
}

const est: Record<string, React.CSSProperties> = {
  /** Mismo tamaño que el botón principal, en el rojo de s.btnDanger. */
  peligro: {
    background: s.btnDanger.background,
    border: s.btnDanger.border,
    boxShadow: '0 6px 16px rgba(155, 28, 31, 0.24)',
  },
  fondo: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(30, 20, 18, 0.42)',
    backdropFilter: 'blur(10px)',
    WebkitBackdropFilter: 'blur(10px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: 'clamp(0.5rem, 3vw, 1rem)',
    fontFamily: theme.fontBody,
  },
  caja: {
    background: theme.creamSoft,
    borderRadius: theme.radiusLg,
    boxShadow: '0 24px 48px rgba(30, 20, 18, 0.22)',
    width: '100%',
    maxHeight: 'min(92dvh, 720px)',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    color: theme.ink,
    border: `1px solid ${theme.border}`,
    outline: 'none',
  },
  cabecera: {
    flexShrink: 0,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: '0.75rem',
    padding: 'clamp(1rem, 4vw, 1.25rem) clamp(1rem, 4vw, 1.5rem) 1rem',
    borderBottom: `1px solid ${theme.border}`,
    background: `linear-gradient(180deg, ${theme.creamSoft} 0%, ${theme.cream} 100%)`,
  },
  titulo: {
    fontFamily: theme.fontDisplay,
    fontSize: '1.28rem',
    fontWeight: 700,
    color: theme.maroonDeep,
    margin: 0,
    overflowWrap: 'anywhere',
  },
  subtitulo: { marginTop: '0.3rem', fontSize: '0.88rem', color: theme.muted },
  cerrar: {
    border: `1px solid ${theme.border}`,
    background: theme.creamSoft,
    borderRadius: '50%',
    width: 34,
    height: 34,
    cursor: 'pointer',
    color: theme.muted,
    fontSize: '1rem',
    lineHeight: 1,
    flexShrink: 0,
  },
  cuerpo: {
    flex: 1,
    overflowY: 'auto',
    padding: '1.1rem clamp(1rem, 4vw, 1.5rem) 1rem',
    scrollbarWidth: 'thin',
  },
  pie: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
    flexWrap: 'wrap',
    padding: '1rem clamp(1rem, 4vw, 1.5rem)',
    borderTop: `1px solid ${theme.border}`,
    background: theme.creamDeep,
  },
};
