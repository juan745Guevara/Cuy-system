'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import CodigoAsignado from '@/components/CodigoAsignado';
import { mensajeDeError } from '@/lib/errores';
import { Campo } from '@/components/Campo';

import { fechaCorta } from '@/lib/fechas';
import { SoloSi } from '@/components/SoloSi';
/** Registrar macho reproductor */
const Reproductores = () => {
  const [razas, setRazas] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [lista, setLista] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [altas, setAltas] = useState(0);
  const [form, setForm] = useState({
    id_raza: '',
    id_recinto: '',
    fecha_nacimiento: '',
    particularidad: '',
  });

  const load = useCallback(async () => {
    try {
      const [r, j, a] = await Promise.all([
        api.get('/cuyes/catalogs/breeds'),
        api.get('/recintos'),
        listarAnimales({ sexo: 'M' }),
      ]);
      setRazas(r.data);
      setJaulas(j.data);
      setLista(a);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar'));
    }
  }, []);

  const verResultados = async (id) => {
    setError('');
    try {
      const { data } = await api.get(`/cuyes/breedings/breeding-males/${id}`);
      setDetalle(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar ficha del macho'));
    }
  };

  useEffect(() => {
    load();
  }, [load]);

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      // El código no se escribe: el sistema asigna el siguiente UM al guardar.
      const { data } = await api.post('/cuyes/breedings/breeding-males', {
        id_raza: form.id_raza ? Number(form.id_raza) : null,
        id_recinto: form.id_recinto ? Number(form.id_recinto) : null,
        fecha_nacimiento: form.fecha_nacimiento || null,
        particularidad: form.particularidad || null,
      });
      setOk(`Reproductor ${data.codigo} registrado`);
      setAltas((n) => n + 1);
      setForm((f) => ({
        ...f,
        id_recinto: '',
        fecha_nacimiento: '',
        particularidad: '',
      }));
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo registrar'));
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Reproductores</h1>
      <p style={s.sub}>Alta de machos para el ciclo de empadre</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <SoloSi permiso="animales_registrar" aviso="Su rol solo permite consultar esta información.">
        <form onSubmit={crear} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
          <CodigoAsignado sexo="M" version={altas} />
          <Campo etiqueta="Raza">
            <select
              style={s.select}
              value={form.id_raza}
              onChange={(e) => setForm({ ...form, id_raza: e.target.value })}
            >
              <option value="">Sin raza</option>
              {razas.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </Campo>
          <span style={{ padding: '0.66rem 0', color: theme.muted }} title="La asigna el sistema al guardar">
            Categoría: <strong>Reproductor</strong>
          </span>
          <Campo etiqueta="Jaula">
            <select
              style={s.select}
              value={form.id_recinto}
              onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
            >
              <option value="">Sin jaula</option>
              {jaulas.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.codigo}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Fecha de nacimiento" ancho={150} ayuda="Si no se conoce, el empadre pedirá confirmar la edad.">
            <input
              style={s.input}
              type="date"
              value={form.fecha_nacimiento}
              onChange={(e) => setForm({ ...form, fecha_nacimiento: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Particularidad" ancho={180}>
            <input
              style={s.input}
              placeholder="Opcional"
              value={form.particularidad}
              onChange={(e) => setForm({ ...form, particularidad: e.target.value })}
            />
          </Campo>
          <button type="submit" style={s.btn}>
            Registrar macho
          </button>
        </form>
      </SoloSi>

      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Código</th>
            <th style={s.th}>Nacimiento</th>
            <th style={s.th}>Jaula</th>
            <th style={s.th}></th>
          </tr>
        </thead>
        <tbody>
          {lista.map((a) => (
            <tr key={a.id}>
              <td style={s.td}>{a.codigo}</td>
              <td style={s.td}>{a.fecha_nacimiento || '—'}</td>
              <td style={s.td}>{a.jaula_codigo || a.id_recinto || '—'}</td>
              <td style={s.td}>
                <button type="button" style={s.btnGhost} onClick={() => verResultados(a.id)}>
                  Resultados
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>

      {detalle && (
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>
            Ficha reproductiva · {detalle.animal?.codigo}
          </h3>
          <p style={s.sub}>
            Empadres: {detalle.indicadores?.empadres ?? 0} · Preñez:{' '}
            {detalle.indicadores?.porcentaje_prenez != null
              ? `${detalle.indicadores.porcentaje_prenez}%`
              : '—'}{' '}
            · Promedio camada: {detalle.indicadores?.promedio_camada ?? '—'}
          </p>
          <div style={s.tableScroll}><table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Fecha</th>
                <th style={s.th}>Jaula</th>
                <th style={s.th}>Hembras</th>
                <th style={s.th}>Preñadas</th>
                <th style={s.th}>Partos (camada M/H)</th>
              </tr>
            </thead>
            <tbody>
              {(detalle.empadres || []).map((e) => (
                <tr key={e.id}>
                  <td style={s.td}>{fechaCorta(e.fecha)}</td>
                  <td style={s.td}>{e.jaula || '—'}</td>
                  <td style={s.td}>{e.cantidad_hembras}</td>
                  <td style={s.td}>{e.cantidad_prenadas}</td>
                  <td style={s.td}>
                    {(Array.isArray(e.partos) ? e.partos : [])
                      .map(
                        (p) =>
                          `${p.hembra_codigo}: ${p.tamano_camada} (${p.vivos_m}M/${p.vivos_h}H)`
                      )
                      .join(' · ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </div>
  );
};

export default Reproductores;
