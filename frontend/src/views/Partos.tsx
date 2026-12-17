'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, promedioPesos, saveDraft } from '@/lib/draftForm';
import { fechaCorta, hoyLocal } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

const DRAFT_KEY = 'draft:partos';

const emptyForm = () => ({
  id_hembra: '',
  id_empadre: '',
  fecha_parto: hoyLocal(),
  vivos_m: 0,
  vivos_h: 0,
  muertos: 0,
  peso_m1: '',
  peso_m2: '',
  peso_m3: '',
  peso_h1: '',
  peso_h2: '',
  peso_h3: '',
});

const numOrNull = (v) => (v === '' || v == null ? null : Number(v));

type Empadre = { id: number; fecha_empadre: string; macho_codigo: string | null; ids_hembras: number[] };

/** Partos y camadas */
const FILTROS = { texto: '', desde: '', hasta: '' };

const Partos = () => {
  const [lista, setLista] = useState([]);
  const flt = useFiltros(FILTROS, 'partos');
  const fl = flt.filtros;
  const [hembras, setHembras] = useState([]);
  const [empadres, setEmpadres] = useState<Empadre[]>([]);
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');
  const [form, setForm] = useState(() => loadDraft(DRAFT_KEY) || emptyForm());
  /** Empadres en los que participó la hembra elegida, del más reciente al más antiguo. */
  const empadresDeHembra = empadres.filter((e) => (e.ids_hembras || []).includes(Number(form.id_hembra)));

  const load = useCallback(async () => {
    try {
      const [p, h, e] = await Promise.all([
        api.get('/cuyes/births'),
        listarAnimales({ sexo: 'H' }),
        api.get('/cuyes/breedings'),
      ]);
      setLista(p.data);
      setHembras(h);
      setEmpadres(e.data);
    } catch (err) {
      setError(mensajeDeError(err, 'Error al cargar partos'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    saveDraft(DRAFT_KEY, form);
  }, [form]);

  const setField = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const previewPromedio = promedioPesos(
    form.peso_m1,
    form.peso_m2,
    form.peso_m3,
    form.peso_h1,
    form.peso_h2,
    form.peso_h3
  );

  const crear = async (e) => {
    e.preventDefault();
    setError('');
    setOk('');
    const vivosM = Number(form.vivos_m) || 0;
    const vivosH = Number(form.vivos_h) || 0;
    const muertos = Number(form.muertos) || 0;
    if (vivosM + vivosH + muertos === 0) {
      setError('Indica cuántas crías nacieron, vivas o muertas');
      return;
    }
    try {
      await api.post('/cuyes/births', {
        id_hembra: Number(form.id_hembra),
        id_empadre: form.id_empadre ? Number(form.id_empadre) : null,
        fecha_parto: form.fecha_parto,
        vivos_m: vivosM,
        vivos_h: vivosH,
        muertos,
        peso_m1: numOrNull(form.peso_m1),
        peso_m2: numOrNull(form.peso_m2),
        peso_m3: numOrNull(form.peso_m3),
        peso_h1: numOrNull(form.peso_h1),
        peso_h2: numOrNull(form.peso_h2),
        peso_h3: numOrNull(form.peso_h3),
      });
      setOk('Parto registrado');
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo registrar el parto'));
    }
  };

  const rowPromedio = (p) =>
    promedioPesos(p.peso_m1, p.peso_m2, p.peso_m3, p.peso_h1, p.peso_h2, p.peso_h3);

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.hembra_codigo) && enRango(x.fecha_parto, fl.desde, fl.hasta));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Partos</h1>
      <p style={s.sub}>Registro de camada al nacimiento (pesos y promedio)</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <form onSubmit={crear} style={s.card}>
        <div style={s.rowCampos}>
          <Campo etiqueta="Hembra" obligatorio>
            <SelectorAnimal
              animales={hembras}
              required
              placeholder="Elija una hembra"
              etiqueta={null}
              value={form.id_hembra}
              onChange={(v) => setForm((f) => ({ ...f, id_hembra: v, id_empadre: '' }))}
            />
          </Campo>
          <Campo etiqueta="Fecha del parto" obligatorio ancho={150}>
            <input
              style={s.input}
              type="date"
              required
              value={form.fecha_parto}
              onChange={(e) => setField('fecha_parto', e.target.value)}
            />
          </Campo>
          <Campo
            etiqueta="Empadre"
            ancho={200}
            ayuda={form.id_hembra && empadresDeHembra.length === 0 ? 'Esta hembra no tiene empadres registrados.' : undefined}
          >
            <select
              style={s.select}
              disabled={!form.id_hembra}
              value={form.id_empadre}
              onChange={(e) => setField('id_empadre', e.target.value)}
            >
              <option value="">{form.id_hembra ? 'Sin empadre' : 'Elija antes la hembra'}</option>
              {empadresDeHembra.map((e) => (
                <option key={e.id} value={e.id}>
                  {fechaCorta(e.fecha_empadre)} · macho {e.macho_codigo || '—'}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="Vivos machos" ancho={110}>
            <input
              style={s.input}
              type="number"
              min="0"
              placeholder="0"
              value={form.vivos_m}
              onChange={(e) => setField('vivos_m', e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Vivas hembras" ancho={110}>
            <input
              style={s.input}
              type="number"
              min="0"
              placeholder="0"
              value={form.vivos_h}
              onChange={(e) => setField('vivos_h', e.target.value)}
            />
          </Campo>
          <Campo etiqueta="Muertos" ancho={110}>
            <input
              style={s.input}
              type="number"
              min="0"
              placeholder="0"
              value={form.muertos}
              onChange={(e) => setField('muertos', e.target.value)}
            />
          </Campo>
        </div>
        <p style={{ margin: '0.5rem 0 0.35rem', color: theme.muted }}>Pesos al nacer (g) — machos</p>
        <div style={s.rowCampos}>
          {['peso_m1', 'peso_m2', 'peso_m3'].map((k, i) => (
            <Campo key={k} etiqueta={`Macho ${i + 1}`} ancho={110}>
              <input
                style={s.input}
                type="number"
                step="0.01"
                min="0"
                placeholder="g"
                value={form[k]}
                onChange={(e) => setField(k, e.target.value)}
              />
            </Campo>
          ))}
        </div>
        <p style={{ margin: '0.5rem 0 0.35rem', color: theme.muted }}>Pesos al nacer (g) — hembras</p>
        <div style={s.rowCampos}>
          {['peso_h1', 'peso_h2', 'peso_h3'].map((k, i) => (
            <Campo key={k} etiqueta={`Hembra ${i + 1}`} ancho={110}>
              <input
                style={s.input}
                type="number"
                step="0.01"
                min="0"
                placeholder="g"
                value={form[k]}
                onChange={(e) => setField(k, e.target.value)}
              />
            </Campo>
          ))}
          {previewPromedio != null && (
            <span style={{ color: theme.maroonDeep, fontWeight: 650 }}>
              Promedio preview: {previewPromedio} g
            </span>
          )}
          <button type="submit" style={s.btn}>
            Registrar parto
          </button>
        </div>
      </form>

      <BarraFiltros activos={flt.activos} onLimpiar={flt.limpiar} resultados={visibles.length}>
        <FiltroTexto etiqueta="Buscar hembra" placeholder="Buscar hembra…" valor={fl.texto} onCambio={(v) => flt.poner('texto', v)} />
        <FiltroFechas desde={fl.desde} hasta={fl.hasta} onCambio={flt.poner} />
      </BarraFiltros>
      <div style={s.tableScroll}><table style={s.table}>
        <thead>
          <tr>
            <th style={s.th}>Fecha</th>
            <th style={s.th}>Hembra</th>
            <th style={s.th}>Vivos M/H</th>
            <th style={s.th}>Muertos</th>
            <th style={s.th}>Pesos M</th>
            <th style={s.th}>Pesos H</th>
            <th style={s.th}>Promedio</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((p) => {
            const prom = rowPromedio(p);
            const pesM = [p.peso_m1, p.peso_m2, p.peso_m3].filter((x) => x != null).join(', ');
            const pesH = [p.peso_h1, p.peso_h2, p.peso_h3].filter((x) => x != null).join(', ');
            return (
              <tr key={p.id}>
                <td style={s.td}>{String(p.fecha_parto).slice(0, 10)}</td>
                <td style={s.td}>{p.hembra_codigo}</td>
                <td style={s.td}>
                  {p.vivos_m}/{p.vivos_h}
                </td>
                <td style={s.td}>{p.muertos}</td>
                <td style={s.td}>{pesM || '—'}</td>
                <td style={s.td}>{pesH || '—'}</td>
                <td style={s.td}>{prom != null ? `${prom} g` : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      {visibles.length === 0 && <SinResultados activos={flt.activos} onLimpiar={flt.limpiar} vacio="Todavía no hay partos." />}
    </div>
  );
};

export default Partos;
