'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { useNavigate } from '@/lib/navigation';
import { useAuth } from '../context/AuthContext';
import { page as s } from '@/lib/ui';
import ConteoInventario from './ConteoInventario';

async function blobErrorMessage(err, fallback) {
  const data = err.response?.data;
  if (data instanceof Blob) {
    try {
      const text = await data.text();
      const json = JSON.parse(text);
      return json.error || json.message || fallback;
    } catch {
      return fallback;
    }
  }
  return data?.error || data?.message || fallback;
}

/** Inventario: población, resumen, por área, consolidado y exportación Excel */
const Inventario = () => {
  const now = new Date();
  const [poblacion, setPoblacion] = useState(null);
  const [resumen, setResumen] = useState(null);
  const [porArea, setPorArea] = useState([]);
  const [consolidado, setConsolidado] = useState(null);
  const [anio, setAnio] = useState(now.getFullYear());
  const [mes, setMes] = useState(now.getMonth() + 1);
  const [error, setError] = useState('');
  const [especieCons, setEspecieCons] = useState('');
  const { granjaActiva, seleccionarGranja } = useAuth();
  const navigate = useNavigate();
  const filtroEspecie = especieCons ? { id_especie: Number(especieCons) } : {};

  /** Abre la granja elegida: pasa a ser la granja de trabajo. */
  const abrirGranja = (id: number) => {
    seleccionarGranja(id);
    navigate('/');
  };

  const load = useCallback(async () => {
    setError('');
    try {
      const [p, r, a, c] = await Promise.all([
        api.get('/cuyes/inventory/population'),
        api.get('/cuyes/inventory/monthly-summary', { params: { anio, mes } }),
        api.get('/cuyes/inventory/by-area'),
        api.get('/cuyes/inventory/consolidated', {
          params: { anio, mes, ...(especieCons ? { id_especie: especieCons } : {}) },
        }),
      ]);
      setPoblacion(p.data);
      setResumen(r.data);
      setPorArea(a.data);
      setConsolidado(c.data);
    } catch (err) {
      setError(err.response?.data?.error || 'No se pudo cargar inventario');
    }
  }, [anio, mes, especieCons]);

  useEffect(() => {
    load();
  }, [load]);

  const descargar = async (path: string, filename: string, params?: Record<string, number>) => {
    setError('');
    try {
      const res = await api.get(path, { responseType: 'blob', params });
      if (res.status === 204 || (res.data && res.data.size === 0)) {
        setError('No hay datos para exportar');
        return;
      }
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      const status = err.response?.status;
      const msg = await blobErrorMessage(err, 'No se pudo exportar');
      if (status === 409 || status === 400) {
        setError(msg || 'No hay datos suficientes para generar el reporte');
      } else {
        setError(msg);
      }
    }
  };

  const matriz =
    poblacion?.matriz ||
    poblacion?.por_raza ||
    (Array.isArray(poblacion?.matriz_raza_categoria) ? poblacion.matriz_raza_categoria : null);

  const renderMatriz = () => {
    if (!matriz) return null;

    // Formato filas: [{ raza, categoria, cantidad }] o { [raza]: { [cat]: n } }
    if (Array.isArray(matriz)) {
      const razas = [...new Set(matriz.map((r) => r.raza || r.nombre_raza || '—'))];
      const cats = [...new Set(matriz.map((r) => r.categoria || r.nombre_categoria || '—'))];
      const lookup: Record<string, string> = {};
      matriz.forEach((r) => {
        const rz = r.raza || r.nombre_raza || '—';
        const ct = r.categoria || r.nombre_categoria || '—';
        lookup[`${rz}||${ct}`] = r.cantidad ?? r.n ?? 0;
      });
      return (
        <div style={s.tableScroll}><table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Raza \\ Categoría</th>
              {cats.map((c) => (
                <th key={c} style={s.th}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {razas.map((rz) => (
              <tr key={rz}>
                <td style={s.td}>{rz}</td>
                {cats.map((ct) => (
                  <td key={ct} style={s.td}>
                    {lookup[`${rz}||${ct}`] ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table></div>
      );
    }

    if (typeof matriz === 'object') {
      const razas = Object.keys(matriz);
      const cats = [...new Set(razas.flatMap((rz) => Object.keys(matriz[rz] || {})))];
      return (
        <div style={s.tableScroll}><table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Raza \\ Categoría</th>
              {cats.map((c) => (
                <th key={c} style={s.th}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {razas.map((rz) => (
              <tr key={rz}>
                <td style={s.td}>{rz}</td>
                {cats.map((ct) => (
                  <td key={ct} style={s.td}>
                    {matriz[rz]?.[ct]?.total ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table></div>
      );
    }
    return null;
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Inventario y reportes</h1>
      <p style={s.sub}>Población, consolidado multi-granja y Excel oficial</p>
      {error && <div style={s.error}>{error}</div>}

      <div style={s.row}>
        <input
          style={s.input}
          type="number"
          value={anio}
          onChange={(e) => setAnio(Number(e.target.value))}
        />
        <input
          style={s.input}
          type="number"
          min="1"
          max="12"
          value={mes}
          onChange={(e) => setMes(Number(e.target.value))}
        />
        <button type="button" style={s.btnGhost} onClick={load}>
          Actualizar
        </button>
      </div>

      <ConteoInventario />

      {poblacion && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Población actual: {poblacion.total}</h3>
          {matriz ? (
            <>
              <p style={{ color: '#7A6358', marginTop: 0 }}>Matriz raza × categoría</p>
              {renderMatriz()}
            </>
          ) : (
            <div style={s.tableScroll}><table style={s.table}>
              <thead>
                <tr>
                  <th style={s.th}>Categoría</th>
                  <th style={s.th}>Sexo</th>
                  <th style={s.th}>Cantidad</th>
                </tr>
              </thead>
              <tbody>
                {(poblacion.por_categoria || []).map((r, i) => (
                  <tr key={i}>
                    <td style={s.td}>{r.categoria}</td>
                    <td style={s.td}>{r.sexo}</td>
                    <td style={s.td}>{r.cantidad}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          )}
        </div>
      )}

      {resumen && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>
            Resumen {resumen.mes}/{resumen.anio}
          </h3>
          <p>Población inicial: {resumen.poblacion_inicial ?? '—'}</p>
          <p>
            Nacimientos: {resumen.nacimientos ?? '—'}
            {resumen.nacimientos_muertos > 0 && ` (${resumen.nacimientos_muertos} nacidos muertos)`}
          </p>
          <p>Mortalidad: {resumen.mortalidad ?? '—'}</p>
          <p>Ventas: {resumen.ventas ?? '—'}</p>
          <p>Transferencias in: {resumen.transfers_in ?? '—'}</p>
          <p>Transferencias out: {resumen.transfers_out ?? '—'}</p>
          <p>
            Población final:{' '}
            {resumen.poblacion_final ?? resumen.poblacion_actual ?? '—'}
          </p>
          {resumen.desglose_categorias && (
            <>
              <p style={{ marginBottom: 4 }}>
                <strong>Desglose por categoría</strong>
              </p>
              <ul>
                {(Array.isArray(resumen.desglose_categorias)
                  ? resumen.desglose_categorias
                  : Object.entries(resumen.desglose_categorias).map(([k, v]) => ({
                      categoria: k,
                      cantidad: v,
                    }))
                ).map((d, i) => (
                  <li key={i}>
                    {d.categoria || d.nombre}: {d.total ?? d.cantidad ?? d.n ?? '—'}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div style={s.card}>
        <h3 style={{ marginTop: 0 }}>Población por área</h3>
        {porArea.map((a) => (
          <div key={a.id} style={{ marginBottom: '0.75rem' }}>
            <strong>
              {a.nombre}{a.proposito ? ` (${a.proposito})` : ''} — {a.total} animales
            </strong>
            <ul>
              {(a.jaulas || []).map((j) => (
                <li key={j.id}>
                  {j.codigo}: {j.ocupacion}
                  {j.capacidad_maxima != null ? ` / ${j.capacidad_maxima}` : ''} (H:{j.hembras}{' '}
                  M:{j.machos})
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {consolidado && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>
            Consolidado institucional {consolidado.mes}/{consolidado.anio}
          </h3>
          {(consolidado.especies || []).length > 1 && (
            <label style={{ display: 'inline-flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.75rem' }}>
              Especie
              <select
                style={s.input}
                value={especieCons}
                onChange={(e) => setEspecieCons(e.target.value)}
              >
                <option value="">Todas</option>
                {consolidado.especies.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre.charAt(0).toUpperCase() + e.nombre.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={s.tableScroll}><table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Granja</th>
                <th style={s.th}>Especie</th>
                <th style={s.th}>Población</th>
                <th style={s.th}>Nacimientos</th>
                <th style={s.th}>Mortalidad</th>
                <th style={s.th}>Ventas</th>
                <th style={s.th} />
              </tr>
            </thead>
            <tbody>
              {(consolidado.granjas || []).map((g) => (
                <tr key={g.id}>
                  <td style={s.td}>{g.nombre}</td>
                  <td style={s.td}>{g.especie}</td>
                  <td style={s.td}>{g.poblacion}</td>
                  <td style={s.td}>{g.nacimientos}</td>
                  <td style={s.td}>{g.mortalidad}</td>
                  <td style={s.td}>{g.ventas}</td>
                  <td style={s.td}>
                    {Number(g.id) === Number(granjaActiva) ? (
                      <span style={{ color: '#7A6358' }}>Granja actual</span>
                    ) : (
                      <button type="button" style={s.btnGhost} onClick={() => abrirGranja(g.id)}>
                        Abrir
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {consolidado.total && (
            <p>
              Total: pob {consolidado.total.poblacion} · nac {consolidado.total.nacimientos} · mort{' '}
              {consolidado.total.mortalidad} · ventas {consolidado.total.ventas}
            </p>
          )}
        </div>
      )}

      <div style={s.card}>
        <h3 style={{ marginTop: 0 }}>Exportar Excel</h3>
        <p style={{ color: '#7A6358', marginTop: 0 }}>
          Registros de reproductores y animales activos de la granja activa. El inventario y el
          consolidado usan el periodo elegido arriba ({mes}/{anio}).
        </p>
        <div style={s.row}>
          <button
            type="button"
            style={s.btn}
            onClick={() => descargar('/cuyes/reports/females', 'registro-hembras.xlsx')}
          >
            Hembras (todas)
          </button>
          <button
            type="button"
            style={s.btn}
            onClick={() => descargar('/cuyes/reports/males', 'registro-machos.xlsx')}
          >
            Machos (todos)
          </button>
          <button
            type="button"
            style={s.btn}
            onClick={() =>
              descargar('/cuyes/reports/monthly-inventory', `inventario-${anio}-${mes}.xlsx`, {
                anio,
                mes,
              })
            }
          >
            Inventario de {mes}/{anio}
          </button>
          <button
            type="button"
            style={s.btn}
            onClick={() =>
              descargar('/cuyes/reports/monthly-inventory', `inventario-anual-${anio}.xlsx`, {
                anio,
              })
            }
          >
            Inventario del año {anio} (12 hojas)
          </button>
          <button
            type="button"
            style={s.btnGhost}
            onClick={() =>
              descargar('/cuyes/reports/consolidated', `consolidado-${anio}-${mes}.xlsx`, {
                anio,
                mes,
                ...filtroEspecie,
              })
            }
          >
            Consolidado de granjas
          </button>
          <button
            type="button"
            style={s.btnGhost}
            onClick={() =>
              descargar('/cuyes/reports/animals', `animales-${anio}-${mes}.xlsx`, { anio, mes })
            }
          >
            Listado de animales activos
          </button>
        </div>
      </div>
    </div>
  );
};

export default Inventario;
