'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api, { clearApiCache } from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimales from '@/components/SelectorAnimales';
import { clearDraft, loadDraft, saveDraft } from '@/lib/draftForm';
import { hoyLocal } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { usePermisos } from '../context/AuthContext';
import { pedirMotivo } from '@/components/Confirmaciones';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

const DRAFT_KEY = 'draft:ventas';

const TIPOS_COMPROBANTE = [
  ['boleta', 'Boleta'],
  ['factura', 'Factura'],
  ['recibo', 'Recibo'],
  ['nota_venta', 'Nota de venta'],
];

/** Mensaje en español para los errores de venta que devuelve la API. */
function mensajeVenta(err, porDefecto) {
  const data = err.response?.data;
  if (err.response?.status === 409 && data?.venta_previa) {
    return `Ese comprobante ya se usó en la venta #${data.venta_previa.id}${
      data.venta_previa.granja ? ` (${data.venta_previa.granja})` : ''
    }. Verifique la serie y el número.`;
  }
  if (err.response?.status === 409 && data?.campo === 'id_animales') {
    return 'Algún animal ya no está activo (fue vendido, murió o se descartó). Se actualizó la lista: revise la selección.';
  }
  if (['tipo_comprobante', 'serie', 'numero'].includes(data?.campo)) {
    return 'Ingrese el tipo, la serie y el número del comprobante emitido por la caja UNAS.';
  }
  return data?.error || data?.message || porDefecto;
}
const emptyForm = () => ({
  id_animales: [],
  fecha: hoyLocal(),
  comprador: '',
  precio: '',
  tipo_comprobante: '',
  serie: '',
  numero: '',
});

/** Ventas y descartes */
const FILTROS = { texto: '', estado: '', desde: '', hasta: '' };

const Ventas = () => {
  const puede = usePermisos();
  const [lista, setLista] = useState([]);
  const flt = useFiltros(FILTROS, 'ventas');
  const fl = flt.filtros;
  const [animales, setAnimales] = useState([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [descartes, setDescartes] = useState([]);
  const [sel, setSel] = useState({});
  const [dForm, setDForm] = useState({
    fecha: hoyLocal(),
    comprador: '',
    precio: '',
    tipo_comprobante: '',
    serie: '',
    numero: '',
  });
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));

  const load = useCallback(async () => {
    try {
      const [v, a] = await Promise.all([
        api.get('/cuyes/sales'),
        listarAnimales(),
      ]);
      setLista(v.data);
      const activos = a;
      setAnimales(activos);
      // Un borrador puede traer animales que ya salieron de la granja.
      const vigentes = new Set(activos.map((x) => x.id));
      setForm((f) => ({ ...f, id_animales: f.id_animales.filter((id) => vigentes.has(id)) }));
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar'));
    }
  }, []);

  const loadDescartes = useCallback(async () => {
    try {
      const d = await api.get('/cuyes/sales/discards');
      setDescartes(d.data);
      setSel(Object.fromEntries(d.data.map((g) => [g.categoria, true])));
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar descartes'));
    }
  }, []);

  useEffect(() => {
    load();
    loadDescartes();
  }, [load, loadDescartes]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const toggleSel = (categoria) =>
    setSel((prev) => ({ ...prev, [categoria]: !prev[categoria] }));

  const sellDiscards = async () => {
    setError('');
    setOk('');
    const ids = descartes.filter((g) => sel[g.categoria]).flatMap((g) => g.id_animales);
    if (!ids.length) {
      setError('Seleccioná al menos un grupo de descartes');
      return;
    }
    if (!dForm.tipo_comprobante || !dForm.serie.trim() || !dForm.numero.trim()) {
      setError('Ingrese el tipo, la serie y el número del comprobante emitido por la caja UNAS.');
      return;
    }
    try {
      const r = await api.post('/cuyes/sales/discards', {
        fecha: dForm.fecha,
        comprador: dForm.comprador || null,
        precio: dForm.precio ? Number(dForm.precio) : null,
        id_animales: ids,
        tipo_comprobante: dForm.tipo_comprobante,
        serie: dForm.serie,
        numero: dForm.numero,
      });
      setOk(`Venta agrupada registrada (${r.data.registradas} descartes)`);
      setDForm((f) => ({ ...f, tipo_comprobante: '', serie: '', numero: '' }));
      loadDescartes();
      load();
    } catch (err) {
      setError(mensajeVenta(err, 'No se pudieron vender los descartes'));
    }
  };

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    if (!form.id_animales.length) {
      setError('Seleccione los animales que salen.');
      return;
    }
    try {
      await api.post('/cuyes/sales', {
        fecha: form.fecha,
        id_animales: form.id_animales,
        comprador: form.comprador || null,
        precio: form.precio ? Number(form.precio) : null,
        tipo_comprobante: form.tipo_comprobante,
        serie: form.serie,
        numero: form.numero,
      });
      setOk(`Venta registrada: ${form.id_animales.length} animal(es) dados de baja`);
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      setError(mensajeVenta(err, 'No se pudo registrar la venta'));
      if (err.response?.status === 409) {
        clearApiCache();
        load();
      }
    }
  };

  const anular = async (registro) => {
    const motivo = await pedirMotivo({
      titulo: `Anular la venta N.º ${registro.id}`,
      mensaje: 'El registro queda anulado y sus animales vuelven a la granja.',
      etiqueta: 'Motivo de la anulación',
      aceptar: 'Anular',
      peligro: true,
      obligatorio: true,
      placeholder: 'Ej. registro duplicado',
    });
    if (motivo === null) return;
    setError('');
    setOk('');
    try {
      const { data } = await api.post(`/audit/void/sale/${registro.id}`, { motivo });
      setOk(`Registro N.º ${registro.id} anulado. Animales devueltos a la granja: ${data.animales_reactivados?.length || 0}`);
      load();
      loadDescartes();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo anular'));
    }
  };

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.comprador, x.serie, x.numero, ...(x.animales || [])) && (!fl.estado || (fl.estado === 'anulado') === Boolean(x.anulado)) && enRango(x.fecha, fl.desde, fl.hasta));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Ventas</h1>
      <p style={s.sub}>Salidas comerciales de la granja</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      {puede('ventas.registrar') && (
        <form onSubmit={crear} style={{ ...s.cardRow, alignItems: 'flex-end' }}>
          <SelectorAnimales
            animales={animales}
            value={form.id_animales}
            onChange={(id_animales) => setForm((f) => ({ ...f, id_animales }))}
          />
          <Campo etiqueta="Fecha" obligatorio ancho={150}>
            <input
              style={s.input}
              type="date"
              required
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Comprador" ancho={180}>
            <input
              style={s.input}
              placeholder="Ej. Juan Pérez"
              value={form.comprador}
              onChange={(e) => setForm({ ...form, comprador: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Precio (S/)" ancho={120}>
            <input
              style={s.input}
              type="number"
              step="0.01"
              placeholder="Ej. 25.00"
              value={form.precio}
              onChange={(e) => setForm({ ...form, precio: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Comprobante" obligatorio>
            <select
              style={s.select}
              required
              value={form.tipo_comprobante}
              onChange={(e) => setForm({ ...form, tipo_comprobante: e.target.value })}
            >
              <option value="">Elija un tipo</option>
              {TIPOS_COMPROBANTE.map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Serie" obligatorio ancho={100}>
            <input
              style={s.input}
              placeholder="Ej. B001"
              required
              value={form.serie}
              onChange={(e) => setForm({ ...form, serie: e.target.value })}
            />
          </Campo>
          <Campo etiqueta="Número" obligatorio ancho={120}>
            <input
              style={s.input}
              placeholder="Ej. 000123"
              required
              value={form.numero}
              onChange={(e) => setForm({ ...form, numero: e.target.value })}
            />
          </Campo>
          <button type="submit" style={s.btn}>
            Registrar venta
          </button>
        </form>
      )}

      <div style={{ ...s.card, marginTop: '1.2rem' }}>
        <h2 style={{ ...s.title, fontSize: '1.25rem' }}>Descartes para venta</h2>
        {descartes.length === 0 ? (
          <p style={{ margin: 0, color: theme.muted }}>No hay descartes pendientes.</p>
        ) : (
          <>
            {puede('ventas.registrar') && (
              <div style={s.rowCampos}>
                <Campo etiqueta="Fecha" ancho={150}>
                  <input
                    style={s.input}
                    type="date"
                    value={dForm.fecha}
                    onChange={(e) => setDForm({ ...dForm, fecha: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Comprador" ancho={180}>
                  <input
                    style={s.input}
                    placeholder="Ej. Juan Pérez"
                    value={dForm.comprador}
                    onChange={(e) => setDForm({ ...dForm, comprador: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Precio (S/)" ancho={120}>
                  <input
                    style={s.input}
                    type="number"
                    step="0.01"
                    placeholder="Ej. 25.00"
                    value={dForm.precio}
                    onChange={(e) => setDForm({ ...dForm, precio: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Comprobante" obligatorio>
                  <select
                    style={s.select}
                    value={dForm.tipo_comprobante}
                    onChange={(e) => setDForm({ ...dForm, tipo_comprobante: e.target.value })}
                  >
                    <option value="">Elija un tipo</option>
                    {TIPOS_COMPROBANTE.map(([v, t]) => (
                      <option key={v} value={v}>
                        {t}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo etiqueta="Serie" obligatorio ancho={100}>
                  <input
                    style={s.input}
                    placeholder="Ej. B001"
                    value={dForm.serie}
                    onChange={(e) => setDForm({ ...dForm, serie: e.target.value })}
                  />
                </Campo>
                <Campo etiqueta="Número" obligatorio ancho={120}>
                  <input
                    style={s.input}
                    placeholder="Ej. 000123"
                    value={dForm.numero}
                    onChange={(e) => setDForm({ ...dForm, numero: e.target.value })}
                  />
                </Campo>
                <button type="button" style={s.btn} onClick={sellDiscards}>
                  Vender seleccionados
                </button>
              </div>
            )}
            <div style={s.row}>
              {descartes.map((g) => (
                <label
                  key={g.categoria}
                  style={{
                    ...s.btnGhost,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    margin: 0,
                  }}
                >
                  {puede('ventas.registrar') && (
                    <input
                      type="checkbox"
                      checked={!!sel[g.categoria]}
                      onChange={() => toggleSel(g.categoria)}
                    />
                  )}
                  {g.categoria || 'Sin categoría'} ({g.cantidad})
                </label>
              ))}
            </div>
          </>
        )}
      </div>

      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar animal, comprador o comprobante" placeholder="Buscar código, comprador…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
        <select style={s.select} aria-label="Filtrar por estado" value={fl.estado} onChange={(e) => flt.poner('estado', e.target.value)}>
          <option value="">Estado: todos</option>
          <option value="vigente">Vigentes</option>
          <option value="anulado">Anuladas</option>
        </select>
        <FiltroFechas desde={fl.desde} hasta={fl.hasta} onCambio={flt.poner} />
      </BarraFiltros>
      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>N.º</th>
            <th style={s.th}>Fecha</th>
            <th style={s.th}>Cantidad</th>
            <th style={s.th}>Animales</th>
            <th style={s.th}>Categoría</th>
            <th style={s.th}>Clasificación</th>
            <th style={s.th}>Comprador</th>
            <th style={s.th}>Precio</th>
            <th style={s.th}>Comprobante</th>
            <th style={s.th}>Estado</th>
            {puede('ventas.anular') && <th style={s.th} />}
          </tr>
        </thead>
        <tbody>
          {visibles.map((v) => (
            <tr key={v.id} style={v.anulado ? { opacity: 0.55 } : undefined}>
              <td style={s.td}>{v.id}</td>
              <td style={s.td}>{String(v.fecha).slice(0, 10)}</td>
              <td style={s.td}>{v.cantidad}</td>
              <td style={s.td}>{v.animales?.length ? v.animales.join(', ') : '—'}</td>
              <td style={s.td}>{v.categoria || '—'}</td>
              <td style={s.td}>{v.clasificacion || '—'}</td>
              <td style={s.td}>{v.comprador || '—'}</td>
              <td style={s.td}>{v.precio ?? '—'}</td>
              <td style={s.td}>
                {v.tipo_comprobante
                  ? `${v.tipo_comprobante} ${v.serie || ''}-${v.numero || ''}`
                  : '—'}
              </td>
              <td style={s.td}>
                {v.anulado ? 'Anulada' : 'Vigente'}
                {v.anulado && v.motivo_anulacion && (
                  <div style={{ fontSize: '0.8rem', color: theme.muted }}>{v.motivo_anulacion}</div>
                )}
              </td>
              {puede('ventas.anular') && (
                <td style={s.td}>
                  {!v.anulado && (
                    <button type="button" style={{ ...s.btnRow, ...s.btnRowDanger }} onClick={() => anular(v)}>
                      Anular
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay ventas." />}
    </div>
  );
};

export default Ventas;
