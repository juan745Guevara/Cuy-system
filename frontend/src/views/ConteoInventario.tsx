'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { hoyLocal } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { usePermisos } from '../context/AuthContext';

/** Mensaje en español según el campo que el backend rechazó. */
const MENSAJES: Record<string, string> = {
  fecha: 'La fecha no es válida o es futura.',
  id_recinto: 'Seleccione una jaula activa de esta granja.',
  contados_m: 'Machos contados debe ser un número entero de 0 o más.',
  contados_h: 'Hembras contadas debe ser un número entero de 0 o más.',
  observaciones: 'Faltan animales: indique la posible causa en observaciones.',
};

const vacio = {
  id_recinto: '',
  contados_m: '',
  contados_h: '',
  pesos_muestra: ['', '', ''],
  observaciones: '',
};

function colorDiferencia(d: number) {
  if (d < 0) return theme.danger;
  if (d > 0) return theme.warning;
  return theme.success;
}

function textoDiferencia(d: number) {
  if (d === 0) return 'Cuadra con el sistema';
  return d < 0 ? `Faltan ${Math.abs(d)}` : `Sobran ${d}`;
}

/**
 * CU-06 — Toma y conciliación de inventario físico.
 * Se elige una jaula, se ingresa lo contado y el sistema muestra la diferencia con lo registrado.
 */
const ConteoInventario = () => {
  const puede = usePermisos();
  const [jaulas, setJaulas] = useState([]);
  const [conteos, setConteos] = useState([]);
  const [fecha, setFecha] = useState(hoyLocal());
  const [form, setForm] = useState(vacio);
  const [registrado, setRegistrado] = useState<{ machos: number; hembras: number } | null>(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const [j, c] = await Promise.all([api.get('/recintos'), api.get('/cuyes/inventory/counts')]);
      setJaulas(j.data || []);
      setConteos(c.data || []);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar las jaulas y los conteos'));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Lo que el sistema tiene registrado en la jaula elegida (por sexo).
  useEffect(() => {
    setRegistrado(null);
    if (!form.id_recinto) return;
    let vigente = true;
    api
      .get(`/recintos/${form.id_recinto}/animals`)
      .then((res) => {
        if (!vigente) return;
        const animales = res.data || [];
        setRegistrado({
          machos: animales.filter((a) => a.sexo === 'M').length,
          hembras: animales.filter((a) => a.sexo === 'H').length,
        });
      })
      .catch(() => vigente && setRegistrado(null));
    return () => {
      vigente = false;
    };
  }, [form.id_recinto]);

  const contados =
    form.contados_m !== '' && form.contados_h !== ''
      ? Number(form.contados_m) + Number(form.contados_h)
      : null;
  const diferencia = useMemo(
    () => (registrado && contados !== null ? contados - (registrado.machos + registrado.hembras) : null),
    [registrado, contados],
  );

  const setPeso = (i: number) => (e) =>
    setForm((f) => ({ ...f, pesos_muestra: f.pesos_muestra.map((p, j) => (j === i ? e.target.value : p)) }));
  const set = (campo: string) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const guardar = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    if (diferencia !== null && diferencia < 0 && !form.observaciones.trim()) {
      setError(MENSAJES.observaciones);
      return;
    }
    setGuardando(true);
    try {
      const body = {
        fecha,
        id_recinto: Number(form.id_recinto),
        contados_m: Number(form.contados_m),
        contados_h: Number(form.contados_h),
        pesos_muestra: form.pesos_muestra.map((p) => p || null),
        observaciones: form.observaciones,
      };
      const res = await api.post('/cuyes/inventory/counts', body);
      setOk(`Conteo registrado. ${textoDiferencia(res.data.diferencia)}.`);
      setForm(vacio);
      await cargar();
    } catch (err) {
      const data = err.response?.data;
      setError(
        data?.campo === 'pesos_muestra'
          ? `El peso de la muestra ${data.posicion} debe ser mayor que cero.`
          : MENSAJES[data?.campo] || data?.error || 'No se pudo registrar el conteo',
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div style={s.card}>
      <h3 style={{ marginTop: 0 }}>Conteo físico de jaulas</h3>
      <p style={{ ...s.sub, marginBottom: '1rem' }}>
        {puede('conteos.registrar')
          ? 'Registre lo que contó en la jaula; el sistema lo compara con los animales registrados y guarda la diferencia.'
          : 'Conteos registrados y su diferencia con los animales del sistema.'}
      </p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      {puede('conteos.registrar') && (
        <form onSubmit={guardar}>
          <div style={s.row}>
            <label>
              Fecha
              <br />
              <input type="date" style={s.input} value={fecha} max={hoyLocal()} onChange={(e) => setFecha(e.target.value)} required />
            </label>
            <label>
              Jaula
              <br />
              <select style={s.select} value={form.id_recinto} onChange={set('id_recinto')} required>
                <option value="">Seleccione…</option>
                {jaulas.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.codigo}
                    {j.area ? ` · ${j.area}` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Machos contados
              <br />
              <input type="number" min="0" step="1" style={s.input} value={form.contados_m} onChange={set('contados_m')} required />
            </label>
            <label>
              Hembras contadas
              <br />
              <input type="number" min="0" step="1" style={s.input} value={form.contados_h} onChange={set('contados_h')} required />
            </label>
          </div>

          {registrado && (
            <p style={{ margin: '0 0 1rem', color: theme.muted }}>
              Registrado en el sistema: <strong>{registrado.machos}</strong> machos y{' '}
              <strong>{registrado.hembras}</strong> hembras ({registrado.machos + registrado.hembras} en total).
              {diferencia !== null && (
                <strong style={{ marginLeft: 8, color: colorDiferencia(diferencia) }}>{textoDiferencia(diferencia)}</strong>
              )}
            </p>
          )}

          <div style={s.row}>
            {form.pesos_muestra.map((peso, i) => (
              <label key={i}>
                Peso muestra {i + 1} (g, opcional)
                <br />
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  style={s.input}
                  value={peso}
                  onChange={setPeso(i)}
                />
              </label>
            ))}
          </div>

          <div style={s.row}>
            <label style={{ flex: 1, minWidth: 'min(320px, 100%)' }}>
              Observaciones {diferencia !== null && diferencia < 0 ? '(obligatorio: faltan animales)' : '(opcional)'}
              <br />
              <input
                type="text"
                style={{ ...s.input, width: '100%' }}
                placeholder="Ej.: muerte no reportada, fuga, error de conteo"
                value={form.observaciones}
                onChange={set('observaciones')}
              />
            </label>
          </div>

          <button type="submit" style={s.btn} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Registrar conteo'}
          </button>
        </form>
      )}

      <h4 style={{ margin: '1.5rem 0 0.5rem' }}>Últimos conteos</h4>
      {conteos.length === 0 ? (
        <p style={{ color: theme.muted, margin: 0 }}>Aún no hay conteos registrados.</p>
      ) : (
        <div style={s.tableScroll}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th}>Fecha</th>
                <th style={s.th}>Jaula</th>
                <th style={s.th}>Contado (M/H)</th>
                <th style={s.th}>Sistema (M/H)</th>
                <th style={s.th}>Diferencia</th>
                <th style={s.th}>Peso prom. (g)</th>
                <th style={s.th}>Observaciones</th>
                <th style={s.th}>Registró</th>
              </tr>
            </thead>
            <tbody>
              {conteos.map((c) => (
                <tr key={c.id}>
                  <td style={s.td}>{String(c.fecha).slice(0, 10)}</td>
                  <td style={s.td}>
                    {c.jaula}
                    {c.area ? ` · ${c.area}` : ''}
                  </td>
                  <td style={s.td}>
                    {c.total_contado} ({c.contados_m}/{c.contados_h})
                  </td>
                  <td style={s.td}>
                    {c.total_registrado} ({c.registrados_m}/{c.registrados_h})
                  </td>
                  <td style={{ ...s.td, fontWeight: 700, color: colorDiferencia(Number(c.diferencia)) }}>
                    {Number(c.diferencia) > 0 ? `+${c.diferencia}` : c.diferencia}
                  </td>
                  <td style={s.td}>{c.peso_promedio ?? '—'}</td>
                  <td style={s.td}>{c.observaciones || '—'}</td>
                  <td style={s.td}>{c.registrado_por || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ConteoInventario;
