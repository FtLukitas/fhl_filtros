'use client';

import { useState, useEffect, useCallback, use } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import { generarPDF } from '@/lib/generarPDF';
import { calcularResumenCuentaCliente } from '@/lib/cuentas-corrientes';
import { formatearCodigo } from '@/lib/codigos';
import type { Pedido, Pago, MetodoPago, EstadoPedido, EstadoPagoPedido, MovimientoSaldo } from '@/lib/types';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function PedidoDetallePage({ params }: PageProps) {
  const { id: pedidoId } = use(params);
  const router = useRouter();

  const [pedido, setPedido] = useState<Pedido | null>(null);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [fifoPedido, setFifoPedido] = useState<{ totalAbonadoFIFO: number; deudaRestanteFIFO: number; estadoPagoFIFO: EstadoPagoPedido } | null>(null);
  const [saldoCliente, setSaldoCliente] = useState<number>(0);
  const [cargando, setCargando] = useState(true);
  const [descargandoPDF, setDescargandoPDF] = useState(false);
  const [guardandoPago, setGuardandoPago] = useState(false);
  const [eliminandoPagoId, setEliminandoPagoId] = useState<string | null>(null);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [errorPago, setErrorPago] = useState<string | null>(null);
  const [errorPagina, setErrorPagina] = useState<string | null>(null);
  const { confirmar, dialogo } = useConfirmDialog();

  // Formulario de pago
  const [montoPago, setMontoPago] = useState('');
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('transferencia');
  const [notaPago, setNotaPago] = useState('');

  const notificarOk = (txt: string) => {
    setMensajeOk(txt);
    setTimeout(() => setMensajeOk(null), 3500);
  };

  const cargarPedido = useCallback(async () => {
    setCargando(true);
    setErrorPagina(null);
    try {
      // 1. Cargar pedido con cliente e ítems
      const { data: dbPedido, error: errPed } = await supabase
        .from('pedidos')
        .select('*, cliente:clientes(*), items:items_pedido(*)')
        .eq('id', pedidoId)
        .single();

      if (errPed || !dbPedido) {
        router.push('/admin/pedidos');
        return;
      }
      setPedido(dbPedido as Pedido);

      // 2. Cargar pagos de este pedido
      const { data: dbPagos, error: errPagos } = await supabase
        .from('pagos')
        .select('*')
        .eq('pedido_id', pedidoId)
        .order('fecha', { ascending: false });
      if (errPagos) throw errPagos;
      setPagos((dbPagos as Pago[]) || []);

      // 3. Cargar cuenta corriente unificada del cliente y cálculo FIFO de este pedido (paginado completo)
      if (dbPedido.cliente_id) {
        try {
          const [pedsCli, pagsCli, movsCli] = await Promise.all([
            fetchAllRows<Pedido>('pedidos', {
              applyFilter: (q) => q.eq('cliente_id', dbPedido.cliente_id),
            }),
            fetchAllRows<Pago>('pagos', {
              applyFilter: (q) => q.eq('cliente_id', dbPedido.cliente_id),
            }),
            fetchAllRows<MovimientoSaldo>('movimientos_saldo', {
              applyFilter: (q) => q.eq('cliente_id', dbPedido.cliente_id),
            }),
          ]);

          const resumen = calcularResumenCuentaCliente({
            pedidos: pedsCli,
            pagos: pagsCli,
            movimientosSaldo: movsCli,
          });

          const infoFIFO = resumen.pedidosConEstadoFIFO.find((x) => x.id === pedidoId);
          setFifoPedido(infoFIFO || null);
          setSaldoCliente(resumen.saldoAFavor);
        } catch (e) {
          console.error('Error al calcular resumen de cuenta FIFO en pedido:', e);
        }
      }
    } catch (err: unknown) {
      console.error('Error al cargar detalle del pedido:', err);
      const msg = err instanceof Error ? err.message : 'No se pudo cargar el detalle del pedido.';
      setErrorPagina(msg);
    } finally {
      setCargando(false);
    }
  }, [pedidoId, router]);

  useEffect(() => {
    let cancelado = false;
    Promise.resolve().then(() => {
      if (!cancelado) void cargarPedido();
    });
    return () => {
      cancelado = true;
    };
  }, [cargarPedido]);

  // Cambiar estado del pedido
  const handleCambiarEstado = async (nuevoEstado: EstadoPedido) => {
    const ok = await confirmar({
      titulo: 'Cambiar estado logístico',
      mensaje: `¿Cambiar estado logístico del pedido a "${nuevoEstado.toUpperCase()}"?`,
      confirmarTexto: 'Confirmar cambio',
      variante: nuevoEstado === 'cancelado' ? 'danger' : 'primary',
    });
    if (!ok) return;

    setErrorPagina(null);
    try {
      const { error } = await supabase
        .from('pedidos')
        .update({ estado: nuevoEstado, updated_at: new Date().toISOString() })
        .eq('id', pedidoId);

      if (error) throw error;
      notificarOk(`Pedido marcado como ${nuevoEstado}`);
      await cargarPedido();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al cambiar estado del pedido.';
      setErrorPagina(msg);
    }
  };

  // Descargar PDF del pedido
  const handleDescargarPDF = async () => {
    if (!pedido || !pedido.cliente) return;
    setDescargandoPDF(true);
    setErrorPagina(null);
    try {
      const itemsFactura = (pedido.items || []).map((it, idx) => ({
        id: String(it.id || idx),
        codigo_fhl: it.codigo_fhl,
        cantidad: it.cantidad,
        precioUnitario: it.precio_unitario,
      }));

      await generarPDF({
        cliente: pedido.cliente,
        items: itemsFactura,
        observaciones: pedido.observaciones || '',
        numeroPresupuesto: formatearCodigo(pedido.numero_secuencial, pedido.created_at),
        validezDias: 30,
        fechaCreacion: pedido.created_at,
        pedidoId: pedido.id,
      });
      notificarOk('Comprobante PDF generado');
    } catch (err) {
      console.error('Error al generar PDF del pedido:', err);
      setErrorPagina('No se pudo generar el comprobante PDF.');
    } finally {
      setDescargandoPDF(false);
    }
  };

  // Acciones de Papelera y Borrado Definitivo
  const handleSoftDelete = async () => {
    if (!pedido) return;
    const ok = await confirmar({
      titulo: 'Mover pedido a papelera',
      mensaje: `¿Mover a papelera el Pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)}?`,
      confirmarTexto: 'Mover a papelera',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    const { error } = await supabase.from('pedidos').update({ eliminado: true }).eq('id', pedido.id);
    if (error) {
      setErrorPagina(`No se pudo mover el pedido a papelera: ${error.message}`);
      return;
    }
    notificarOk('Pedido movido a la papelera');
    await cargarPedido();
  };

  const handleRestaurar = async () => {
    if (!pedido) return;
    setErrorPagina(null);
    const { error } = await supabase.from('pedidos').update({ eliminado: false }).eq('id', pedido.id);
    if (error) {
      setErrorPagina(`No se pudo restaurar el pedido: ${error.message}`);
      return;
    }
    notificarOk('Pedido restaurado con éxito');
    await cargarPedido();
  };

  const handleEliminarPermanente = async () => {
    if (!pedido) return;
    const ok = await confirmar({
      titulo: 'Eliminar pedido permanentemente',
      mensaje: `ATENCIÓN: ¿Eliminar PERMANENTEMENTE el Pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)} de la base de datos? Esta acción NO se puede deshacer. Se borrarán definitivamente el pedido, sus ítems y los pagos asociados.`,
      confirmarTexto: 'Eliminar definitivo',
      variante: 'danger',
    });
    if (!ok) return;

    setErrorPagina(null);
    try {
      setCargando(true);
      const { error: e1 } = await supabase.from('movimientos_saldo').delete().eq('referencia_pedido_id', pedido.id);
      if (e1) throw e1;
      const { error: e2 } = await supabase.from('pagos').delete().eq('pedido_id', pedido.id);
      if (e2) throw e2;
      const { error: e3 } = await supabase.from('items_pedido').delete().eq('pedido_id', pedido.id);
      if (e3) throw e3;
      const { error } = await supabase.from('pedidos').delete().eq('id', pedido.id);
      if (error) throw error;

      router.push('/admin/pedidos');
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPagina(`Error al eliminar pedido: ${msg}`);
      setCargando(false);
    }
  };

  // Cálculos financieros
  const pagosDirectos = pagos.reduce((sum, p) => sum + Number(p.monto || 0), 0);
  const totalPedido = Number(pedido?.total || 0);

  const esCanceladoOEliminado = pedido?.estado === 'cancelado' || Boolean(pedido?.eliminado);
  const totalPagado = esCanceladoOEliminado
    ? 0
    : fifoPedido
    ? fifoPedido.totalAbonadoFIFO
    : pagosDirectos;

  const deudaRestante = esCanceladoOEliminado
    ? 0
    : fifoPedido
    ? fifoPedido.deudaRestanteFIFO
    : Math.max(0, totalPedido - pagosDirectos);

  const estadoPago: EstadoPagoPedido = esCanceladoOEliminado
    ? 'impago'
    : fifoPedido
    ? fifoPedido.estadoPagoFIFO
    : deudaRestante <= 0.01 && totalPedido > 0
    ? 'saldado'
    : totalPagado > 0
    ? 'parcial'
    : 'impago';

  const acreditadoPorFIFO = Math.round(Math.max(0, totalPagado - pagosDirectos) * 100) / 100;

  // Registrar un pago
  const handleRegistrarPago = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pedido) return;

    const montoNum = parseFloat(montoPago);
    if (isNaN(montoNum) || montoNum <= 0) {
      setErrorPago('Ingresá un monto válido mayor a 0');
      return;
    }

    if (metodoPago === 'saldo_a_favor' && saldoCliente < montoNum) {
      setErrorPago(`Saldo a favor insuficiente ($${saldoCliente.toLocaleString('es-AR')}). Ingresá un monto menor o seleccioná otro método.`);
      return;
    }

    setGuardandoPago(true);
    setErrorPago(null);

    try {
      if (metodoPago === 'saldo_a_favor') {
        // 1. Insertar el pago con saldo a favor
        const { error: errPago } = await supabase.from('pagos').insert({
          pedido_id: pedido.id,
          cliente_id: pedido.cliente_id,
          monto: montoNum,
          metodo: 'saldo_a_favor',
          nota: notaPago.trim() || 'Pago con Saldo a Favor',
          fecha: new Date().toISOString(),
        });
        if (errPago) throw errPago;

        // 2. Descontar del libro mayor de saldo
        const { error: errMov } = await supabase.from('movimientos_saldo').insert({
          cliente_id: pedido.cliente_id,
          monto: -montoNum,
          tipo: 'aplicado',
          referencia_pedido_id: pedido.id,
          nota: `Aplicado al pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)}`,
          fecha: new Date().toISOString(),
        });
        if (errMov) throw errMov;
      } else {
        // Pago con método externo (efectivo, transferencia, cheque, etc.)
        if (montoNum <= deudaRestante) {
          // Si el monto cubre parte o el total de este pedido: insertar normalmente
          const { error: errPago } = await supabase.from('pagos').insert({
            pedido_id: pedido.id,
            cliente_id: pedido.cliente_id,
            monto: montoNum,
            metodo: metodoPago,
            nota: notaPago.trim() || null,
            fecha: new Date().toISOString(),
          });
          if (errPago) throw errPago;
        } else {
          // El monto supera la deuda de este pedido:
          // 1. Imputar a este pedido lo que debía (si debía > 0)
          const montoEstePedido = Math.max(0, deudaRestante);
          if (montoEstePedido > 0) {
            const { error: errPago } = await supabase.from('pagos').insert({
              pedido_id: pedido.id,
              cliente_id: pedido.cliente_id,
              monto: montoEstePedido,
              metodo: metodoPago,
              nota: notaPago.trim() || null,
              fecha: new Date().toISOString(),
            });
            if (errPago) throw errPago;
          }

          let remanente = Math.round((montoNum - montoEstePedido) * 100) / 100;

          // 2. Cargar estado de la cuenta del cliente para imputar sobrante en orden FIFO
          const [pedsCli, pagsCli, movsCli] = await Promise.all([
            fetchAllRows<Pedido>('pedidos', {
              applyFilter: (q) => q.eq('cliente_id', pedido.cliente_id),
            }),
            fetchAllRows<Pago>('pagos', {
              applyFilter: (q) => q.eq('cliente_id', pedido.cliente_id),
            }),
            fetchAllRows<MovimientoSaldo>('movimientos_saldo', {
              applyFilter: (q) => q.eq('cliente_id', pedido.cliente_id),
            }),
          ]);

          const resumenCliente = calcularResumenCuentaCliente({
            pedidos: pedsCli,
            pagos: pagsCli,
            movimientosSaldo: movsCli,
          });

          // A. Absorber deuda anterior pendiente (si existía)
          if (resumenCliente.deudaAnteriorRestante > 0 && remanente > 0) {
            const aCubrirAnt = Math.min(remanente, resumenCliente.deudaAnteriorRestante);
            const { error: errMovAnt } = await supabase.from('movimientos_saldo').insert({
              cliente_id: pedido.cliente_id,
              monto: aCubrirAnt,
              tipo: 'anticipo',
              nota: `Cobranza imputada a deuda anterior (del pago de $${montoNum.toLocaleString('es-AR')})`,
              fecha: new Date().toISOString(),
            });
            if (errMovAnt) throw errMovAnt;
            remanente = Math.round((remanente - aCubrirAnt) * 100) / 100;
          }

          // B. Imputar a otros pedidos pendientes en orden cronológico FIFO
          const otrosPendientes = resumenCliente.pedidosConEstadoFIFO.filter(
            (p) => p.id !== pedido.id && p.deudaRestanteFIFO > 0
          );

          for (const otroPed of otrosPendientes) {
            if (remanente <= 0) break;
            const aCubrir = Math.min(remanente, otroPed.deudaRestanteFIFO);
            const { error: errOtro } = await supabase.from('pagos').insert({
              pedido_id: otroPed.id,
              cliente_id: pedido.cliente_id,
              monto: aCubrir,
              metodo: metodoPago,
              nota: `Imputado del pago de $${montoNum.toLocaleString('es-AR')} en pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)}`,
              fecha: new Date().toISOString(),
            });
            if (errOtro) throw errOtro;
            remanente = Math.round((remanente - aCubrir) * 100) / 100;
          }

          // C. Si todavía sobra remanente tras saldar todos los pedidos y deudas:
          if (remanente > 0) {
            const { error: errExcedente } = await supabase.from('movimientos_saldo').insert({
              cliente_id: pedido.cliente_id,
              monto: remanente,
              tipo: 'anticipo',
              referencia_pedido_id: pedido.id,
              nota: `Saldo a favor restante de pago en pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)}`,
              fecha: new Date().toISOString(),
            });
            if (errExcedente) throw errExcedente;
          }
        }
      }

      notificarOk(`Pago de $${montoNum.toLocaleString('es-AR')} registrado con éxito`);
      setMontoPago('');
      setNotaPago('');
      await cargarPedido();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al registrar el pago';
      setErrorPago(msg);
    } finally {
      setGuardandoPago(false);
    }
  };

  // Aplicar saldo a favor existente en 1 click
  const handleAplicarSaldo = async () => {
    if (!pedido || saldoCliente <= 0 || deudaRestante <= 0) return;

    const montoAAplicar = Math.min(saldoCliente, deudaRestante);
    const ok = await confirmar({
      titulo: 'Aplicar saldo a favor',
      mensaje: `¿Aplicar $${montoAAplicar.toLocaleString('es-AR')} del saldo a favor de este cliente a la deuda del pedido?`,
      confirmarTexto: 'Aplicar saldo',
      variante: 'primary',
    });
    if (!ok) return;

    setGuardandoPago(true);
    setErrorPago(null);
    try {
      // 1. Registrar pago con método "saldo a favor"
      const { error: errPago } = await supabase.from('pagos').insert({
        pedido_id: pedido.id,
        cliente_id: pedido.cliente_id,
        monto: montoAAplicar,
        metodo: 'saldo_a_favor',
        nota: 'Pago aplicado desde Saldo a Favor del cliente',
        fecha: new Date().toISOString(),
      });
      if (errPago) throw errPago;

      // 2. Descontar del saldo del cliente (movimiento negativo)
      const { error: errMov } = await supabase.from('movimientos_saldo').insert({
        cliente_id: pedido.cliente_id,
        monto: -montoAAplicar,
        tipo: 'aplicado',
        referencia_pedido_id: pedido.id,
        nota: `Aplicado al pedido #${formatearCodigo(pedido.numero_secuencial, pedido.created_at)}`,
        fecha: new Date().toISOString(),
      });
      if (errMov) throw errMov;

      notificarOk(`Se aplicaron $${montoAAplicar.toLocaleString('es-AR')} del saldo a favor`);
      await cargarPedido();
    } catch (err: unknown) {
      console.error('Error al aplicar saldo:', err);
      const msg = err instanceof Error ? err.message : 'No se pudo aplicar el saldo a favor.';
      setErrorPago(msg);
    } finally {
      setGuardandoPago(false);
    }
  };

  // Saldar deuda total rápida en formulario
  const handleLlenarDeudaTotal = () => {
    if (deudaRestante > 0) {
      setMontoPago(deudaRestante.toString());
    }
  };

  // Eliminar un pago individual del historial de forma segura por ID puntual
  const handleEliminarPago = async (pago: Pago) => {
    const ok = await confirmar({
      titulo: 'Anular pago registrado',
      mensaje: `¿Estás seguro de anular el pago de $${Number(pago.monto).toLocaleString('es-AR')}? Si utilizó saldo a favor o generó excedente asociado, se revertirá ese movimiento.`,
      confirmarTexto: 'Anular pago',
      variante: 'danger',
    });
    if (!ok) return;

    setEliminandoPagoId(pago.id);
    setErrorPago(null);
    try {
      const { data: movsRelacionados, error: errMovFetch } = await supabase
        .from('movimientos_saldo')
        .select('id, tipo, monto, fecha, nota')
        .eq('referencia_pedido_id', pedidoId);
      if (errMovFetch) throw errMovFetch;

      const movsLista = movsRelacionados || [];

      // 1. Si era saldo a favor, eliminar únicamente el débito 'aplicado' más cercano que coincida exactamente con este monto
      if (pago.metodo === 'saldo_a_favor') {
        const pagoMs = new Date(pago.fecha).getTime();
        const candidatoAplicado = movsLista
          .filter(
            (m) =>
              m.tipo === 'aplicado' &&
              Math.abs(Number(m.monto) + Number(pago.monto)) < 0.01
          )
          .sort(
            (a, b) =>
              Math.abs(new Date(a.fecha).getTime() - pagoMs) -
              Math.abs(new Date(b.fecha).getTime() - pagoMs)
          )[0];

        if (candidatoAplicado) {
          const { error: errDelApl } = await supabase
            .from('movimientos_saldo')
            .delete()
            .eq('id', candidatoAplicado.id);
          if (errDelApl) throw errDelApl;
        }
      } else {
        // 2. Si era pago externo y generó un excedente puntual ('excedente' o 'anticipo' ligado al pedido), revertir ese registro exacto
        const pagoMs = new Date(pago.fecha).getTime();
        const candidatoExcedente = movsLista
          .filter(
            (m) =>
              m.tipo === 'excedente' ||
              (m.tipo === 'anticipo' &&
                Math.abs(new Date(m.fecha).getTime() - pagoMs) < 10000)
          )
          .sort(
            (a, b) =>
              Math.abs(new Date(a.fecha).getTime() - pagoMs) -
              Math.abs(new Date(b.fecha).getTime() - pagoMs)
          )[0];

        if (candidatoExcedente) {
          const { error: errDelExc } = await supabase
            .from('movimientos_saldo')
            .delete()
            .eq('id', candidatoExcedente.id);
          if (errDelExc) throw errDelExc;
        }
      }

      // 3. Eliminar el pago puntual
      const { error } = await supabase.from('pagos').delete().eq('id', pago.id);
      if (error) throw error;

      notificarOk('Pago anulado correctamente');
      await cargarPedido();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error desconocido';
      setErrorPago(`Error al eliminar pago: ${msg}`);
    } finally {
      setEliminandoPagoId(null);
    }
  };

  if (cargando || !pedido) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 border-[3px] border-blue-900 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
          Cargando detalle del pedido...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Banner de Pedido en Papelera */}
      {pedido.eliminado && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900">
          <div className="flex items-center gap-2">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-amber-700 shrink-0" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
            </svg>
            <span className="text-xs font-bold">
              Este pedido se encuentra en la papelera. Podés restaurarlo a la lista activa o eliminarlo de forma permanente.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestaurar}
              className="px-3 py-1.5 min-h-[36px] bg-green-700 hover:bg-green-800 text-white rounded-md text-xs font-bold transition-colors cursor-pointer"
            >
              Restaurar Pedido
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
          href="/admin/pedidos"
          className="text-xs font-bold text-slate-600 hover:text-blue-900 transition-colors inline-flex items-center gap-1.5 mb-2 min-h-[36px]"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Volver a Pedidos
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-black text-slate-900 tracking-tight font-mono">
                Pedido #{formatearCodigo(pedido.numero_secuencial, pedido.created_at)}
              </h1>

              {/* Badge Estado Logístico */}
              <span
                className={`px-2.5 py-0.5 rounded text-[11px] font-black uppercase tracking-wider ${
                  pedido.estado === 'entregado'
                    ? 'bg-green-100 text-green-800 border border-green-200'
                    : pedido.estado === 'confirmado'
                    ? 'bg-blue-100 text-blue-800 border border-blue-200'
                    : pedido.estado === 'cancelado'
                    ? 'bg-slate-100 text-slate-700 border border-slate-200'
                    : 'bg-amber-100 text-amber-900 border border-amber-200'
                }`}
                title="Estado de entrega logística"
              >
                Logística: {pedido.estado}
              </span>

              {/* Badge Estado de Pago */}
              <span
                className={`px-2.5 py-0.5 rounded text-[11px] font-black uppercase tracking-wider ${
                  estadoPago === 'saldado'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : estadoPago === 'parcial'
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'bg-red-100 text-red-800 border border-red-200'
                }`}
                title="Estado financiero del pago"
              >
                Pago: {estadoPago === 'saldado' ? 'Saldado' : estadoPago === 'parcial' ? 'Pago Parcial' : 'Impago'}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 mt-1.5 flex-wrap">
              {pedido.cliente && (
                <Link
                  href={`/admin/clientes/${pedido.cliente.id}`}
                  className="font-bold text-blue-900 hover:underline"
                >
                  {pedido.cliente.nombre}
                </Link>
              )}
              <span>• Fecha: {new Date(pedido.created_at).toLocaleDateString('es-AR', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}</span>
            </div>
          </div>

          {/* Acciones del Pedido */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Botón Editar Pedido */}
            {!pedido.eliminado && pedido.estado !== 'cancelado' && (
              <Link
                href={`/admin/facturador?pedidoId=${pedido.id}`}
                className="bg-amber-600 hover:bg-amber-700 active:scale-[0.98] text-white px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                title="Modificar cliente, filtros o cantidades de este pedido"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
                <span>Editar Pedido</span>
              </Link>
            )}

            {/* Botón Descargar PDF */}
            <button
              type="button"
              onClick={handleDescargarPDF}
              disabled={descargandoPDF}
              className="bg-white border border-slate-300 hover:border-blue-900 hover:text-blue-900 text-slate-700 px-3.5 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="Descargar comprobante / presupuesto PDF del pedido"
              aria-label="Descargar comprobante PDF del pedido"
            >
              {descargandoPDF ? (
                <div className="h-3.5 w-3.5 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              ) : (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              )}
              <span>Descargar PDF</span>
            </button>

            {pedido.estado === 'pendiente' && (
              <>
                <button
                  type="button"
                  onClick={() => handleCambiarEstado('confirmado')}
                  className="bg-blue-900 hover:bg-blue-800 text-white px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Confirmar Pedido</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCambiarEstado('cancelado')}
                  className="bg-slate-200 hover:bg-red-50 hover:text-red-700 text-slate-700 px-3 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all cursor-pointer"
                >
                  <span>Cancelar</span>
                </button>
              </>
            )}

            {pedido.estado === 'confirmado' && (
              <>
                <button
                  type="button"
                  onClick={() => handleCambiarEstado('entregado')}
                  className="bg-green-700 hover:bg-green-800 text-white px-4 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Marcar como Entregado</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCambiarEstado('cancelado')}
                  className="bg-slate-200 hover:bg-red-50 hover:text-red-700 text-slate-700 px-3 py-2 min-h-[38px] rounded-md text-xs font-bold transition-all cursor-pointer"
                >
                  <span>Cancelar</span>
                </button>
              </>
            )}

            {/* Mover a Papelera si está activo */}
            {!pedido.eliminado && (
              <button
                type="button"
                onClick={handleSoftDelete}
                className="bg-slate-100 hover:bg-red-50 hover:text-red-700 text-slate-600 p-2 min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-md transition-colors cursor-pointer"
                title="Mover pedido a la papelera"
                aria-label="Mover pedido a la papelera"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mensaje flotante de éxito */}
      {mensajeOk && (
        <div role="status" className="p-3 bg-green-50 border border-green-200 rounded-md text-green-800 text-xs font-bold fhl-fade-in">
          {mensajeOk}
        </div>
      )}

      {/* Grid Principal (Dos Columnas) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna Izquierda: Información del Pedido e Ítems (7 columnas) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Card Datos del Cliente */}
          {pedido.cliente && (
            <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm space-y-3">
              <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Datos del Cliente
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-600 block font-medium">Razón Social:</span>
                  <span className="font-bold text-slate-900 text-sm">{pedido.cliente.nombre}</span>
                </div>
                <div>
                  <span className="text-slate-600 block font-medium">CUIT / CUIL:</span>
                  <span className="font-mono text-slate-800 font-bold">{pedido.cliente.cuit || 'Sin CUIT'}</span>
                </div>
                <div>
                  <span className="text-slate-600 block font-medium">Condición de IVA:</span>
                  <span className="text-slate-800 font-semibold">{pedido.cliente.condicion_iva || 'No especificada'}</span>
                </div>
                <div>
                  <span className="text-slate-600 block font-medium">Dirección / Contacto:</span>
                  <span className="text-slate-800">
                    {[pedido.cliente.direccion, pedido.cliente.telefono, pedido.cliente.email]
                      .filter(Boolean)
                      .join(' • ') || 'Sin dirección ni contacto'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Card Tabla de Ítems */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Filtros del Pedido ({pedido.items?.length || 0})
              </h2>
              <span className="text-xs text-slate-600 font-semibold">
                {pedido.items?.reduce((s, it) => s + it.cantidad, 0)} unidades en total
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-[11px]">
                  <tr>
                    <th scope="col" className="p-3">Código FHL</th>
                    <th scope="col" className="p-3 text-center">Cantidad</th>
                    <th scope="col" className="p-3 text-right">Precio Unitario</th>
                    <th scope="col" className="p-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pedido.items?.map((it, idx) => {
                    const subtotal = it.cantidad * it.precio_unitario;
                    return (
                      <tr key={it.id || idx} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900 font-mono text-sm">
                          {it.codigo_fhl}
                        </td>
                        <td className="p-3 text-center font-bold text-slate-800">
                          {it.cantidad}
                        </td>
                        <td className="p-3 text-right font-mono text-slate-700">
                          ${it.precio_unitario.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="p-3 text-right font-black font-mono text-slate-900">
                          ${subtotal.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Total Footer */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Total del Pedido
              </span>
              <span className="text-xl font-black text-slate-900 font-mono">
                ${totalPedido.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Observaciones */}
          {pedido.observaciones && (
            <div className="bg-white rounded-lg p-4 border border-slate-200 shadow-sm">
              <h3 className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Observaciones
              </h3>
              <p className="text-xs text-slate-700 whitespace-pre-wrap">
                {pedido.observaciones}
              </p>
            </div>
          )}
        </div>

        {/* Columna Derecha: Estado Financiero & Registro de Pagos (5 columnas) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Card Resumen de Pagos / Deuda */}
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Estado de Cobranza
              </h2>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-black uppercase ${
                  estadoPago === 'saldado'
                    ? 'bg-green-100 text-green-800'
                    : estadoPago === 'parcial'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-red-100 text-red-800'
                }`}
              >
                {estadoPago}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">Monto Total:</span>
                <span className="font-bold text-slate-800 font-mono">
                  ${totalPedido.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-600">Total Abonado:</span>
                <span className="font-bold text-green-700 font-mono">
                  ${totalPagado.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between py-2 items-center">
                <span className="font-bold text-slate-800">Deuda Pendiente:</span>
                <span
                  className={`text-lg font-black font-mono ${
                    deudaRestante > 0 ? 'text-red-700' : 'text-green-700'
                  }`}
                >
                  ${deudaRestante.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Botón rápido Saldar Deuda */}
            {deudaRestante > 0 && (
              <button
                type="button"
                onClick={handleLlenarDeudaTotal}
                className="w-full py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 rounded text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Completar Deuda Total ($ {deudaRestante.toLocaleString('es-AR')}) en Formulario</span>
              </button>
            )}

            {/* Aviso de Saldo a Favor del cliente si tiene */}
            {saldoCliente > 0 && deudaRestante > 0 && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-md flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-blue-900 block">Saldo a favor disponible</span>
                  <span className="text-[11px] text-blue-800 font-mono font-bold">
                    ${saldoCliente.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleAplicarSaldo}
                  disabled={guardandoPago}
                  className="px-3 py-1.5 min-h-[36px] bg-blue-900 hover:bg-blue-800 text-white rounded-lg font-bold text-[11px] shadow-xs cursor-pointer disabled:opacity-50"
                >
                  Aplicar Saldo
                </button>
              </div>
            )}
          </div>

          {/* Formulario Registrar Pago */}
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Registrar Cobranza
            </h2>

            {errorPago && (
              <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold">
                {errorPago}
              </div>
            )}

            <form onSubmit={handleRegistrarPago} className="space-y-3">
              <div>
                <label htmlFor="pago-monto" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Monto a Pagar ($) *
                </label>
                <input
                  id="pago-monto"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={montoPago}
                  onChange={(e) => setMontoPago(e.target.value)}
                  placeholder={deudaRestante > 0 ? deudaRestante.toString() : '0.00'}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 font-mono font-bold focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pago-metodo" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Método de Cobro *
                </label>
                <select
                  id="pago-metodo"
                  value={metodoPago}
                  onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 bg-white font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none"
                >
                  <option value="transferencia">Transferencia Bancaria</option>
                  <option value="efectivo">Efectivo</option>
                  <option value="cheque">Cheque</option>
                  <option value="mercadopago">Mercado Pago</option>
                  {saldoCliente > 0 && (
                    <option value="saldo_a_favor">
                      Saldo a Favor del Cliente (Disp: ${saldoCliente.toLocaleString('es-AR')})
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="pago-nota" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Nota / Referencia de comprobante
                </label>
                <input
                  id="pago-nota"
                  type="text"
                  value={notaPago}
                  onChange={(e) => setNotaPago(e.target.value)}
                  placeholder="Ej: Transferencia Banco Galicia #93821"
                  className="w-full border border-slate-300 rounded-md px-3 py-2 text-xs text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
              </div>

              {parseFloat(montoPago) > deudaRestante && deudaRestante > 0 && metodoPago !== 'saldo_a_favor' && (
                <p className="text-[11px] text-blue-800 bg-blue-50 border border-blue-200 p-2.5 rounded-md font-medium">
                  El monto supera la deuda de este pedido. Los{' '}
                  <strong>${(parseFloat(montoPago) - deudaRestante).toLocaleString('es-AR')}</strong> restantes se imputarán por orden FIFO a deudas/pedidos pendientes del cliente y el sobrante quedará como saldo a favor.
                </p>
              )}

              <button
                type="submit"
                disabled={guardandoPago || !montoPago}
                className="w-full bg-green-700 hover:bg-green-800 text-white font-bold py-2.5 min-h-[40px] rounded-md text-xs transition-all shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {guardandoPago ? (
                  <>
                    <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                    <span>Guardando pago...</span>
                  </>
                ) : (
                  <span>Registrar Cobranza</span>
                )}
              </button>
            </form>
          </div>

          {/* Historial de Pagos de este pedido */}
          <div className="bg-white rounded-lg p-5 border border-slate-200 shadow-sm space-y-3">
            <h2 className="text-xs font-bold text-slate-600 uppercase tracking-wider">
              Historial de Pagos ({pagos.length + (acreditadoPorFIFO > 0 ? 1 : 0)})
            </h2>

            {pagos.length === 0 && acreditadoPorFIFO <= 0 ? (
              <p className="text-xs text-slate-600 italic py-3 text-center">
                Aún no se registraron pagos para este pedido.
              </p>
            ) : (
              <div className="space-y-2">
                {/* Ítem informativo de acreditación por cuenta corriente FIFO */}
                {acreditadoPorFIFO > 0 && (
                  <div className="p-3 bg-amber-50/80 rounded-md border border-amber-200 text-xs flex items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-emerald-700 font-mono text-sm">
                          +${acreditadoPorFIFO.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </span>
                        <span className="font-bold px-1.5 py-0.5 rounded text-[11px] uppercase bg-amber-100 text-amber-900 border border-amber-300">
                          Imputación por pago anterior
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-700 block mt-0.5">
                        Acreditado automáticamente de pagos/transferencias en cuenta corriente del cliente
                      </span>
                    </div>
                    {pedido?.cliente_id && (
                      <Link
                        href={`/admin/clientes/${pedido.cliente_id}`}
                        className="text-[11px] font-bold text-blue-900 hover:underline shrink-0 py-1"
                      >
                        Ver Cuenta →
                      </Link>
                    )}
                  </div>
                )}

                {pagos.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-slate-50 rounded-md border border-slate-100 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-green-700 font-mono text-sm">
                          +${Number(p.monto || 0).toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                        </span>
                        <span className={`font-bold px-1.5 py-0.5 rounded text-[11px] uppercase ${
                          p.metodo === 'saldo_a_favor'
                            ? 'bg-blue-100 text-blue-900 border border-blue-200'
                            : 'bg-slate-200 text-slate-800'
                        }`}>
                          {p.metodo === 'saldo_a_favor' ? 'Saldo a Favor' : p.metodo === 'mercadopago' ? 'Mercado Pago' : p.metodo}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-600 block mt-0.5">
                        {new Date(p.fecha).toLocaleDateString('es-AR')} • {p.nota || 'Sin nota'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleEliminarPago(p)}
                      disabled={eliminandoPagoId === p.id}
                      className="text-slate-600 hover:text-red-700 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-red-50 transition-colors cursor-pointer"
                      title="Anular / Eliminar este pago"
                      aria-label={`Anular pago de $${Number(p.monto || 0).toLocaleString('es-AR')}`}
                    >
                      {eliminandoPagoId === p.id ? (
                        <div className="h-3.5 w-3.5 border-2 border-red-700 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                      ) : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                        </svg>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {dialogo}
    </div>
  );
}
