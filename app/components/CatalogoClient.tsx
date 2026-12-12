'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '../../lib/supabase';
import type { Filtro } from '../../lib/types';
import BuscadorVehiculo from './BuscadorVehiculo';
import BuscadorCodigo from './BuscadorCodigo';
import ModalDetalle from './ModalDetalle';

export default function CatalogoClient() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const codigoUrl = searchParams.get('filtro')?.trim() || '';
  const [detalleCargado, setDetalleCargado] = useState<{
    codigoSolicitado: string;
    filtro: Filtro | null;
    error: string | null;
  } | null>(null);

  const abrirFiltro = useCallback(
    (codigo: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set('filtro', codigo);
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, searchParams, router]
  );

  const cerrarModal = useCallback(() => {
    router.push(pathname, { scroll: false });
  }, [pathname, router]);

  useEffect(() => {
    if (!codigoUrl) return;

    const abortController = new AbortController();

    const cargar = async () => {
      try {
        const { data, error } = await supabase
          .from('Tabla A')
          .select('*')
          .ilike('codigo_fhl', codigoUrl)
          .eq('activo', true)
          .or('eliminado.is.null,eliminado.eq.false')
          .abortSignal(abortController.signal)
          .maybeSingle();

        if (abortController.signal.aborted) return;

        if (error) {
          setDetalleCargado({
            codigoSolicitado: codigoUrl,
            filtro: null,
            error: 'No se pudo cargar la ficha técnica. Intentá nuevamente.',
          });
          return;
        }

        if (data) {
          setDetalleCargado({
            codigoSolicitado: codigoUrl,
            filtro: data as Filtro,
            error: null,
          });
        } else {
          setDetalleCargado({
            codigoSolicitado: codigoUrl,
            filtro: null,
            error: `El filtro "${codigoUrl}" no está disponible en el catálogo público.`,
          });
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        if (!abortController.signal.aborted) {
          setDetalleCargado({
            codigoSolicitado: codigoUrl,
            filtro: null,
            error: 'Error de conexión al consultar la ficha del filtro.',
          });
        }
      }
    };

    void cargar();

    return () => {
      abortController.abort();
    };
  }, [codigoUrl]);

  const coincideActual =
    Boolean(codigoUrl) &&
    detalleCargado?.codigoSolicitado.toUpperCase() === codigoUrl.toUpperCase();

  const cargandoDetalle = Boolean(codigoUrl) && !coincideActual;
  const filtroDetalle = coincideActual ? detalleCargado?.filtro ?? null : null;
  const errorDetalle = coincideActual ? detalleCargado?.error ?? null : null;

  return (
    <>
      <BuscadorVehiculo onVerDetalle={abrirFiltro} />
      <BuscadorCodigo onVerDetalle={abrirFiltro} />

      {cargandoDetalle && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-[900] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cargando ficha técnica"
        >
          <div className="bg-white rounded-xl shadow-2xl p-6 flex items-center gap-3">
            <div
              className="h-5 w-5 border-2 border-blue-900 border-t-transparent rounded-full animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
            <span className="text-sm font-semibold text-slate-700">
              Cargando ficha de {codigoUrl}...
            </span>
          </div>
        </div>
      )}

      {errorDetalle && (
        <div
          className="fixed inset-0 bg-slate-900/60 z-[900] flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="titulo-error-filtro"
          onClick={cerrarModal}
        >
          <div
            className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="titulo-error-filtro" className="text-base font-bold text-slate-900">
              No se pudo abrir la ficha
            </h2>
            <p className="text-sm text-slate-600">{errorDetalle}</p>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={cerrarModal}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Volver al catálogo
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalDetalle filtro={filtroDetalle} onCerrar={cerrarModal} />
    </>
  );
}
