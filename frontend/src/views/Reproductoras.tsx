'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import CodigoAsignado from '@/components/CodigoAsignado';
import { pesosDe } from '@/lib/pesos';
import { hoyLocal, fechaCorta } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { descargarArchivo } from '@/lib/descargas';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto } from '@/lib/filtros';

import { SoloSi } from '@/components/SoloSi';
import { usePuede } from '@/components/SoloSi';
/** Alta de hembras, resultado de ciclo y ficha individual */
const FILTROS = { texto: '' };

const Reproductoras = () => {
  const p = usePuede();
  const [razas, setRazas] = useState([]);
  const [jaulas, setJaulas] = useState([]);
  const [lista, setLista] = useState([]);
  const flt = useFiltros(FILTROS, 'reproductoras');
  const fl = flt.filtros;
  const [ficha, setFicha] = useState(null);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  // Fecha del resultado del ciclo (vacía, aborto, murió o preñez); por defecto, hoy.
  const [fechaResultado, setFechaResultado] = useState(hoyLocal);
  const [altas, setAltas] = useState(0);
  const [form, setForm] = useState({
    id_raza: '',
    id_recinto: '',
    fecha_nacimiento: '',
    particularidad: '',
  });

  const loadBase = useCallback(async () => {
    try {
      const [r, j, a] = await Promise.all([
        api.get('/cuyes/catalogs/breeds'),
        api.get('/recintos'),
        listarAnimales({ sexo: 'H' }),
      ]);
      setRazas(r.data);
      setJaulas(j.data);
      setLista(a);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar'));
    }
  }, []);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    try {
      // El código (siguiente UH) y la categoría reproductora los asigna el sistema al guardar.
      const { data } = await api.post('/cuyes/breedings/breeding-females', {
        id_raza: form.id_raza ? Number(form.id_raza) : null,
        id_recinto: form.id_recinto ? Number(form.id_recinto) : null,
        fecha_nacimiento: form.fecha_nacimiento || null,
        particularidad: form.particularidad || null,
      });
      setOk(`Reproductora ${data.codigo} registrada`);
      setAltas((n) => n + 1);
      setForm((f) => ({
        ...f,
        id_recinto: '',
        fecha_nacimiento: '',
        particularidad: '',
      }));
      loadBase();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo registrar'));
    }
  };

  const verFicha = async (id) => {
    setError('');
    try {
      const { data } = await api.get(`/cuyes/breedings/breeding-females/${id}`);
      setFicha(data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo cargar ficha'));
      setFicha(null);
    }
  };

  // Desde la alerta «sin preñez» se llega con ?hembra=<id> y se abre su ficha.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('hembra'));
    if (id > 0) verFicha(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setResultado = async (idEmpadre, idHembra, resultado) => {
    setError('');
    setOk('');
    try {
      await api.patch(`/cuyes/breedings/${idEmpadre}/females/${idHembra}`, {
        resultado,
        fecha: fechaResultado,
      });
      setOk(`Resultado: ${resultado} el ${fechaCorta(fechaResultado)}`);
      verFicha(idHembra);
      if (resultado === 'murio') loadBase();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo actualizar resultado'));
    }
  };

  const exportarHembra = async (animal) => {
    setError('');
    try {
      const params = animal?.id
        ? { id_animal: animal.id }
        : animal?.codigo
          ? { codigo: animal.codigo }
          : {};
      await descargarArchivo('/cuyes/reports/females', `hembra-${animal?.codigo || animal?.id || 'export'}.xlsx`, params);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo exportar'));
    }
  };

  const fmtPesosParto = (p) => {
    const m = pesosDe(p.pesos, 'M');
    const h = pesosDe(p.pesos, 'H');
    const parts = [];
    if (m) parts.push(`M: ${m} g`);
    if (h) parts.push(`H: ${h} g`);
    if (p.peso_promedio != null) parts.push(`prom ${p.peso_promedio} g`);
    return parts.length ? ` · ${parts.join(' · ')}` : '';
  };

  const jaulaLabel = (a) => a?.jaula || a?.jaula_codigo || a?.id_recinto || '—';

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.codigo, x.jaula, x.area));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Reproductoras</h1>
      <p style={s.sub}>Alta, ficha individual y cierre de ciclo (vacía / aborto / murió)</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <SoloSi permiso="animales_registrar" aviso="Su rol solo permite consultar esta información.">
        <form onSubmit={crear} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
          <CodigoAsignado sexo="H" version={altas} />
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
            Categoría: <strong>Reproductora</strong>
          </span>
          <Campo etiqueta="Jaula" obligatorio>
            <select
              style={s.select}
              required
              value={form.id_recinto}
              onChange={(e) => setForm({ ...form, id_recinto: e.target.value })}
            >
              <option value="">Elija una jaula</option>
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
            Registrar hembra
          </button>
        </form>
      </SoloSi>

      <div style={s.card}>
        <h3 style={{ marginTop: 0 }}>Hembras activas</h3>
      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar hembra o jaula" placeholder="Buscar código o jaula…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
      </BarraFiltros>
        <div style={s.tableScroll}><table style={s.table}>
          <thead>
            <tr>
              <th style={s.th}>Código</th>
              <th style={s.th}>Jaula</th>
              <th style={s.th} />
            </tr>
          </thead>
          <tbody>
            {visibles.map((a) => (
              <tr key={a.id}>
                <td style={s.td}>{a.codigo}</td>
                <td style={s.td}>{jaulaLabel(a)}</td>
                <td style={s.td}>
                  <button type="button" style={s.btnGhost} onClick={() => verFicha(a.id)}>
                    Ver ficha
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay reproductoras activas." />}
      </div>

      {ficha && (
        <div style={s.card}>
          <div style={{ ...s.row, justifyContent: 'space-between' }}>
            <h3 style={{ marginTop: 0, marginBottom: 0 }}>Ficha {ficha.animal?.codigo}</h3>
            {p('reportes_exportar') && (
              <button type="button" style={s.btnGhost} onClick={() => exportarHembra(ficha.animal)}>
                Exportar Excel
              </button>
            )}
          </div>
          <p style={s.sub}>
            Nacimiento: {ficha.animal?.fecha_nacimiento || '—'} · Estado: {ficha.animal?.estado} ·
            Jaula: {jaulaLabel(ficha.animal)}
          </p>

          {ficha.indicadores && (
            <div style={{ marginBottom: '1rem' }}>
              <strong>Indicadores</strong>
              <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem' }}>
                <li>Partos: {ficha.indicadores.numero_partos ?? 0}</li>
                <li>
                  Promedio de camada:{' '}
                  {ficha.indicadores.numero_partos
                    ? Number(ficha.indicadores.promedio_camada).toLocaleString('es-PE', { maximumFractionDigits: 2 })
                    : '—'}
                </li>
                <li>Crías destetadas: {ficha.indicadores.crias_destetadas ?? 0}</li>
              </ul>
            </div>
          )}

          {(ficha.ciclos || []).length === 0 && <p>Sin ciclos de empadre.</p>}
          {(ficha.ciclos || []).map((c) => (
            <div
              key={`${c.id}-${c.resultado}`}
              style={{ borderTop: `1px solid ${theme.border}`, paddingTop: '0.75rem', marginTop: '0.75rem' }}
            >
              <p>
                Empadre #{c.id} — {fechaCorta(c.fecha)} — resultado:{' '}
                <strong>{c.resultado || 'abierto'}</strong>
                {c.fecha_resultado && <> el {fechaCorta(c.fecha_resultado)}</>}
              </p>
              {(c.partos || []).map((p) => (
                <p key={p.id} style={{ margin: '0.25rem 0' }}>
                  Parto #{p.id}: {fechaCorta(p.fecha)} · vivos M/H {p.vivos_m}/
                  {p.vivos_h} · muertos {p.muertos}
                  {fmtPesosParto(p)}
                </p>
              ))}
              {(!c.resultado || c.resultado === 'abierto') && (
                <div style={s.row}>
                  <label style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                    Fecha del resultado
                    <input
                      type="date"
                      style={s.input}
                      value={fechaResultado}
                      min={String(c.fecha).slice(0, 10)}
                      max={hoyLocal()}
                      onChange={(e) => setFechaResultado(e.target.value)}
                    />
                  </label>
                  {p('reproduccion_registrar') &&
                    ['vacia', 'aborto', 'murio', 'prenez'].map((r) => (
                      <button
                        key={r}
                        type="button"
                        style={r === 'murio' ? s.btnDanger : s.btnGhost}
                        disabled={!fechaResultado}
                        onClick={() => setResultado(c.id, ficha.animal.id, r)}
                      >
                        {r}
                      </button>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Reproductoras;
