'use client';

import { Suspense, useState, useEffect, useCallback, use, useMemo, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { construirUrlQuery, urlActualConQuery, type QueryParamValue } from '@/lib/url-state';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import { generarResumenCuentaPDF } from '@/lib/generarResumenCuentaPDF';
import { calcularResumenCuentaCliente } from '@/lib/cuentas-corrientes';
import { formatearCodigo } from '@/lib/codigos';
import type { Cliente, Pedido, Pago, MovimientoSaldo, PrecioCliente, ListaPrecio } from '@/lib/types';
import AccessibleModal from '@/app/components/AccessibleModal';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';
import ModalAjusteSaldo from '../components/ModalAjusteSaldo';

type TabClienteDetalle = 'extracto' | 'pedidos' | 'pagos' | 'saldo' | 'precios';

const TABS_CLIENTE_VALIDOS: TabClienteDetalle[] = ['extracto', 'pedidos', 'pagos', 'saldo', 'precios'];

interface PageProps {
  params: Promise<{ id: string }>;
}

function ClienteDetalleContenido({ clienteId }: { clienteId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') as TabClienteDetalle | null;
  const tabActivo: TabClienteDetalle =
    tabParam && TABS_CLIENTE_VALIDOS.includes(tabParam) ? tabParam : 'extracto';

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
    (t: TabClienteDetalle) => {
      navegarQuery({ tab: t === 'extracto' ? null : t });
    },
    [navegarQuery]
  );

  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [listasPrecios, setListasPrecios] = useState<ListaPrecio[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [movimientosSaldo, setMovimientosSaldo] = useState<MovimientoSaldo[]>([]);
  const [preciosCliente, setPreciosCliente] = useState<PrecioCliente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorPagina, setErrorPagina] = useState<string | null>(null);
  const [descargandoResumenPDF, setDescargandoResumenPDF] = useState(false);
  const tabRefs = useRef<Partial<Record<TabClienteDetalle, HTMLButtonElement | null>>>({});
  const { confirmar, dialogo } = useConfirmDialog();

  // Modal Saldo
  const [modalSaldo, setModalSaldo] = useState(false);

  // Modal Editar Cliente
  const [modalEditar, setModalEditar] = useState(false);
  const [formNombre, setFormNombre] = useState('');
  const [formCuit, setFormCuit] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formTelefono, setFormTelefono] = useState('');
  const [formDireccion, setFormDireccion] = useState('');
  const [formCiudad, setFormCiudad] = useState('');
  const [formProvincia, setFormProvincia] = useState('');
  const [formCondicionIva, setFormCondicionIva] = useState('Responsable Inscripto');
  const [formTipoCliente, setFormTipoCliente] = useState('Mayorista');
  const [formDescuento, setFormDescuento] = useState<number>(0);
  const [formPlazoPago, setFormPlazoPago] = useState('Contado');
  const [formListaPrecioId, setFormListaPrecioId] = useState<string>('');
  const [formNotas, setFormNotas] = useState('');
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [errorModal, setErrorModal] = useState<string | null>(null);

  // Estado para nuevo precio y catálogo cargado bajo demanda en pestaña precios
  const [nuevoCodigoFhl, setNuevoCodigoFhl] = useState('');
  const [nuevoPrecio, setNuevoPrecio] = useState('');
  const [catalogoFiltros, setCatalogoFiltros] = useState<{ codigo_fhl: string; descripcion_aplicacion: string | null; precio: number | null }[]>([]);
  const [catalogoCargado, setCatalogoCargado] = useState(false);
  const [guardandoPrecio, setGuardandoPrecio] = useState(false);
  const [errorPrecio, setErrorPrecio] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);

  const notificarOk = (txt: string) => {
    setMensajeOk(txt);
    setTimeout(() => setMensajeOk(null), 3000);
  };

  const cargarTodo = useCallback(async () => {
    setCargando(true);
    setErrorPagina(null);
    try {
      const [dbListasRes, dbClienteRes, dbPedidos, dbPagos, dbSaldo, dbPrecios] = await Promise.all([
        supabase
          .from('listas_precios')
          .select('*')
          .eq('activa', true)
          .eq('eliminado', false),
        supabase.from('clientes').select('*').eq('id', clienteId).single(),
        fetchAllRows<Pedido>('pedidos', {
          select: '*, items:items_pedido(*)',
          orderBy: 'created_at',
          ascending: false,
          applyFilter: (q) => q.eq('cliente_id', clienteId),
        }),
        fetchAllRows<Pago>('pagos', {
          orderBy: 'fecha',
          ascending: false,
          applyFilter: (q) => q.eq('cliente_id', clienteId),
        }),
        fetchAllRows<MovimientoSaldo>('movimientos_saldo', {
          orderBy: 'fecha',
          ascending: false,
          applyFilter: (q) => q.eq('cliente_id', clienteId),
        }),
        fetchAllRows<PrecioCliente>('precios_cliente', {
          orderBy: 'codigo_fhl',
          ascending: true,
          applyFilter: (q) => q.eq('cliente_id', clienteId),
        }),
      ]);

      if (dbListasRes.error) throw dbListasRes.error;
      setListasPrecios((dbListasRes.data as ListaPrecio[]) || []);

      if (dbClienteRes.error) {
        if (dbClienteRes.error.code === 'PGRST116') {
          router.push('/admin/clientes');
          return;
        }
        throw dbClienteRes.error;
      }
      if (!dbClienteRes.data) {
        router.push('/admin/clientes');
        return;
      }

      const cl = dbClienteRes.data as Cliente;
      setCliente(cl);
      setFormNombre(cl.nombre || '');
      setFormCuit(cl.cuit || '');
      setFormEmail(cl.email || '');
      setFormTelefono(cl.telefono || '');
      setFormDireccion(cl.direccion || '');
      setFormCiudad(cl.ciudad || '');
      setFormProvincia(cl.provincia || '');
      setFormCondicionIva(cl.condicion_iva || 'Responsable Inscripto');
      setFormTipoCliente(cl.tipo_cliente || 'Mayorista');
      setFormDescuento(cl.descuento_predeterminado || 0);
      setFormPlazoPago(cl.plazo_pago || 'Contado');
      setFormListaPrecioId(cl.lista_precio_id || '');
      setFormNotas(cl.notas || '');

      setPedidos(dbPedidos);
      setPagos(dbPagos);
      setMovimientosSaldo(dbSaldo);
      setPreciosCliente(dbPrecios);
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'No se pudieron cargar los datos del cliente.';
      setErrorPagina(msg);
    } finally {
      setCargando(false);
    }
  }, [clienteId, router]);

  useEffect(() => {
    let cancelado = false;
    Promise.resolve().then(() => {
      if (!cancelado) void cargarTodo();
    });
    return () => {
      cancelado = true;
    };
  }, [cargarTodo]);

  // Carga diferida de Tabla A al abrir pestaña "Precios Acordados"
  useEffect(() => {
    if (tabActivo !== 'precios' || catalogoCargado) return;
    let cancelado = false;

    fetchAllRows<{ codigo_fhl: string; descripcion_aplicacion: string | null; precio: number | null }>('Tabla A', {
      select: 'codigo_fhl, descripcion_aplicacion, precio',
      orderBy: 'codigo_fhl',
      ascending: true,
      applyFilter: (q) => q.or('eliminado.is.null,eliminado.eq.false'),
    })
      .then((rows) => {
        if (cancelado) return;
        setCatalogoFiltros(rows);
        setCatalogoCargado(true);
      })
      .catch((err) => {
        console.error('Error cargando catálogo para precios acordados:', err);
        if (!cancelado) {
          setErrorPrecio('No se pudo cargar el catálogo completo para validar códigos.');
        }
      });

    return () => {
      cancelado = true;
    };
  }, [tabActivo, catalogoCargado]);

  // Cálculos financieros y extracto unificados mediante el motor contable central (FIFO)
  const resumenCuenta = useMemo(() => {
    return calcularResumenCuentaCliente({
      pedidos,
      pagos,
      movimientosSaldo,
    });
  }, [pedidos, pagos, movimientosSaldo]);

  const {
    totalComprado,
    totalPagado,
    totalCargosManuales,
    saldoNeto,
    deudaTotal,
    saldoAFavor,
    deudaAnteriorRestante,
    pedidosConEstadoFIFO,
    extracto,
  } = resumenCuenta;

  // Extracto cronológico unificado para la UI (el más reciente primero)
  const extractoCuenta = useMemo(() => {
    return [...extracto].reverse();
  }, [extracto]);

  const balanceMovimientos = useMemo(() => {
    return movimientosSaldo.reduce((sum, m) => sum + Number(m.monto || 0), 0);
  }, [movimientosSaldo]);

  // Eliminar un movimiento de saldo individual
  const handleEliminarMovimientoSaldo = async (movId: string) => {
    const ok = await confirmar({
      titulo: 'Eliminar movimiento de saldo',
      mensaje: '¿Estás seguro de eliminar este registro de saldo? Esta acción recalculará automáticamente el saldo a favor del cliente.',
      confirmarTexto: 'Eliminar movimiento',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    try {
      const { error: err } = await supabase
        .from('movimientos_saldo')
        .delete()
        .eq('id', movId);
      if (err) throw err;
      notificarOk('Movimiento de saldo eliminado con éxito');
      await cargarTodo();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPagina(`Error al eliminar movimiento: ${msg}`);
    }
  };

  // Descargar Resumen / Estado de Cuenta en PDF
  const handleDescargarResumenPDF = async () => {
    if (!cliente) return;
    setDescargandoResumenPDF(true);
    setErrorPagina(null);
    try {
      const pedidosParaPDF = pedidosConEstadoFIFO.map((p) => ({
        id: p.id,
        numeroSecuencial: p.numero_secuencial,
        fecha: p.created_at,
        total: Number(p.total || 0),
        totalAbonado: p.totalAbonadoFIFO,
        deuda: p.deudaRestanteFIFO,
        estadoLogistico: p.estado,
        estadoPago: p.estadoPagoFIFO,
        itemsCount: p.items?.length || 0,
      }));

      const movimientosParaPDF = extracto.map((m) => ({
        id: m.id,
        fecha: m.fecha,
        concepto: m.titulo,
        detalle: m.subtitulo,
        tipo: m.tipo,
        debito: m.debito,
        credito: m.credito,
        saldoAcumulado: m.saldoAcumulado,
        referenciaId: m.referenciaId,
        estadoPago: m.estadoPago,
      }));

      await generarResumenCuentaPDF({
        cliente,
        saldoNeto,
        totalComprado,
        totalPagado,
        deudaAnteriorTotal: totalCargosManuales,
        deudaAnteriorPendiente: deudaAnteriorRestante,
        pedidos: pedidosParaPDF,
        movimientos: movimientosParaPDF,
      });

      notificarOk('Resumen de Cuenta PDF descargado con éxito');
    } catch (err: unknown) {
      console.error('Error al generar resumen PDF:', err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPagina(`Error al generar el PDF de resumen de cuenta: ${msg}`);
    } finally {
      setDescargandoResumenPDF(false);
    }
  };

  // Guardar edición del cliente
  const handleGuardarCliente = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!formNombre.trim()) {
      setErrorModal('El nombre o razón social es obligatorio');
      return;
    }

    setGuardandoCliente(true);
    setErrorModal(null);

    const payload = {
      nombre: formNombre.trim(),
      cuit: formCuit.trim() || null,
      email: formEmail.trim() || null,
      telefono: formTelefono.trim() || null,
      direccion: formDireccion.trim() || null,
      ciudad: formCiudad.trim() || null,
      provincia: formProvincia.trim() || null,
      condicion_iva: formCondicionIva,
      tipo_cliente: formTipoCliente,
      descuento_predeterminado: Number(formDescuento) || 0,
      plazo_pago: formPlazoPago,
      lista_precio_id: formListaPrecioId || null,
      notas: formNotas.trim() || null,
    };

    try {
      const { error: err } = await supabase
        .from('clientes')
        .update(payload)
        .eq('id', clienteId);

      if (err) throw err;

      notificarOk('Datos del cliente actualizados con éxito');
      setModalEditar(false);
      await cargarTodo();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al actualizar cliente';
      setErrorModal(msg);
    } finally {
      setGuardandoCliente(false);
    }
  };

  // Guardar precio personalizado
  const handleGuardarPrecio = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorPrecio(null);
    if (!nuevoCodigoFhl.trim() || nuevoPrecio === '') return;

    const codigoUpper = nuevoCodigoFhl.trim().toUpperCase();
    const precioNum = parseFloat(nuevoPrecio);

    if (!Number.isFinite(precioNum) || precioNum < 0) {
      setErrorPrecio('Ingresá un precio válido mayor o igual a 0.');
      return;
    }

    if (catalogoCargado) {
      const existeEnCatalogo = catalogoFiltros.some(
        (f) => f.codigo_fhl.trim().toUpperCase() === codigoUpper
      );
      if (!existeEnCatalogo) {
        setErrorPrecio(
          `El código "${codigoUpper}" no existe en el catálogo de filtros FHL. Verificá que esté bien escrito o seleccionalo del listado.`
        );
        return;
      }
    }

    setGuardandoPrecio(true);

    try {
      const { error } = await supabase.from('precios_cliente').upsert(
        {
          cliente_id: clienteId,
          codigo_fhl: codigoUpper,
          precio: precioNum,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'cliente_id,codigo_fhl' }
      );

      if (error) throw error;

      notificarOk(`Precio para ${codigoUpper} guardado`);
      setNuevoCodigoFhl('');
      setNuevoPrecio('');
      await cargarTodo();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al guardar el precio especial.';
      setErrorPrecio(msg);
    } finally {
      setGuardandoPrecio(false);
    }
  };

  // Eliminar precio personalizado
  const handleEliminarPrecio = async (id: number, codigo: string) => {
    const ok = await confirmar({
      titulo: 'Eliminar precio especial',
      mensaje: `¿Eliminar precio especial de ${codigo}?`,
      confirmarTexto: 'Eliminar precio',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPrecio(null);
    const { error } = await supabase.from('precios_cliente').delete().eq('id', id);
    if (error) {
      setErrorPrecio(`Error al eliminar precio especial: ${error.message}`);
      return;
    }
    notificarOk(`Precio para ${codigo} eliminado`);
    await cargarTodo();
  };

  // Papelera y Eliminación Permanente de Cliente
  const handleSoftDelete = async () => {
    if (!cliente) return;
    const ok = await confirmar({
      titulo: 'Mover cliente a papelera',
      mensaje: `¿Mover a papelera el cliente "${cliente.nombre}"?`,
      confirmarTexto: 'Mover a papelera',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    const { error } = await supabase.from('clientes').update({ eliminado: true }).eq('id', cliente.id);
    if (error) {
      setErrorPagina(`No se pudo mover a papelera: ${error.message}`);
      return;
    }
    notificarOk('Cliente movido a la papelera');
    await cargarTodo();
  };

  const handleRestaurar = async () => {
    if (!cliente) return;
    setErrorPagina(null);
    const { error } = await supabase.from('clientes').update({ eliminado: false }).eq('id', cliente.id);
    if (error) {
      setErrorPagina(`No se pudo restaurar el cliente: ${error.message}`);
      return;
    }
    notificarOk('Cliente restaurado con éxito');
    await cargarTodo();
  };

  const handleEliminarPermanente = async () => {
    if (!cliente) return;
    const ok = await confirmar({
      titulo: 'Eliminar cliente permanentemente',
      mensaje: `ATENCIÓN: ¿Eliminar PERMANENTEMENTE de la base de datos al cliente "${cliente.nombre}"? Esta acción NO se puede deshacer. Se borrarán definitivamente sus precios asignados, movimientos de saldo y pedidos asociados.`,
      confirmarTexto: 'Eliminar definitivo',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    try {
      setCargando(true);
      const { error: e1 } = await supabase.from('precios_cliente').delete().eq('cliente_id', cliente.id);
      if (e1) throw e1;
      const { error: e2 } = await supabase.from('movimientos_saldo').delete().eq('cliente_id', cliente.id);
      if (e2) throw e2;
      const { error: e3 } = await supabase.from('pagos').delete().eq('cliente_id', cliente.id);
      if (e3) throw e3;

      const { data: peds, error: e4 } = await supabase.from('pedidos').select('id').eq('cliente_id', cliente.id);
      if (e4) throw e4;
      if (peds && peds.length > 0) {
        const pedIds = peds.map((p) => p.id);
        const { error: e5 } = await supabase.from('items_pedido').delete().in('pedido_id', pedIds);
        if (e5) throw e5;
        const { error: e6 } = await supabase.from('pedidos').delete().eq('cliente_id', cliente.id);
        if (e6) throw e6;
      }

      const { error } = await supabase.from('clientes').delete().eq('id', cliente.id);
      if (error) throw error;

      router.push('/admin/clientes');
    } catch (err: unknown) {
      console.error('Error al eliminar cliente permanentemente:', err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPagina(`Error al eliminar cliente: ${msg}`);
      setCargando(false);
    }
  };

  const tabsLista: { id: TabClienteDetalle; label: string }[] = [
    { id: 'extracto', label: `Extracto de Cuenta (${extractoCuenta.length})` },
    { id: 'pedidos', label: `Historial de Pedidos (${pedidos.length})` },
    { id: 'pagos', label: `Pagos Realizados (${pagos.length})` },
    { id: 'saldo', label: `Ajustes Manuales (${movimientosSaldo.length})` },
    { id: 'precios', label: `Precios Acordados (${preciosCliente.length})` },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIdx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabsLista.length;
    else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabsLista.length) % tabsLista.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabsLista.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetTab = tabsLista[nextIdx];
      irATab(targetTab.id);
      tabRefs.current[targetTab.id]?.focus();
    }
  };

  if (cargando && !cliente) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 border-[3px] border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
        <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">
          Cargando ficha del cliente...
        </p>
      </div>
    );
  }

  if (!cliente) {
    return (
      <div className="bg-white rounded-xl border border-red-200 p-8 text-center space-y-4 max-w-lg mx-auto my-12" role="alert">
        <h1 className="text-base font-black text-red-700">No se pudo cargar la ficha</h1>
        <p className="text-xs text-slate-600">{errorPagina || 'Cliente no disponible.'}</p>
        <div className="flex justify-center gap-2">
          <Link
            href="/admin/clientes"
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-bold"
          >
            Volver a Clientes
          </Link>
          <button
            type="button"
            onClick={cargarTodo}
            className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white rounded-lg text-xs font-bold cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner de Cliente en Papelera */}
      {cliente.eliminado && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900">
          <div className="flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-amber-700 shrink-0" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
            </svg>
            <span className="text-xs font-bold">
              Este cliente se encuentra en la papelera. Podés restaurarlo a la lista activa o eliminarlo de forma permanente.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestaurar}
              className="px-3 py-1.5 min-h-[36px] bg-green-700 hover:bg-green-800 text-white rounded-md text-xs font-bold transition-colors cursor-pointer"
            >
              Restaurar Cliente
            </button>
            <button
              type="button"
              onClick={handleEliminarPermanente}
              className="px-3 py-1.5 min-h-[36px] bg-red-700 hover:bg-red-800 text-white rounded-md text-xs font-bold transition-colors cursor-pointer"
            >
              Eliminar Definitivo
            </button>
          </div>
        </div>
      )}

      {errorPagina && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-800 rounded-md px-4 py-3 text-xs font-semibold flex items-center justify-between gap-2">
          <span>{errorPagina}</span>
          <button
            type="button"
            onClick={() => setErrorPagina(null)}
            className="font-bold text-red-900 hover:underline cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Botón Volver & Encabezado */}
      <div>
        <Link
          href="/admin/clientes"
          className="text-xs font-bold text-slate-600 hover:text-blue-900 transition-colors inline-flex items-center gap-1.5 mb-2 min-h-[36px]"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Volver a Clientes
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-900 border border-blue-100">
                {cliente.tipo_cliente || 'Mayorista'}
              </span>
              {cliente.condicion_iva && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                  {cliente.condicion_iva}
                </span>
              )}
              {cliente.plazo_pago && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-100">
                  Plazo: {cliente.plazo_pago}
                </span>
              )}
              {cliente.lista_precio_id && (() => {
                const lp = listasPrecios.find((l) => l.id === cliente.lista_precio_id);
                if (!lp) return null;
                return (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {lp.nombre} ({lp.porcentaje === 0 ? 'Base' : `${lp.porcentaje}%`})
                  </span>
                );
              })()}
            </div>

            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              {cliente.nombre}
            </h1>
            <div className="flex items-center gap-3 text-xs text-slate-600 mt-1 flex-wrap">
              {cliente.cuit && <span className="font-mono font-semibold">CUIT: {cliente.cuit}</span>}
              {cliente.descuento_predeterminado ? (
                <span className="font-bold text-green-800 bg-green-50 px-2 py-0.5 rounded">
                  {cliente.descuento_predeterminado}% Descuento Base
                </span>
              ) : null}
              <span>• Cliente desde: {new Date(cliente.created_at).toLocaleDateString('es-AR')}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setModalSaldo(true)}
              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
              <span>Ajustar Saldo</span>
            </button>

            <button
              type="button"
              onClick={handleDescargarResumenPDF}
              disabled={descargandoResumenPDF}
              className="bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Descargar Estado / Resumen de Cuenta en PDF"
            >
              {descargandoResumenPDF ? (
                <>
                  <div className="h-3.5 w-3.5 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                  <span>Generando PDF...</span>
                </>
              ) : (
                <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="12" y1="18" x2="12" y2="12" />
                    <polyline points="9 15 12 18 15 15" />
                  </svg>
                  <span>Resumen de Cuenta (PDF)</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setModalEditar(true)}
              className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
              </svg>
              <span>Editar Datos</span>
            </button>

            <Link
              href={`/admin/facturador?clienteId=${cliente.id}`}
              className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Cargar Pedido</span>
            </Link>

            {/* Mover a papelera si está activo */}
            {!cliente.eliminado && (
              <button
                type="button"
                onClick={handleSoftDelete}
                className="text-slate-600 hover:text-red-700 p-2 min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-md hover:bg-red-50 border border-slate-200 transition-colors cursor-pointer"
                title="Mover cliente a papelera"
                aria-label="Mover cliente a papelera"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {mensajeOk && (
        <div role="status" className="p-3 bg-green-50 border border-green-200 rounded-md text-green-800 text-xs font-bold flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{mensajeOk}</span>
        </div>
      )}

      {/* Bloque de Contacto, Ubicación y Observaciones */}
      <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Contacto Directo
          </span>
          <div className="space-y-1">
            {cliente.telefono ? (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">WhatsApp/Tel:</span>
                <a
                  href={`https://wa.me/${cliente.telefono.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-green-700 hover:underline"
                >
                  {cliente.telefono}
                </a>
              </div>
            ) : (
              <span className="text-slate-600">Sin teléfono registrado</span>
            )}
            {cliente.email ? (
              <div className="flex items-center gap-2 truncate">
                <span className="font-semibold text-slate-700">Email:</span>
                <a href={`mailto:${cliente.email}`} className="text-blue-900 hover:underline truncate">
                  {cliente.email}
                </a>
              </div>
            ) : (
              <span className="text-slate-600 block">Sin email registrado</span>
            )}
          </div>
        </div>

        <div>
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Domicilio Comercial
          </span>
          <p className="text-slate-700 font-medium leading-relaxed">
            {[cliente.direccion, cliente.ciudad, cliente.provincia].filter(Boolean).join(', ') || 'Sin dirección registrada'}
          </p>
        </div>

        <div>
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Notas u Observaciones
          </span>
          <p className="text-slate-600 italic leading-relaxed whitespace-pre-wrap">
            {cliente.notas || 'Sin observaciones registradas.'}
          </p>
        </div>
      </div>

      {/* Tarjetas de Resumen Financiero */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Saldo Neto de Cuenta */}
        <div
          className={`p-4 rounded-lg border shadow-sm flex flex-col justify-between ${
            saldoNeto < 0
              ? 'bg-red-50/60 border-red-200'
              : saldoNeto > 0
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-white border-slate-200'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider block text-slate-700">
                {saldoNeto < 0 ? 'Saldo Deudor' : saldoNeto > 0 ? 'Saldo a Favor' : 'Saldo de Cuenta'}
              </span>
              <button
                type="button"
                onClick={() => setModalSaldo(true)}
                className={`text-[11px] font-bold px-2.5 py-1 min-h-[32px] rounded transition-colors cursor-pointer flex items-center gap-1 ${
                  saldoNeto < 0
                    ? 'bg-red-100 text-red-900 hover:bg-red-200'
                    : saldoNeto > 0
                    ? 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                    : 'bg-blue-50 text-blue-900 hover:bg-blue-100'
                }`}
                title="Ajustar saldo o registrar movimiento"
              >
                <span>Ajustar</span>
              </button>
            </div>
            <span
              className={`text-2xl font-black font-mono block ${
                saldoNeto < 0 ? 'text-red-700' : saldoNeto > 0 ? 'text-emerald-700' : 'text-slate-800'
              }`}
            >
              {saldoNeto < 0
                ? `-$${Math.abs(saldoNeto).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                : saldoNeto > 0
                ? `+$${saldoNeto.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                : '$0,00'}
            </span>
          </div>
          <span className="text-[11px] text-slate-600 block mt-1">
            {saldoNeto < 0
              ? 'Deuda total acumulada'
              : saldoNeto > 0
              ? 'Crédito disponible para pedidos'
              : 'Cuenta al día sin saldos pendientes'}
          </span>
        </div>

        {/* Total Comprado */}
        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Total Comprado (Histórico)
          </span>
          <span className="text-xl font-black text-slate-900 font-mono">
            ${totalComprado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-slate-600 block mt-1">
            {pedidos.filter((p) => !p.eliminado && p.estado !== 'cancelado').length} pedido(s)
            {totalCargosManuales > 0 ? ` + $${totalCargosManuales.toLocaleString('es-AR', { minimumFractionDigits: 2 })} saldo ant.` : ' confirmados/entregados'}
          </span>
        </div>

        {/* Total Pagado */}
        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Total Fondos Ingresados
          </span>
          <span className="text-xl font-black text-emerald-700 font-mono">
            ${totalPagado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-slate-600 block mt-1">
            Pagos externos y anticipos del cliente
          </span>
        </div>

        {/* Tarifa Asignada */}
        <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-sm">
          <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block mb-1">
            Tarifa Asignada
          </span>
          <span className="text-base font-black text-blue-900 block truncate">
            {listasPrecios.find((l) => l.id === cliente.lista_precio_id)?.nombre || 'Mayorista 1 (Predet.)'}
          </span>
          <span className="text-[11px] text-slate-600 block mt-1">
            {preciosCliente.length} precios especiales pactados
          </span>
        </div>
      </div>

      {/* Selector de Pestañas */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
        <div className="flex border-b border-slate-200 overflow-x-auto bg-slate-50/50" role="tablist" aria-label="Secciones del perfil del cliente">
          {tabsLista.map((t, idx) => {
            const activo = tabActivo === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={activo}
                aria-controls={`tab-content-${t.id}`}
                id={`tab-${t.id}`}
                tabIndex={activo ? 0 : -1}
                onClick={() => irATab(t.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`px-4 py-3 min-h-[44px] text-xs font-bold transition-all border-b-2 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  activo
                    ? 'border-blue-900 text-blue-900 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          id={`tab-content-${tabActivo}`}
          aria-labelledby={`tab-${tabActivo}`}
          tabIndex={0}
          className="p-5 focus:outline-none"
        >
          {/* TAB 0: EXTRACTO DE CUENTA CORRIENTE (UNIFICADO) */}
          {tabActivo === 'extracto' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs text-slate-600">
                  Historial cronológico de cargos, cobranzas y compensaciones aplicadas a la cuenta.
                </p>
                <button
                  type="button"
                  onClick={handleDescargarResumenPDF}
                  disabled={descargandoResumenPDF}
                  className="px-3 py-1.5 min-h-[36px] bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  title="Descargar Resumen Completo en PDF"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="12" y1="18" x2="12" y2="12" />
                    <polyline points="9 15 12 18 15 15" />
                  </svg>
                  <span>{descargandoResumenPDF ? 'Generando PDF...' : 'Exportar Resumen (PDF)'}</span>
                </button>
              </div>

              {extractoCuenta.length === 0 ? (
                <p className="text-xs text-slate-600 italic text-center py-8">
                  Este cliente no tiene movimientos de cuenta registrados todavía.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th scope="col" className="p-3">Fecha</th>
                        <th scope="col" className="p-3">Concepto / Comprobante</th>
                        <th scope="col" className="p-3">Tipo</th>
                        <th scope="col" className="p-3 text-right">Compras / Cargos (-)</th>
                        <th scope="col" className="p-3 text-right">Pagos / Abonos (+)</th>
                        <th scope="col" className="p-3 text-right">Saldo Acumulado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {extractoCuenta.map((mov) => (
                        <tr key={mov.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-3 font-mono text-slate-700 whitespace-nowrap">
                            {new Date(mov.fecha).toLocaleDateString('es-AR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 block">
                                {mov.titulo}
                              </span>
                              {mov.tipo === 'pedido' && mov.referenciaId && (
                                <Link
                                  href={`/admin/pedidos/${mov.referenciaId}`}
                                  className="text-[11px] text-blue-900 hover:underline font-bold"
                                >
                                  [Ver Pedido]
                                </Link>
                              )}
                            </div>
                            {mov.subtitulo && (
                              <span className="text-[11px] text-slate-600 block">
                                {mov.subtitulo}
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            {mov.tipo === 'pedido' ? (
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase inline-block ${
                                  mov.estadoPago === 'saldado'
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : mov.estadoPago === 'parcial'
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : 'bg-red-50 text-red-800 border border-red-200'
                                }`}
                              >
                                {mov.estadoPago ? mov.estadoPago.toUpperCase() : 'IMPAGO'}
                              </span>
                            ) : mov.tipo === 'pago' ? (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase inline-block bg-emerald-100 text-emerald-800">
                                {mov.badge || 'PAGO'}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase inline-block bg-blue-100 text-blue-900 border border-blue-200">
                                {mov.badge || 'SALDO ANT.'}
                              </span>
                            )}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-red-700">
                            {mov.debito > 0 ? `-$${mov.debito.toLocaleString('es-AR', { minimumFractionDigits: 2 })}` : '—'}
                          </td>
                          <td className="p-3 text-right font-mono font-bold text-emerald-700">
                            {mov.credito > 0 ? (
                              `+$${mov.credito.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="p-3 text-right font-mono font-black">
                            <span
                              className={
                                mov.saldoAcumulado < 0
                                  ? 'text-red-700'
                                  : mov.saldoAcumulado > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-700'
                              }
                            >
                              {mov.saldoAcumulado < 0
                                ? `-$${Math.abs(mov.saldoAcumulado).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                                : mov.saldoAcumulado > 0
                                ? `+$${mov.saldoAcumulado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                                : '$0,00'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 1: PEDIDOS */}
          {tabActivo === 'pedidos' && (
            <div>
              {pedidos.length === 0 ? (
                <p className="text-xs text-slate-600 italic text-center py-8">
                  Este cliente no tiene pedidos registrados todavía.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th scope="col" className="p-3">ID / Fecha</th>
                        <th scope="col" className="p-3">Estado</th>
                        <th scope="col" className="p-3">Ítems</th>
                        <th scope="col" className="p-3 text-right">Total</th>
                        <th scope="col" className="p-3 text-right">Pagado</th>
                        <th scope="col" className="p-3 text-right">Deuda</th>
                        <th scope="col" className="p-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pedidos.map((p) => {
                        const fifo = pedidosConEstadoFIFO.find((x) => x.id === p.id);
                        const esCancelado = p.estado === 'cancelado' || p.eliminado;
                        const pagado = esCancelado ? 0 : (fifo?.totalAbonadoFIFO ?? 0);
                        const deuda = esCancelado ? 0 : (fifo?.deudaRestanteFIFO ?? Number(p.total || 0));

                        return (
                          <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="p-3">
                              <span className="font-bold text-slate-900 font-mono block">
                                #{formatearCodigo(p.numero_secuencial, p.created_at)}
                              </span>
                              <span className="text-[11px] text-slate-600">
                                {new Date(p.created_at).toLocaleDateString('es-AR')}
                              </span>
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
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
                            <td className="p-3 text-slate-700">
                              {p.items?.length || 0} filtros
                            </td>
                            <td className="p-3 text-right font-black text-slate-900 font-mono">
                              ${Number(p.total || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-green-700">
                              ${pagado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-right font-mono font-bold">
                              <span className={deuda > 0 ? 'text-red-700 font-black' : 'text-slate-600'}>
                                ${deuda.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                              </span>
                            </td>
                            <td className="p-3 text-right">
                              <Link
                                href={`/admin/pedidos/${p.id}`}
                                className="px-3 py-1.5 min-h-[36px] bg-blue-900 hover:bg-blue-800 text-white rounded font-bold text-[11px] inline-flex items-center"
                              >
                                Ver Detalle →
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PAGOS */}
          {tabActivo === 'pagos' && (
            <div>
              {pagos.length === 0 ? (
                <p className="text-xs text-slate-600 italic text-center py-8">
                  No hay pagos registrados para este cliente.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th scope="col" className="p-3">Fecha</th>
                        <th scope="col" className="p-3">Pedido Vinculado</th>
                        <th scope="col" className="p-3">Método</th>
                        <th scope="col" className="p-3">Detalle / Referencia</th>
                        <th scope="col" className="p-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pagos.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/60 transition-colors">
                          <td className="p-3 text-slate-700 font-medium">
                            {new Date(p.fecha).toLocaleDateString('es-AR', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="p-3">
                            <Link
                              href={`/admin/pedidos/${p.pedido_id}`}
                              className="font-bold text-blue-900 font-mono hover:underline"
                            >
                              #{formatearCodigo(pedidos.find((x) => x.id === p.pedido_id)?.numero_secuencial || p.pedido_id)}
                            </Link>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase bg-slate-100 text-slate-700">
                              {p.metodo}
                            </span>
                          </td>
                          <td className="p-3 text-slate-700 italic">
                            {p.nota || '—'}
                          </td>
                          <td className="p-3 text-right font-black font-mono text-green-700 text-sm">
                            +${Number(p.monto).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SALDO Y AJUSTES MANUALES */}
          {tabActivo === 'saldo' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap bg-slate-50 p-4 rounded-lg border border-slate-200/80">
                <div className="flex items-center gap-6 flex-wrap">
                  <div>
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                      Saldo Neto Unificado
                    </span>
                    <span
                      className={`text-lg font-black font-mono ${
                        saldoNeto < 0
                          ? 'text-red-700'
                          : saldoNeto > 0
                          ? 'text-emerald-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {saldoNeto < 0
                        ? `-$${Math.abs(saldoNeto).toLocaleString('es-AR', { minimumFractionDigits: 2 })} (Debe)`
                        : saldoNeto > 0
                        ? `+$${saldoNeto.toLocaleString('es-AR', { minimumFractionDigits: 2 })} (A Favor)`
                        : '$0,00 (Al Día)'}
                    </span>
                  </div>

                  <div className="sm:border-l sm:border-slate-200 sm:pl-4">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider block">
                      Balance de Ajustes Manuales
                    </span>
                    <span className="text-lg font-black font-mono text-slate-900">
                      ${balanceMovimientos.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalSaldo(true)}
                    className="px-3.5 py-2 min-h-[38px] bg-blue-900 hover:bg-blue-800 text-white rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <rect x="2" y="4" width="20" height="16" rx="2" />
                      <line x1="12" y1="8" x2="12" y2="16" />
                      <line x1="8" y1="12" x2="16" y2="12" />
                    </svg>
                    <span>Cargar Deuda / Saldo</span>
                  </button>
                </div>
              </div>

              {movimientosSaldo.length === 0 ? (
                <div className="p-8 text-center bg-white border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-600 italic mb-3">
                    Este cliente no registra movimientos manuales de cuenta corriente.
                  </p>
                  <button
                    type="button"
                    onClick={() => setModalSaldo(true)}
                    className="px-3 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors cursor-pointer"
                  >
                    + Registrar primer ajuste
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th scope="col" className="p-3">Fecha</th>
                        <th scope="col" className="p-3">Tipo de Movimiento</th>
                        <th scope="col" className="p-3">Pedido Vinculado</th>
                        <th scope="col" className="p-3">Descripción / Motivo</th>
                        <th scope="col" className="p-3 text-right">Monto</th>
                        <th scope="col" className="p-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {movimientosSaldo.map((m) => {
                        const esCredito = Number(m.monto) > 0;

                        return (
                          <tr key={m.id} className="hover:bg-slate-50/60 transition-colors">
                            <td className="p-3 text-slate-700">
                              {new Date(m.fecha).toLocaleDateString('es-AR', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="p-3">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase ${
                                  esCredito
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : m.tipo === 'aplicado'
                                    ? 'bg-blue-100 text-blue-900'
                                    : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {esCredito
                                  ? 'Crédito a Favor (+)'
                                  : m.tipo === 'aplicado'
                                  ? 'Saldo Aplicado a Pedido (-)'
                                  : 'Cargo / Deuda Manual (-)'}
                              </span>
                            </td>
                            <td className="p-3">
                              {(m.pedido_id || m.referencia_pedido_id) ? (
                                <Link
                                  href={`/admin/pedidos/${m.pedido_id || m.referencia_pedido_id}`}
                                  className="font-bold text-blue-900 font-mono hover:underline"
                                >
                                  #{formatearCodigo(pedidos.find((x) => x.id === (m.pedido_id || m.referencia_pedido_id))?.numero_secuencial || m.pedido_id || m.referencia_pedido_id)}
                                </Link>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="p-3 text-slate-700 font-medium">
                              {m.descripcion || m.nota || '—'}
                            </td>
                            <td
                              className={`p-3 text-right font-black font-mono text-sm ${
                                esCredito ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {esCredito ? '+' : ''}
                              ${Number(m.monto).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => handleEliminarMovimientoSaldo(m.id)}
                                className="text-slate-600 hover:text-red-700 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-slate-100 transition-colors cursor-pointer"
                                title="Eliminar este movimiento"
                                aria-label="Eliminar movimiento de saldo"
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                                </svg>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PRECIOS PERSONALIZADOS */}
          {tabActivo === 'precios' && (
            <div className="space-y-6">
              {errorPrecio && (
                <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold flex items-center justify-between gap-2">
                  <span>{errorPrecio}</span>
                  <button
                    type="button"
                    onClick={() => setErrorPrecio(null)}
                    className="font-bold hover:underline cursor-pointer shrink-0"
                  >
                    Cerrar
                  </button>
                </div>
              )}

              {/* Formulario nuevo precio */}
              <form onSubmit={handleGuardarPrecio} className="bg-slate-50 p-4 rounded-md border border-slate-200 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 w-full">
                  <label htmlFor="nuevo-codigo-fhl" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Código FHL
                  </label>
                  <input
                    id="nuevo-codigo-fhl"
                    type="text"
                    required
                    list="catalogo-filtros-fhl"
                    placeholder="Ej: FHL-001"
                    value={nuevoCodigoFhl}
                    onChange={(e) => setNuevoCodigoFhl(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 bg-white font-bold uppercase"
                  />
                  <datalist id="catalogo-filtros-fhl">
                    {catalogoFiltros.map((f) => (
                      <option key={f.codigo_fhl} value={f.codigo_fhl}>
                        {f.codigo_fhl} {f.descripcion_aplicacion ? `— ${f.descripcion_aplicacion}` : ''} {f.precio ? `($${Number(f.precio).toLocaleString('es-AR')})` : ''}
                      </option>
                    ))}
                  </datalist>
                </div>

                <div className="w-full sm:w-44">
                  <label htmlFor="nuevo-precio-especial" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Precio Especial ($)
                  </label>
                  <input
                    id="nuevo-precio-especial"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    placeholder="Ej: 15400"
                    value={nuevoPrecio}
                    onChange={(e) => setNuevoPrecio(e.target.value)}
                    className="w-full border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 bg-white font-mono font-bold"
                  />
                </div>

                <button
                  type="submit"
                  disabled={guardandoPrecio}
                  className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[38px] rounded font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {guardandoPrecio ? 'Guardando...' : 'Asignar Precio'}
                </button>
              </form>

              {/* Lista de precios */}
              {preciosCliente.length === 0 ? (
                <p className="text-xs text-slate-600 italic text-center py-6">
                  No hay precios especiales asignados para este cliente. Se utilizará el precio base de cada producto.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {preciosCliente.map((pc) => (
                    <div
                      key={pc.id}
                      className="p-3 bg-white rounded-md border border-slate-200 flex items-center justify-between shadow-xs"
                    >
                      <div>
                        <span className="font-bold text-blue-900 text-xs block">{pc.codigo_fhl}</span>
                        <span className="text-[11px] text-slate-600">
                          Actualizado: {new Date(pc.updated_at).toLocaleDateString('es-AR')}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-black text-slate-900 font-mono text-sm">
                          ${Number(pc.precio).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEliminarPrecio(pc.id, pc.codigo_fhl)}
                          className="text-slate-600 hover:text-red-700 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-red-50 transition-colors cursor-pointer"
                          title="Eliminar precio especial"
                          aria-label={`Eliminar precio especial de ${pc.codigo_fhl}`}
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                            <line x1="18" y1="6" x2="6" y2="18" />
                            <line x1="6" y1="6" x2="18" y2="18" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Modal Editar Cliente */}
      <AccessibleModal
        open={modalEditar}
        onClose={guardandoCliente ? () => {} : () => setModalEditar(false)}
        labelledBy="modal-editar-cliente-titulo"
        maxWidthClass="max-w-2xl"
        zIndexClass="z-[1000]"
      >
        <div className="bg-white rounded-lg shadow-2xl w-full p-6 fhl-zoom-in max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">
                Ficha de Cliente
              </span>
              <h2 id="modal-editar-cliente-titulo" className="text-lg font-black text-slate-900">
                Editar Configuración de {cliente.nombre}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setModalEditar(false)}
              disabled={guardandoCliente}
              aria-label="Cerrar modal"
              className="text-slate-600 hover:text-slate-900 p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 cursor-pointer disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {errorModal && (
            <div role="alert" className="mb-4 p-2.5 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold">
              {errorModal}
            </div>
          )}

          <form onSubmit={handleGuardarCliente} className="space-y-4">
            {/* Bloque 1: Identificación */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="edit-cliente-nombre" className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Razón Social / Nombre Comercial *
                </label>
                <input
                  id="edit-cliente-nombre"
                  type="text"
                  required
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  placeholder="Ej: Distribuidora Central S.A."
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none font-semibold"
                />
              </div>

                <div>
                  <label htmlFor="edit-cliente-cuit" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    CUIT / DNI
                  </label>
                  <input
                    id="edit-cliente-cuit"
                    type="text"
                    value={formCuit}
                    onChange={(e) => setFormCuit(e.target.value)}
                    placeholder="Ej: 30-71234567-8"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label htmlFor="edit-cliente-iva" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Condición Frente al IVA
                  </label>
                  <select
                    id="edit-cliente-iva"
                    value={formCondicionIva}
                    onChange={(e) => setFormCondicionIva(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="Responsable Inscripto">Responsable Inscripto</option>
                    <option value="Monotributo">Monotributo</option>
                    <option value="Exento">Exento</option>
                    <option value="Consumidor Final">Consumidor Final</option>
                  </select>
                </div>
              </div>

              {/* Bloque 2: Tipo de Cliente & Condiciones Comerciales */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50 rounded-md border border-slate-100">
                <div>
                  <label htmlFor="edit-cliente-tipo" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Tipo de Cliente
                  </label>
                  <select
                    id="edit-cliente-tipo"
                    value={formTipoCliente}
                    onChange={(e) => setFormTipoCliente(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="Mayorista">Mayorista</option>
                    <option value="Distribuidor">Distribuidor</option>
                    <option value="Casa de Repuestos">Casa de Repuestos</option>
                    <option value="Taller Mecánico">Taller Mecánico</option>
                    <option value="Minorista">Minorista</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-cliente-descuento" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Descuento Base (%)
                  </label>
                  <input
                    id="edit-cliente-descuento"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={formDescuento}
                    onChange={(e) => setFormDescuento(parseFloat(e.target.value) || 0)}
                    placeholder="0"
                    className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 bg-white font-mono font-bold focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-cliente-plazo" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Plazo de Pago
                  </label>
                  <select
                    id="edit-cliente-plazo"
                    value={formPlazoPago}
                    onChange={(e) => setFormPlazoPago(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="Contado">Contado</option>
                    <option value="15 días">15 días</option>
                    <option value="30 días">30 días</option>
                    <option value="45 días">45 días</option>
                    <option value="60 días">60 días</option>
                    <option value="Cuenta Corriente">Cuenta Corriente</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="edit-cliente-lista-precio" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Lista de Precios Predeterminada
                  </label>
                  <select
                    id="edit-cliente-lista-precio"
                    value={formListaPrecioId}
                    onChange={(e) => setFormListaPrecioId(e.target.value)}
                    className="w-full border border-slate-300 rounded-md px-2.5 py-1.5 text-xs text-slate-900 bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  >
                    <option value="">-- Automática / Predeterminada del Sistema --</option>
                    {listasPrecios.map((lp) => (
                      <option key={lp.id} value={lp.id}>
                        {lp.nombre} {lp.es_predeterminada ? '(Predeterminada)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Bloque 3: Contacto */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-cliente-telefono" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    id="edit-cliente-telefono"
                    type="text"
                    value={formTelefono}
                    onChange={(e) => setFormTelefono(e.target.value)}
                    placeholder="Ej: +54 9 11 4444-5555"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-cliente-email" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Correo Electrónico
                  </label>
                  <input
                    id="edit-cliente-email"
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="Ej: compras@distribuidora.com"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bloque 4: Ubicación */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label htmlFor="edit-cliente-direccion" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Dirección
                  </label>
                  <input
                    id="edit-cliente-direccion"
                    type="text"
                    value={formDireccion}
                    onChange={(e) => setFormDireccion(e.target.value)}
                    placeholder="Ej: Av. Rivadavia 1234"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-cliente-ciudad" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Ciudad / Localidad
                  </label>
                  <input
                    id="edit-cliente-ciudad"
                    type="text"
                    value={formCiudad}
                    onChange={(e) => setFormCiudad(e.target.value)}
                    placeholder="Ej: Rosario"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="edit-cliente-provincia" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                    Provincia
                  </label>
                  <input
                    id="edit-cliente-provincia"
                    type="text"
                    value={formProvincia}
                    onChange={(e) => setFormProvincia(e.target.value)}
                    placeholder="Ej: Santa Fe"
                    className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Bloque 5: Observaciones */}
              <div>
                <label htmlFor="edit-cliente-notas" className="block text-xs font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Notas u Observaciones Internas
                </label>
                <textarea
                  id="edit-cliente-notas"
                  rows={2}
                  value={formNotas}
                  onChange={(e) => setFormNotas(e.target.value)}
                  placeholder="Horarios de entrega, expreso habitual, etc..."
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none resize-none"
                />
              </div>

            <div className="mt-6 pt-3 border-t border-slate-100 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalEditar(false)}
                disabled={guardandoCliente}
                className="px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoCliente}
                className="px-5 py-2 min-h-[40px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-md transition-colors shadow disabled:opacity-50 cursor-pointer"
              >
                {guardandoCliente ? 'Guardando...' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        </div>
      </AccessibleModal>

      {/* Modal de Ajuste de Saldo */}
      {cliente && (
        <ModalAjusteSaldo
          abierto={modalSaldo}
          onCerrar={() => setModalSaldo(false)}
          cliente={{ id: cliente.id, nombre: cliente.nombre }}
          deudaActual={deudaTotal}
          saldoActual={saldoAFavor}
          saldoNetoActual={saldoNeto}
          onGuardado={async () => {
            notificarOk('Cuenta corriente actualizada con éxito');
            await cargarTodo();
          }}
        />
      )}

      {dialogo}
    </div>
  );
}

export default function ClienteDetallePage({ params }: PageProps) {
  const { id: clienteId } = use(params);
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-xs font-semibold text-slate-600">
          Cargando ficha del cliente...
        </div>
      }
    >
      <ClienteDetalleContenido clienteId={clienteId} />
    </Suspense>
  );
}
