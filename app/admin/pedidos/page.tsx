'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { construirUrlQuery, urlActualConQuery, type QueryParamValue } from '@/lib/url-state';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import { formatearCodigo } from '@/lib/codigos';
import { calcularResumenCuentaCliente } from '@/lib/cuentas-corrientes';
import type { Pedido, EstadoPedido, Pago, MovimientoSaldo, EstadoPagoPedido } from '@/lib/types';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';

const ESTADOS_PEDIDO_VALIDOS: (EstadoPedido | 'todos')[] = [
  'todos',
  'pendiente',
  'confirmado',
  'entregado',
  'cancelado',
];
type FiltroPagoPedido = 'todos' | 'con_deuda' | 'saldados';
const FILTROS_PAGO_VALIDOS: FiltroPagoPedido[] = ['todos', 'con_deuda', 'saldados'];

function PedidosAdminContenido() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const estadoParam = searchParams.get('estado') as EstadoPedido | 'todos' | null;
  const filtroEstado: EstadoPedido | 'todos' =
    estadoParam && ESTADOS_PEDIDO_VALIDOS.includes(estadoParam) ? estadoParam : 'todos';

  const pagoParam = searchParams.get('pago') as FiltroPagoPedido | null;
  const filtroPago: FiltroPagoPedido =
    pagoParam && FILTROS_PAGO_VALIDOS.includes(pagoParam) ? pagoParam : 'todos';

  const verEliminados = searchParams.get('papelera') === '1';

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

  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [fifoPorPedidoMap, setFifoPorPedidoMap] = useState<Map<string, { pagado: number; deuda: number; estadoPago: EstadoPagoPedido }>>(new Map());
  const [cargando, setCargando] = useState(true);
  const [errorPagina, setErrorPagina] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const { confirmar, dialogo } = useConfirmDialog();

  const cargarPedidos = useCallback(async () => {
    setCargando(true);
    setErrorPagina(null);
    try {
      const [todosPeds, todosPagos, todosMovs] = await Promise.all([
        fetchAllRows<Pedido>('pedidos', {
          select: '*, cliente:clientes(*), items:items_pedido(*)',
          orderBy: 'created_at',
          ascending: false,
        }),
        fetchAllRows<Pago>('pagos'),
        fetchAllRows<MovimientoSaldo>('movimientos_saldo'),
      ]);

      setPedidos(todosPeds);

      // Calcular estado FIFO para cada cliente
      const clientesIds = new Set(todosPeds.map((p) => p.cliente_id).filter(Boolean));
      const mapaFIFO = new Map<string, { pagado: number; deuda: number; estadoPago: EstadoPagoPedido }>();

      for (const cid of clientesIds) {
        const pedsCli = todosPeds.filter((p) => p.cliente_id === cid);
        const pagosCli = todosPagos.filter((p) => p.cliente_id === cid);
        const movsCli = todosMovs.filter((m) => m.cliente_id === cid);

        const resumen = calcularResumenCuentaCliente({
          pedidos: pedsCli,
          pagos: pagosCli,
          movimientosSaldo: movsCli,
        });

        for (const pFIFO of resumen.pedidosConEstadoFIFO) {
          mapaFIFO.set(pFIFO.id, {
            pagado: pFIFO.totalAbonadoFIFO,
            deuda: pFIFO.deudaRestanteFIFO,
            estadoPago: pFIFO.estadoPagoFIFO,
          });
        }
      }

      setFifoPorPedidoMap(mapaFIFO);
    } catch (err: unknown) {
      console.error('Error al cargar pedidos:', err);
      const msg = err instanceof Error ? err.message : 'No se pudieron cargar los pedidos.';
      setErrorPagina(msg);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let cancelado = false;
    Promise.resolve().then(() => {
      if (!cancelado) void cargarPedidos();
    });
    return () => {
      cancelado = true;
    };
  }, [cargarPedidos]);

  // Acciones de papelera y borrado
  const handleSoftDelete = async (p: Pedido) => {
    const ok = await confirmar({
      titulo: 'Mover pedido a papelera',
      mensaje: `¿Mover a papelera el Pedido #${formatearCodigo(p.numero_secuencial, p.created_at)}?`,
      confirmarTexto: 'Mover a papelera',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    const { error } = await supabase.from('pedidos').update({ eliminado: true }).eq('id', p.id);
    if (error) {
      setErrorPagina(`No se pudo mover a papelera el pedido: ${error.message}`);
      return;
    }
    await cargarPedidos();
  };

  const handleRestaurar = async (p: Pedido) => {
    setErrorPagina(null);
    const { error } = await supabase.from('pedidos').update({ eliminado: false }).eq('id', p.id);
    if (error) {
      setErrorPagina(`No se pudo restaurar el pedido: ${error.message}`);
      return;
    }
    await cargarPedidos();
  };

  const handleEliminarPermanente = async (p: Pedido) => {
    const ok = await confirmar({
      titulo: 'Eliminar pedido permanentemente',
      mensaje: `ATENCIÓN: ¿Eliminar PERMANENTEMENTE el Pedido #${formatearCodigo(p.numero_secuencial, p.created_at)} de la base de datos? Esta acción NO se puede deshacer. Se borrarán definitivamente el pedido, sus ítems y los registros de pagos asociados.`,
      confirmarTexto: 'Eliminar definitivo',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    try {
      setCargando(true);
      const { error: e1 } = await supabase.from('movimientos_saldo').delete().eq('referencia_pedido_id', p.id);
      if (e1) throw e1;
      const { error: e2 } = await supabase.from('pagos').delete().eq('pedido_id', p.id);
      if (e2) throw e2;
      const { error: e3 } = await supabase.from('items_pedido').delete().eq('pedido_id', p.id);
      if (e3) throw e3;
      const { error } = await supabase.from('pedidos').delete().eq('id', p.id);
      if (error) throw error;

      await cargarPedidos();
    } catch (err: unknown) {
      console.error('Error al eliminar pedido permanentemente:', err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPagina(`Error al eliminar pedido: ${msg}`);
    } finally {
      setCargando(false);
    }
  };

  // Cálculos globales
  const pedidosActivos = pedidos.filter((p) => !p.eliminado);
  const totalFacturadoActivo = pedidosActivos
    .filter((p) => p.estado !== 'cancelado')
    .reduce((sum, p) => sum + Number(p.total || 0), 0);

  const totalCobradoActivo = pedidosActivos
    .filter((p) => p.estado !== 'cancelado')
    .reduce((sum, p) => {
      const info = fifoPorPedidoMap.get(p.id);
      return sum + (info ? info.pagado : 0);
    }, 0);

  const totalDeudaActiva = pedidosActivos
    .filter((p) => p.estado !== 'cancelado')
    .reduce((sum, p) => {
      const info = fifoPorPedidoMap.get(p.id);
      return sum + (info ? info.deuda : Number(p.total || 0));
    }, 0);

  // Filtrado
  const pedidosFiltrados = pedidos.filter((p) => {
    // Papelera
    if (verEliminados ? !p.eliminado : p.eliminado) return false;

    const info = fifoPorPedidoMap.get(p.id);
    const deuda = p.estado === 'cancelado' ? 0 : (info ? info.deuda : Number(p.total || 0));

    // Filtro logístico
    if (filtroEstado !== 'todos' && p.estado !== filtroEstado) return false;

    // Filtro de pago
    if (filtroPago === 'con_deuda' && (deuda <= 0.01 || p.estado === 'cancelado')) return false;
    if (filtroPago === 'saldados' && (deuda > 0.01 || p.estado === 'cancelado')) return false;

    if (!busqueda) return true;
    const b = busqueda.toLowerCase().trim().replace(/^#/, '');
    const clienteNombre = p.cliente?.nombre?.toLowerCase() || '';
    const idStr = p.id.toLowerCase();
    const codigoSecuencial = formatearCodigo(p.numero_secuencial, p.created_at).toLowerCase();
    const numeroSecStr = p.numero_secuencial ? String(p.numero_secuencial) : '';
    const tieneFiltro = p.items?.some((it) => it.codigo_fhl.toLowerCase().includes(b));

    return (
      clienteNombre.includes(b) ||
      idStr.includes(b) ||
      codigoSecuencial.includes(b) ||
      numeroSecStr.includes(b) ||
      tieneFiltro
    );
  });

  const totalActivosCount = pedidosActivos.length;
  const totalEnPapeleraCount = pedidos.filter((p) => p.eliminado).length;

  return (
    <div className="space-y-6">
      
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Gestión de Pedidos & Cobranzas
          </h1>
          <p className="text-xs text-slate-600 font-medium mt-1">
            Control de pedidos, entregas logísticas, estados de pago y saldos de clientes.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/facturador"
            className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[40px] rounded-md text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Cargar Nuevo Pedido</span>
          </Link>
        </div>
      </div>

      {errorPagina && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{errorPagina}</span>
          <button
            type="button"
            onClick={cargarPedidos}
            className="px-2.5 py-1.5 bg-white border border-red-200 rounded font-bold text-red-800 hover:bg-red-100 cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* KPI Cards Financieros */}
      {!verEliminados && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest block">
              Total Facturado
            </span>
            <span className="text-xl font-black text-slate-900 font-mono mt-1 block">
              ${totalFacturadoActivo.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-slate-600 mt-0.5 block">
              {pedidosActivos.filter(p => p.estado !== 'cancelado').length} pedidos activos
            </span>
          </div>

          <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold text-emerald-800 uppercase tracking-widest block">
              Total Cobrado
            </span>
            <span className="text-xl font-black text-emerald-700 font-mono mt-1 block">
              ${totalCobradoActivo.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-emerald-800 mt-0.5 block">
              {totalFacturadoActivo > 0 ? `${Math.round((totalCobradoActivo / totalFacturadoActivo) * 100)}% de efectividad` : 'Sin pedidos'}
            </span>
          </div>

          <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-xs">
            <span className="text-[11px] font-bold text-red-700 uppercase tracking-widest block">
              Deuda Pendiente
            </span>
            <span className="text-xl font-black text-red-700 font-mono mt-1 block">
              ${totalDeudaActiva.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] text-red-800 mt-0.5 block">
              {pedidosActivos.filter(p => ((fifoPorPedidoMap.get(p.id)?.deuda ?? Number(p.total || 0)) > 0.01) && p.estado !== 'cancelado').length} pedidos con saldo pendiente
            </span>
          </div>
        </div>
      )}

      {/* Barra de Filtros */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          {/* Filtros por estado logístico */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar pedidos por estado">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mr-1">Logística:</span>
            <button
              type="button"
              onClick={() => navegarQuery({ estado: null })}
              aria-pressed={filtroEstado === 'todos'}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === 'todos'
                  ? 'bg-blue-900 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Todos ({verEliminados ? totalEnPapeleraCount : totalActivosCount})
            </button>
            <button
              type="button"
              onClick={() => navegarQuery({ estado: 'pendiente' })}
              aria-pressed={filtroEstado === 'pendiente'}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === 'pendiente'
                  ? 'bg-amber-800 hover:bg-amber-900 text-white shadow-sm'
                  : 'bg-amber-50 text-amber-950 hover:bg-amber-100'
              }`}
            >
              Pendientes ({pedidos.filter((p) => (!verEliminados ? !p.eliminado : p.eliminado) && p.estado === 'pendiente').length})
            </button>
            <button
              type="button"
              onClick={() => navegarQuery({ estado: 'confirmado' })}
              aria-pressed={filtroEstado === 'confirmado'}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === 'confirmado'
                  ? 'bg-blue-800 hover:bg-blue-900 text-white shadow-sm'
                  : 'bg-blue-50 text-blue-900 hover:bg-blue-100'
              }`}
            >
              Confirmados ({pedidos.filter((p) => (!verEliminados ? !p.eliminado : p.eliminado) && p.estado === 'confirmado').length})
            </button>
            <button
              type="button"
              onClick={() => navegarQuery({ estado: 'entregado' })}
              aria-pressed={filtroEstado === 'entregado'}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === 'entregado'
                  ? 'bg-green-800 hover:bg-green-900 text-white shadow-sm'
                  : 'bg-green-50 text-green-900 hover:bg-green-100'
              }`}
            >
              Entregados ({pedidos.filter((p) => (!verEliminados ? !p.eliminado : p.eliminado) && p.estado === 'entregado').length})
            </button>
            <button
              type="button"
              onClick={() => navegarQuery({ estado: 'cancelado' })}
              aria-pressed={filtroEstado === 'cancelado'}
              className={`px-3 py-1.5 min-h-[36px] rounded-md text-xs font-bold transition-all cursor-pointer ${
                filtroEstado === 'cancelado'
                  ? 'bg-slate-700 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Cancelados
            </button>
          </div>

          {/* Filtros por estado de pago */}
          <div role="group" aria-label="Filtrar por estado de cobro" className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mr-1">Cobro:</span>
            <button
              type="button"
              aria-pressed={filtroPago === 'todos'}
              onClick={() => navegarQuery({ pago: null })}
              className={`px-3 py-1.5 min-h-[36px] rounded text-xs font-bold transition-all cursor-pointer ${
                filtroPago === 'todos'
                  ? 'bg-slate-800 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              aria-pressed={filtroPago === 'con_deuda'}
              onClick={() => navegarQuery({ pago: 'con_deuda' })}
              className={`px-3 py-1.5 min-h-[36px] rounded text-xs font-bold transition-all cursor-pointer ${
                filtroPago === 'con_deuda'
                  ? 'bg-red-700 text-white'
                  : 'bg-red-50 text-red-800 hover:bg-red-100'
              }`}
            >
              Impagos / Deuda
            </button>
            <button
              type="button"
              aria-pressed={filtroPago === 'saldados'}
              onClick={() => navegarQuery({ pago: 'saldados' })}
              className={`px-3 py-1.5 min-h-[36px] rounded text-xs font-bold transition-all cursor-pointer ${
                filtroPago === 'saldados'
                  ? 'bg-emerald-700 text-white'
                  : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
              }`}
            >
              Saldados
            </button>

            {/* Toggle Papelera */}
            <button
              type="button"
              aria-pressed={verEliminados}
              onClick={() => navegarQuery({ papelera: !verEliminados ? '1' : null })}
              className={`text-xs font-bold px-3 py-1.5 min-h-[36px] rounded-md border transition-all flex items-center gap-1.5 shrink-0 ml-2 cursor-pointer ${
                verEliminados
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:text-slate-900'
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
              </svg>
              <span>Papelera ({totalEnPapeleraCount})</span>
            </button>
          </div>
        </div>

        {/* Buscador */}
        <div className="relative">
          <label htmlFor="pedidos-busqueda" className="sr-only">
            Buscar pedidos por cliente, ID de pedido o código de filtro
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
            id="pedidos-busqueda"
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por cliente, ID de pedido o código de filtro..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white transition-all"
          />
        </div>
      </div>

      {/* Tabla de Pedidos */}
      <div className="bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
        {cargando ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <div className="h-8 w-8 border-[3px] border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
            <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Cargando pedidos...
            </p>
          </div>
        ) : pedidosFiltrados.length === 0 ? (
          <div className="py-16 text-center text-slate-600">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="mx-auto mb-2 text-slate-400" aria-hidden="true">
              <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
              <path d="M16 21V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v16" />
            </svg>
            <p className="text-xs font-bold text-slate-700">No se encontraron pedidos</p>
            <p className="text-[11px] text-slate-600 mt-1">
              Probá cambiando los filtros o cargá un nuevo pedido desde el Facturador.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <tr>
                  <th scope="col" className="p-3.5">Pedido / Fecha</th>
                  <th scope="col" className="p-3.5">Cliente</th>
                  <th scope="col" className="p-3.5">Logística</th>
                  <th scope="col" className="p-3.5">Cobro</th>
                  <th scope="col" className="p-3.5">Unidades</th>
                  <th scope="col" className="p-3.5 text-right">Total</th>
                  <th scope="col" className="p-3.5 text-right">Pagado</th>
                  <th scope="col" className="p-3.5 text-right">Deuda</th>
                  <th scope="col" className="p-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pedidosFiltrados.map((p) => {
                  const info = fifoPorPedidoMap.get(p.id);
                  const pagado = info ? info.pagado : 0;
                  const deuda = p.estado === 'cancelado' ? 0 : (info ? info.deuda : Number(p.total || 0));
                  const estadoPago = p.estado === 'cancelado' ? 'impago' : (info ? info.estadoPago : (deuda <= 0.01 && Number(p.total || 0) > 0 ? 'saldado' : pagado > 0 ? 'parcial' : 'impago'));

                  return (
                    <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3.5">
                        <Link
                          href={`/admin/pedidos/${p.id}`}
                          className="font-bold text-blue-900 font-mono text-sm hover:underline block"
                        >
                          #{formatearCodigo(p.numero_secuencial, p.created_at)}
                        </Link>
                        <span className="text-[11px] text-slate-600">
                          {new Date(p.created_at).toLocaleDateString('es-AR')}
                        </span>
                      </td>

                      <td className="p-3.5">
                        {p.cliente ? (
                          <Link
                            href={`/admin/clientes/${p.cliente.id}`}
                            className="font-bold text-slate-900 hover:text-blue-900 hover:underline block"
                          >
                            {p.cliente.nombre}
                          </Link>
                        ) : (
                          <span className="text-slate-600 italic">Cliente no encontrado</span>
                        )}
                        {p.cliente?.cuit && (
                          <span className="text-[11px] text-slate-600 font-mono">
                            {p.cliente.cuit}
                          </span>
                        )}
                      </td>

                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
                            p.estado === 'entregado'
                              ? 'bg-green-100 text-green-800'
                              : p.estado === 'confirmado'
                              ? 'bg-blue-100 text-blue-800'
                              : p.estado === 'cancelado'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {p.estado}
                        </span>
                      </td>

                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-wider ${
                            estadoPago === 'saldado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : estadoPago === 'parcial'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {estadoPago === 'saldado' ? 'Saldado' : estadoPago === 'parcial' ? 'Parcial' : 'Impago'}
                        </span>
                      </td>

                      <td className="p-3.5 text-slate-700">
                        <span className="font-bold text-slate-900">
                          {p.items?.reduce((s, it) => s + it.cantidad, 0) || 0}
                        </span>{' '}
                        u.
                      </td>

                      <td className="p-3.5 text-right font-black text-slate-900 font-mono text-sm">
                        ${Number(p.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>

                      <td className="p-3.5 text-right font-bold text-emerald-700 font-mono">
                        ${pagado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                      </td>

                      <td className="p-3.5 text-right font-black font-mono">
                        <span className={deuda > 0 ? 'text-red-700' : 'text-slate-600'}>
                          ${deuda.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </span>
                      </td>

                      <td className="p-3.5 text-right">
                        {!verEliminados ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/admin/facturador?pedidoId=${p.id}`}
                              className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-600 hover:text-amber-700 rounded-md hover:bg-amber-50 transition-colors cursor-pointer"
                              title="Editar pedido"
                              aria-label={`Editar pedido #${formatearCodigo(p.numero_secuencial, p.created_at)}`}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </Link>
                            <Link
                              href={`/admin/pedidos/${p.id}`}
                              className="px-3 py-1.5 min-h-[36px] inline-flex items-center bg-blue-900 hover:bg-blue-800 text-white rounded-md font-bold text-[11px] transition-colors shadow-xs whitespace-nowrap"
                            >
                              {deuda > 0 ? 'Cobrar / Ver →' : 'Ver Detalle →'}
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleSoftDelete(p)}
                              className="text-slate-600 hover:text-red-700 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                              title="Mover a papelera"
                              aria-label={`Mover a papelera pedido #${formatearCodigo(p.numero_secuencial, p.created_at)}`}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                              </svg>
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleRestaurar(p)}
                              className="text-xs bg-green-700 hover:bg-green-800 text-white font-bold px-3 py-1.5 min-h-[36px] rounded-md transition-colors cursor-pointer"
                              title="Restaurar pedido"
                              aria-label={`Restaurar pedido #${formatearCodigo(p.numero_secuencial, p.created_at)}`}
                            >
                              Restaurar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEliminarPermanente(p)}
                              className="text-xs bg-red-700 hover:bg-red-800 text-white font-bold px-3 py-1.5 min-h-[36px] rounded-md transition-colors cursor-pointer"
                              title="Eliminar de forma permanente de la base de datos"
                              aria-label={`Eliminar permanentemente pedido #${formatearCodigo(p.numero_secuencial, p.created_at)}`}
                            >
                              Eliminar Definitivo
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dialogo}
    </div>
  );
}

export default function PedidosAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs font-semibold text-slate-600">
          Cargando pedidos...
        </div>
      }
    >
      <PedidosAdminContenido />
    </Suspense>
  );
}
