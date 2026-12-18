'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s } from '@/lib/ui';
import { mensajeDeError } from '@/lib/errores';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto } from '@/lib/filtros';

/** Bitácora de la granja. Las anulaciones se hacen desde Ventas y Mortalidad. */
const FILTROS = { entidad: '', usuario: '', desde: '', hasta: '' };

const Auditoria = () => {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const { filtros, poner, limpiar, activos } = useFiltros(FILTROS, 'auditoria');
  const { entidad, desde, hasta } = filtros;

  const load = useCallback(async () => {
    try {
      // Entidad y fechas las filtra el servidor (devuelve hasta 200 filas); el usuario, la pantalla.
      const params = Object.fromEntries(Object.entries({ entidad, desde, hasta }).filter(([, v]) => v));
      const { data } = await api.get('/audit', { params });
      setRows(data);
      setError('');
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar auditoría'));
    }
  }, [entidad, desde, hasta]);

  const visibles = rows.filter((r) => contieneTexto(filtros.usuario, r.usuario_nombre, r.usuario_email));

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Auditoría</h1>
      <p style={s.sub}>Historial de cambios y anulaciones</p>
      {error && <div style={s.error}>{error}</div>}

      <BarraFiltros activos={activos} onLimpiar={limpiar} resultados={visibles.length}>
        <select style={s.select} aria-label="Filtrar por entidad" value={entidad} onChange={(e) => poner('entidad', e.target.value)}>
          <option value="">Todas las entidades</option>
          <option value="mortalidad">Mortalidad</option>
          <option value="venta">Venta</option>
          <option value="login">Inicio de sesión</option>
        </select>
        <FiltroTexto etiqueta="Buscar usuario" valor={filtros.usuario} onCambio={(v) => poner('usuario', v)} />
        <FiltroFechas desde={desde} hasta={hasta} onCambio={poner} />
        <button type="button" style={s.btnGhost} onClick={load}>
          Actualizar
        </button>
      </BarraFiltros>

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
          {visibles.map((r) => (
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
      {visibles.length === 0 && <SinResultados activos={activos} onLimpiar={limpiar} vacio="Todavía no hay cambios registrados." />}
      {rows.length === 200 && (
        <p style={s.muted}>Se muestran los 200 cambios más recientes; acote por fechas para ver otros.</p>
      )}
    </div>
  );
};

export default Auditoria;
