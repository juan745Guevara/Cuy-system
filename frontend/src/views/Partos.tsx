'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { listarAnimales } from '@/lib/animales';
import SelectorAnimal from '@/components/SelectorAnimal';
import { clearDraft, loadDraft, promedioPesos, saveDraft } from '@/lib/draftForm';
import { fechaCorta, hoyLocal } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/errores';
import { pesosDe } from '@/lib/pesos';
import { Campo } from '@/components/Campo';
import { BarraFiltros, FiltroFechas, FiltroTexto, SinResultados } from '@/components/BarraFiltros';
import { useFiltros } from '@/lib/useFiltros';
import { contieneTexto, enRango } from '@/lib/filtros';

import { campoDelError, limpiarCampos, marcarCampo } from '@/lib/campoConError';
import { SoloSi } from '@/components/SoloSi';
const DRAFT_KEY = 'draft:partos';

const emptyForm = () => ({
  id_hembra: '',
  id_empadre: '',
  fecha: hoyLocal(),
  vivos_m: 0,
  vivos_h: 0,
  muertos: 0,
  pesos_m: ['', '', ''],
  pesos_h: ['', '', ''],
});

const numOrNull = (v) => (v === '' || v == null ? null : Number(v));

type Empadre = { id: number; fecha: string; macho_codigo: string | null; ids_hembras: number[] };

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
  const [form, setForm] = useState(() => ({ ...emptyForm(), ...loadDraft(DRAFT_KEY) }));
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
  const setPeso = (key: 'pesos_m' | 'pesos_h', i: number, value: string) =>
    setForm((f) => ({ ...f, [key]: f[key].map((p: string, j: number) => (j === i ? value : p)) }));

  const previewPromedio = promedioPesos(...form.pesos_m, ...form.pesos_h);

  const crear = async (e) => {
    e.preventDefault();
    const formEl = e.currentTarget as HTMLFormElement;
    limpiarCampos(formEl);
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
        fecha: form.fecha,
        vivos_m: vivosM,
        vivos_h: vivosH,
        muertos,
        pesos_m: form.pesos_m.map(numOrNull),
        pesos_h: form.pesos_h.map(numOrNull),
      });
      setOk('Parto registrado');
      clearDraft(DRAFT_KEY);
      setForm(emptyForm());
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo registrar el parto'));
      marcarCampo(formEl, campoDelError(err));
    }
  };

  const visibles = lista.filter((x) => contieneTexto(fl.texto, x.hembra_codigo) && enRango(x.fecha, fl.desde, fl.hasta));

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Partos</h1>
      <p style={s.sub}>Registro de camada al nacimiento (pesos y promedio)</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <SoloSi permiso="reproduccion_registrar" aviso="Su rol solo permite consultar esta información.">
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
                name="fecha"
                value={form.fecha}
                onChange={(e) => setField('fecha', e.target.value)}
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
                name="id_empadre"
                value={form.id_empadre}
                onChange={(e) => setField('id_empadre', e.target.value)}
              >
                <option value="">{form.id_hembra ? 'Sin empadre' : 'Elija antes la hembra'}</option>
                {empadresDeHembra.map((e) => (
                  <option key={e.id} value={e.id}>
                    {fechaCorta(e.fecha)} · macho {e.macho_codigo || '—'}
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
                name="vivos_m"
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
                name="vivos_h"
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
                name="muertos"
                value={form.muertos}
                onChange={(e) => setField('muertos', e.target.value)}
              />
            </Campo>
          </div>
          <p style={{ margin: '0.5rem 0 0.35rem', color: theme.muted }}>Pesos al nacer (g) — machos</p>
          <div style={s.rowCampos}>
            {form.pesos_m.map((peso: string, i: number) => (
              <Campo key={i} etiqueta={`Macho ${i + 1}`} ancho={110}>
                <input
                  style={s.input}
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="g"
                  value={peso}
                  name="pesos_m"
                  onChange={(e) => setPeso('pesos_m', i, e.target.value)}
                />
              </Campo>
            ))}
          </div>
          <p style={{ margin: '0.5rem 0 0.35rem', color: theme.muted }}>Pesos al nacer (g) — hembras</p>
          <div style={s.rowCampos}>
            {form.pesos_h.map((peso: string, i: number) => (
              <Campo key={i} etiqueta={`Hembra ${i + 1}`} ancho={110}>
                <input
                  style={s.input}
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="g"
                  value={peso}
                  name="pesos_h"
                  onChange={(e) => setPeso('pesos_h', i, e.target.value)}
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
      </SoloSi>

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
            const prom = p.peso_promedio_nacimiento;
            return (
              <tr key={p.id}>
                <td style={s.td}>{fechaCorta(p.fecha)}</td>
                <td style={s.td}>{p.hembra_codigo}</td>
                <td style={s.td}>
                  {p.vivos_m}/{p.vivos_h}
                </td>
                <td style={s.td}>{p.muertos}</td>
                <td style={s.td}>{pesosDe(p.pesos, 'M') || '—'}</td>
                <td style={s.td}>{pesosDe(p.pesos, 'H') || '—'}</td>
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
