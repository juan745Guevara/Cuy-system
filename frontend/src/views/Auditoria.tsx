'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { mensajeDeError } from '@/lib/errores';
import { Campo } from '@/components/Campo';

/** Ruta de la API para anular cada tipo de registro. */
const RUTA_ANULAR = { mortalidad: 'mortality', venta: 'sale' };

/** Trazabilidad / anulación */
const Auditoria = () => {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [entidad, setEntidad] = useState('');
  const [anular, setAnular] = useState({ tipo: 'mortalidad', id: '', motivo: '' });

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/audit', {
        params: entidad ? { entidad } : undefined,
      });
      setRows(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar auditoría'));
    }
  }, [entidad]);

  useEffect(() => {
    load();
  }, [load]);

  const enviarAnular = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      const { data } = await api.post(`/audit/void/${RUTA_ANULAR[anular.tipo]}/${anular.id}`, {
        motivo: anular.motivo,
      });
      const n = data.animales_reactivados?.length || 0;
      setOk(`Registro ${anular.tipo} #${anular.id} anulado. Animales devueltos a la granja: ${n}`);
      setAnular({ ...anular, id: '', motivo: '' });
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo anular'));
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Auditoría</h1>
      <p style={s.sub}>Historial de cambios y anulaciones</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <form onSubmit={enviarAnular} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
        <Campo etiqueta="Registro de" obligatorio ancho={140}>
          <select
            style={s.select}
            value={anular.tipo}
            onChange={(e) => setAnular({ ...anular, tipo: e.target.value })}
          >
            <option value="mortalidad">Mortalidad</option>
            <option value="venta">Venta</option>
          </select>
        </Campo>
        <Campo etiqueta="N.º de registro" obligatorio ancho={130}>
          <input
            style={s.input}
            required
            type="number"
            min="1"
            placeholder="Ej. 12"
            value={anular.id}
            onChange={(e) => setAnular({ ...anular, id: e.target.value })}
          />
        </Campo>
        <Campo etiqueta="Motivo de la anulación" obligatorio ancho={220}>
          <input
            style={s.input}
            required
            placeholder="Ej. registro duplicado"
            value={anular.motivo}
            onChange={(e) => setAnular({ ...anular, motivo: e.target.value })}
          />
        </Campo>
        <button type="submit" style={s.btn}>
          Anular
        </button>
      </form>

      <div style={s.row}>
        <select style={s.select} aria-label="Filtrar por entidad" value={entidad} onChange={(e) => setEntidad(e.target.value)}>
          <option value="">Todas las entidades</option>
          <option value="mortalidad">Mortalidad</option>
          <option value="venta">Venta</option>
          <option value="login">Inicio de sesión</option>
        </select>
        <button type="button" style={s.btnGhost} onClick={load}>
          Actualizar
        </button>
      </div>

      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Fecha</th>
            <th style={s.th}>Usuario</th>
            <th style={s.th}>Acción</th>
            <th style={s.th}>Entidad</th>
            <th style={s.th}>Detalle</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td style={s.td}>{String(r.created_at).slice(0, 19).replace('T', ' ')}</td>
              <td style={s.td}>{r.usuario_nombre || r.id_usuario || '—'}</td>
              <td style={s.td}>{r.accion}</td>
              <td style={s.td}>
                {r.entidad || '—'}
                {r.id_entidad ? ` #${r.id_entidad}` : ''}
              </td>
              <td style={s.td}>{r.detalle || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </div>
  );
};

export default Auditoria;
