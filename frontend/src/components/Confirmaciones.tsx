'use client';

import React, { useEffect, useState, type ReactNode } from 'react';
import { page as s, theme } from '@/lib/ui';
import { BotonesDialogo, Dialogo } from './Dialogo';

/**
 * Reemplazo de window.confirm y window.prompt con el estilo del sistema.
 *   if (!(await confirmar({ titulo: '¿Eliminar la jaula J-01?', aceptar: 'Eliminar', peligro: true }))) return;
 *   const motivo = await pedirMotivo({ titulo: 'Cerrar tratamiento' }); // null si se cancela
 * <Confirmaciones /> va una sola vez en la app (app/providers.tsx).
 */
type Confirmar = {
  titulo: string;
  mensaje?: ReactNode;
  aceptar?: string;
  cancelar?: string;
  /** Botón principal en rojo: elimina o da de baja. */
  peligro?: boolean;
};

type PedirMotivo = Confirmar & {
  etiqueta?: string;
  /** Sin texto no se puede aceptar. */
  obligatorio?: boolean;
  placeholder?: string;
};

type Pedido =
  | { tipo: 'confirmar'; opciones: Confirmar; responder: (v: boolean) => void }
  | { tipo: 'motivo'; opciones: PedirMotivo; responder: (v: string | null) => void };

let mostrar: ((p: Pedido) => void) | null = null;

export function confirmar(opciones: Confirmar): Promise<boolean> {
  return new Promise((responder) => {
    if (!mostrar) throw new Error('Falta <Confirmaciones /> en la app');
    mostrar({ tipo: 'confirmar', opciones, responder });
  });
}

/** Devuelve el texto escrito (puede ser vacío si no es obligatorio) o null si se cancela. */
export function pedirMotivo(opciones: PedirMotivo): Promise<string | null> {
  return new Promise((responder) => {
    if (!mostrar) throw new Error('Falta <Confirmaciones /> en la app');
    mostrar({ tipo: 'motivo', opciones, responder });
  });
}

export function Confirmaciones() {
  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [texto, setTexto] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    mostrar = (p) => {
      setTexto('');
      setAviso('');
      setPedido(p);
    };
    return () => {
      mostrar = null;
    };
  }, []);

  if (!pedido) return null;
  const o = pedido.opciones;

  const cancelar = () => {
    setPedido(null);
    if (pedido.tipo === 'confirmar') pedido.responder(false);
    else pedido.responder(null);
  };

  const aceptar = () => {
    if (pedido.tipo === 'confirmar') {
      setPedido(null);
      pedido.responder(true);
      return;
    }
    const valor = texto.trim();
    if (pedido.opciones.obligatorio && !valor) {
      setAviso('Escriba el motivo.');
      return;
    }
    setPedido(null);
    pedido.responder(valor);
  };

  const mensaje = o.mensaje ? <div style={{ color: theme.ink, lineHeight: 1.5 }}>{o.mensaje}</div> : null;

  return (
    <Dialogo
      titulo={o.titulo}
      rol={pedido.tipo === 'confirmar' ? 'alertdialog' : 'dialog'}
      ancho={460}
      onClose={cancelar}
      onSubmit={(e) => {
        e.preventDefault();
        aceptar();
      }}
      pie={
        <BotonesDialogo
          onCancel={cancelar}
          cancelar={o.cancelar || 'Cancelar'}
          aceptar={o.aceptar || (pedido.tipo === 'confirmar' ? 'Aceptar' : 'Guardar')}
          peligro={o.peligro}
          enfocarCancelar={pedido.tipo === 'confirmar'}
        />
      }
    >
      {pedido.tipo === 'confirmar' ? (
        mensaje
      ) : (
        <>
          {mensaje}
          <label style={{ display: 'block', marginTop: mensaje ? '0.9rem' : 0 }}>
            <span style={s.etiqueta}>
              {pedido.opciones.etiqueta || 'Motivo'}
              {!pedido.opciones.obligatorio && <span style={{ color: theme.muted, fontWeight: 500 }}> (opcional)</span>}
            </span>
            <textarea
              data-autofocus
              rows={3}
              value={texto}
              placeholder={pedido.opciones.placeholder}
              onChange={(e) => {
                setTexto(e.target.value);
                setAviso('');
              }}
              onKeyDown={(e) => {
                // Enter acepta; Mayús+Enter hace un salto de línea.
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  aceptar();
                }
              }}
              aria-invalid={aviso ? true : undefined}
              style={{ ...s.input, width: '100%', boxSizing: 'border-box', resize: 'vertical', minHeight: 84 }}
            />
          </label>
          {aviso && (
            <div role="alert" style={{ ...s.error, margin: '0.6rem 0 0' }}>
              {aviso}
            </div>
          )}
        </>
      )}
    </Dialogo>
  );
}
