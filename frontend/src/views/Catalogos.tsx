'use client';

import React, { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';
import { page as s, theme } from '@/lib/ui';
import { mensajeDeError } from '@/lib/errores';
import { usePermisos } from '../context/AuthContext';
import { propositoLabel } from '@/lib/areas';
import { Campo } from '@/components/Campo';

/** Razas y categorías */
const Catalogos = () => {
  const editar = usePermisos()('catalogos.editar');
  const [razas, setRazas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [razaNombre, setRazaNombre] = useState('');
  const [catNombre, setCatNombre] = useState('');
  const [proposito, setProposito] = useState('empadre');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const load = useCallback(async () => {
    try {
      const [r, c] = await Promise.all([
        api.get('/cuyes/catalogs/breeds'),
        api.get('/cuyes/catalogs/categories'),
      ]);
      setRazas(r.data);
      setCategorias(c.data);
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudieron cargar catálogos'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addRaza = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/cuyes/catalogs/breeds', { nombre: razaNombre });
      setOk('Raza agregada');
      setRazaNombre('');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'Error al crear raza'));
    }
  };

  const addCat = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/cuyes/catalogs/categories', {
        nombre: catNombre,
        proposito_area: proposito,
      });
      setOk('Categoría agregada');
      setCatNombre('');
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'Error al crear categoría'));
    }
  };

  const desactivarRaza = async (id, nombre) => {
    setError('');
    setOk('');
    try {
      await api.patch(`/cuyes/catalogs/breeds/${id}/deactivate`);
      setOk(`Raza "${nombre}" desactivada`);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo desactivar la raza'));
    }
  };

  const desactivarCategoria = async (id, nombre) => {
    setError('');
    setOk('');
    try {
      await api.patch(`/cuyes/catalogs/categories/${id}/deactivate`);
      setOk(`Categoría "${nombre}" desactivada`);
      load();
    } catch (err) {
      setError(mensajeDeError(err, 'No se pudo desactivar la categoría'));
    }
  };

  return (
    <div style={s.wrap}>
      <h1 style={s.title}>Catálogos del módulo cuyes</h1>
      <p style={s.sub}>Razas/líneas y categorías productivas</p>
      {error && <div style={s.error}>{error}</div>}
      {ok && <div style={s.ok}>{ok}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: '1.5rem' }}>
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Razas</h3>
          {editar && (
            <form onSubmit={addRaza} style={s.rowCampos}>
              <Campo etiqueta="Nueva raza" obligatorio>
                <input
                  style={s.input}
                  required
                  placeholder="Ej. Perú"
                  value={razaNombre}
                  onChange={(e) => setRazaNombre(e.target.value)}
                />
              </Campo>
              <button type="submit" style={s.btn}>
                Agregar
              </button>
            </form>
          )}
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {razas.map((r) => (
              <li
                key={r.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '0.35rem 0',
                  borderBottom: `1px solid ${theme.border}`,
                }}
              >
                <span>{r.nombre}</span>
                {editar && (
                  <button type="button" style={s.btnDanger} onClick={() => desactivarRaza(r.id, r.nombre)}>
                    Desactivar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
        <div style={s.card}>
          <h3 style={{ marginTop: 0 }}>Categorías</h3>
          {editar && (
            <form onSubmit={addCat} style={s.rowCampos}>
              <Campo etiqueta="Nueva categoría" obligatorio>
                <input
                  style={s.input}
                  required
                  placeholder="Ej. recría"
                  value={catNombre}
                  onChange={(e) => setCatNombre(e.target.value)}
                />
              </Campo>
              <Campo etiqueta="Propósito">
                <select style={s.select} value={proposito} onChange={(e) => setProposito(e.target.value)}>
                  <option value="empadre">Empadre</option>
                  <option value="gestacion_maternidad">Gestación / maternidad</option>
                  <option value="recria_hembras">Recría hembras</option>
                  <option value="recria_machos">Recría machos</option>
                  <option value="reproductores_machos">Reproductores machos</option>
                  <option value="engorde_descarte">Engorde / descarte</option>
                  <option value="cuarentena">Cuarentena</option>
                </select>
              </Campo>
              <button type="submit" style={s.btn}>
                Agregar
              </button>
            </form>
          )}
          <ul style={{ listStyle: 'none', padding: 0 }}>
            {categorias.map((c) => (
              <li
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '0.35rem 0',
                  borderBottom: `1px solid ${theme.border}`,
                }}
              >
                <span>
                  {c.nombre} {c.proposito_area ? `(${propositoLabel(c.proposito_area)})` : ''}
                </span>
                {editar && (
                  <button
                    type="button"
                    style={s.btnDanger}
                    onClick={() => desactivarCategoria(c.id, c.nombre)}
                  >
                    Desactivar
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default Catalogos;
