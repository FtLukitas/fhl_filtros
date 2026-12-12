'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { construirUrlQuery, urlActualConQuery, type QueryParamValue } from '../../../../lib/url-state';
import { supabase } from '../../../../lib/supabase';
import { calcularResumenCuentaCliente } from '../../../../lib/cuentas-corrientes';
import type { Cliente, ListaPrecio, Pedido, Pago, MovimientoSaldo } from '../../../../lib/types';

function obtenerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

interface SelectorClienteProps {
  clienteSeleccionado: Cliente | null;
  onSeleccionar: (cliente: Cliente | null) => void;
}

type Vista = 'selector' | 'formulario' | 'eliminados';

interface FormData {
  nombre: string;
  cuit: string;
  direccion: string;
  telefono: string;
  email: string;
  listaPrecioId: string;
}

const formVacio: FormData = {
  nombre: '',
  cuit: '',
  direccion: '',
  telefono: '',
  email: '',
  listaPrecioId: '',
};

export default function SelectorCliente({ clienteSeleccionado, onSeleccionar }: SelectorClienteProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const clienteVistaParam = searchParams.get('clienteVista');
  const esEdicionUrl = clienteVistaParam === 'editar' && Boolean(clienteSeleccionado);
  const vista: Vista =
    clienteVistaParam === 'eliminados'
      ? 'eliminados'
      : clienteVistaParam === 'nuevo' || esEdicionUrl
      ? 'formulario'
      : 'selector';
  const editandoId = esEdicionUrl && clienteSeleccionado ? clienteSeleccionado.id : null;

  const expectedDraftKey = editandoId ? `editar:${editandoId}` : 'nuevo';
  const baseFormData = useMemo<FormData>(() => {
    if (editandoId && clienteSeleccionado) {
      return {
        nombre: clienteSeleccionado.nombre,
        cuit: clienteSeleccionado.cuit || '',
        direccion: clienteSeleccionado.direccion || '',
        telefono: '',
        email: '',
        listaPrecioId: clienteSeleccionado.lista_precio_id || '',
      };
    }
    return formVacio;
  }, [editandoId, clienteSeleccionado]);

  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [clientesEliminados, setClientesEliminados] = useState<Cliente[]>([]);
  const [listasPrecios, setListasPrecios] = useState<ListaPrecio[]>([]);
  const [cargando, setCargando] = useState(true);
  const [borradorForm, setBorradorForm] = useState<{ key: string; data: FormData } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmarEliminar, setConfirmarEliminar] = useState(false);
  const [saldoNetoCliente, setSaldoNetoCliente] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const formData =
    borradorForm && borradorForm.key === expectedDraftKey ? borradorForm.data : baseFormData;

  const actualizarCampoForm = (patch: Partial<FormData>) => {
    setBorradorForm({ key: expectedDraftKey, data: { ...formData, ...patch } });
  };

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

  // Cargar saldo neto del cliente seleccionado
  useEffect(() => {
    if (!clienteSeleccionado) return;
    let cancelado = false;

    async function cargarSaldo(clienteId: string) {
      try {
        const [resPed, resPag, resMov] = await Promise.all([
          supabase.from('pedidos').select('*').eq('cliente_id', clienteId),
          supabase.from('pagos').select('*').eq('cliente_id', clienteId),
          supabase.from('movimientos_saldo').select('*').eq('cliente_id', clienteId),
        ]);

        if (cancelado) return;

        const resumen = calcularResumenCuentaCliente({
          pedidos: (resPed.data as Pedido[]) || [],
          pagos: (resPag.data as Pago[]) || [],
          movimientosSaldo: (resMov.data as MovimientoSaldo[]) || [],
        });

        setSaldoNetoCliente(resumen.saldoNeto);
      } catch (e) {
        console.error('Error al cargar saldo del cliente:', e);
      }
    }

    void cargarSaldo(clienteSeleccionado.id);
    return () => {
      cancelado = true;
    };
  }, [clienteSeleccionado]);

  const saldoVisible = clienteSeleccionado ? saldoNetoCliente : null;

  // Cargar clientes activos y listas de precios
  const cargarDatos = async () => {
    setCargando(true);
    try {
      const [resCli, resListas] = await Promise.all([
        supabase.from('clientes').select('*').eq('eliminado', false).order('nombre'),
        supabase.from('listas_precios').select('*').eq('activa', true).eq('eliminado', false).order('nombre'),
      ]);

      if (resCli.data) setClientes(resCli.data as Cliente[]);
      if (resListas.data) setListasPrecios(resListas.data as ListaPrecio[]);
    } catch (err) {
      console.error('Error al cargar datos:', err);
    } finally {
      setCargando(false);
    }
  };

  // Cargar clientes eliminados
  const cargarEliminados = useCallback(async () => {
    const { data } = await supabase
      .from('clientes')
      .select('*')
      .eq('eliminado', true)
      .order('nombre');
    setClientesEliminados((data as Cliente[]) || []);
  }, []);

  useEffect(() => {
    let cancelado = false;
    Promise.resolve().then(() => {
      if (!cancelado) void cargarDatos();
    });
    return () => {
      cancelado = true;
    };
  }, []);

  useEffect(() => {
    if (vista !== 'eliminados') return;
    let cancelado = false;
    Promise.resolve().then(async () => {
      const { data } = await supabase
        .from('clientes')
        .select('*')
        .eq('eliminado', true)
        .order('nombre');
      if (!cancelado) {
        setClientesEliminados((data as Cliente[]) || []);
      }
    });
    return () => {
      cancelado = true;
    };
  }, [vista]);

  // Focus en input al abrir formulario
  useEffect(() => {
    if (vista === 'formulario' && inputRef.current) {
      inputRef.current.focus();
    }
  }, [vista]);

  const abrirNuevo = () => {
    setBorradorForm({ key: 'nuevo', data: formVacio });
    setError(null);
    navegarQuery({ clienteVista: 'nuevo' });
  };

  const abrirEditar = () => {
    if (!clienteSeleccionado) return;
    setBorradorForm({
      key: `editar:${clienteSeleccionado.id}`,
      data: {
        nombre: clienteSeleccionado.nombre,
        cuit: clienteSeleccionado.cuit || '',
        direccion: clienteSeleccionado.direccion || '',
        telefono: '',
        email: '',
        listaPrecioId: clienteSeleccionado.lista_precio_id || '',
      },
    });
    setError(null);
    navegarQuery({ clienteVista: 'editar' });
  };

  const abrirEliminados = () => {
    setError(null);
    navegarQuery({ clienteVista: 'eliminados' });
  };

  const cancelar = () => {
    setBorradorForm(null);
    setError(null);
    navegarQuery({ clienteVista: null });
  };

  const guardar = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!formData.nombre.trim()) {
      setError('El nombre o razón social es obligatorio');
      return;
    }

    setGuardando(true);
    setError(null);

    // Combinar datos de contacto en direccion para conservarlos de forma limpia
    let direccionCompleta = formData.direccion.trim();
    const contactos: string[] = [];
    if (formData.telefono.trim()) contactos.push(`Tel: ${formData.telefono.trim()}`);
    if (formData.email.trim()) contactos.push(`Email: ${formData.email.trim()}`);
    
    if (contactos.length > 0) {
      direccionCompleta = direccionCompleta
        ? `${direccionCompleta} (${contactos.join(' - ')})`
        : contactos.join(' - ');
    }

    const payload = {
      nombre: formData.nombre.trim(),
      cuit: formData.cuit.trim() || null,
      direccion: direccionCompleta || null,
      lista_precio_id: formData.listaPrecioId || null,
    };

    try {
      if (editandoId) {
        const { error: err } = await supabase
          .from('clientes')
          .update(payload)
          .eq('id', editandoId);

        if (err) throw err;

        if (clienteSeleccionado?.id === editandoId) {
          onSeleccionar({
            ...clienteSeleccionado,
            nombre: payload.nombre,
            cuit: payload.cuit,
            direccion: payload.direccion,
            lista_precio_id: payload.lista_precio_id,
          });
        }
      } else {
        const { data, error: err } = await supabase
          .from('clientes')
          .insert({
            ...payload,
            eliminado: false,
          })
          .select()
          .single();

        if (err) throw err;
        onSeleccionar(data as Cliente);
      }

      await cargarDatos();
      setBorradorForm(null);
      navegarQuery({ clienteVista: null });
    } catch (err: unknown) {
      console.error(err);
      setError(obtenerMensajeError(err, 'Error al guardar cliente. Intentá de nuevo.'));
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!clienteSeleccionado) return;

    setGuardando(true);
    try {
      const { error: err } = await supabase
        .from('clientes')
        .update({ eliminado: true })
        .eq('id', clienteSeleccionado.id);

      if (err) throw err;

      onSeleccionar(null);
      await cargarDatos();
      setConfirmarEliminar(false);
    } catch (err) {
      console.error(err);
      setError('Error al eliminar cliente');
    } finally {
      setGuardando(false);
    }
  };

  const inputClase =
    'w-full border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600';

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 space-y-4">
      {/* Encabezado */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="text-xs font-bold text-slate-700 uppercase tracking-widest">
          Cliente
        </h2>
        {vista === 'selector' && (
          <button
            type="button"
            onClick={abrirEliminados}
            className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 transition-colors px-2 py-1.5 min-h-[34px] rounded cursor-pointer"
          >
            Ver eliminados
          </button>
        )}
      </div>

      {/* Mensaje de error */}
      {error && (
        <div role="alert" className="p-2.5 bg-red-50 border border-red-200 rounded text-red-800 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* ===== VISTA SELECTOR ===== */}
      {vista === 'selector' && (
        <div>
          <div className="flex gap-2">
            <select
              value={clienteSeleccionado?.id || ''}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) {
                  onSeleccionar(null);
                } else {
                  const c = clientes.find((item) => item.id === id);
                  onSeleccionar(c || null);
                }
              }}
              aria-label="Seleccionar cliente registrado"
              className="flex-1 border border-slate-300 rounded px-3 py-2 text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 font-medium"
              disabled={cargando}
            >
              <option value="">
                {cargando ? 'Cargando clientes...' : '— Seleccionar cliente —'}
              </option>
              {clientes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}{c.cuit ? ` (${c.cuit})` : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={abrirNuevo}
              className="bg-blue-900 hover:bg-blue-800 text-white px-3 py-2 min-h-[38px] rounded text-xs font-bold transition-colors flex items-center gap-1 shrink-0 cursor-pointer shadow-xs"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Nuevo</span>
            </button>
          </div>

          {/* Info del cliente seleccionado + acciones */}
          {clienteSeleccionado && (
            <div className="mt-3 bg-slate-50 border border-slate-200 rounded p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="font-bold text-slate-900 text-sm">{clienteSeleccionado.nombre}</p>
                    {clienteSeleccionado.lista_precio_id && (() => {
                      const lp = listasPrecios.find((l) => l.id === clienteSeleccionado.lista_precio_id);
                      if (!lp) return null;
                      return (
                        <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {lp.nombre}
                        </span>
                      );
                    })()}
                  </div>

                  {clienteSeleccionado.cuit && (
                    <p className="text-slate-600 font-mono">CUIT: {clienteSeleccionado.cuit}</p>
                  )}
                  {clienteSeleccionado.direccion && (
                    <p className="text-slate-700">{clienteSeleccionado.direccion}</p>
                  )}
                  {(clienteSeleccionado.telefono || clienteSeleccionado.email) && (
                    <p className="text-slate-600">
                      {[clienteSeleccionado.telefono, clienteSeleccionado.email].filter(Boolean).join(' • ')}
                    </p>
                  )}

                  {/* Badge de Saldo Neto */}
                  {saldoVisible !== null && (
                    <div className="pt-1.5 flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                          saldoVisible < 0
                            ? 'bg-red-100 text-red-700'
                            : saldoVisible > 0
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {saldoVisible < 0
                          ? `Saldo Deudor: -$${Math.abs(saldoVisible).toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                          : saldoVisible > 0
                          ? `Saldo a Favor: +$${saldoVisible.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                          : 'Cuenta al día ($0,00)'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={abrirEditar}
                    className="text-blue-700 hover:text-blue-900 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-blue-50 transition-colors cursor-pointer"
                    title="Editar cliente"
                    aria-label={`Editar datos de ${clienteSeleccionado.nombre}`}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  {!confirmarEliminar ? (
                    <button
                      type="button"
                      onClick={() => setConfirmarEliminar(true)}
                      className="text-red-600 hover:text-red-800 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-red-50 transition-colors cursor-pointer"
                      title="Eliminar cliente"
                      aria-label={`Eliminar cliente ${clienteSeleccionado.nombre}`}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                      </svg>
                    </button>
                  ) : (
                    <div className="flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        onClick={eliminar}
                        disabled={guardando}
                        className="text-xs bg-red-700 hover:bg-red-800 text-white px-2.5 py-1.5 min-h-[34px] rounded font-bold transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {guardando ? '...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmarEliminar(false)}
                        className="text-xs text-slate-700 hover:text-slate-900 px-2.5 py-1.5 min-h-[34px] rounded transition-colors cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== VISTA FORMULARIO (Crear / Editar) ===== */}
      {vista === 'formulario' && (
        <form onSubmit={guardar} className="space-y-3">
          <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            {editandoId ? 'Editar Cliente' : 'Nuevo Cliente'}
          </p>

          <div className="space-y-3">
            <div>
              <label htmlFor="facturador-cliente-nombre" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Nombre / Razón Social *
              </label>
              <input
                id="facturador-cliente-nombre"
                ref={inputRef}
                type="text"
                required
                value={formData.nombre}
                onChange={(e) => actualizarCampoForm({ nombre: e.target.value })}
                placeholder="Ej: Distribuidora Automotriz Norte S.A."
                className={inputClase}
              />
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="facturador-cliente-cuit" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  CUIT / CUIL
                </label>
                <input
                  id="facturador-cliente-cuit"
                  type="text"
                  value={formData.cuit}
                  onChange={(e) => actualizarCampoForm({ cuit: e.target.value })}
                  placeholder="Ej: 30-12345678-9"
                  className={inputClase}
                />
              </div>

              <div>
                <label htmlFor="facturador-cliente-lista" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Lista de Precios Predeterminada
                </label>
                <select
                  id="facturador-cliente-lista"
                  value={formData.listaPrecioId}
                  onChange={(e) => actualizarCampoForm({ listaPrecioId: e.target.value })}
                  className={`${inputClase} bg-white`}
                >
                  <option value="">-- Predeterminada General --</option>
                  {listasPrecios.map((lp) => (
                    <option key={lp.id} value={lp.id}>
                      {lp.nombre} {lp.es_predeterminada ? '(Global)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="facturador-cliente-dir" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                Dirección
              </label>
              <input
                id="facturador-cliente-dir"
                type="text"
                value={formData.direccion}
                onChange={(e) => actualizarCampoForm({ direccion: e.target.value })}
                placeholder="Ej: Av. Rivadavia 1234, CABA"
                className={inputClase}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="facturador-cliente-tel" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Teléfono / WhatsApp
                </label>
                <input
                  id="facturador-cliente-tel"
                  type="text"
                  value={formData.telefono}
                  onChange={(e) => actualizarCampoForm({ telefono: e.target.value })}
                  placeholder="Ej: 11 2345-6789"
                  className={inputClase}
                />
              </div>
              <div>
                <label htmlFor="facturador-cliente-email" className="block text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1">
                  Email
                </label>
                <input
                  id="facturador-cliente-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => actualizarCampoForm({ email: e.target.value })}
                  placeholder="ej@empresa.com"
                  className={inputClase}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={cancelar}
              className="px-3.5 py-1.5 min-h-[38px] text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="px-4 py-1.5 min-h-[38px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {guardando ? 'Guardando...' : (editandoId ? 'Guardar Cambios' : 'Crear Cliente')}
            </button>
          </div>
        </form>
      )}

      {/* ===== VISTA ELIMINADOS ===== */}
      {vista === 'eliminados' && (
        <div className="space-y-3">
          <p className="text-xs font-bold text-slate-800 uppercase tracking-wider">
            Clientes en Papelera
          </p>
          {clientesEliminados.length === 0 ? (
            <p className="text-xs text-slate-600 py-3 text-center italic">
              No hay clientes en la papelera.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {clientesEliminados.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-800">{c.nombre}</span>
                    {c.cuit && <span className="text-slate-600 ml-2 font-mono">({c.cuit})</span>}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const { error: errRestore } = await supabase
                        .from('clientes')
                        .update({ eliminado: false })
                        .eq('id', c.id);
                      if (errRestore) {
                        setError('No se pudo restaurar el cliente.');
                        return;
                      }
                      await cargarDatos();
                      await cargarEliminados();
                    }}
                    className="text-xs text-green-700 hover:text-green-800 font-bold cursor-pointer px-2 py-1.5 min-h-[34px]"
                  >
                    Restaurar
                  </button>
                </div>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={cancelar}
            className="w-full py-2 min-h-[38px] text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded font-semibold transition-colors cursor-pointer"
          >
            Volver al Selector
          </button>
        </div>
      )}
    </div>
  );
}
