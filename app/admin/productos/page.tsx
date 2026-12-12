'use client';

import { Suspense, useState, useEffect, useCallback, useRef, Fragment } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { construirUrlQuery, urlActualConQuery, type QueryParamValue } from '@/lib/url-state';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import type { Filtro, Vehiculo, ListaPrecio, ItemListaPrecio } from '@/lib/types';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';
import ImagenUploader from './components/ImagenUploader';
import ImportadorExcel from './components/ImportadorExcel';

type TabActivo = 'filtros' | 'vehiculos';

const parseImagenes = (val: string | string[] | null): string[] => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
      return [val];
    } catch {
      return [val];
    }
  }
  return [];
};

function ProductosAdminContenido() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const tab: TabActivo = searchParams.get('tab') === 'vehiculos' ? 'vehiculos' : 'filtros';
  const verEliminados = searchParams.get('papelera') === '1';
  const visParam = searchParams.get('visibilidad');
  const filtroVisibilidad: 'todas' | 'visibles' | 'ocultas' =
    visParam === 'visibles' || visParam === 'ocultas' ? visParam : 'todas';
  const paginaRaw = Number.parseInt(searchParams.get('pagina') || '1', 10);
  const paginaSolicitada = Number.isFinite(paginaRaw) && paginaRaw >= 1 ? paginaRaw : 1;
  const importarParam = searchParams.get('importar');
  const modalImportar: 'filtros' | 'vehiculos' | null =
    importarParam === 'filtros' || importarParam === 'vehiculos' ? importarParam : null;

  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  // Datos
  const [filtros, setFiltros] = useState<Filtro[]>([]);
  const [vehiculos, setVehiculos] = useState<Vehiculo[]>([]);
  const [listasActivas, setListasActivas] = useState<ListaPrecio[]>([]);
  const [preciosPorFiltro, setPreciosPorFiltro] = useState<Record<string, Record<string, number>>>({});

  // Paginación
  const porPagina = 50;

  // Estado de edición inline
  const [editandoFiltroId, setEditandoFiltroId] = useState<number | 'nuevo' | null>(null);
  const [filtroForm, setFiltroForm] = useState<Partial<Filtro>>({});
  const [preciosForm, setPreciosForm] = useState<Record<string, number>>({});
  const [codigoOriginal, setCodigoOriginal] = useState<string | null>(null);

  const [editandoVehiculoId, setEditandoVehiculoId] = useState<number | 'nuevo' | null>(null);
  const [vehiculoForm, setVehiculoForm] = useState<Partial<Vehiculo>>({});

  // Modales locales de fotos
  const [uploaderFiltro, setUploaderFiltro] = useState<{ id: number; codigo: string; imagenes: string[] } | null>(null);
  const tabRefs = useRef<Partial<Record<TabActivo, HTMLButtonElement | null>>>({});
  const { confirmar, dialogo } = useConfirmDialog();

  const navegarQuery = useCallback(
    (updates: Record<string, QueryParamValue>, mode: 'push' | 'replace' = 'push') => {
      const actual = urlActualConQuery(pathname, searchParams);
      const destino = construirUrlQuery(pathname, searchParams, updates);
      if (destino === actual) return;
      if (mode === 'replace') router.replace(destino, { scroll: false });
      else router.push(destino, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const irATab = useCallback(
    (siguienteTab: TabActivo) => {
      if (siguienteTab === 'filtros') {
        navegarQuery({ tab: null, pagina: null });
      } else {
        navegarQuery({ tab: 'vehiculos', visibilidad: null, pagina: null });
      }
    },
    [navegarQuery]
  );

  const notificarOk = (texto: string) => {
    setMensajeOk(texto);
    setTimeout(() => setMensajeOk(null), 3000);
  };

  // Cargar Filtros (paginado completo)
  const cargarFiltros = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const [filtrosData, listasData, itemsData] = await Promise.all([
        fetchAllRows<Filtro>('Tabla A', {
          orderBy: 'codigo_fhl',
          ascending: true,
          applyFilter: (q) =>
            verEliminados ? q.eq('eliminado', true) : q.or('eliminado.is.null,eliminado.eq.false'),
        }),
        fetchAllRows<ListaPrecio>('listas_precios', {
          orderBy: 'created_at',
          ascending: true,
          applyFilter: (q) => q.eq('eliminado', false),
        }),
        fetchAllRows<ItemListaPrecio>('items_lista_precio', {
          orderBy: 'id',
          ascending: true,
        }),
      ]);

      setFiltros(filtrosData);
      setListasActivas(listasData);

      const matriz: Record<string, Record<string, number>> = {};
      for (const it of itemsData) {
        const cod = (it.codigo_fhl || '').trim().toUpperCase();
        if (!matriz[cod]) matriz[cod] = {};
        matriz[cod][it.lista_id] = Number(it.precio || 0);
      }
      setPreciosPorFiltro(matriz);
    } catch (err: unknown) {
      console.error('Error al cargar filtros:', err);
      const msg = err instanceof Error ? err.message : 'Error al cargar filtros.';
      setError(msg);
    } finally {
      setCargando(false);
    }
  }, [verEliminados]);

  // Cargar Vehículos (paginado completo)
  const cargarVehiculos = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const data = await fetchAllRows<Vehiculo>('Tabla B', {
        orderBy: 'marca',
        ascending: true,
        applyFilter: (q) =>
          verEliminados ? q.eq('eliminado', true) : q.or('eliminado.is.null,eliminado.eq.false'),
      });
      const ordenados = [...data].sort(
        (a, b) =>
          (a.marca || '').localeCompare(b.marca || '', 'es') ||
          (a.modelo || '').localeCompare(b.modelo || '', 'es')
      );
      setVehiculos(ordenados);
    } catch (err: unknown) {
      console.error('Error al cargar vehículos:', err);
      const msg = err instanceof Error ? err.message : 'Error al cargar vehículos.';
      setError(msg);
    } finally {
      setCargando(false);
    }
  }, [verEliminados]);

  useEffect(() => {
    let cancelado = false;
    Promise.resolve().then(() => {
      if (cancelado) return;
      if (tab === 'filtros') {
        void cargarFiltros();
      } else {
        void cargarVehiculos();
      }
      setEditandoFiltroId(null);
      setEditandoVehiculoId(null);
    });
    return () => {
      cancelado = true;
    };
  }, [tab, verEliminados, cargarFiltros, cargarVehiculos]);

  // Guardar Filtro (Crear o Actualizar)
  const guardarFiltro = async () => {
    if (!filtroForm.codigo_fhl?.trim()) {
      setError('El código FHL es obligatorio');
      return;
    }

    setGuardando(true);
    setError(null);

    const codigo = filtroForm.codigo_fhl.trim().toUpperCase();
    const equiv = filtroForm.equivalencias?.trim() || null;
    const desc = filtroForm.descripcion_aplicacion?.trim() || null;
    const dim = filtroForm.dimensiones?.trim() || null;
    const activo = filtroForm.activo !== false;

    const listasManuales = listasActivas.filter((l) => l.tipo_ajuste !== 'porcentaje');

    // Determinar precio de referencia para Tabla A (Mayorista Base -> es_predeterminada manual -> primer > 0)
    const listaMayoristaBase = listasManuales.find((l) => l.nombre.toLowerCase().trim() === 'mayorista base');
    const listaPredet = listasManuales.find((l) => l.es_predeterminada);
    let precioRef = 0;
    if (listaMayoristaBase && Number(preciosForm[listaMayoristaBase.id]) > 0) {
      precioRef = Number(preciosForm[listaMayoristaBase.id]);
    } else if (listaPredet && Number(preciosForm[listaPredet.id]) > 0) {
      precioRef = Number(preciosForm[listaPredet.id]);
    } else {
      const primerP = Object.values(preciosForm).find((v) => Number(v) > 0);
      precioRef = primerP ? Number(primerP) : (parseFloat(String(filtroForm.precio || 0)) || 0);
    }

    try {
      if (editandoFiltroId === 'nuevo') {
        const { error: err } = await supabase.from('Tabla A').insert({
          codigo_fhl: codigo,
          equivalencias: equiv,
          dimensiones: dim,
          descripcion_aplicacion: desc,
          imagen_url: filtroForm.imagen_url || null,
          precio: precioRef,
          activo,
          eliminado: false,
        });
        if (err) throw err;
      } else {
        // Primero actualizar Tabla A; solo si tiene éxito hacer cascada de renombrado
        const { error: err } = await supabase
          .from('Tabla A')
          .update({
            codigo_fhl: codigo,
            equivalencias: equiv,
            dimensiones: dim,
            descripcion_aplicacion: desc,
            precio: precioRef,
            activo,
          })
          .eq('id', editandoFiltroId);
        if (err) throw err;

        if (codigoOriginal && codigo !== codigoOriginal.trim().toUpperCase()) {
          const orig = codigoOriginal.trim().toUpperCase();
          const { error: err1 } = await supabase.from('items_lista_precio').update({ codigo_fhl: codigo }).eq('codigo_fhl', orig);
          if (err1) throw err1;
          const { error: err2 } = await supabase.from('Tabla B').update({ filtro_asociado: codigo }).eq('filtro_asociado', orig);
          if (err2) throw err2;
          const { error: err3 } = await supabase.from('precios_cliente').update({ codigo_fhl: codigo }).eq('codigo_fhl', orig);
          if (err3) throw err3;
        }
      }

      // Upsert en lote sobre items_lista_precio únicamente para listas manuales (las porcentuales se calculan sobre la base)
      if (listasManuales.length > 0) {
        const payloadItems = listasManuales.map((l) => ({
          lista_id: l.id,
          codigo_fhl: codigo,
          precio: Number(preciosForm[l.id] || 0),
        }));
        const { error: errItems } = await supabase
          .from('items_lista_precio')
          .upsert(payloadItems, { onConflict: 'lista_id,codigo_fhl' });
        if (errItems) throw errItems;
      }

      notificarOk(`Filtro ${codigo} guardado y sincronizado correctamente`);
      setEditandoFiltroId(null);
      setCodigoOriginal(null);
      setFiltroForm({});
      setPreciosForm({});
      await cargarFiltros();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al guardar filtro';
      setError(msg);
    } finally {
      setGuardando(false);
    }
  };

  // Toggle rápido de visibilidad en catálogo público
  const handleToggleActivo = async (f: Filtro) => {
    const nuevoEstado = f.activo === false ? true : false;
    setError(null);
    const { error: err } = await supabase
      .from('Tabla A')
      .update({ activo: nuevoEstado })
      .eq('id', f.id);

    if (err) {
      setError(`No se pudo cambiar la visibilidad de ${f.codigo_fhl}: ${err.message}`);
      return;
    }

    notificarOk(`Filtro ${f.codigo_fhl} ahora está ${nuevoEstado ? 'visible en el catálogo' : 'oculto en el catálogo'}`);
    setFiltros((prev) =>
      prev.map((item) => (item.id === f.id ? { ...item, activo: nuevoEstado } : item))
    );
  };

  // Guardar Vehículo (Crear o Actualizar)
  const guardarVehiculo = async () => {
    if (!vehiculoForm.marca?.trim() || !vehiculoForm.modelo?.trim() || !vehiculoForm.filtro_asociado?.trim()) {
      setError('Marca, modelo y filtro asociado son obligatorios');
      return;
    }

    setGuardando(true);
    setError(null);

    const payload = {
      marca: vehiculoForm.marca.trim().toUpperCase(),
      modelo: vehiculoForm.modelo.trim().toUpperCase(),
      version: vehiculoForm.version?.trim() || null,
      año: vehiculoForm.año?.trim() || null,
      filtro_asociado: vehiculoForm.filtro_asociado.trim().toUpperCase(),
      eliminado: false,
    };

    try {
      if (editandoVehiculoId === 'nuevo') {
        const { error: err } = await supabase.from('Tabla B').insert(payload);
        if (err) throw err;
        notificarOk('Vehículo creado correctamente');
      } else {
        const { error: err } = await supabase
          .from('Tabla B')
          .update(payload)
          .eq('id', editandoVehiculoId);
        if (err) throw err;
        notificarOk('Vehículo actualizado correctamente');
      }

      setEditandoVehiculoId(null);
      setVehiculoForm({});
      await cargarVehiculos();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al guardar vehículo';
      setError(msg);
    } finally {
      setGuardando(false);
    }
  };

  // Soft delete / Restaurar / Purgar
  const handleSoftDelete = async (id: number, tabla: 'Tabla A' | 'Tabla B', nombre: string) => {
    const ok = await confirmar({
      titulo: 'Mover a papelera',
      mensaje: `¿Mover "${nombre}" a la papelera?`,
      confirmarTexto: 'Mover a papelera',
      variante: 'danger',
    });
    if (!ok) return;

    setError(null);
    const { error: err } = await supabase.from(tabla).update({ eliminado: true }).eq('id', id);
    if (err) {
      setError(`No se pudo mover "${nombre}" a la papelera: ${err.message}`);
      return;
    }
    notificarOk(`"${nombre}" movido a papelera`);
    if (tabla === 'Tabla A') cargarFiltros();
    else cargarVehiculos();
  };

  const handleRestaurar = async (id: number, tabla: 'Tabla A' | 'Tabla B') => {
    setError(null);
    const { error: err } = await supabase.from(tabla).update({ eliminado: false }).eq('id', id);
    if (err) {
      setError(`No se pudo restaurar el registro: ${err.message}`);
      return;
    }
    notificarOk('Elemento restaurado correctamente');
    if (tabla === 'Tabla A') cargarFiltros();
    else cargarVehiculos();
  };

  const handlePurgarDefinitivo = async (id: number, tabla: 'Tabla A' | 'Tabla B', nombre: string) => {
    const ok = await confirmar({
      titulo: 'Eliminar definitivamente',
      mensaje: `¿Eliminar DEFINITIVAMENTE "${nombre}"? Esta acción no se puede deshacer.`,
      confirmarTexto: 'Eliminar definitivo',
      variante: 'danger',
    });
    if (!ok) return;

    setError(null);
    try {
      if (tabla === 'Tabla A') {
        const codUpper = nombre.trim().toUpperCase();
        const { error: e1 } = await supabase.from('items_lista_precio').delete().eq('codigo_fhl', codUpper);
        if (e1) throw e1;
        const { error: e2 } = await supabase.from('precios_cliente').delete().eq('codigo_fhl', codUpper);
        if (e2) throw e2;
      }
      const { error: err } = await supabase.from(tabla).delete().eq('id', id);
      if (err) throw err;

      notificarOk(`"${nombre}" eliminado definitivamente`);
      if (tabla === 'Tabla A') cargarFiltros();
      else cargarVehiculos();
    } catch (err: unknown) {
      console.error('Error al purgar definitivo:', err);
      const msg = err instanceof Error ? err.message : 'Error al eliminar definitivamente.';
      setError(msg);
    }
  };

  // Guardar imágenes desde el ImagenUploader (retorna boolean para coordinar borrado Storage)
  const handleGuardarImagenes = async (nuevas: string[]): Promise<boolean> => {
    if (!uploaderFiltro) return false;
    setError(null);
    const { error: err } = await supabase
      .from('Tabla A')
      .update({ imagen_url: JSON.stringify(nuevas) })
      .eq('id', uploaderFiltro.id);

    if (err) {
      setError(`No se pudieron actualizar las imágenes de ${uploaderFiltro.codigo}: ${err.message}`);
      return false;
    }

    notificarOk(`Imágenes de ${uploaderFiltro.codigo} actualizadas`);
    await cargarFiltros();
    return true;
  };

  // Filtrar lista
  const filtrosFiltrados = filtros.filter((f) => {
    if (filtroVisibilidad === 'visibles' && f.activo === false) return false;
    if (filtroVisibilidad === 'ocultas' && f.activo !== false) return false;

    if (!busqueda) return true;
    const b = busqueda.toLowerCase().trim();
    return (
      f.codigo_fhl.toLowerCase().includes(b) ||
      (f.equivalencias && f.equivalencias.toLowerCase().includes(b)) ||
      (f.descripcion_aplicacion && f.descripcion_aplicacion.toLowerCase().includes(b)) ||
      (f.dimensiones && f.dimensiones.toLowerCase().includes(b))
    );
  });

  const vehiculosFiltrados = vehiculos.filter((v) => {
    if (!busqueda) return true;
    const b = busqueda.toLowerCase().trim();
    return (
      v.marca.toLowerCase().includes(b) ||
      v.modelo.toLowerCase().includes(b) ||
      (v.version && v.version.toLowerCase().includes(b)) ||
      v.filtro_asociado.toLowerCase().includes(b)
    );
  });

  // Paginado
  const totalItems = tab === 'filtros' ? filtrosFiltrados.length : vehiculosFiltrados.length;
  const totalPaginas = Math.ceil(totalItems / porPagina) || 1;
  const pagina = Math.min(paginaSolicitada, totalPaginas);
  const itemsFiltroPaginados = filtrosFiltrados.slice((pagina - 1) * porPagina, pagina * porPagina);
  const itemsVehiculoPaginados = vehiculosFiltrados.slice((pagina - 1) * porPagina, pagina * porPagina);

  return (
    <div className="space-y-6">
      
      {/* Encabezado y Selector de Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Gestión de Productos &amp; Catálogo
          </h1>
          <p className="text-xs text-slate-600 font-medium mt-1">
            Administrá filtros de habitáculo (precios de facturación, visibilidad en web) y vehículos asociados.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => navegarQuery({ importar: tab })}
            className="bg-slate-800 hover:bg-slate-700 text-white px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Importar Excel / CSV</span>
          </button>

          {tab === 'filtros' ? (
            <button
              type="button"
              onClick={() => {
                setEditandoFiltroId('nuevo');
                setCodigoOriginal(null);
                const preciosIniciales: Record<string, number> = {};
                listasActivas.forEach((l) => {
                  preciosIniciales[l.id] = 0;
                });
                setPreciosForm(preciosIniciales);
                setFiltroForm({
                  codigo_fhl: '',
                  equivalencias: '',
                  dimensiones: '',
                  descripcion_aplicacion: '',
                  precio: 0,
                  activo: true,
                });
              }}
              className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Nuevo Filtro</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditandoVehiculoId('nuevo');
                setVehiculoForm({ marca: '', modelo: '', version: '', año: '', filtro_asociado: '' });
              }}
              className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Nuevo Vehículo</span>
            </button>
          )}
        </div>
      </div>

      {/* Alertas */}
      {mensajeOk && (
        <div role="status" aria-live="polite" className="p-3 bg-green-50 border border-green-200 rounded-md text-green-800 text-xs font-bold flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{mensajeOk}</span>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold flex items-center justify-between gap-3">
          <span>{error}</span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => (tab === 'filtros' ? cargarFiltros() : cargarVehiculos())}
              className="px-2.5 py-1.5 min-h-[32px] bg-red-700 hover:bg-red-800 text-white font-bold rounded text-xs transition-colors cursor-pointer"
            >
              Reintentar
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              aria-label="Cerrar error"
              className="text-red-700 hover:text-red-950 p-1.5 min-w-[32px] min-h-[32px] inline-flex items-center justify-center rounded hover:bg-red-100 font-bold cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Tabs & Barra de Filtros */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          
          {/* Tabs */}
          <div className="flex items-center gap-2" role="tablist" aria-label="Módulos de catálogo">
            <button
              type="button"
              id="tab-filtros"
              role="tab"
              aria-selected={tab === 'filtros'}
              aria-controls="panel-filtros"
              tabIndex={tab === 'filtros' ? 0 : -1}
              ref={(el) => {
                tabRefs.current.filtros = el;
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  irATab('vehiculos');
                  tabRefs.current.vehiculos?.focus();
                }
              }}
              onClick={() => irATab('filtros')}
              className={`px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                tab === 'filtros'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Filtros FHL (Tabla A) ({filtros.length})
            </button>
            <button
              type="button"
              id="tab-vehiculos"
              role="tab"
              aria-selected={tab === 'vehiculos'}
              aria-controls="panel-vehiculos"
              tabIndex={tab === 'vehiculos' ? 0 : -1}
              ref={(el) => {
                tabRefs.current.vehiculos = el;
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                  e.preventDefault();
                  irATab('filtros');
                  tabRefs.current.filtros?.focus();
                }
              }}
              onClick={() => irATab('vehiculos')}
              className={`px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                tab === 'vehiculos'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Vehículos (Tabla B) ({vehiculos.length})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {tab === 'filtros' && (
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md text-xs" role="group" aria-label="Filtrar por visibilidad en web">
                <button
                  type="button"
                  onClick={() => navegarQuery({ visibilidad: null, pagina: null })}
                  aria-pressed={filtroVisibilidad === 'todas'}
                  className={`px-2.5 py-1.5 min-h-[32px] rounded-md font-bold transition-all cursor-pointer ${
                    filtroVisibilidad === 'todas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => navegarQuery({ visibilidad: 'visibles', pagina: null })}
                  aria-pressed={filtroVisibilidad === 'visibles'}
                  className={`px-2.5 py-1.5 min-h-[32px] rounded-md font-bold transition-all cursor-pointer ${
                    filtroVisibilidad === 'visibles' ? 'bg-white text-green-800 shadow-xs' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Visibles en Web
                </button>
                <button
                  type="button"
                  onClick={() => navegarQuery({ visibilidad: 'ocultas', pagina: null })}
                  aria-pressed={filtroVisibilidad === 'ocultas'}
                  className={`px-2.5 py-1.5 min-h-[32px] rounded-md font-bold transition-all cursor-pointer ${
                    filtroVisibilidad === 'ocultas' ? 'bg-white text-amber-800 shadow-xs' : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  Ocultos
                </button>
              </div>
            )}

            {/* Toggle Papelera */}
            <button
              type="button"
              aria-pressed={verEliminados}
              onClick={() => navegarQuery({ papelera: !verEliminados ? '1' : null, pagina: null })}
              className={`text-xs font-bold px-3 py-1.5 min-h-[36px] rounded-md border transition-all flex items-center gap-1.5 cursor-pointer ${
                verEliminados
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
              </svg>
              <span>{verEliminados ? 'Viendo Papelera' : 'Ver Papelera'}</span>
            </button>
          </div>
        </div>

        {/* Buscador */}
        <div className="relative">
          <label htmlFor="productos-busqueda" className="sr-only">
            {tab === 'filtros'
              ? 'Buscar por código FHL, equivalencias, medidas o aplicación'
              : 'Buscar por marca, modelo, versión o código de filtro asociado'}
          </label>
          <svg
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            id="productos-busqueda"
            type="search"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value);
              if (paginaSolicitada > 1) navegarQuery({ pagina: null }, 'replace');
            }}
            placeholder={
              tab === 'filtros'
                ? 'Buscar por código FHL, equivalencias, medidas o aplicación...'
                : 'Buscar por marca, modelo, versión o código de filtro asociado...'
            }
            className="w-full pl-10 pr-4 py-2.5 min-h-[40px] bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* TABLA DE FILTROS (TABLA A) */}
      {tab === 'filtros' && (
        <div
          id="panel-filtros"
          role="tabpanel"
          aria-labelledby="tab-filtros"
          className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider">
                <tr>
                  <th scope="col" className="px-3 py-3 w-28">Código FHL</th>
                  <th scope="col" className="px-3 py-3 w-44">Equivalencias OEM</th>
                  <th scope="col" className="px-3 py-3 w-28">Dimensiones</th>
                  <th scope="col" className="px-3 py-3">Aplicación</th>
                  <th scope="col" className="px-3 py-3 w-44 text-right">Precios en Listas</th>
                  <th scope="col" className="px-3 py-3 w-24 text-center">En Catálogo</th>
                  <th scope="col" className="px-3 py-3 w-16 text-center">Fotos</th>
                  <th scope="col" className="px-3 py-3 pr-4 w-24 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* Fila nuevo filtro */}
                {editandoFiltroId === 'nuevo' && (
                  <Fragment key="nuevo-filtro">
                    <tr className="bg-blue-50/60">
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label="Código FHL del nuevo filtro"
                          placeholder="Ej: FHL-001"
                          value={filtroForm.codigo_fhl || ''}
                          onChange={(e) => setFiltroForm({ ...filtroForm, codigo_fhl: e.target.value })}
                          className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold text-blue-900 bg-white placeholder:text-slate-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label="Equivalencias OEM del nuevo filtro"
                          placeholder="Equivalencias..."
                          value={filtroForm.equivalencias || ''}
                          onChange={(e) => setFiltroForm({ ...filtroForm, equivalencias: e.target.value })}
                          className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label="Dimensiones del nuevo filtro"
                          placeholder="Largo: 200..."
                          value={filtroForm.dimensiones || ''}
                          onChange={(e) => setFiltroForm({ ...filtroForm, dimensiones: e.target.value })}
                          className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          aria-label="Aplicación del nuevo filtro"
                          placeholder="Aplicación..."
                          value={filtroForm.descripcion_aplicacion || ''}
                          onChange={(e) => setFiltroForm({ ...filtroForm, descripcion_aplicacion: e.target.value })}
                          className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                        />
                      </td>
                      <td className="p-2 text-right">
                        <span className="text-[11px] font-bold text-blue-900 bg-blue-100/80 px-2 py-1 rounded border border-blue-200 inline-block">
                          Tarifas abajo
                        </span>
                      </td>
                      <td className="p-2 text-center">
                        <select
                          aria-label="Visibilidad en catálogo del nuevo filtro"
                          value={filtroForm.activo !== false ? 'si' : 'no'}
                          onChange={(e) => setFiltroForm({ ...filtroForm, activo: e.target.value === 'si' })}
                          className="min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-[11px] font-bold text-slate-800"
                        >
                          <option value="si">Visible</option>
                          <option value="no">Oculto</option>
                        </select>
                      </td>
                      <td className="p-2 text-center text-slate-500 italic text-[11px]">
                        —
                      </td>
                      <td className="p-2 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={guardarFiltro}
                          disabled={guardando}
                          className="px-2.5 py-1.5 min-h-[34px] bg-green-700 hover:bg-green-800 text-white rounded font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          {guardando ? '...' : 'Crear'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoFiltroId(null);
                            setCodigoOriginal(null);
                            setFiltroForm({});
                            setPreciosForm({});
                          }}
                          className="px-2.5 py-1.5 min-h-[34px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </td>
                    </tr>

                    <tr className="bg-blue-50/50 border-b border-blue-200">
                      <td colSpan={8} className="p-3">
                        <div className="bg-white border border-blue-200 rounded-lg p-3 shadow-xs">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5 pb-2 border-b border-slate-100">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
                                Tarifas de este Filtro por Lista de Precios
                              </span>
                              <span className="text-[11px] text-slate-600 font-medium">
                                ({listasActivas.filter((l) => l.tipo_ajuste !== 'porcentaje').length} lista(s) manual(es)
                                {listasActivas.some((l) => l.tipo_ajuste === 'porcentaje')
                                  ? ` y ${listasActivas.filter((l) => l.tipo_ajuste === 'porcentaje').length} automática(s)`
                                  : ''})
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const baseLista =
                                  listasActivas.find((l) => l.nombre.toLowerCase().includes('base')) ||
                                  listasActivas.find((l) => l.tipo_ajuste !== 'porcentaje') ||
                                  listasActivas[0];
                                const precioBase = baseLista ? preciosForm[baseLista.id] || 0 : 0;
                                const nuevoPrecios: Record<string, number> = { ...preciosForm };
                                listasActivas.forEach((l) => {
                                  if (l.tipo_ajuste !== 'porcentaje') {
                                    nuevoPrecios[l.id] = precioBase;
                                  }
                                });
                                setPreciosForm(nuevoPrecios);
                              }}
                              className="text-[11px] font-bold text-blue-800 hover:text-blue-950 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 min-h-[34px] rounded border border-blue-200 transition-colors cursor-pointer w-fit"
                            >
                              Copiar precio Base a listas manuales
                            </button>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {(() => {
                              const baseLista =
                                listasActivas.find((l) => l.nombre.toLowerCase().includes('base')) ||
                                listasActivas.find((l) => l.tipo_ajuste !== 'porcentaje') ||
                                listasActivas[0];
                              const precioBaseRef = baseLista ? Number(preciosForm[baseLista.id] || 0) : 0;
                              return listasActivas.map((lista) => {
                                const esBase = lista.nombre.toLowerCase().includes('base');
                                const esPorcentaje = lista.tipo_ajuste === 'porcentaje';
                                const precioCalculado = precioBaseRef * (1 + Number(lista.porcentaje || 0) / 100);
                                const inputId = `precio-nuevo-${lista.id}`;
                                return (
                                  <div
                                    key={lista.id}
                                    className={`p-2 rounded border transition-colors ${
                                      esBase
                                        ? 'bg-amber-50/60 border-amber-300'
                                        : esPorcentaje
                                        ? 'bg-blue-50/40 border-blue-200'
                                        : 'bg-slate-50 border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1 mb-1">
                                      {esPorcentaje ? (
                                        <span className="text-[11px] font-black uppercase text-slate-700 truncate" title={lista.nombre}>
                                          {lista.nombre}
                                        </span>
                                      ) : (
                                        <label htmlFor={inputId} className="text-[11px] font-black uppercase text-slate-700 truncate" title={lista.nombre}>
                                          {lista.nombre}
                                        </label>
                                      )}
                                      {lista.es_predeterminada && (
                                        <span className="text-[10px] font-black uppercase bg-blue-100 text-blue-900 px-1 rounded shrink-0">
                                          Predet.
                                        </span>
                                      )}
                                      {esBase && (
                                        <span className="text-[10px] font-black uppercase bg-amber-200 text-amber-900 px-1 rounded shrink-0">
                                          Base
                                        </span>
                                      )}
                                    </div>
                                    {esPorcentaje ? (
                                      <div className="w-full px-2 py-1.5 min-h-[32px] bg-white/80 border border-blue-200 rounded text-xs font-mono font-bold text-blue-900 flex items-center justify-between gap-1">
                                        <span className="text-[10px] font-sans text-blue-800">
                                          {Number(lista.porcentaje) >= 0 ? `+${lista.porcentaje}%` : `${lista.porcentaje}%`}
                                        </span>
                                        <span>${precioCalculado.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                      </div>
                                    ) : (
                                      <div className="relative">
                                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 font-mono text-xs" aria-hidden="true">$</span>
                                        <input
                                          id={inputId}
                                          type="number"
                                          step="0.01"
                                          min="0"
                                          value={preciosForm[lista.id] ?? ''}
                                          onChange={(e) => {
                                            const val = parseFloat(e.target.value) || 0;
                                            setPreciosForm((prev) => ({ ...prev, [lista.id]: val }));
                                          }}
                                          className="w-full pl-6 pr-2 py-1 min-h-[34px] bg-white border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-right focus:border-blue-500 focus:outline-none"
                                          placeholder="0.00"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </td>
                    </tr>
                  </Fragment>
                )}

                {cargando ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-600">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-4 w-4 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                        <span>Cargando catálogo de filtros...</span>
                      </div>
                    </td>
                  </tr>
                ) : itemsFiltroPaginados.length === 0 && editandoFiltroId !== 'nuevo' ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-600">
                      No se encontraron filtros.
                    </td>
                  </tr>
                ) : (
                  itemsFiltroPaginados.map((f) => {
                    const esEditando = editandoFiltroId === f.id;
                    const fotos = parseImagenes(f.imagen_url);
                    const esVisible = f.activo !== false;

                    if (esEditando) {
                      return (
                        <Fragment key={f.id}>
                          <tr className="bg-amber-50/60">
                            <td className="p-2">
                              <input
                                type="text"
                                aria-label="Código FHL"
                                value={filtroForm.codigo_fhl || ''}
                                onChange={(e) => setFiltroForm({ ...filtroForm, codigo_fhl: e.target.value })}
                                className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold text-blue-900 bg-white placeholder:text-slate-500"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                aria-label="Equivalencias OEM"
                                value={filtroForm.equivalencias || ''}
                                onChange={(e) => setFiltroForm({ ...filtroForm, equivalencias: e.target.value })}
                                className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                aria-label="Dimensiones"
                                value={filtroForm.dimensiones || ''}
                                onChange={(e) => setFiltroForm({ ...filtroForm, dimensiones: e.target.value })}
                                className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                              />
                            </td>
                            <td className="p-2">
                              <input
                                type="text"
                                aria-label="Aplicación"
                                value={filtroForm.descripcion_aplicacion || ''}
                                onChange={(e) => setFiltroForm({ ...filtroForm, descripcion_aplicacion: e.target.value })}
                                className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                              />
                            </td>
                            <td className="p-2 text-right">
                              <span className="text-[11px] font-bold text-amber-900 bg-amber-100 px-2 py-1 rounded border border-amber-300 inline-block">
                                Tarifas abajo
                              </span>
                            </td>
                            <td className="p-2 text-center">
                              <select
                                aria-label="Visibilidad en catálogo"
                                value={filtroForm.activo !== false ? 'si' : 'no'}
                                onChange={(e) => setFiltroForm({ ...filtroForm, activo: e.target.value === 'si' })}
                                className="min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-[11px] font-bold text-slate-800"
                              >
                                <option value="si">Visible</option>
                                <option value="no">Oculto</option>
                              </select>
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => setUploaderFiltro({ id: f.id, codigo: f.codigo_fhl, imagenes: fotos })}
                                className="text-[11px] bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold px-2.5 py-1.5 min-h-[34px] rounded border border-blue-200 cursor-pointer"
                              >
                                Fotos ({fotos.length})
                              </button>
                            </td>
                            <td className="p-2 text-right space-x-1 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={guardarFiltro}
                                disabled={guardando}
                                className="px-2.5 py-1.5 min-h-[34px] bg-blue-900 hover:bg-blue-800 text-white rounded font-bold text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                {guardando ? '...' : 'Guardar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoFiltroId(null);
                                  setCodigoOriginal(null);
                                  setFiltroForm({});
                                  setPreciosForm({});
                                }}
                                className="px-2.5 py-1.5 min-h-[34px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </td>
                          </tr>

                          <tr className="bg-amber-50/40 border-b border-amber-200">
                            <td colSpan={8} className="p-3">
                              <div className="bg-white border border-amber-300 rounded-lg p-3 shadow-xs">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2.5 pb-2 border-b border-slate-100">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-xs font-black text-slate-800 uppercase tracking-wide">
                                      Tarifas de {f.codigo_fhl} por Lista de Precios
                                    </span>
                                    <span className="text-[11px] text-slate-600 font-medium">
                                      ({listasActivas.filter((l) => l.tipo_ajuste !== 'porcentaje').length} lista(s) manual(es)
                                      {listasActivas.some((l) => l.tipo_ajuste === 'porcentaje')
                                        ? ` y ${listasActivas.filter((l) => l.tipo_ajuste === 'porcentaje').length} automática(s)`
                                        : ''})
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const baseLista =
                                        listasActivas.find((l) => l.nombre.toLowerCase().includes('base')) ||
                                        listasActivas.find((l) => l.tipo_ajuste !== 'porcentaje') ||
                                        listasActivas[0];
                                      const precioBase = baseLista ? preciosForm[baseLista.id] || 0 : 0;
                                      const nuevoPrecios: Record<string, number> = { ...preciosForm };
                                      listasActivas.forEach((l) => {
                                        if (l.tipo_ajuste !== 'porcentaje') {
                                          nuevoPrecios[l.id] = precioBase;
                                        }
                                      });
                                      setPreciosForm(nuevoPrecios);
                                    }}
                                    className="text-[11px] font-bold text-amber-900 hover:text-amber-950 bg-amber-50 hover:bg-amber-100 px-2.5 py-1.5 min-h-[34px] rounded border border-amber-200 transition-colors cursor-pointer w-fit"
                                  >
                                    Copiar precio Base a listas manuales
                                  </button>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                                  {(() => {
                                    const baseLista =
                                      listasActivas.find((l) => l.nombre.toLowerCase().includes('base')) ||
                                      listasActivas.find((l) => l.tipo_ajuste !== 'porcentaje') ||
                                      listasActivas[0];
                                    const precioBaseRef = baseLista ? Number(preciosForm[baseLista.id] || 0) : 0;
                                    return listasActivas.map((lista) => {
                                      const esBase = lista.nombre.toLowerCase().includes('base');
                                      const esPorcentaje = lista.tipo_ajuste === 'porcentaje';
                                      const precioCalculado = precioBaseRef * (1 + Number(lista.porcentaje || 0) / 100);
                                      const inputId = `precio-edit-${f.id}-${lista.id}`;
                                      return (
                                        <div
                                          key={lista.id}
                                          className={`p-2 rounded border transition-colors ${
                                            esBase
                                              ? 'bg-amber-50/80 border-amber-400'
                                              : esPorcentaje
                                              ? 'bg-blue-50/40 border-blue-200'
                                              : 'bg-slate-50 border-slate-200'
                                          }`}
                                        >
                                          <div className="flex items-center justify-between gap-1 mb-1">
                                            {esPorcentaje ? (
                                              <span className="text-[11px] font-black uppercase text-slate-700 truncate" title={lista.nombre}>
                                                {lista.nombre}
                                              </span>
                                            ) : (
                                              <label htmlFor={inputId} className="text-[11px] font-black uppercase text-slate-700 truncate" title={lista.nombre}>
                                                {lista.nombre}
                                              </label>
                                            )}
                                            {lista.es_predeterminada && (
                                              <span className="text-[10px] font-black uppercase bg-blue-100 text-blue-900 px-1 rounded shrink-0">
                                                Predet.
                                              </span>
                                            )}
                                            {esBase && (
                                              <span className="text-[10px] font-black uppercase bg-amber-200 text-amber-900 px-1 rounded shrink-0">
                                                Base
                                              </span>
                                            )}
                                          </div>
                                          {esPorcentaje ? (
                                            <div className="w-full px-2 py-1.5 min-h-[32px] bg-white/80 border border-blue-200 rounded text-xs font-mono font-bold text-blue-900 flex items-center justify-between gap-1">
                                              <span className="text-[10px] font-sans text-blue-800">
                                                {Number(lista.porcentaje) >= 0 ? `+${lista.porcentaje}%` : `${lista.porcentaje}%`}
                                              </span>
                                              <span>${precioCalculado.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                            </div>
                                          ) : (
                                            <div className="relative">
                                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 font-mono text-xs" aria-hidden="true">$</span>
                                              <input
                                                id={inputId}
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={preciosForm[lista.id] ?? ''}
                                                onChange={(e) => {
                                                  const val = parseFloat(e.target.value) || 0;
                                                  setPreciosForm((prev) => ({ ...prev, [lista.id]: val }));
                                                }}
                                                className="w-full pl-6 pr-2 py-1 min-h-[34px] bg-white border border-slate-300 rounded text-xs font-mono font-bold text-slate-900 text-right focus:border-amber-500 focus:outline-none"
                                                placeholder="0.00"
                                              />
                                            </div>
                                          )}
                                        </div>
                                      );
                                    });
                                  })()}
                                </div>
                              </div>
                            </td>
                          </tr>
                        </Fragment>
                      );
                    }

                    return (
                      <tr key={f.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3.5 font-bold text-blue-900">
                          {f.codigo_fhl}
                        </td>
                        <td className="p-3.5 text-slate-600 truncate max-w-xs" title={f.equivalencias || ''}>
                          {f.equivalencias || '—'}
                        </td>
                        <td className="p-3.5 text-slate-600 font-mono text-[11px]">
                          {f.dimensiones || '—'}
                        </td>
                        <td className="p-3.5 text-slate-600 truncate max-w-xs" title={f.descripcion_aplicacion || ''}>
                          {f.descripcion_aplicacion || '—'}
                        </td>
                        <td className="p-3.5 text-right">
                          {(() => {
                            const codUpper = f.codigo_fhl.trim().toUpperCase();
                            const preciosFiltro = preciosPorFiltro[codUpper] || {};
                            const baseLista =
                              listasActivas.find((l) => l.nombre.toLowerCase().includes('base')) ||
                              listasActivas.find((l) => l.tipo_ajuste !== 'porcentaje') ||
                              listasActivas[0];
                            const precioBaseRef = Number(
                              (baseLista ? preciosFiltro[baseLista.id] : undefined) ?? f.precio ?? 0
                            );
                            const resolverPrecioLista = (l: typeof listasActivas[number]) => {
                              const raw = preciosFiltro[l.id];
                              if (raw !== undefined && raw > 0) return Number(raw);
                              if (l.tipo_ajuste === 'porcentaje' && precioBaseRef > 0) {
                                return precioBaseRef * (1 + Number(l.porcentaje || 0) / 100);
                              }
                              return Number(raw ?? 0);
                            };
                            const listaPredet = listasActivas.find((l) => l.es_predeterminada) || listasActivas[0];
                            const precioPredet = listaPredet ? resolverPrecioLista(listaPredet) : Number(f.precio ?? 0);
                            const tieneCero =
                              listasActivas.length > 0 &&
                              listasActivas.some(
                                (l) => l.tipo_ajuste !== 'porcentaje' && resolverPrecioLista(l) <= 0
                              );

                            return (
                              <div className="flex flex-col items-end gap-0.5">
                                <div className="font-mono font-black text-slate-900 text-xs sm:text-sm">
                                  {Number(precioPredet) > 0 ? (
                                    `$${Number(precioPredet).toLocaleString('es-AR', {
                                      minimumFractionDigits: 2,
                                    })}`
                                  ) : (
                                    <span className="text-slate-500 font-normal italic">Sin precio</span>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-600 font-medium">
                                  {listaPredet?.nombre || 'Predeterminada'}
                                </span>
                                {listasActivas.length > 1 && (
                                  <div className="flex items-center justify-end gap-1 flex-wrap mt-0.5 max-w-[190px]">
                                    {listasActivas
                                      .filter((l) => l.id !== listaPredet?.id)
                                      .map((l) => {
                                        const p = resolverPrecioLista(l);
                                        const abrev = l.nombre
                                          .replace(/mayorista/i, 'May.')
                                          .replace(/comercio/i, 'Com.');
                                        return (
                                          <span
                                            key={l.id}
                                            title={`${l.nombre}: $${Number(p).toLocaleString('es-AR')}`}
                                            className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-bold leading-none ${
                                              p > 0
                                                ? 'bg-slate-100 text-slate-700'
                                                : 'bg-amber-100 text-amber-900'
                                            }`}
                                          >
                                            {abrev}: {p > 0 ? `$${Math.round(p)}` : '$0'}
                                          </span>
                                        );
                                      })}
                                    {tieneCero && (
                                      <span
                                        className="text-[11px] font-bold text-amber-900 bg-amber-100 px-1.5 py-0.5 rounded border border-amber-200"
                                        title="Contiene al menos una lista manual con precio $0"
                                      >
                                        Faltan precios
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleActivo(f)}
                            aria-label={`Cambiar visibilidad de ${f.codigo_fhl} (actual: ${esVisible ? 'Visible' : 'Oculto'})`}
                            className={`px-2.5 py-1 min-h-[32px] rounded-full text-[11px] font-black uppercase transition-all cursor-pointer ${
                              esVisible
                                ? 'bg-green-100 text-green-800 hover:bg-green-200'
                                : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                            }`}
                            title="Hacé click para cambiar la visibilidad en el catálogo web público"
                          >
                            {esVisible ? 'Visible' : 'Oculto'}
                          </button>
                        </td>
                        <td className="p-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setUploaderFiltro({ id: f.id, codigo: f.codigo_fhl, imagenes: fotos })}
                            aria-label={`Gestionar fotos de ${f.codigo_fhl} (${fotos.length} foto(s))`}
                            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1 min-h-[36px] min-w-[44px] rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-blue-100 text-slate-800 hover:text-blue-900 transition-colors border border-slate-200 cursor-pointer"
                            title="Gestionar fotos de este filtro"
                          >
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                              <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                              <circle cx="8.5" cy="8.5" r="1.5" />
                              <polyline points="21 15 16 10 5 21" />
                            </svg>
                            <span>{fotos.length}</span>
                          </button>
                        </td>
                        <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                          {!verEliminados ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoFiltroId(f.id);
                                  setCodigoOriginal(f.codigo_fhl);
                                  const codUpper = f.codigo_fhl.trim().toUpperCase();
                                  const preciosActuales: Record<string, number> = {};
                                  listasActivas.forEach((l) => {
                                    preciosActuales[l.id] = preciosPorFiltro[codUpper]?.[l.id] ?? 0;
                                  });
                                  setPreciosForm(preciosActuales);
                                  setFiltroForm({
                                    codigo_fhl: f.codigo_fhl,
                                    equivalencias: f.equivalencias,
                                    dimensiones: f.dimensiones,
                                    descripcion_aplicacion: f.descripcion_aplicacion,
                                    precio: f.precio || 0,
                                    activo: f.activo !== false,
                                  });
                                }}
                                aria-label={`Editar filtro ${f.codigo_fhl}`}
                                className="text-blue-700 hover:text-blue-900 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-blue-50 cursor-pointer"
                                title="Editar filtro"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(f.id, 'Tabla A', f.codigo_fhl)}
                                aria-label={`Mover filtro ${f.codigo_fhl} a papelera`}
                                className="text-red-700 hover:text-red-900 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-red-50 cursor-pointer"
                                title="Mover a papelera"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                                </svg>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRestaurar(f.id, 'Tabla A')}
                                className="text-xs bg-green-700 hover:bg-green-800 text-white font-bold px-2.5 py-1 min-h-[32px] rounded cursor-pointer"
                              >
                                Restaurar
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePurgarDefinitivo(f.id, 'Tabla A', f.codigo_fhl)}
                                className="text-xs bg-red-700 hover:bg-red-800 text-white font-bold px-2.5 py-1 min-h-[32px] rounded cursor-pointer"
                              >
                                Purgar
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginador */}
          {totalPaginas > 1 && (
            <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Mostrando {(pagina - 1) * porPagina + 1} a {Math.min(pagina * porPagina, totalItems)} de {totalItems} filtros
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(1, pagina - 1);
                    navegarQuery({ pagina: next <= 1 ? null : next });
                  }}
                  disabled={pagina === 1}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded disabled:opacity-40 font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  Anterior
                </button>
                <span className="px-2 font-semibold">
                  {pagina} / {totalPaginas}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(totalPaginas, pagina + 1);
                    navegarQuery({ pagina: next <= 1 ? null : next });
                  }}
                  disabled={pagina === totalPaginas}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded disabled:opacity-40 font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TABLA DE VEHÍCULOS (TABLA B) */}
      {tab === 'vehiculos' && (
        <div
          id="panel-vehiculos"
          role="tabpanel"
          aria-labelledby="tab-vehiculos"
          className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase tracking-wider">
                <tr>
                  <th scope="col" className="p-3.5 w-40">Marca</th>
                  <th scope="col" className="p-3.5 w-48">Modelo</th>
                  <th scope="col" className="p-3.5">Versión / Motor</th>
                  <th scope="col" className="p-3.5 w-28">Año</th>
                  <th scope="col" className="p-3.5 w-40">Filtro Asociado</th>
                  <th scope="col" className="p-3.5 w-32 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* Fila nuevo vehículo */}
                {editandoVehiculoId === 'nuevo' && (
                  <tr className="bg-blue-50/60">
                    <td className="p-2.5">
                      <input
                        type="text"
                        aria-label="Marca del nuevo vehículo"
                        placeholder="Ej: FORD"
                        value={vehiculoForm.marca || ''}
                        onChange={(e) => setVehiculoForm({ ...vehiculoForm, marca: e.target.value })}
                        className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold text-slate-900 bg-white placeholder:text-slate-500"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        aria-label="Modelo del nuevo vehículo"
                        placeholder="Ej: FOCUS"
                        value={vehiculoForm.modelo || ''}
                        onChange={(e) => setVehiculoForm({ ...vehiculoForm, modelo: e.target.value })}
                        className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        aria-label="Versión del nuevo vehículo"
                        placeholder="Ej: 2.0 16V"
                        value={vehiculoForm.version || ''}
                        onChange={(e) => setVehiculoForm({ ...vehiculoForm, version: e.target.value })}
                        className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        aria-label="Año del nuevo vehículo"
                        placeholder="Ej: 2012 ->"
                        value={vehiculoForm.año || ''}
                        onChange={(e) => setVehiculoForm({ ...vehiculoForm, año: e.target.value })}
                        className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                      />
                    </td>
                    <td className="p-2.5">
                      <input
                        type="text"
                        aria-label="Filtro asociado al nuevo vehículo"
                        placeholder="Ej: FHL-001"
                        value={vehiculoForm.filtro_asociado || ''}
                        onChange={(e) => setVehiculoForm({ ...vehiculoForm, filtro_asociado: e.target.value })}
                        className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold text-blue-900 bg-white placeholder:text-slate-500"
                      />
                    </td>
                    <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={guardarVehiculo}
                        disabled={guardando}
                        className="px-2.5 py-1.5 min-h-[34px] bg-green-700 hover:bg-green-800 text-white rounded font-bold text-[11px] cursor-pointer disabled:opacity-50"
                      >
                        {guardando ? '...' : 'Crear'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditandoVehiculoId(null);
                          setVehiculoForm({});
                        }}
                        className="px-2.5 py-1.5 min-h-[34px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </td>
                  </tr>
                )}

                {cargando ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-600">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-4 w-4 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                        <span>Cargando tabla de vehículos...</span>
                      </div>
                    </td>
                  </tr>
                ) : itemsVehiculoPaginados.length === 0 && editandoVehiculoId !== 'nuevo' ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-600">
                      No se encontraron vehículos.
                    </td>
                  </tr>
                ) : (
                  itemsVehiculoPaginados.map((v) => {
                    const idVal = v.id || 0;
                    const esEditando = editandoVehiculoId === idVal;

                    if (esEditando) {
                      return (
                        <tr key={idVal} className="bg-amber-50/60">
                          <td className="p-2.5">
                            <input
                              type="text"
                              aria-label="Marca"
                              value={vehiculoForm.marca || ''}
                              onChange={(e) => setVehiculoForm({ ...vehiculoForm, marca: e.target.value })}
                              className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold bg-white text-slate-900 placeholder:text-slate-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              aria-label="Modelo"
                              value={vehiculoForm.modelo || ''}
                              onChange={(e) => setVehiculoForm({ ...vehiculoForm, modelo: e.target.value })}
                              className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              aria-label="Versión"
                              value={vehiculoForm.version || ''}
                              onChange={(e) => setVehiculoForm({ ...vehiculoForm, version: e.target.value })}
                              className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              aria-label="Año"
                              value={vehiculoForm.año || ''}
                              onChange={(e) => setVehiculoForm({ ...vehiculoForm, año: e.target.value })}
                              className="w-full min-h-[34px] border border-slate-300 rounded px-2 py-1 bg-white text-slate-900 placeholder:text-slate-500"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="text"
                              aria-label="Filtro asociado"
                              value={vehiculoForm.filtro_asociado || ''}
                              onChange={(e) => setVehiculoForm({ ...vehiculoForm, filtro_asociado: e.target.value })}
                              className="w-full min-h-[34px] border border-blue-300 rounded px-2 py-1 font-bold text-blue-900 bg-white placeholder:text-slate-500"
                            />
                          </td>
                          <td className="p-2.5 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={guardarVehiculo}
                              disabled={guardando}
                              className="px-2.5 py-1.5 min-h-[34px] bg-blue-900 hover:bg-blue-800 text-white rounded font-bold text-[11px] cursor-pointer disabled:opacity-50"
                            >
                              {guardando ? '...' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditandoVehiculoId(null);
                                setVehiculoForm({});
                              }}
                              className="px-2.5 py-1.5 min-h-[34px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded font-bold text-[11px] cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={idVal} className="hover:bg-slate-50/70 transition-colors">
                        <td className="p-3.5 font-bold text-slate-900">
                          {v.marca}
                        </td>
                        <td className="p-3.5 font-medium text-slate-800">
                          {v.modelo}
                        </td>
                        <td className="p-3.5 text-slate-600">
                          {v.version || '—'}
                        </td>
                        <td className="p-3.5 text-slate-600 font-mono text-[11px]">
                          {v.año || '—'}
                        </td>
                        <td className="p-3.5 font-bold text-blue-900">
                          {v.filtro_asociado}
                        </td>
                        <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                          {!verEliminados ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditandoVehiculoId(idVal);
                                  setVehiculoForm({
                                    marca: v.marca,
                                    modelo: v.modelo,
                                    version: v.version,
                                    año: v.año,
                                    filtro_asociado: v.filtro_asociado,
                                  });
                                }}
                                aria-label={`Editar vehículo ${v.marca} ${v.modelo}`}
                                className="text-blue-700 hover:text-blue-900 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-blue-50 cursor-pointer"
                                title="Editar vehículo"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(idVal, 'Tabla B', `${v.marca} ${v.modelo}`)}
                                aria-label={`Mover vehículo ${v.marca} ${v.modelo} a papelera`}
                                className="text-red-700 hover:text-red-900 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-red-50 cursor-pointer"
                                title="Mover a papelera"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                                </svg>
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleRestaurar(idVal, 'Tabla B')}
                                className="text-xs bg-green-700 hover:bg-green-800 text-white font-bold px-2.5 py-1 min-h-[32px] rounded cursor-pointer"
                              >
                                Restaurar
                              </button>
                              <button
                                type="button"
                                onClick={() => handlePurgarDefinitivo(idVal, 'Tabla B', `${v.marca} ${v.modelo}`)}
                                className="text-xs bg-red-700 hover:bg-red-800 text-white font-bold px-2.5 py-1 min-h-[32px] rounded cursor-pointer"
                              >
                                Purgar
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Paginador */}
          {totalPaginas > 1 && (
            <div className="p-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>
                Mostrando {(pagina - 1) * porPagina + 1} a {Math.min(pagina * porPagina, totalItems)} de {totalItems} vehículos
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.max(1, pagina - 1);
                    navegarQuery({ pagina: next <= 1 ? null : next });
                  }}
                  disabled={pagina === 1}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded disabled:opacity-40 font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  Anterior
                </button>
                <span className="px-2 font-semibold">
                  {pagina} / {totalPaginas}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = Math.min(totalPaginas, pagina + 1);
                    navegarQuery({ pagina: next <= 1 ? null : next });
                  }}
                  disabled={pagina === totalPaginas}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded disabled:opacity-40 font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  Siguiente
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {dialogo}

      {/* Modal de Carga de Imágenes */}
      {uploaderFiltro && (
        <ImagenUploader
          codigoFhl={uploaderFiltro.codigo}
          imagenes={uploaderFiltro.imagenes}
          onGuardar={handleGuardarImagenes}
          onCerrar={() => setUploaderFiltro(null)}
        />
      )}

      {/* Modal de Importación Excel/CSV */}
      {modalImportar && (
        <ImportadorExcel
          tipo={modalImportar}
          onFinalizado={() => {
            if (modalImportar === 'filtros') cargarFiltros();
            else cargarVehiculos();
          }}
          onCerrar={() => navegarQuery({ importar: null })}
        />
      )}

    </div>
  );
}

export default function ProductosAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs font-semibold text-slate-600">
          Cargando catálogo de productos...
        </div>
      }
    >
      <ProductosAdminContenido />
    </Suspense>
  );
}
