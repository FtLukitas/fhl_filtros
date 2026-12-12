'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import AccessibleModal from '@/app/components/AccessibleModal';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';
import type { ListaPrecio, ItemListaPrecio } from '@/lib/types';

interface ModalVerPreciosListaProps {
  lista: ListaPrecio;
  abierto: boolean;
  onCerrar: () => void;
  onActualizado: () => void;
}

function obtenerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export default function ModalVerPreciosLista({
  lista,
  abierto,
  onCerrar,
  onActualizado,
}: ModalVerPreciosListaProps) {
  const [items, setItems] = useState<ItemListaPrecio[]>([]);
  const [catalogoFiltros, setCatalogoFiltros] = useState<{ codigo_fhl: string; descripcion_aplicacion: string | null }[]>([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Agregar precio manual
  const [nuevoCodigo, setNuevoCodigo] = useState('');
  const [nuevoPrecio, setNuevoPrecio] = useState('');
  const [guardandoNuevo, setGuardandoNuevo] = useState(false);

  // Edición inline
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [precioEditado, setPrecioEditado] = useState<string>('');
  const [guardandoEdit, setGuardandoEdit] = useState(false);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  // Ajuste masivo por porcentaje
  const [mostrarAjusteMasivo, setMostrarAjusteMasivo] = useState(false);
  const [porcentajeAjuste, setPorcentajeAjuste] = useState<number>(10);
  const [tipoRedondeo, setTipoRedondeo] = useState<'ninguno' | 'entero' | 'decena' | 'centena'>('entero');
  const [aplicandoAjuste, setAplicandoAjuste] = useState(false);

  // Carga masiva desde catálogo base
  const [poblandoCatalogo, setPoblandoCatalogo] = useState(false);

  const { confirmar, dialogo } = useConfirmDialog();

  const cargarItems = useCallback(async () => {
    setCargando(true);
    setErrorMsg(null);
    try {
      const [itemsData, catalogoData] = await Promise.all([
        fetchAllRows<ItemListaPrecio>('items_lista_precio', {
          orderBy: 'codigo_fhl',
          ascending: true,
          applyFilter: (q) => q.eq('lista_id', lista.id),
        }),
        fetchAllRows<{ codigo_fhl: string; descripcion_aplicacion: string | null }>('Tabla A', {
          select: 'codigo_fhl, descripcion_aplicacion',
          orderBy: 'codigo_fhl',
          ascending: true,
          applyFilter: (q) => q.or('eliminado.is.null,eliminado.eq.false'),
        }),
      ]);

      setItems(itemsData);
      setCatalogoFiltros(catalogoData);
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(obtenerMensajeError(err, 'Error al cargar los precios de esta lista.'));
    } finally {
      setCargando(false);
    }
  }, [lista.id]);

  useEffect(() => {
    if (!abierto) return;
    let cancelado = false;
    Promise.resolve().then(() => {
      if (!cancelado) void cargarItems();
    });
    return () => {
      cancelado = true;
    };
  }, [abierto, cargarItems]);

  if (!abierto) return null;

  const aplicarRedondeo = (val: number, tipo: 'ninguno' | 'entero' | 'decena' | 'centena'): number => {
    if (tipo === 'centena') return Math.round(val / 100) * 100;
    if (tipo === 'decena') return Math.round(val / 10) * 10;
    if (tipo === 'entero') return Math.round(val);
    return Math.round(val * 100) / 100;
  };

  const iniciarEdicionItem = (it: ItemListaPrecio) => {
    setEditandoId(it.id);
    setPrecioEditado(String(it.precio));
    requestAnimationFrame(() => editInputRef.current?.focus());
  };

  const handleAgregarPrecio = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cod = nuevoCodigo.trim().toUpperCase();
    const val = parseFloat(nuevoPrecio);
    if (!cod || isNaN(val) || val <= 0) {
      setErrorMsg('Ingresá un código FHL válido y un precio mayor a $0.');
      return;
    }

    const esMayoristaBase = lista.nombre.toLowerCase().trim().includes('mayorista base');

    setGuardandoNuevo(true);
    try {
      // Si el código no existe en Tabla A, crearlo para garantizar 0 huérfanos
      const existeEnA = catalogoFiltros.some((f) => f.codigo_fhl.trim().toUpperCase() === cod);
      if (!existeEnA) {
        const { error: errInsA } = await supabase.from('Tabla A').insert({
          codigo_fhl: cod,
          precio: val,
          activo: false,
          eliminado: false,
        });
        if (errInsA) throw errInsA;
      } else if (esMayoristaBase) {
        const { error: errUpdA } = await supabase.from('Tabla A').update({ precio: val }).eq('codigo_fhl', cod);
        if (errUpdA) throw errUpdA;
      }

      const { error } = await supabase
        .from('items_lista_precio')
        .upsert(
          {
            lista_id: lista.id,
            codigo_fhl: cod,
            precio: val,
          },
          { onConflict: 'lista_id,codigo_fhl' }
        );

      if (error) throw error;

      setNuevoCodigo('');
      setNuevoPrecio('');
      await cargarItems();
      onActualizado();
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(obtenerMensajeError(err, 'Error al agregar el precio.'));
    } finally {
      setGuardandoNuevo(false);
    }
  };

  const handleGuardarEdicion = async (item: ItemListaPrecio) => {
    setErrorMsg(null);
    const val = parseFloat(precioEditado);
    if (isNaN(val) || val <= 0) {
      setErrorMsg('El precio debe ser mayor a $0.');
      return;
    }

    const esMayoristaBase = lista.nombre.toLowerCase().trim().includes('mayorista base');

    setGuardandoEdit(true);
    try {
      if (esMayoristaBase) {
        const { error: errA } = await supabase
          .from('Tabla A')
          .update({ precio: val })
          .eq('codigo_fhl', item.codigo_fhl.trim().toUpperCase());
        if (errA) throw errA;
      }

      const { error } = await supabase
        .from('items_lista_precio')
        .update({ precio: val })
        .eq('id', item.id);

      if (error) throw error;

      setEditandoId(null);
      await cargarItems();
      onActualizado();
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(obtenerMensajeError(err, 'Error al actualizar el precio.'));
    } finally {
      setGuardandoEdit(false);
    }
  };

  const handleEliminarPrecio = async (id: number, codigo: string) => {
    const confirmado = await confirmar({
      titulo: 'Quitar precio de la lista',
      mensaje: `¿Quitar el precio de ${codigo} de "${lista.nombre}"?`,
      confirmarTexto: 'Quitar precio',
      cancelarTexto: 'Cancelar',
      variante: 'danger',
    });
    if (!confirmado) return;

    setErrorMsg(null);
    try {
      const { error } = await supabase
        .from('items_lista_precio')
        .delete()
        .eq('id', id);

      if (error) throw error;

      await cargarItems();
      onActualizado();
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(obtenerMensajeError(err, 'Error al eliminar el precio.'));
    }
  };

  const handleAjusteMasivo = async () => {
    if (items.length === 0) return;
    const factor = 1 + porcentajeAjuste / 100;
    const signo = porcentajeAjuste >= 0 ? `+${porcentajeAjuste}%` : `${porcentajeAjuste}%`;

    const confirmado = await confirmar({
      titulo: 'Confirmar ajuste masivo de precios',
      mensaje: `¿Aplicar un ajuste de ${signo} a los ${items.length} productos de "${lista.nombre}"?`,
      confirmarTexto: 'Aplicar ajuste',
      cancelarTexto: 'Cancelar',
      variante: 'primary',
    });
    if (!confirmado) return;

    setErrorMsg(null);
    setAplicandoAjuste(true);
    try {
      const payload = items.map((it) => ({
        lista_id: lista.id,
        codigo_fhl: it.codigo_fhl,
        precio: aplicarRedondeo(it.precio * factor, tipoRedondeo),
      }));

      // Upsert en lotes de 200
      const batchSize = 200;
      for (let i = 0; i < payload.length; i += batchSize) {
        const chunk = payload.slice(i, i + batchSize);
        const { error: errUpsert } = await supabase
          .from('items_lista_precio')
          .upsert(chunk, { onConflict: 'lista_id,codigo_fhl' });
        if (errUpsert) throw errUpsert;
      }

      // Si es Mayorista Base, sincronizar Tabla A.precio en lotes paralelos de 25
      if (lista.nombre.toLowerCase().trim().includes('mayorista base')) {
        const batchSizeA = 25;
        for (let i = 0; i < payload.length; i += batchSizeA) {
          const chunk = payload.slice(i, i + batchSizeA);
          const results = await Promise.all(
            chunk.map((it) =>
              supabase
                .from('Tabla A')
                .update({ precio: it.precio })
                .eq('codigo_fhl', it.codigo_fhl.trim().toUpperCase())
            )
          );
          const fallido = results.find((r) => r.error);
          if (fallido?.error) throw fallido.error;
        }
      }

      setMostrarAjusteMasivo(false);
      await cargarItems();
      onActualizado();
    } catch (err: unknown) {
      console.error('Error en ajuste masivo:', err);
      setErrorMsg(obtenerMensajeError(err, 'Error al aplicar el ajuste masivo.'));
    } finally {
      setAplicandoAjuste(false);
    }
  };

  const handlePoblarDesdeCatalogo = async () => {
    const confirmado = await confirmar({
      titulo: 'Importar catálogo base',
      mensaje: `¿Importar todos los filtros activos del Catálogo Base a "${lista.nombre}"?`,
      confirmarTexto: 'Traer catálogo',
      cancelarTexto: 'Cancelar',
      variante: 'primary',
    });
    if (!confirmado) return;

    setErrorMsg(null);
    setPoblandoCatalogo(true);
    try {
      const filtros = await fetchAllRows<{ codigo_fhl: string; precio: number }>('Tabla A', {
        select: 'codigo_fhl, precio',
        applyFilter: (q) => q.eq('eliminado', false),
      });

      const payload = filtros.map((f) => ({
        lista_id: lista.id,
        codigo_fhl: f.codigo_fhl,
        precio: Number(f.precio || 0),
      }));

      const batchSize = 200;
      for (let i = 0; i < payload.length; i += batchSize) {
        const chunk = payload.slice(i, i + batchSize);
        const { error: errUpsert } = await supabase
          .from('items_lista_precio')
          .upsert(chunk, { onConflict: 'lista_id,codigo_fhl' });
        if (errUpsert) throw errUpsert;
      }

      await cargarItems();
      onActualizado();
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(obtenerMensajeError(err, 'Error al importar filtros del catálogo.'));
    } finally {
      setPoblandoCatalogo(false);
    }
  };

  const handleExportarExcel = async () => {
    setErrorMsg(null);
    try {
      const XLSX = await import('xlsx');
      const rows = items.map((it) => ({
        'Filtro': it.codigo_fhl,
        'Precio': it.precio,
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      const safeSheetName = lista.nombre.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Precios';
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
      XLSX.writeFile(wb, `lista_${lista.nombre.toLowerCase().replace(/[^a-z0-9]/g, '_')}.xlsx`);
    } catch (err: unknown) {
      console.error('Error al exportar Excel:', err);
      setErrorMsg(obtenerMensajeError(err, 'Error al generar el archivo Excel.'));
    }
  };

  const itemsFiltrados = items.filter((it) =>
    !busqueda || it.codigo_fhl.toLowerCase().includes(busqueda.toLowerCase().trim())
  );

  return (
    <AccessibleModal
      open={abierto}
      onClose={aplicandoAjuste || poblandoCatalogo ? () => {} : onCerrar}
      labelledBy="modal-precios-title"
      maxWidthClass="max-w-4xl"
      zIndexClass="z-50"
    >
      <div className="p-6 flex flex-col max-h-[88vh]">
        {/* Encabezado */}
        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-100 pb-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-blue-900 uppercase tracking-widest bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                Lista de Precios
              </span>
              <span className="text-xs font-black text-slate-800">{lista.nombre}</span>
            </div>
            <h2 id="modal-precios-title" className="text-base sm:text-lg font-black text-slate-900 mt-1">
              Catálogo de Precios ({items.length.toLocaleString('es-AR')} filtros registrados)
            </h2>
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <button
              type="button"
              onClick={() => setMostrarAjusteMasivo(!mostrarAjusteMasivo)}
              disabled={items.length === 0}
              className="px-3 py-1.5 min-h-[36px] bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs rounded-md transition-colors border border-amber-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
              <span>Ajuste Masivo %</span>
            </button>

            <button
              type="button"
              onClick={handleExportarExcel}
              disabled={items.length === 0}
              className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar catálogo de precios"
              className="text-slate-500 hover:text-slate-800 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="mb-3 p-3 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              aria-label="Cerrar error"
              className="text-red-700 hover:text-red-950 p-1 min-w-[28px] min-h-[28px] inline-flex items-center justify-center rounded hover:bg-red-100 cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        )}

        {/* Panel Desplegable: Ajuste Masivo por % */}
        {mostrarAjusteMasivo && (
          <div className="bg-amber-50/80 border border-amber-200 p-4 rounded-lg mb-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wider">
                Ajuste Masivo de Precios para &quot;{lista.nombre}&quot;
              </h3>
              <button
                type="button"
                onClick={() => setMostrarAjusteMasivo(false)}
                className="text-amber-900 hover:text-amber-950 text-xs font-bold py-1 px-2 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
            <p className="text-xs text-amber-900">
              Incrementá o reducí en lote todos los precios de esta lista (ej: +10% por inflación o -5% por promoción).
            </p>
            <div className="flex items-end gap-3 flex-wrap sm:flex-nowrap">
              <div>
                <label htmlFor="ajuste-porcentaje-input" className="block text-[11px] font-bold text-amber-950 uppercase mb-1">
                  Porcentaje (%)
                </label>
                <div className="flex items-center gap-1">
                  <input
                    id="ajuste-porcentaje-input"
                    type="number"
                    step="0.5"
                    value={porcentajeAjuste}
                    onChange={(e) => setPorcentajeAjuste(parseFloat(e.target.value) || 0)}
                    className="w-24 min-h-[36px] border border-amber-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-bold"
                  />
                  <span className="text-xs font-bold text-amber-900">%</span>
                </div>
              </div>

              <div>
                <label htmlFor="ajuste-redondeo-select" className="block text-[11px] font-bold text-amber-950 uppercase mb-1">
                  Redondeo
                </label>
                <select
                  id="ajuste-redondeo-select"
                  value={tipoRedondeo}
                  onChange={(e) => setTipoRedondeo(e.target.value as 'ninguno' | 'entero' | 'decena' | 'centena')}
                  className="min-h-[36px] border border-amber-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-bold"
                >
                  <option value="ninguno">Sin redondeo (exacto)</option>
                  <option value="entero">Al entero ($1)</option>
                  <option value="decena">A la decena ($10)</option>
                  <option value="centena">A la centena ($100)</option>
                </select>
              </div>

              <button
                type="button"
                disabled={aplicandoAjuste}
                onClick={handleAjusteMasivo}
                className="px-4 py-1.5 min-h-[36px] bg-amber-800 hover:bg-amber-900 text-white rounded text-xs font-bold transition-colors shadow-xs disabled:opacity-50 cursor-pointer"
              >
                {aplicandoAjuste ? 'Aplicando ajuste...' : `Aplicar ${porcentajeAjuste >= 0 ? `+${porcentajeAjuste}%` : `${porcentajeAjuste}%`} a todos`}
              </button>
            </div>
          </div>
        )}

        {/* Formulario rápido para agregar o modificar un precio */}
        <form onSubmit={handleAgregarPrecio} className="bg-slate-50 p-3 rounded-lg border border-slate-200/80 mb-4 flex items-end gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex-1 min-w-[140px]">
            <label htmlFor="modal-precio-nuevo-codigo" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Código FHL
            </label>
            <input
              id="modal-precio-nuevo-codigo"
              type="text"
              required
              list="lista-codigos-catalogo"
              placeholder="Ej: FHL-001"
              value={nuevoCodigo}
              onChange={(e) => setNuevoCodigo(e.target.value)}
              className="w-full min-h-[36px] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-bold placeholder:text-slate-500"
            />
            <datalist id="lista-codigos-catalogo">
              {catalogoFiltros.map((f) => (
                <option key={f.codigo_fhl} value={f.codigo_fhl}>
                  {f.codigo_fhl} {f.descripcion_aplicacion ? `— ${f.descripcion_aplicacion}` : ''}
                </option>
              ))}
            </datalist>
          </div>

          <div className="flex-1 min-w-[120px]">
            <label htmlFor="modal-precio-nuevo-monto" className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Precio Asignado ($)
            </label>
            <input
              id="modal-precio-nuevo-monto"
              type="number"
              required
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={nuevoPrecio}
              onChange={(e) => setNuevoPrecio(e.target.value)}
              className="w-full min-h-[36px] border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono font-bold placeholder:text-slate-500"
            />
          </div>

          <button
            type="submit"
            disabled={guardandoNuevo}
            className="px-4 py-1.5 min-h-[36px] bg-blue-900 hover:bg-blue-800 text-white rounded text-xs font-bold transition-colors shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {guardandoNuevo ? 'Guardando...' : '+ Asignar Precio'}
          </button>
        </form>

        {/* Buscador y Estado */}
        <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
          <div className="w-full max-w-xs">
            <label htmlFor="modal-precios-busqueda" className="sr-only">
              Buscar filtro por código
            </label>
            <input
              id="modal-precios-busqueda"
              type="search"
              placeholder="Buscar filtro por código..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              className="px-3 py-1.5 min-h-[36px] text-xs bg-slate-50 border border-slate-300 rounded-md w-full font-bold text-slate-900 placeholder:text-slate-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-900"
            />
          </div>

          <div className="flex items-center gap-3">
            {items.length === 0 && !cargando && (
              <button
                type="button"
                disabled={poblandoCatalogo}
                onClick={handlePoblarDesdeCatalogo}
                className="text-xs font-bold text-blue-900 hover:underline cursor-pointer py-1.5"
              >
                {poblandoCatalogo ? 'Importando...' : 'Traer todos los filtros del catálogo'}
              </button>
            )}
            <span className="text-xs text-slate-600 font-medium">
              {itemsFiltrados.length} filtro(s) listados
            </span>
          </div>
        </div>

        {/* Lista / Tabla de Precios */}
        <div className="flex-1 overflow-y-auto border border-slate-200 rounded-lg min-h-[220px]">
          {cargando ? (
            <div className="p-8 text-center text-xs text-slate-600">
              Cargando catálogo de precios...
            </div>
          ) : itemsFiltrados.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-600 italic">
              {items.length === 0
                ? 'Esta lista aún no tiene precios cargados. Podés importar un Excel (2 columnas), traer todos los filtros del catálogo o agregar códigos a mano arriba.'
                : 'No se encontraron filtros con ese código en esta lista.'}
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold sticky top-0 uppercase tracking-wider">
                <tr>
                  <th scope="col" className="p-2.5">Filtro / Código FHL</th>
                  <th scope="col" className="p-2.5 text-right">Precio en esta Lista</th>
                  <th scope="col" className="p-2.5 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {itemsFiltrados.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="p-2.5 font-bold font-mono text-slate-900">{it.codigo_fhl}</td>
                    <td className="p-2.5 text-right">
                      {editandoId === it.id ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <span className="text-slate-500 font-mono" aria-hidden="true">$</span>
                          <input
                            ref={editInputRef}
                            type="number"
                            step="0.01"
                            min="0.01"
                            aria-label={`Nuevo precio para ${it.codigo_fhl}`}
                            value={precioEditado}
                            onChange={(e) => setPrecioEditado(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleGuardarEdicion(it);
                              if (e.key === 'Escape') setEditandoId(null);
                            }}
                            className="w-28 px-2 py-1 min-h-[32px] border border-blue-600 rounded text-xs font-mono font-bold text-slate-900 bg-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleGuardarEdicion(it)}
                            disabled={guardandoEdit}
                            className="px-2.5 py-1 min-h-[32px] bg-blue-900 hover:bg-blue-800 text-white rounded font-bold text-[11px] cursor-pointer disabled:opacity-50"
                          >
                            Guardar
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditandoId(null)}
                            className="px-2.5 py-1 min-h-[32px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] cursor-pointer"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => iniciarEdicionItem(it)}
                          aria-label={`Editar precio de ${it.codigo_fhl} ($${Number(it.precio).toLocaleString('es-AR', { minimumFractionDigits: 2 })})`}
                          className="font-black font-mono text-sm text-blue-900 hover:text-blue-700 cursor-pointer hover:underline py-1 px-1.5"
                          title="Hacé click para editar este precio"
                        >
                          ${Number(it.precio).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </button>
                      )}
                    </td>
                    <td className="p-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {editandoId !== it.id && (
                          <button
                            type="button"
                            onClick={() => iniciarEdicionItem(it)}
                            aria-label={`Editar precio de ${it.codigo_fhl}`}
                            className="p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-600 hover:text-blue-900 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Editar precio"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleEliminarPrecio(it.id, it.codigo_fhl)}
                          aria-label={`Eliminar precio de ${it.codigo_fhl} de la lista`}
                          className="p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-600 hover:text-red-700 rounded hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Eliminar de la lista"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                          </svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 flex justify-between items-center gap-3 flex-wrap">
          <p className="text-[11px] text-slate-600">
            Hacé click en cualquier precio para modificarlo directamente.
          </p>
          <button
            type="button"
            onClick={onCerrar}
            className="px-5 py-2 min-h-[38px] bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-md transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
      {dialogo}
    </AccessibleModal>
  );
}
