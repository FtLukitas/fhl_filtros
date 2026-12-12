'use client';

import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/supabase';
import type { Filtro } from '../../lib/types';

const extraerMedida = (texto: string | null, etiqueta: string) => {
  if (!texto) return '-';
  const regex = new RegExp(`${etiqueta}:\\s*(\\d+(?:[.,]\\d+)?)`, 'i');
  const coincidencia = texto.match(regex);
  return coincidencia ? coincidencia[1] : '-';
};

const normalizarBusqueda = (texto: string) => {
  return texto.replace(/[- ]/g, '').toLowerCase();
};

const escaparLike = (texto: string) => {
  return texto.replace(/[%_\\]/g, (c) => `\\${c}`);
};

interface BuscadorCodigoProps {
  onVerDetalle: (codigo: string) => void;
}

export default function BuscadorCodigo({ onVerDetalle }: BuscadorCodigoProps) {
  const [busqueda, setBusqueda] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [terminoResuelto, setTerminoResuelto] = useState('');
  const [filtrosTexto, setFiltrosTexto] = useState<Filtro[]>([]);
  const [error, setError] = useState<string | null>(null);
  const primerRender = useRef(true);

  useEffect(() => {
    if (primerRender.current) {
      primerRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      setBusquedaDebounced(busqueda);
    }, 350);
    return () => clearTimeout(timer);
  }, [busqueda]);

  const terminoLimpioDebounced = normalizarBusqueda(busquedaDebounced);

  useEffect(() => {
    if (terminoLimpioDebounced.length < 2) return;

    const controller = new AbortController();

    const fetchPorTexto = async () => {
      try {
        const { data, error: err } = await supabase
          .from('Tabla A')
          .select('id, codigo_fhl, equivalencias, dimensiones, descripcion_aplicacion, imagen_url, buscador_unificado, activo, eliminado')
          .ilike('buscador_unificado', `%${escaparLike(terminoLimpioDebounced)}%`)
          .eq('activo', true)
          .or('eliminado.is.null,eliminado.eq.false')
          .limit(60)
          .abortSignal(controller.signal);

        if (controller.signal.aborted) return;

        if (err) {
          setError('Error al buscar filtros. Intentá de nuevo.');
          setFiltrosTexto([]);
        } else {
          setError(null);
          setFiltrosTexto((data as Filtro[]) || []);
        }
        setTerminoResuelto(terminoLimpioDebounced);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setError('Error de conexión al buscar filtros.');
          setFiltrosTexto([]);
          setTerminoResuelto(terminoLimpioDebounced);
        }
      }
    };

    void fetchPorTexto();

    return () => {
      controller.abort();
    };
  }, [terminoLimpioDebounced]);

  const terminoActual = normalizarBusqueda(busqueda);
  const enConsultaActiva =
    terminoActual.length >= 2 &&
    (busqueda !== busquedaDebounced || terminoResuelto !== terminoLimpioDebounced);
  const resultadosActivos = terminoLimpioDebounced.length >= 2 ? filtrosTexto : [];
  const sinResultados =
    !enConsultaActiva &&
    !error &&
    terminoLimpioDebounced.length >= 2 &&
    terminoResuelto === terminoLimpioDebounced &&
    resultadosActivos.length === 0;

  return (
    <section aria-labelledby="heading-buscador-codigo">
      <div className="flex items-center gap-4 mb-6">
        <h2
          id="heading-buscador-codigo"
          className="text-base sm:text-lg font-bold sm:whitespace-nowrap text-slate-800"
        >
          O BUSCAR POR CÓDIGO / EQUIVALENCIA
        </h2>
        <div className="h-[1px] bg-slate-200 flex-1" aria-hidden="true" />
      </div>

      <div className="relative mb-8">
        <label htmlFor="input-buscador-codigo" className="sr-only">
          Buscar por código FHL o equivalencia
        </label>
        <input
          id="input-buscador-codigo"
          type="search"
          placeholder="Código FHL o equivalencia (ej: AKX-1014)"
          className="w-full p-4 rounded-lg border-2 border-slate-300 focus:border-blue-900 focus:ring-4 focus:ring-blue-100 outline-none transition-colors text-slate-900 bg-white font-medium"
          value={busqueda}
          onChange={(e) => {
            const val = e.target.value;
            setBusqueda(val);
            if (normalizarBusqueda(val).length < 2) {
              setFiltrosTexto([]);
              setError(null);
              setTerminoResuelto('');
            }
          }}
        />
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-6 p-3 bg-red-50 border border-red-200 rounded-md text-red-700 text-sm font-medium"
        >
          {error}
        </div>
      )}

      {enConsultaActiva && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-center gap-3 mb-8 text-slate-600"
        >
          <svg
            className="animate-spin motion-reduce:animate-none h-5 w-5 text-blue-900"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          <span className="text-sm font-semibold">Buscando filtros en el catálogo...</span>
        </div>
      )}

      {sinResultados && (
        <div
          role="status"
          aria-live="polite"
          className="bg-white rounded-lg p-8 text-center border border-slate-200 mb-8 shadow-xs"
        >
          <svg
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            className="mx-auto text-slate-500 mb-2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <p className="text-sm font-bold text-slate-800">
            No se encontraron filtros para{' '}
            <span className="text-blue-900 font-mono">&quot;{busquedaDebounced.trim()}&quot;</span>
          </p>
          <p className="text-xs text-slate-600 mt-1">
            Verificá el código o equivalencia ingresada o probá buscando por marca y modelo de vehículo arriba.
          </p>
        </div>
      )}

      {!enConsultaActiva && resultadosActivos.length > 0 && (
        <>
          <p role="status" aria-live="polite" className="text-xs font-semibold text-slate-600 mb-3">
            {resultadosActivos.length}{' '}
            {resultadosActivos.length === 1 ? 'filtro encontrado' : 'filtros encontrados'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {resultadosActivos.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onVerDetalle(f.codigo_fhl)}
                aria-label={`Ver ficha técnica y medidas del filtro ${f.codigo_fhl}`}
                className="text-left bg-white p-5 rounded-lg border border-slate-200 hover:shadow-lg hover:border-blue-500 transition-all cursor-pointer flex flex-col h-full group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 motion-reduce:transition-none"
              >
                <span className="flex justify-between items-start gap-2 w-full mb-2">
                  <span className="text-blue-900 font-bold text-lg group-hover:text-red-700 transition-colors font-mono">
                    {f.codigo_fhl}
                  </span>
                  <span className="text-[11px] bg-blue-50 text-blue-900 px-2.5 py-1 rounded font-bold uppercase transition-colors group-hover:bg-blue-900 group-hover:text-white border border-blue-200 shrink-0">
                    Ver Ficha
                  </span>
                </span>

                <span className="text-[11px] text-slate-600 uppercase font-bold tracking-wider block">
                  Equivalencias
                </span>
                <span className="text-sm text-slate-700 mb-4 line-clamp-2 block">
                  {f.equivalencias || 'N/A'}
                </span>

                <span className="mt-auto border-t border-slate-100 pt-3 w-full block">
                  <span className="grid grid-cols-3 divide-x divide-slate-100 text-center">
                    <span className="flex flex-col">
                      <span className="text-[11px] text-slate-600 font-bold uppercase">Largo</span>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {extraerMedida(f.dimensiones, 'Largo')}
                      </span>
                    </span>
                    <span className="flex flex-col">
                      <span className="text-[11px] text-slate-600 font-bold uppercase">Ancho</span>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {extraerMedida(f.dimensiones, 'Ancho')}
                      </span>
                    </span>
                    <span className="flex flex-col">
                      <span className="text-[11px] text-slate-600 font-bold uppercase">Alto</span>
                      <span className="text-sm font-bold font-mono text-slate-800">
                        {extraerMedida(f.dimensiones, 'Alto')}
                      </span>
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
