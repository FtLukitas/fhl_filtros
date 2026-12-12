'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { ResultadoVehiculo } from '../../lib/types';

interface ResultadoVehiculoConMarca extends ResultadoVehiculo {
  id?: number;
  marca?: string;
  modelo?: string;
}

interface BuscadorVehiculoProps {
  onVerDetalle: (codigo: string) => void;
}

export default function BuscadorVehiculo({ onVerDetalle }: BuscadorVehiculoProps) {
  const [opciones, setOpciones] = useState({ marcas: [] as string[], modelos: [] as string[] });
  const [seleccion, setSeleccion] = useState({ marca: '', modelo: '' });
  const [cargandoModelos, setCargandoModelos] = useState(false);
  const [listaResultados, setListaResultados] = useState<ResultadoVehiculoConMarca[]>([]);
  const [cargandoVehiculo, setCargandoVehiculo] = useState(false);
  const [busquedaRealizada, setBusquedaRealizada] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seqBusquedaRef = useRef(0);

  useEffect(() => {
    let cancelado = false;
    const getMarcas = async () => {
      const { data, error: err } = await supabase
        .from('marcas_unicas')
        .select('marca')
        .order('marca');
      if (cancelado) return;
      if (err) {
        setError('No se pudieron cargar las marcas. Intentá recargar la página.');
        return;
      }
      if (data) {
        setOpciones((prev) => ({ ...prev, marcas: data.map((i) => i.marca) }));
      }
    };
    void getMarcas();
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (!seleccion.marca) return;

    let cancelado = false;
    const marcaActual = seleccion.marca;

    const getModelos = async () => {
      const { data, error: err } = await supabase
        .from('modelos_unicos')
        .select('modelo')
        .eq('marca', marcaActual)
        .order('modelo');

      if (cancelado) return;
      setCargandoModelos(false);

      if (err) {
        setOpciones((prev) => ({ ...prev, modelos: [] }));
        setError('No se pudieron cargar los modelos. Intentá de nuevo.');
        return;
      }
      if (data) {
        setOpciones((prev) => ({ ...prev, modelos: data.map((i) => i.modelo) }));
      }
    };

    void getModelos();
    return () => {
      cancelado = true;
    };
  }, [seleccion.marca]);

  const manejarBusquedaVehiculo = async () => {
    if (!seleccion.marca || !seleccion.modelo) return;
    const seq = ++seqBusquedaRef.current;
    const marcaBuscada = seleccion.marca;
    const modeloBuscado = seleccion.modelo;

    setCargandoVehiculo(true);
    setError(null);
    setBusquedaRealizada(true);

    try {
      const { data: dbData, error: err } = await supabase
        .from('Tabla B')
        .select('id, marca, modelo, version, año, filtro_asociado')
        .eq('marca', marcaBuscada)
        .eq('modelo', modeloBuscado)
        .or('eliminado.is.null,eliminado.eq.false')
        .order('version');

      if (seq !== seqBusquedaRef.current) return;
      if (err) throw err;

      const vehiculos = (dbData as unknown as ResultadoVehiculoConMarca[]) || [];
      if (vehiculos.length === 0) {
        setListaResultados([]);
        return;
      }

      const codigosFiltros = Array.from(
        new Set(
          vehiculos
            .map((v) => v.filtro_asociado?.trim())
            .filter((c): c is string => Boolean(c && c.length > 0))
        )
      );

      if (codigosFiltros.length === 0) {
        setListaResultados([]);
        return;
      }

      const { data: filtrosActivos, error: errFiltros } = await supabase
        .from('Tabla A')
        .select('codigo_fhl')
        .in('codigo_fhl', codigosFiltros)
        .eq('activo', true)
        .or('eliminado.is.null,eliminado.eq.false');

      if (seq !== seqBusquedaRef.current) return;
      if (errFiltros) throw errFiltros;

      const codigosValidos = new Set(
        (filtrosActivos || []).map((f) => f.codigo_fhl.trim().toUpperCase())
      );

      const resultadosFiltrados = vehiculos.filter(
        (v) => v.filtro_asociado && codigosValidos.has(v.filtro_asociado.trim().toUpperCase())
      );

      setListaResultados(resultadosFiltrados);
    } catch (err: unknown) {
      if (seq !== seqBusquedaRef.current) return;
      setError('Error al buscar vehículos. Intentá de nuevo.');
      console.error('Error:', err);
    } finally {
      if (seq === seqBusquedaRef.current) {
        setCargandoVehiculo(false);
      }
    }
  };

  return (
    <section
      className="bg-white p-6 rounded-lg shadow-sm border border-slate-200 mb-10"
      aria-labelledby="heading-buscador-vehiculo"
    >
      <h2
        id="heading-buscador-vehiculo"
        className="text-lg font-bold mb-6 flex items-center gap-2 text-slate-900"
      >
        <span className="w-2 h-6 bg-blue-900 rounded-full" aria-hidden="true" />
        BÚSQUEDA POR VEHÍCULO
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label htmlFor="select-marca-vehiculo" className="sr-only">
            Seleccionar Marca del Vehículo
          </label>
          <select
            id="select-marca-vehiculo"
            className="w-full p-3 bg-slate-100 border border-slate-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-blue-900 outline-none"
            value={seleccion.marca}
            onChange={(e) => {
              seqBusquedaRef.current += 1;
              const nuevaMarca = e.target.value;
              setSeleccion({ marca: nuevaMarca, modelo: '' });
              setOpciones((prev) => ({ ...prev, modelos: [] }));
              setCargandoModelos(Boolean(nuevaMarca));
              setListaResultados([]);
              setBusquedaRealizada(false);
              setCargandoVehiculo(false);
              setError(null);
            }}
          >
            <option value="" disabled hidden>
              MARCA
            </option>
            {opciones.marcas.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="select-modelo-vehiculo" className="sr-only">
            Seleccionar Modelo del Vehículo
          </label>
          <select
            id="select-modelo-vehiculo"
            className="w-full p-3 bg-slate-100 border border-slate-200 rounded-md font-medium text-slate-800 disabled:opacity-50 outline-none focus:ring-2 focus:ring-blue-900"
            disabled={!seleccion.marca || cargandoModelos}
            value={seleccion.modelo}
            onChange={(e) => {
              seqBusquedaRef.current += 1;
              setSeleccion((prev) => ({ ...prev, modelo: e.target.value }));
              setListaResultados([]);
              setBusquedaRealizada(false);
              setCargandoVehiculo(false);
              setError(null);
            }}
          >
            <option value="" disabled hidden>
              {cargandoModelos ? 'Cargando modelos...' : 'MODELO'}
            </option>
            {opciones.modelos.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={manejarBusquedaVehiculo}
          disabled={!seleccion.modelo || cargandoVehiculo}
          aria-busy={cargandoVehiculo}
          className="min-h-[44px] bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white font-bold py-3 rounded-md transition-all shadow-md disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-900 motion-reduce:transition-none"
        >
          {cargandoVehiculo ? (
            <>
              <div
                className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
              <span>BUSCANDO...</span>
            </>
          ) : (
            <span>BUSCAR</span>
          )}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm font-medium"
        >
          {error}
        </div>
      )}

      {busquedaRealizada && !cargandoVehiculo && listaResultados.length === 0 && !error && (
        <div
          role="status"
          aria-live="polite"
          className="mt-6 p-6 bg-slate-50 border border-slate-200 rounded-md text-center"
        >
          <p className="text-sm font-bold text-slate-800">
            No se encontraron filtros asociados para {seleccion.marca} {seleccion.modelo}.
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Probá buscando por código o equivalencia en el buscador inferior.
          </p>
        </div>
      )}

      {listaResultados.length > 0 && (
        <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4 fhl-fade-in">
          {listaResultados.map((v, index) => {
            const marcaLabel = v.marca || seleccion.marca;
            const modeloLabel = v.modelo || seleccion.modelo;
            const keyVal = v.id ?? `${marcaLabel}-${modeloLabel}-${v.version || ''}-${v.filtro_asociado}-${index}`;
            return (
              <div
                key={keyVal}
                className="bg-white p-5 rounded-md border border-slate-200 hover:shadow-md hover:border-blue-400 transition-all flex justify-between items-center gap-3 group"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <h3 className="font-bold text-blue-900 text-base uppercase leading-tight truncate">
                    {marcaLabel} {modeloLabel}
                  </h3>
                  <span className="text-slate-700 font-medium text-xs truncate">
                    {v.version || 'Versión Estándar'}
                  </span>
                  {v.año && (
                    <span className="text-[11px] font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded w-fit font-bold">
                      AÑO: {v.año}
                    </span>
                  )}
                </div>

                <div className="flex flex-col items-end gap-2 shrink-0">
                  <span className="bg-blue-50 text-blue-900 font-bold px-2.5 py-1 rounded border border-blue-200 text-xs font-mono">
                    {v.filtro_asociado}
                  </span>
                  <button
                    type="button"
                    onClick={() => onVerDetalle(v.filtro_asociado)}
                    aria-label={`Ver detalle del filtro ${v.filtro_asociado} para ${marcaLabel} ${modeloLabel}`}
                    className="min-h-[44px] min-w-[44px] text-xs bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 rounded font-bold uppercase transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Ver Ficha
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
