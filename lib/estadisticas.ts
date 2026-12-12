import type {
  Cliente,
  EstadoPedido,
  Filtro,
  ItemListaPrecio,
  ItemPedido,
  ListaPrecio,
  MovimientoSaldo,
  Pago,
  Pedido,
  PrecioCliente,
  Vehiculo,
} from './types';
import { calcularResumenCuentaCliente } from './cuentas-corrientes';
import { compararCodigoFiltro, esCodigoFiltroFHL, formatearCodigo } from './codigos';

export type PeriodoPreset =
  | 'hoy'
  | 'esta_semana'
  | 'ultimos_7'
  | 'este_mes'
  | 'ultimos_30'
  | 'ultimos_90'
  | 'este_anio'
  | 'todo'
  | 'personalizado';

export type GranularidadTemporal = 'auto' | 'dia' | 'semana' | 'mes';

export interface FiltrosEstadisticas {
  periodo: PeriodoPreset;
  fechaDesde?: string;
  fechaHasta?: string;
  estadoLogistico: 'todos' | EstadoPedido;
  clienteId: string;
  tipoCliente: string;
  listaPrecioId: string;
  plazoPago: string;
  soloFiltrosFHL: boolean;
  incluirCancelados: boolean;
  granularidad: GranularidadTemporal;
}

export const FILTROS_ESTADISTICAS_DEFAULT: FiltrosEstadisticas = {
  periodo: 'todo',
  fechaDesde: '',
  fechaHasta: '',
  estadoLogistico: 'todos',
  clienteId: '',
  tipoCliente: '',
  listaPrecioId: '',
  plazoPago: '',
  soloFiltrosFHL: false,
  incluirCancelados: false,
  granularidad: 'auto',
};

export const ETIQUETAS_PERIODO: Record<PeriodoPreset, string> = {
  hoy: 'Hoy',
  esta_semana: 'Esta semana',
  ultimos_7: 'Últimos 7 días',
  este_mes: 'Este mes',
  ultimos_30: 'Últimos 30 días',
  ultimos_90: 'Últimos 90 días',
  este_anio: 'Este año',
  todo: 'Todo el historial',
  personalizado: 'Personalizado',
};

export interface DatosCrudosEstadisticas {
  pedidos: Pedido[];
  itemsPedido: ItemPedido[];
  clientes: Cliente[];
  pagos: Pago[];
  movimientosSaldo: MovimientoSaldo[];
  filtrosCatalogo: Filtro[];
  vehiculos: Vehiculo[];
  listasPrecios: ListaPrecio[];
  itemsListaPrecio: ItemListaPrecio[];
  preciosCliente: PrecioCliente[];
  fechaReferencia?: Date;
}

export interface RangoFechasResuelto {
  inicio: Date | null;
  fin: Date | null;
  rangoAnterior: { inicio: Date; fin: Date } | null;
  etiqueta: string;
}

export interface KPIsGenerales {
  facturacionTotal: number;
  facturacionAnterior: number | null;
  variacionFacturacionPct: number | null;
  cobranzaPeriodo: number;
  cobranzaAnterior: number | null;
  variacionCobranzaPct: number | null;
  ratioCobranzaFacturacionPct: number;
  deudaTotalActual: number;
  clientesConDeudaCount: number;
  saldoAFavorTotalActual: number;
  deudaVencidaMas30: number;
  pedidosActivosCount: number;
  pedidosAnteriorCount: number | null;
  variacionPedidosPct: number | null;
  ticketPromedio: number;
  ticketAnterior: number | null;
  variacionTicketPct: number | null;
  pedidosCanceladosCount: number;
  montoCancelado: number;
  tasaCancelacionPct: number;
  pedidosEnPapeleraCount: number;
  unidadesVendidas: number;
  unidadesAnterior: number | null;
  variacionUnidadesPct: number | null;
  promedioUnidadesPorPedido: number;
  codigosDistintosVendidos: number;
  clientesActivosPeriodo: number;
  clientesRegistradosActivos: number;
  clientesNuevosPeriodo: number;
  clientesRecurrentesPeriodo: number;
  tasaRecompraPct: number;
  diasPromedioCobroGlobal: number | null;
  diasMedianaCobroGlobal: number | null;
  catalogoTotalActivos: number;
  catalogoVendidosPeriodo: number;
  catalogoSinVentasPeriodo: number;
  rotacionCatalogoPct: number;
}

export interface PuntoTemporal {
  clave: string;
  etiqueta: string;
  facturacion: number;
  cobranzas: number;
  pedidos: number;
  unidades: number;
}

export interface PuntoDiaSemana {
  diaIndex: number;
  diaNombre: string;
  pedidos: number;
  facturacion: number;
  unidades: number;
}

export interface DistribucionEstadoItem {
  clave: string;
  etiqueta: string;
  cantidad: number;
  monto: number;
  deudaRestante?: number;
  porcentaje: number;
}

export type ClaseABC = 'A' | 'B' | 'C' | 'SIN_VENTAS';

export interface EstadisticaFiltro {
  codigo_fhl: string;
  enCatalogo: boolean;
  esFHL: boolean;
  descripcion: string | null;
  equivalencias: string | null;
  dimensiones: string | null;
  precioCatalogo: number | null;
  activoWeb: boolean;
  unidadesVendidas: number;
  facturacionTotal: number;
  participacionFacturacionPct: number;
  participacionAcumuladaPct: number;
  claseABC: ClaseABC;
  pedidosCount: number;
  clientesUnicosCount: number;
  promedioUnidadesPorPedido: number;
  precioPromedioVendido: number;
  precioMinVendido: number;
  precioMaxVendido: number;
  ultimaVentaFecha: string | null;
  diasDesdeUltimaVenta: number | null;
  marcasCompatibles: string[];
}

export interface ParAfinidadFiltro {
  codigoA: string;
  codigoB: string;
  pedidosJuntos: number;
  porcentajePedidos: number;
}

export interface EstadisticaMarcaVehiculo {
  marca: string;
  filtrosDistintosVendidos: number;
  unidadesAsociadas: number;
  facturacionAsociada: number;
  pedidosAsociados: number;
  aplicacionesEnCatalogo: number;
}

export type CategoriaVelocidadPago =
  | 'inmediato'
  | 'rapido'
  | 'normal'
  | 'lento'
  | 'muy_lento'
  | 'sin_datos';

export interface EstadisticaCliente {
  cliente: Cliente;
  listaPrecioNombre: string;
  pedidosPeriodo: number;
  pedidosHistoricos: number;
  unidadesPeriodo: number;
  facturacionPeriodo: number;
  participacionPct: number;
  ticketPromedio: number;
  codigosDistintosPeriodo: number;
  filtroFavorito: { codigo_fhl: string; unidades: number } | null;
  primeraCompraFecha: string | null;
  ultimaCompraFecha: string | null;
  diasDesdeUltimaCompra: number | null;
  frecuenciaPromedioDias: number | null;
  deudaActual: number;
  saldoAFavor: number;
  saldoNeto: number;
  diasPromedioPago: number | null;
  categoriaVelocidadPago: CategoriaVelocidadPago;
}

export interface SegmentoEstadistica {
  etiqueta: string;
  clientesCount: number;
  pedidosCount: number;
  unidades: number;
  facturacion: number;
  participacionPct: number;
  ticketPromedio: number;
}

export type TramoAging = '0-15' | '16-30' | '31-60' | '60+';

export interface DetallePedidoPagoFIFO {
  pedidoId: string;
  codigoPedido: string;
  fechaPedido: string;
  total: number;
  totalAbonado: number;
  deudaRestante: number;
  estadoLogistico: EstadoPedido;
  estadoPago: 'saldado' | 'parcial' | 'impago';
  fechaSaldado: string | null;
  diasParaSaldar: number | null;
  diasPonderadosPago: number | null;
  diasImpago: number | null;
  pagoAnticipado: boolean;
  tramoAging: TramoAging | null;
}

export interface EstadisticaPagoCliente {
  cliente: Cliente;
  pedidosActivosCount: number;
  pedidosSaldadosCount: number;
  pedidosParcialesCount: number;
  pedidosImpagosCount: number;
  diasPromedioSaldado: number | null;
  diasMedianaSaldado: number | null;
  diasMinSaldado: number | null;
  diasMaxSaldado: number | null;
  diasEfectivoConAbiertos: number | null;
  diasDeudaMasAntigua: number;
  totalComprado: number;
  totalCargosManuales: number;
  totalPagado: number;
  deudaActual: number;
  saldoAFavor: number;
  saldoNeto: number;
  tasaCobranzaPct: number;
  metodoPagoPreferido: string | null;
  categoriaVelocidad: CategoriaVelocidadPago;
  detallePedidosPago: DetallePedidoPagoFIFO[];
}

export interface MetodoPagoEstadistica {
  metodo: string;
  etiqueta: string;
  cantidad: number;
  monto: number;
  porcentaje: number;
  promedio: number;
}

export interface AgingDeudaItem {
  tramo: '0-15 días' | '16-30 días' | '31-60 días' | '+60 días' | 'Deuda anterior';
  cantidadPedidos: number;
  monto: number;
  porcentaje: number;
}

export interface BucketTamanoPedido {
  tramo: string;
  cantidad: number;
  monto: number;
  porcentaje: number;
}

export interface AlertaOperativaPedido {
  pedidoId: string;
  codigoPedido: string;
  clienteId: string;
  clienteNombre: string;
  fecha: string;
  diasTranscurridos: number;
  total: number;
  deudaRestante: number;
  estado: EstadoPedido;
}

export interface ResumenListaPrecioSistema {
  id: string;
  nombre: string;
  tipoAjuste: string;
  porcentaje: number;
  esPredeterminada: boolean;
  itemsCargados: number;
  coberturaCatalogoPct: number;
  clientesAsignados: number;
  facturacionPeriodo: number;
  pedidosPeriodo: number;
  precioPromedio: number;
}

export interface CodigoFueraCatalogo {
  codigo_fhl: string;
  unidades: number;
  facturacion: number;
  pedidosCount: number;
  esFHL: boolean;
}

export interface ResultadoEstadisticas {
  rango: RangoFechasResuelto;
  granularidadUsada: 'dia' | 'semana' | 'mes';
  kpis: KPIsGenerales;
  evolucionTemporal: PuntoTemporal[];
  distribucionDiaSemana: PuntoDiaSemana[];
  porEstadoLogistico: DistribucionEstadoItem[];
  porEstadoPago: DistribucionEstadoItem[];
  rankingsFiltros: EstadisticaFiltro[];
  afinidadFiltros: ParAfinidadFiltro[];
  demandaPorMarcaVehiculo: EstadisticaMarcaVehiculo[];
  rankingsClientes: EstadisticaCliente[];
  segmentacionClientes: {
    porTipoCliente: SegmentoEstadistica[];
    porListaPrecio: SegmentoEstadistica[];
    porPlazoPago: SegmentoEstadistica[];
    porCondicionIva: SegmentoEstadistica[];
    porProvincia: SegmentoEstadistica[];
  };
  concentracionTop5Pct: number;
  cobranzas: {
    clientesPago: EstadisticaPagoCliente[];
    topMasRapidos: EstadisticaPagoCliente[];
    topMasLentos: EstadisticaPagoCliente[];
    porMetodoPago: MetodoPagoEstadistica[];
    agingDeuda: AgingDeudaItem[];
  };
  operacionPedidos: {
    ticketMin: number;
    ticketMediana: number;
    ticketPromedio: number;
    ticketMax: number;
    unidadesMin: number;
    unidadesMediana: number;
    unidadesPromedio: number;
    unidadesMax: number;
    bucketsMonto: BucketTamanoPedido[];
    bucketsUnidades: BucketTamanoPedido[];
    alertasPendientesAntiguos: AlertaOperativaPedido[];
    alertasEntregadosImpagos: AlertaOperativaPedido[];
    pedidosCancelados: AlertaOperativaPedido[];
  };
  saludSistema: {
    catalogo: {
      total: number;
      activosWeb: number;
      ocultosWeb: number;
      enPapelera: number;
      conImagen: number;
      sinImagen: number;
      conPrecio: number;
      sinPrecio: number;
      conEquivalencias: number;
      sinEquivalencias: number;
      conVehiculos: number;
      huerfanosSinVehiculos: number;
      codigosSinImagen: string[];
      codigosSinPrecio: string[];
      codigosHuerfanos: string[];
    };
    parqueVehicular: {
      totalAplicaciones: number;
      marcasUnicas: number;
      topMarcasCatalogo: { marca: string; aplicaciones: number; filtrosUnicos: number }[];
      topFiltrosMasVehiculos: { codigo_fhl: string; aplicaciones: number; marcas: number }[];
    };
    listasPrecios: ResumenListaPrecioSistema[];
    totalPreciosPersonalizadosCliente: number;
    integridad: {
      codigosFueraDeCatalogo: CodigoFueraCatalogo[];
      clientesSinListaPrecio: { id: string; nombre: string }[];
      clientesSinCuit: { id: string; nombre: string }[];
      clientesSinDireccion: { id: string; nombre: string }[];
    };
  };
}

export interface DetalleConsultaFiltro {
  codigo_fhl: string;
  infoCatalogo: Filtro | null;
  vehiculosCompatibles: Vehiculo[];
  marcasCompatibles: string[];
  resumen: {
    unidadesTotales: number;
    facturacionTotal: number;
    pedidosCount: number;
    clientesUnicosCount: number;
    precioPromedio: number;
    precioMin: number;
    precioMax: number;
    ultimaVentaFecha: string | null;
    participacionSobreVentasFiltroPct: number;
  };
  evolucion: PuntoTemporal[];
  clientesCompradores: {
    cliente: Cliente | null;
    clienteId: string;
    clienteNombre: string;
    unidades: number;
    pedidosCount: number;
    facturacion: number;
    precioPromedio: number;
    participacionPct: number;
    ultimaFecha: string;
    ultimoPedidoCodigo: string;
    ultimoPedidoId: string;
  }[];
  historialPedidos: {
    pedidoId: string;
    codigoPedido: string;
    fecha: string;
    clienteId: string;
    clienteNombre: string;
    estado: EstadoPedido;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }[];
}

// ---------------------------------------------------------------------------
// Helpers internos de fechas, matemática y agrupación
// ---------------------------------------------------------------------------

const MS_DIA = 86_400_000;

function redondear2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function inicioDelDiaLocal(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function finDelDiaLocal(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function parsearFechaYYYYMMDDLocal(str?: string): Date | null {
  if (!str) return null;
  const limpia = str.trim();
  const match = limpia.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatearFechaCorta(d: Date): string {
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const mid = Math.floor(ordenados.length / 2);
  if (ordenados.length % 2 === 0) {
    return redondear2((ordenados[mid - 1] + ordenados[mid]) / 2);
  }
  return redondear2(ordenados[mid]);
}

function promedio(valores: number[]): number | null {
  if (valores.length === 0) return null;
  return redondear2(valores.reduce((acc, v) => acc + v, 0) / valores.length);
}

function variacionPct(actual: number, anterior: number | null): number | null {
  if (anterior === null) return null;
  if (anterior === 0) {
    return actual === 0 ? 0 : null;
  }
  return redondear2(((actual - anterior) / Math.abs(anterior)) * 100);
}

function tieneImagenValida(imagenUrl: string | string[] | null | undefined): boolean {
  if (!imagenUrl) return false;
  if (Array.isArray(imagenUrl)) {
    return imagenUrl.some((u) => typeof u === 'string' && u.trim().length > 0);
  }
  const s = imagenUrl.trim();
  if (!s || s === '[]' || s === 'null') return false;
  return true;
}

function normalizarCodigo(codigo: string | null | undefined): string {
  return (codigo || '').trim().toUpperCase();
}

function esFechaEnRango(fechaStr: string | null | undefined, inicio: Date | null, fin: Date | null): boolean {
  if (!inicio && !fin) return true;
  if (!fechaStr) return false;
  const ms = new Date(fechaStr).getTime();
  if (Number.isNaN(ms)) return false;
  if (inicio && ms < inicio.getTime()) return false;
  if (fin && ms > fin.getTime()) return false;
  return true;
}

function obtenerClaveTemporal(
  fecha: Date,
  granularidad: 'dia' | 'semana' | 'mes'
): { clave: string; etiqueta: string } {
  const y = fecha.getFullYear();
  const m = fecha.getMonth();
  const d = fecha.getDate();

  if (granularidad === 'dia') {
    const clave = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const etiqueta = `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}`;
    return { clave, etiqueta };
  }

  if (granularidad === 'semana') {
    const day = fecha.getDay();
    const diffLunes = day === 0 ? 6 : day - 1;
    const lunes = new Date(y, m, d - diffLunes);
    const ly = lunes.getFullYear();
    const lm = lunes.getMonth() + 1;
    const ld = lunes.getDate();
    const clave = `${ly}-${String(lm).padStart(2, '0')}-${String(ld).padStart(2, '0')}`;
    const etiqueta = `Sem ${String(ld).padStart(2, '0')}/${String(lm).padStart(2, '0')}`;
    return { clave, etiqueta };
  }

  const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const clave = `${y}-${String(m + 1).padStart(2, '0')}`;
  const etiqueta = `${mesesCortos[m]} ${String(y).slice(-2)}`;
  return { clave, etiqueta };
}

function resolverGranularidad(
  granularidad: GranularidadTemporal,
  inicio: Date | null,
  fin: Date | null,
  fechasDatos: number[]
): 'dia' | 'semana' | 'mes' {
  if (granularidad !== 'auto') return granularidad;

  let minMs = inicio?.getTime() ?? null;
  let maxMs = fin?.getTime() ?? null;

  if ((minMs === null || maxMs === null) && fechasDatos.length > 0) {
    minMs = Math.min(...fechasDatos);
    maxMs = Math.max(...fechasDatos);
  }

  if (minMs === null || maxMs === null) return 'mes';
  const diasSpan = Math.max(1, Math.ceil((maxMs - minMs) / MS_DIA));
  if (diasSpan <= 35) return 'dia';
  if (diasSpan <= 180) return 'semana';
  return 'mes';
}

export function resolverRangoFechas(
  filtros: Pick<FiltrosEstadisticas, 'periodo' | 'fechaDesde' | 'fechaHasta'>,
  fechaReferencia: Date = new Date()
): RangoFechasResuelto {
  const ref = new Date(fechaReferencia.getTime());
  const finHoy = finDelDiaLocal(ref);
  const inicioHoy = inicioDelDiaLocal(ref);

  let inicio: Date | null = null;
  let fin: Date | null = null;
  let etiqueta = ETIQUETAS_PERIODO[filtros.periodo] || 'Todo el historial';

  switch (filtros.periodo) {
    case 'hoy': {
      inicio = inicioHoy;
      fin = finHoy;
      etiqueta = `Hoy (${formatearFechaCorta(ref)})`;
      break;
    }
    case 'esta_semana': {
      const day = ref.getDay();
      const diffLunes = day === 0 ? 6 : day - 1;
      inicio = inicioDelDiaLocal(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - diffLunes));
      fin = finHoy;
      etiqueta = `Esta semana (${formatearFechaCorta(inicio)} - ${formatearFechaCorta(ref)})`;
      break;
    }
    case 'ultimos_7': {
      inicio = inicioDelDiaLocal(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 6));
      fin = finHoy;
      etiqueta = 'Últimos 7 días';
      break;
    }
    case 'este_mes': {
      inicio = new Date(ref.getFullYear(), ref.getMonth(), 1, 0, 0, 0, 0);
      fin = finHoy;
      etiqueta = `Este mes (${ref.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })})`;
      break;
    }
    case 'ultimos_30': {
      inicio = inicioDelDiaLocal(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 29));
      fin = finHoy;
      etiqueta = 'Últimos 30 días';
      break;
    }
    case 'ultimos_90': {
      inicio = inicioDelDiaLocal(new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 89));
      fin = finHoy;
      etiqueta = 'Últimos 90 días';
      break;
    }
    case 'este_anio': {
      inicio = new Date(ref.getFullYear(), 0, 1, 0, 0, 0, 0);
      fin = finHoy;
      etiqueta = `Año ${ref.getFullYear()}`;
      break;
    }
    case 'personalizado': {
      const dDesde = parsearFechaYYYYMMDDLocal(filtros.fechaDesde);
      const dHasta = parsearFechaYYYYMMDDLocal(filtros.fechaHasta);
      if (dDesde && dHasta && dDesde.getTime() > dHasta.getTime()) {
        inicio = inicioDelDiaLocal(dHasta);
        fin = finDelDiaLocal(dDesde);
      } else {
        inicio = dDesde ? inicioDelDiaLocal(dDesde) : null;
        fin = dHasta ? finDelDiaLocal(dHasta) : null;
      }
      if (inicio && fin) {
        etiqueta = `${formatearFechaCorta(inicio)} - ${formatearFechaCorta(fin)}`;
      } else if (inicio) {
        etiqueta = `Desde ${formatearFechaCorta(inicio)}`;
      } else if (fin) {
        etiqueta = `Hasta ${formatearFechaCorta(fin)}`;
      } else {
        etiqueta = 'Personalizado (sin límites)';
      }
      break;
    }
    case 'todo':
    default: {
      inicio = null;
      fin = null;
      etiqueta = 'Todo el historial';
      break;
    }
  }

  let rangoAnterior: { inicio: Date; fin: Date } | null = null;
  if (inicio && fin) {
    const duracionMs = Math.max(1, fin.getTime() - inicio.getTime());
    const finPrev = new Date(inicio.getTime() - 1);
    const inicioPrev = new Date(finPrev.getTime() - duracionMs);
    rangoAnterior = { inicio: inicioPrev, fin: finPrev };
  }

  return { inicio, fin, rangoAnterior, etiqueta };
}

function agruparItemsPorPedido(pedidos: Pedido[], itemsPedido: ItemPedido[]): Map<string, ItemPedido[]> {
  const mapa = new Map<string, ItemPedido[]>();

  if (itemsPedido.length > 0) {
    for (const it of itemsPedido) {
      if (!it.pedido_id) continue;
      const lista = mapa.get(it.pedido_id) || [];
      lista.push(it);
      mapa.set(it.pedido_id, lista);
    }
    return mapa;
  }

  for (const p of pedidos) {
    if (p.items && p.items.length > 0) {
      mapa.set(p.id, p.items);
    }
  }

  return mapa;
}

interface IngresoRealFondo {
  id: string;
  clienteId: string;
  monto: number;
  fecha: string;
  metodo: string;
}

function extraerIngresosRealesCliente(
  clienteId: string,
  pedidosCli: Pedido[],
  pagosCli: Pago[],
  movsCli: MovimientoSaldo[]
): {
  ingresos: IngresoRealFondo[];
  cargosManuales: { id: string; fecha: string; monto: number }[];
} {
  const pedidosCanceladosOEliminadosIds = new Set(
    pedidosCli.filter((p) => p.eliminado || p.estado === 'cancelado').map((p) => p.id)
  );

  const cargosManuales: { id: string; fecha: string; monto: number }[] = [];
  for (const m of movsCli) {
    if (m.referencia_pedido_id && pedidosCanceladosOEliminadosIds.has(m.referencia_pedido_id)) {
      continue;
    }
    const monto = Number(m.monto || 0);
    const esCargoManual = monto < 0 && (m.tipo !== 'aplicado' || !m.referencia_pedido_id);
    if (esCargoManual) {
      cargosManuales.push({
        id: m.id,
        fecha: m.fecha || '1970-01-01',
        monto: Math.abs(monto),
      });
    }
  }
  cargosManuales.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

  const movimientosAplicados = movsCli.filter(
    (m) =>
      m.tipo === 'aplicado' &&
      (!m.referencia_pedido_id || !pedidosCanceladosOEliminadosIds.has(m.referencia_pedido_id))
  );

  const totalAplicadoEnCancelados = movsCli
    .filter(
      (m) =>
        m.tipo === 'aplicado' &&
        m.referencia_pedido_id &&
        pedidosCanceladosOEliminadosIds.has(m.referencia_pedido_id)
    )
    .reduce((acc, m) => acc + Math.abs(Number(m.monto || 0)), 0);

  const obtenerMontoEfectivoPago = (p: Pago): number => {
    const raw = Number(p.monto || 0);
    if (!p.pedido_id || totalAplicadoEnCancelados <= 0) return raw;
    const exc = movsCli.find((m) => m.tipo === 'excedente' && m.referencia_pedido_id === p.pedido_id);
    if (!exc) return raw;
    const descuento = Math.min(Number(exc.monto || 0), totalAplicadoEnCancelados);
    return redondear2(raw - descuento);
  };

  const ingresos: IngresoRealFondo[] = [];

  for (const p of pagosCli) {
    if (p.pedido_id && pedidosCanceladosOEliminadosIds.has(p.pedido_id)) {
      continue;
    }
    const monto = obtenerMontoEfectivoPago(p);
    if (monto <= 0) continue;

    if (p.metodo === 'saldo_a_favor') {
      const tieneMovAplicado = movimientosAplicados.some(
        (m) => m.referencia_pedido_id === p.pedido_id || Math.abs(Number(m.monto)) === monto
      );
      if (!tieneMovAplicado) {
        ingresos.push({
          id: `pago-${p.id}`,
          clienteId,
          monto,
          fecha: p.fecha,
          metodo: p.metodo,
        });
      }
    } else {
      ingresos.push({
        id: `pago-${p.id}`,
        clienteId,
        monto,
        fecha: p.fecha,
        metodo: p.metodo,
      });
    }
  }

  for (const m of movsCli) {
    if (m.referencia_pedido_id && pedidosCanceladosOEliminadosIds.has(m.referencia_pedido_id)) {
      continue;
    }
    const monto = Number(m.monto || 0);
    if (monto > 0 && m.tipo !== 'excedente') {
      ingresos.push({
        id: `mov-${m.id}`,
        clienteId,
        monto,
        fecha: m.fecha,
        metodo: 'anticipo_credito',
      });
    }
  }

  ingresos.sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

  return { ingresos, cargosManuales };
}

function clasificarVelocidadPago(
  diasEfectivoConAbiertos: number | null,
  diasPromedioSaldado: number | null,
  diasDeudaMasAntigua: number
): CategoriaVelocidadPago {
  if (diasDeudaMasAntigua > 35) return 'muy_lento';
  const base = diasEfectivoConAbiertos ?? diasPromedioSaldado;
  if (base === null) return 'sin_datos';
  if (base <= 3) return 'inmediato';
  if (base <= 10) return 'rapido';
  if (base <= 20) return 'normal';
  if (base <= 35) return 'lento';
  return 'muy_lento';
}

function clasificarTramoAging(dias: number): TramoAging {
  if (dias <= 15) return '0-15';
  if (dias <= 30) return '16-30';
  if (dias <= 60) return '31-60';
  return '60+';
}

/**
 * Calcula las métricas financieras, saldo FIFO exacto y velocidad de pago cronológica
 * por cada cliente, coincidiendo exactamente con `calcularResumenCuentaCliente`.
 */
export function calcularVelocidadPagoClientes(
  clientes: Cliente[],
  pedidos: Pedido[],
  pagos: Pago[],
  movimientosSaldo: MovimientoSaldo[],
  fechaReferencia: Date = new Date()
): {
  clientesPago: EstadisticaPagoCliente[];
  porPedidoFIFO: Map<string, DetallePedidoPagoFIFO>;
  ingresosRealesTodos: IngresoRealFondo[];
  totalDeudaAnteriorPendiente: number;
  cantCargosDeudaAnteriorPendiente: number;
} {
  const refMs = fechaReferencia.getTime();
  const clientesMap = new Map<string, Cliente>();
  for (const c of clientes) {
    clientesMap.set(c.id, c);
  }

  // Asegurar que cualquier cliente con pedidos también se evalúe aunque esté eliminado o faltante
  const clienteIds = new Set<string>(clientes.map((c) => c.id));
  for (const p of pedidos) {
    if (p.cliente_id) clienteIds.add(p.cliente_id);
  }

  const pedidosPorCli = new Map<string, Pedido[]>();
  for (const p of pedidos) {
    if (!p.cliente_id) continue;
    const arr = pedidosPorCli.get(p.cliente_id) || [];
    arr.push(p);
    pedidosPorCli.set(p.cliente_id, arr);
  }

  const pagosPorCli = new Map<string, Pago[]>();
  for (const pg of pagos) {
    if (!pg.cliente_id) continue;
    const arr = pagosPorCli.get(pg.cliente_id) || [];
    arr.push(pg);
    pagosPorCli.set(pg.cliente_id, arr);
  }

  const movsPorCli = new Map<string, MovimientoSaldo[]>();
  for (const m of movimientosSaldo) {
    if (!m.cliente_id) continue;
    const arr = movsPorCli.get(m.cliente_id) || [];
    arr.push(m);
    movsPorCli.set(m.cliente_id, arr);
  }

  const clientesPago: EstadisticaPagoCliente[] = [];
  const porPedidoFIFO = new Map<string, DetallePedidoPagoFIFO>();
  const ingresosRealesTodos: IngresoRealFondo[] = [];
  let totalDeudaAnteriorPendiente = 0;
  let cantCargosDeudaAnteriorPendiente = 0;

  for (const cid of clienteIds) {
    const clienteObj =
      clientesMap.get(cid) ||
      pedidosPorCli.get(cid)?.find((p) => p.cliente)?.cliente || {
        id: cid,
        nombre: 'Cliente sin ficha',
        cuit: null,
        direccion: null,
        eliminado: false,
        created_at: new Date().toISOString(),
      };

    const pedsCli = pedidosPorCli.get(cid) || [];
    const pagosCli = pagosPorCli.get(cid) || [];
    const movsCli = movsPorCli.get(cid) || [];

    const resumen = calcularResumenCuentaCliente({
      pedidos: pedsCli,
      pagos: pagosCli,
      movimientosSaldo: movsCli,
    });

    const { ingresos, cargosManuales } = extraerIngresosRealesCliente(cid, pedsCli, pagosCli, movsCli);
    ingresosRealesTodos.push(...ingresos);

    if (resumen.deudaAnteriorRestante > 0.01) {
      totalDeudaAnteriorPendiente = redondear2(totalDeudaAnteriorPendiente + resumen.deudaAnteriorRestante);
      cantCargosDeudaAnteriorPendiente += 1;
    }

    // Simulación FIFO cronológica sobre los ingresos reales para fechar exactamente cuándo se saldó cada cargo/pedido
    let idxIngreso = 0;
    let remanenteIngreso = ingresos.length > 0 ? ingresos[0].monto : 0;

    const consumirFondo = (montoRequerido: number): { monto: number; fecha: string }[] => {
      let restante = redondear2(montoRequerido);
      const tramos: { monto: number; fecha: string }[] = [];
      while (restante > 0.005 && idxIngreso < ingresos.length) {
        if (remanenteIngreso <= 0.005) {
          idxIngreso += 1;
          if (idxIngreso >= ingresos.length) break;
          remanenteIngreso = ingresos[idxIngreso].monto;
          continue;
        }
        const aplicado = Math.min(restante, remanenteIngreso);
        tramos.push({ monto: redondear2(aplicado), fecha: ingresos[idxIngreso].fecha });
        restante = redondear2(restante - aplicado);
        remanenteIngreso = redondear2(remanenteIngreso - aplicado);
      }
      return tramos;
    };

    let diasDeudaMasAntigua = 0;
    for (const cargo of cargosManuales) {
      const tramosCargo = consumirFondo(cargo.monto);
      const cubierto = tramosCargo.reduce((acc, t) => acc + t.monto, 0);
      if (cargo.monto - cubierto > 0.01) {
        const cargoMs = new Date(cargo.fecha).getTime();
        if (!Number.isNaN(cargoMs)) {
          const diasCargo = Math.max(0, Math.round((refMs - cargoMs) / MS_DIA));
          if (diasCargo > diasDeudaMasAntigua) diasDeudaMasAntigua = diasCargo;
        }
      }
    }

    const diasSaldadosList: number[] = [];
    const diasCombinadosList: number[] = [];
    const detallePedidosPago: DetallePedidoPagoFIFO[] = [];
    let saldadosCount = 0;
    let parcialesCount = 0;
    let impagosCount = 0;

    for (const pedFIFO of resumen.pedidosConEstadoFIFO) {
      const totalP = redondear2(Number(pedFIFO.total || 0));
      const tramos = consumirFondo(totalP);
      const createdMs = new Date(pedFIFO.created_at).getTime();

      let fechaSaldado: string | null = null;
      let diasParaSaldar: number | null = null;
      let diasPonderadosPago: number | null = null;
      let diasImpago: number | null = null;
      let pagoAnticipado = false;
      let tramoAging: TramoAging | null = null;

      if (pedFIFO.estadoPagoFIFO === 'saldado') {
        saldadosCount += 1;
        if (totalP <= 0.01 || tramos.length === 0) {
          fechaSaldado = pedFIFO.created_at;
          diasParaSaldar = 0;
          diasPonderadosPago = 0;
        } else {
          const ultimoTramo = tramos[tramos.length - 1];
          fechaSaldado = ultimoTramo.fecha;
          const ultimoMs = new Date(ultimoTramo.fecha).getTime();
          if (!Number.isNaN(ultimoMs) && !Number.isNaN(createdMs)) {
            pagoAnticipado = ultimoMs <= createdMs;
            diasParaSaldar = pagoAnticipado ? 0 : Math.max(0, Math.round((ultimoMs - createdMs) / MS_DIA));

            const totalTramos = tramos.reduce((acc, t) => acc + t.monto, 0);
            if (totalTramos > 0) {
              const sumaPonderada = tramos.reduce((acc, t) => {
                const tMs = new Date(t.fecha).getTime();
                const d = Number.isNaN(tMs) || tMs <= createdMs ? 0 : (tMs - createdMs) / MS_DIA;
                return acc + t.monto * d;
              }, 0);
              diasPonderadosPago = redondear2(sumaPonderada / totalTramos);
            } else {
              diasPonderadosPago = diasParaSaldar;
            }
          }
        }
        if (diasParaSaldar !== null) {
          diasSaldadosList.push(diasParaSaldar);
          diasCombinadosList.push(diasParaSaldar);
        }
      } else {
        if (pedFIFO.estadoPagoFIFO === 'parcial') parcialesCount += 1;
        else impagosCount += 1;

        diasImpago = !Number.isNaN(createdMs) ? Math.max(0, Math.round((refMs - createdMs) / MS_DIA)) : 0;
        if (diasImpago > diasDeudaMasAntigua) {
          diasDeudaMasAntigua = diasImpago;
        }
        tramoAging = clasificarTramoAging(diasImpago);
        diasCombinadosList.push(diasImpago);
      }

      const detallePed: DetallePedidoPagoFIFO = {
        pedidoId: pedFIFO.id,
        codigoPedido: formatearCodigo(pedFIFO.numero_secuencial, pedFIFO.created_at),
        fechaPedido: pedFIFO.created_at,
        total: totalP,
        totalAbonado: pedFIFO.totalAbonadoFIFO,
        deudaRestante: pedFIFO.deudaRestanteFIFO,
        estadoLogistico: pedFIFO.estado,
        estadoPago: pedFIFO.estadoPagoFIFO,
        fechaSaldado,
        diasParaSaldar,
        diasPonderadosPago,
        diasImpago,
        pagoAnticipado,
        tramoAging,
      };

      detallePedidosPago.push(detallePed);
      porPedidoFIFO.set(pedFIFO.id, detallePed);
    }

    // Método de pago preferido (por monto acumulado)
    const montoPorMetodo = new Map<string, number>();
    for (const ing of ingresos) {
      montoPorMetodo.set(ing.metodo, (montoPorMetodo.get(ing.metodo) || 0) + ing.monto);
    }
    let metodoPagoPreferido: string | null = null;
    let maxMetodoMonto = -1;
    for (const [met, mnt] of montoPorMetodo.entries()) {
      if (mnt > maxMetodoMonto) {
        maxMetodoMonto = mnt;
        metodoPagoPreferido = met;
      }
    }

    const diasPromedioSaldado = promedio(diasSaldadosList);
    const diasMedianaSaldado = mediana(diasSaldadosList);
    const diasMinSaldado = diasSaldadosList.length > 0 ? Math.min(...diasSaldadosList) : null;
    const diasMaxSaldado = diasSaldadosList.length > 0 ? Math.max(...diasSaldadosList) : null;
    const diasEfectivoConAbiertos = promedio(diasCombinadosList);

    const totalExigible = resumen.totalComprado + resumen.totalCargosManuales;
    const tasaCobranzaPct =
      totalExigible > 0 ? redondear2(Math.min(100, (resumen.totalPagado / totalExigible) * 100)) : 100;

    // Solo incluir en ranking de cobranzas a clientes no eliminados o que hayan tenido pedidos/movimientos
    if (!clienteObj.eliminado || pedsCli.length > 0 || movsCli.length > 0 || pagosCli.length > 0) {
      clientesPago.push({
        cliente: clienteObj,
        pedidosActivosCount: resumen.pedidosConEstadoFIFO.length,
        pedidosSaldadosCount: saldadosCount,
        pedidosParcialesCount: parcialesCount,
        pedidosImpagosCount: impagosCount,
        diasPromedioSaldado,
        diasMedianaSaldado,
        diasMinSaldado,
        diasMaxSaldado,
        diasEfectivoConAbiertos,
        diasDeudaMasAntigua,
        totalComprado: redondear2(resumen.totalComprado),
        totalCargosManuales: redondear2(resumen.totalCargosManuales),
        totalPagado: redondear2(resumen.totalPagado),
        deudaActual: redondear2(resumen.deudaTotal),
        saldoAFavor: redondear2(resumen.saldoAFavor),
        saldoNeto: redondear2(resumen.saldoNeto),
        tasaCobranzaPct,
        metodoPagoPreferido,
        categoriaVelocidad: clasificarVelocidadPago(
          diasEfectivoConAbiertos,
          diasPromedioSaldado,
          diasDeudaMasAntigua
        ),
        detallePedidosPago,
      });
    }
  }

  return {
    clientesPago,
    porPedidoFIFO,
    ingresosRealesTodos,
    totalDeudaAnteriorPendiente,
    cantCargosDeudaAnteriorPendiente,
  };
}

export function etiquetaMetodoPago(metodo: string): string {
  switch (metodo) {
    case 'transferencia':
      return 'Transferencia';
    case 'efectivo':
      return 'Efectivo';
    case 'cheque':
      return 'Cheque';
    case 'mercadopago':
      return 'Mercado Pago';
    case 'saldo_a_favor':
      return 'Saldo a Favor';
    case 'anticipo_credito':
      return 'Anticipo / Crédito';
    default:
      return metodo || 'Otro';
  }
}

export function etiquetaCategoriaVelocidad(cat: CategoriaVelocidadPago): string {
  switch (cat) {
    case 'inmediato':
      return 'Inmediato (0-3d)';
    case 'rapido':
      return 'Rápido (4-10d)';
    case 'normal':
      return 'Normal (11-20d)';
    case 'lento':
      return 'Lento (21-35d)';
    case 'muy_lento':
      return 'Crítico (+35d)';
    case 'sin_datos':
    default:
      return 'Sin datos';
  }
}

/**
 * Calcula el panel completo de estadísticas comerciales, operativas, cobranzas y catálogo.
 */
export function calcularEstadisticasCompletas(
  datos: DatosCrudosEstadisticas,
  filtros: FiltrosEstadisticas = FILTROS_ESTADISTICAS_DEFAULT
): ResultadoEstadisticas {
  const fechaRef = datos.fechaReferencia || new Date();
  const refMs = fechaRef.getTime();
  const rango = resolverRangoFechas(filtros, fechaRef);

  const clientesMap = new Map<string, Cliente>();
  for (const c of datos.clientes) {
    clientesMap.set(c.id, c);
  }
  const listasMap = new Map<string, ListaPrecio>();
  for (const l of datos.listasPrecios) {
    listasMap.set(l.id, l);
  }
  const itemsPorPedido = agruparItemsPorPedido(datos.pedidos, datos.itemsPedido);

  // Motor FIFO de velocidad de pago y saldos reales
  const {
    clientesPago,
    porPedidoFIFO,
    ingresosRealesTodos,
    totalDeudaAnteriorPendiente,
    cantCargosDeudaAnteriorPendiente,
  } = calcularVelocidadPagoClientes(
    datos.clientes,
    datos.pedidos,
    datos.pagos,
    datos.movimientosSaldo,
    fechaRef
  );

  const pagoClienteMap = new Map<string, EstadisticaPagoCliente>();
  for (const cp of clientesPago) {
    pagoClienteMap.set(cp.cliente.id, cp);
  }

  // Filtro por atributos del cliente (compartido entre pedidos e ingresos)
  const coincideFiltroCliente = (clienteId: string | null | undefined): boolean => {
    if (filtros.clienteId && clienteId !== filtros.clienteId) return false;
    const cli = clienteId ? clientesMap.get(clienteId) : undefined;
    if (filtros.tipoCliente) {
      if ((cli?.tipo_cliente || 'Sin especificar') !== filtros.tipoCliente) return false;
    }
    if (filtros.listaPrecioId) {
      if (filtros.listaPrecioId === '__SIN_LISTA__') {
        if (cli?.lista_precio_id) return false;
      } else if (cli?.lista_precio_id !== filtros.listaPrecioId) {
        return false;
      }
    }
    if (filtros.plazoPago) {
      if ((cli?.plazo_pago || 'Sin especificar') !== filtros.plazoPago) return false;
    }
    return true;
  };

  const pedidosNoEliminados = datos.pedidos.filter((p) => !p.eliminado);
  const pedidosEnPapeleraCount = datos.pedidos.filter((p) => Boolean(p.eliminado)).length;

  // Pedidos que cumplen filtros de atributos del cliente (sin importar fecha/estado)
  const pedidosBaseCliente = pedidosNoEliminados.filter((p) => coincideFiltroCliente(p.cliente_id));

  // Pedidos del período (antes de excluir cancelados o filtrar estado) para métricas de cancelación y distribución logística
  const pedidosEnRangoYCliente = pedidosBaseCliente.filter((p) =>
    esFechaEnRango(p.created_at, rango.inicio, rango.fin)
  );

  const excluirCancelados = !filtros.incluirCancelados && filtros.estadoLogistico !== 'cancelado';

  const getItemsPedidoFiltrados = (pedidoId: string): ItemPedido[] => {
    const its = itemsPorPedido.get(pedidoId) || [];
    return filtros.soloFiltrosFHL ? its.filter((it) => esCodigoFiltroFHL(it.codigo_fhl)) : its;
  };

  const calcularMontoPedido = (p: Pedido): number => {
    if (!filtros.soloFiltrosFHL) return redondear2(Number(p.total || 0));
    const its = getItemsPedidoFiltrados(p.id);
    return redondear2(its.reduce((acc, it) => acc + Number(it.cantidad || 0) * Number(it.precio_unitario || 0), 0));
  };

  const calcularUnidadesPedido = (p: Pedido): number => {
    const its = getItemsPedidoFiltrados(p.id);
    return its.reduce((acc, it) => acc + Number(it.cantidad || 0), 0);
  };

  // Pedidos efectivos analizados en el período
  const pedidosPeriodo = pedidosEnRangoYCliente.filter((p) => {
    if (excluirCancelados && p.estado === 'cancelado') return false;
    if (filtros.estadoLogistico !== 'todos' && p.estado !== filtros.estadoLogistico) return false;
    if (filtros.soloFiltrosFHL && getItemsPedidoFiltrados(p.id).length === 0) return false;
    return true;
  });

  // Pedidos del período anterior (para deltas %)
  const pedidosAnterior = rango.rangoAnterior
    ? pedidosBaseCliente.filter((p) => {
        if (!esFechaEnRango(p.created_at, rango.rangoAnterior!.inicio, rango.rangoAnterior!.fin)) return false;
        if (excluirCancelados && p.estado === 'cancelado') return false;
        if (filtros.estadoLogistico !== 'todos' && p.estado !== filtros.estadoLogistico) return false;
        if (filtros.soloFiltrosFHL && getItemsPedidoFiltrados(p.id).length === 0) return false;
        return true;
      })
    : null;

  // Cobranzas reales en el período y en período anterior
  const ingresosPeriodo = ingresosRealesTodos.filter(
    (ing) => coincideFiltroCliente(ing.clienteId) && esFechaEnRango(ing.fecha, rango.inicio, rango.fin)
  );
  const ingresosAnterior = rango.rangoAnterior
    ? ingresosRealesTodos.filter(
        (ing) =>
          coincideFiltroCliente(ing.clienteId) &&
          esFechaEnRango(ing.fecha, rango.rangoAnterior!.inicio, rango.rangoAnterior!.fin)
      )
    : null;

  // -------------------------------------------------------------------------
  // 1. KPIs Generales
  // -------------------------------------------------------------------------
  const facturacionTotal = redondear2(pedidosPeriodo.reduce((acc, p) => acc + calcularMontoPedido(p), 0));
  const facturacionAnterior = pedidosAnterior
    ? redondear2(pedidosAnterior.reduce((acc, p) => acc + calcularMontoPedido(p), 0))
    : null;

  const cobranzaPeriodo = redondear2(ingresosPeriodo.reduce((acc, i) => acc + i.monto, 0));
  const cobranzaAnterior = ingresosAnterior
    ? redondear2(ingresosAnterior.reduce((acc, i) => acc + i.monto, 0))
    : null;

  const pedidosActivosCount = pedidosPeriodo.length;
  const pedidosAnteriorCount = pedidosAnterior ? pedidosAnterior.length : null;
  const ticketPromedio = pedidosActivosCount > 0 ? redondear2(facturacionTotal / pedidosActivosCount) : 0;
  const ticketAnterior =
    pedidosAnteriorCount !== null
      ? pedidosAnteriorCount > 0 && facturacionAnterior !== null
        ? redondear2(facturacionAnterior / pedidosAnteriorCount)
        : 0
      : null;

  const unidadesVendidas = pedidosPeriodo.reduce((acc, p) => acc + calcularUnidadesPedido(p), 0);
  const unidadesAnterior = pedidosAnterior
    ? pedidosAnterior.reduce((acc, p) => acc + calcularUnidadesPedido(p), 0)
    : null;
  const promedioUnidadesPorPedido =
    pedidosActivosCount > 0 ? redondear2(unidadesVendidas / pedidosActivosCount) : 0;

  const codigosVendidosSet = new Set<string>();
  for (const p of pedidosPeriodo) {
    for (const it of getItemsPedidoFiltrados(p.id)) {
      const cod = normalizarCodigo(it.codigo_fhl);
      if (cod) codigosVendidosSet.add(cod);
    }
  }

  // Cancelados del rango y filtro cliente
  const pedidosCanceladosEnRango = pedidosEnRangoYCliente.filter((p) => p.estado === 'cancelado');
  const montoCancelado = redondear2(
    pedidosCanceladosEnRango.reduce((acc, p) => acc + Number(p.total || 0), 0)
  );
  const tasaCancelacionPct =
    pedidosEnRangoYCliente.length > 0
      ? redondear2((pedidosCanceladosEnRango.length / pedidosEnRangoYCliente.length) * 100)
      : 0;

  // Deudas / saldos filtrados por los clientes coincidentes
  const clientesPagoFiltrados = clientesPago.filter((cp) => coincideFiltroCliente(cp.cliente.id));
  const deudaTotalActual = redondear2(clientesPagoFiltrados.reduce((acc, cp) => acc + cp.deudaActual, 0));
  const clientesConDeudaCount = clientesPagoFiltrados.filter((cp) => cp.deudaActual > 0.01).length;
  const saldoAFavorTotalActual = redondear2(
    clientesPagoFiltrados.reduce((acc, cp) => acc + cp.saldoAFavor, 0)
  );

  // Deuda vencida > 30 días
  let deudaVencidaMas30 = 0;
  for (const cp of clientesPagoFiltrados) {
    for (const ped of cp.detallePedidosPago) {
      if (ped.deudaRestante > 0.01 && (ped.diasImpago ?? 0) > 30) {
        deudaVencidaMas30 += ped.deudaRestante;
      }
    }
  }
  deudaVencidaMas30 = redondear2(deudaVencidaMas30);

  // Clientes activos / nuevos / recurrentes en el período
  const primeraCompraHistoricaPorCli = new Map<string, number>();
  const comprasEnPeriodoPorCli = new Map<string, number>();
  for (const p of pedidosBaseCliente) {
    if (p.estado === 'cancelado' || !p.cliente_id) continue;
    const ms = new Date(p.created_at).getTime();
    if (Number.isNaN(ms)) continue;
    const prev = primeraCompraHistoricaPorCli.get(p.cliente_id);
    if (prev === undefined || ms < prev) {
      primeraCompraHistoricaPorCli.set(p.cliente_id, ms);
    }
  }
  for (const p of pedidosPeriodo) {
    if (!p.cliente_id) continue;
    comprasEnPeriodoPorCli.set(p.cliente_id, (comprasEnPeriodoPorCli.get(p.cliente_id) || 0) + 1);
  }

  const clientesActivosPeriodo = comprasEnPeriodoPorCli.size;
  let clientesNuevosPeriodo = 0;
  let clientesRecurrentesPeriodo = 0;
  for (const [cid, cant] of comprasEnPeriodoPorCli.entries()) {
    const primeraMs = primeraCompraHistoricaPorCli.get(cid);
    const esNuevaEnRango =
      rango.inicio && primeraMs !== undefined ? primeraMs >= rango.inicio.getTime() : cant === 1;
    if (esNuevaEnRango) clientesNuevosPeriodo += 1;
    if (cant >= 2) clientesRecurrentesPeriodo += 1;
  }

  const clientesRegistradosActivos = datos.clientes.filter(
    (c) => !c.eliminado && coincideFiltroCliente(c.id)
  ).length;
  const tasaRecompraPct =
    clientesActivosPeriodo > 0 ? redondear2((clientesRecurrentesPeriodo / clientesActivosPeriodo) * 100) : 0;

  // Días de cobro global sobre todos los pedidos saldados de los clientes filtrados
  const todosDiasSaldado: number[] = [];
  for (const cp of clientesPagoFiltrados) {
    for (const ped of cp.detallePedidosPago) {
      if (ped.estadoPago === 'saldado' && ped.diasParaSaldar !== null) {
        todosDiasSaldado.push(ped.diasParaSaldar);
      }
    }
  }

  // Catálogo activo y rotación
  const filtrosActivosCatalogo = datos.filtrosCatalogo.filter((f) => !f.eliminado);
  const codigosCatalogoSet = new Set(filtrosActivosCatalogo.map((f) => normalizarCodigo(f.codigo_fhl)));
  let catalogoVendidosPeriodo = 0;
  for (const cod of codigosCatalogoSet) {
    if (codigosVendidosSet.has(cod)) catalogoVendidosPeriodo += 1;
  }
  const catalogoTotalActivos = filtrosActivosCatalogo.length;
  const catalogoSinVentasPeriodo = Math.max(0, catalogoTotalActivos - catalogoVendidosPeriodo);
  const rotacionCatalogoPct =
    catalogoTotalActivos > 0 ? redondear2((catalogoVendidosPeriodo / catalogoTotalActivos) * 100) : 0;

  const kpis: KPIsGenerales = {
    facturacionTotal,
    facturacionAnterior,
    variacionFacturacionPct: variacionPct(facturacionTotal, facturacionAnterior),
    cobranzaPeriodo,
    cobranzaAnterior,
    variacionCobranzaPct: variacionPct(cobranzaPeriodo, cobranzaAnterior),
    ratioCobranzaFacturacionPct:
      facturacionTotal > 0 ? redondear2((cobranzaPeriodo / facturacionTotal) * 100) : 0,
    deudaTotalActual,
    clientesConDeudaCount,
    saldoAFavorTotalActual,
    deudaVencidaMas30,
    pedidosActivosCount,
    pedidosAnteriorCount,
    variacionPedidosPct: variacionPct(pedidosActivosCount, pedidosAnteriorCount),
    ticketPromedio,
    ticketAnterior,
    variacionTicketPct: variacionPct(ticketPromedio, ticketAnterior),
    pedidosCanceladosCount: pedidosCanceladosEnRango.length,
    montoCancelado,
    tasaCancelacionPct,
    pedidosEnPapeleraCount,
    unidadesVendidas,
    unidadesAnterior,
    variacionUnidadesPct: variacionPct(unidadesVendidas, unidadesAnterior),
    promedioUnidadesPorPedido,
    codigosDistintosVendidos: codigosVendidosSet.size,
    clientesActivosPeriodo,
    clientesRegistradosActivos,
    clientesNuevosPeriodo,
    clientesRecurrentesPeriodo,
    tasaRecompraPct,
    diasPromedioCobroGlobal: promedio(todosDiasSaldado),
    diasMedianaCobroGlobal: mediana(todosDiasSaldado),
    catalogoTotalActivos,
    catalogoVendidosPeriodo,
    catalogoSinVentasPeriodo,
    rotacionCatalogoPct,
  };

  // -------------------------------------------------------------------------
  // 2. Evolución Temporal & Día de la Semana
  // -------------------------------------------------------------------------
  const fechasTodas = [
    ...pedidosPeriodo.map((p) => new Date(p.created_at).getTime()),
    ...ingresosPeriodo.map((i) => new Date(i.fecha).getTime()),
  ].filter((t) => !Number.isNaN(t));

  const granularidadUsada = resolverGranularidad(filtros.granularidad, rango.inicio, rango.fin, fechasTodas);
  const serieMap = new Map<string, PuntoTemporal>();

  const asegurarPunto = (clave: string, etiqueta: string): PuntoTemporal => {
    let pt = serieMap.get(clave);
    if (!pt) {
      pt = { clave, etiqueta, facturacion: 0, cobranzas: 0, pedidos: 0, unidades: 0 };
      serieMap.set(clave, pt);
    }
    return pt;
  };

  for (const p of pedidosPeriodo) {
    const dt = new Date(p.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const { clave, etiqueta } = obtenerClaveTemporal(dt, granularidadUsada);
    const pt = asegurarPunto(clave, etiqueta);
    pt.facturacion = redondear2(pt.facturacion + calcularMontoPedido(p));
    pt.pedidos += 1;
    pt.unidades += calcularUnidadesPedido(p);
  }

  for (const ing of ingresosPeriodo) {
    const dt = new Date(ing.fecha);
    if (Number.isNaN(dt.getTime())) continue;
    const { clave, etiqueta } = obtenerClaveTemporal(dt, granularidadUsada);
    const pt = asegurarPunto(clave, etiqueta);
    pt.cobranzas = redondear2(pt.cobranzas + ing.monto);
  }

  const evolucionTemporal = Array.from(serieMap.values()).sort((a, b) => a.clave.localeCompare(b.clave));

  const nombresDias = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const distribucionDiaSemana: PuntoDiaSemana[] = nombresDias.map((diaNombre, idx) => ({
    diaIndex: idx,
    diaNombre,
    pedidos: 0,
    facturacion: 0,
    unidades: 0,
  }));

  for (const p of pedidosPeriodo) {
    const dt = new Date(p.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    const jsDay = dt.getDay();
    const idx = jsDay === 0 ? 6 : jsDay - 1;
    distribucionDiaSemana[idx].pedidos += 1;
    distribucionDiaSemana[idx].facturacion = redondear2(
      distribucionDiaSemana[idx].facturacion + calcularMontoPedido(p)
    );
    distribucionDiaSemana[idx].unidades += calcularUnidadesPedido(p);
  }

  // -------------------------------------------------------------------------
  // 3. Estados Logísticos y Estados de Pago FIFO
  // -------------------------------------------------------------------------
  const estadosLogBase: { clave: EstadoPedido; etiqueta: string }[] = [
    { clave: 'pendiente', etiqueta: 'Pendiente' },
    { clave: 'confirmado', etiqueta: 'Confirmado' },
    { clave: 'entregado', etiqueta: 'Entregado' },
    { clave: 'cancelado', etiqueta: 'Cancelado' },
  ];

  const totalPedidosLog = pedidosEnRangoYCliente.length;
  const porEstadoLogistico: DistribucionEstadoItem[] = estadosLogBase.map(({ clave, etiqueta }) => {
    const subset = pedidosEnRangoYCliente.filter((p) => p.estado === clave);
    const monto = redondear2(subset.reduce((acc, p) => acc + Number(p.total || 0), 0));
    return {
      clave,
      etiqueta,
      cantidad: subset.length,
      monto,
      porcentaje: totalPedidosLog > 0 ? redondear2((subset.length / totalPedidosLog) * 100) : 0,
    };
  });

  const pedidosActivosEnPeriodo = pedidosPeriodo.filter((p) => p.estado !== 'cancelado');
  const mapaEstadoPago: Record<'saldado' | 'parcial' | 'impago', { cantidad: number; monto: number; deuda: number }> = {
    saldado: { cantidad: 0, monto: 0, deuda: 0 },
    parcial: { cantidad: 0, monto: 0, deuda: 0 },
    impago: { cantidad: 0, monto: 0, deuda: 0 },
  };

  for (const p of pedidosActivosEnPeriodo) {
    const fifo = porPedidoFIFO.get(p.id);
    const est = fifo?.estadoPago || 'impago';
    mapaEstadoPago[est].cantidad += 1;
    mapaEstadoPago[est].monto = redondear2(mapaEstadoPago[est].monto + Number(p.total || 0));
    mapaEstadoPago[est].deuda = redondear2(mapaEstadoPago[est].deuda + (fifo?.deudaRestante ?? Number(p.total || 0)));
  }

  const porEstadoPago: DistribucionEstadoItem[] = (
    [
      { clave: 'saldado', etiqueta: 'Saldado' },
      { clave: 'parcial', etiqueta: 'Pago Parcial' },
      { clave: 'impago', etiqueta: 'Impago' },
    ] as const
  ).map(({ clave, etiqueta }) => ({
    clave,
    etiqueta,
    cantidad: mapaEstadoPago[clave].cantidad,
    monto: mapaEstadoPago[clave].monto,
    deudaRestante: mapaEstadoPago[clave].deuda,
    porcentaje:
      pedidosActivosEnPeriodo.length > 0
        ? redondear2((mapaEstadoPago[clave].cantidad / pedidosActivosEnPeriodo.length) * 100)
        : 0,
  }));

  // -------------------------------------------------------------------------
  // 4. Rankings de Filtros, Pareto ABC, Afinidad y Demanda por Marca de Vehículo
  // -------------------------------------------------------------------------
  const catalogoPorCodigo = new Map<string, Filtro>();
  for (const f of filtrosActivosCatalogo) {
    catalogoPorCodigo.set(normalizarCodigo(f.codigo_fhl), f);
  }

  const marcasPorFiltro = new Map<string, Set<string>>();
  const vehiculosActivos = datos.vehiculos.filter((v) => !v.eliminado);
  for (const v of vehiculosActivos) {
    const cod = normalizarCodigo(v.filtro_asociado);
    const marca = (v.marca || '').trim().toUpperCase();
    if (!cod || !marca) continue;
    const set = marcasPorFiltro.get(cod) || new Set<string>();
    set.add(marca);
    marcasPorFiltro.set(cod, set);
  }

  interface AcumFiltro {
    codigo_fhl: string;
    unidades: number;
    facturacion: number;
    pedidos: Set<string>;
    clientes: Set<string>;
    precios: number[];
    ultimaVentaMs: number | null;
    ultimaVentaFecha: string | null;
  }

  const acumFiltros = new Map<string, AcumFiltro>();
  // Precargar todo el catálogo activo para incluir ítems con 0 ventas en el período
  for (const f of filtrosActivosCatalogo) {
    const cod = normalizarCodigo(f.codigo_fhl);
    if (!cod) continue;
    if (filtros.soloFiltrosFHL && !esCodigoFiltroFHL(cod)) continue;
    acumFiltros.set(cod, {
      codigo_fhl: f.codigo_fhl.trim().toUpperCase(),
      unidades: 0,
      facturacion: 0,
      pedidos: new Set(),
      clientes: new Set(),
      precios: [],
      ultimaVentaMs: null,
      ultimaVentaFecha: null,
    });
  }

  const afinidadParesMap = new Map<string, { codigoA: string; codigoB: string; pedidos: Set<string> }>();
  const marcaDemandaMap = new Map<
    string,
    { filtros: Set<string>; unidades: number; facturacion: number; pedidos: Set<string> }
  >();

  for (const p of pedidosPeriodo) {
    const its = getItemsPedidoFiltrados(p.id);
    const pedMs = new Date(p.created_at).getTime();
    const codigosEnEstePedido = new Set<string>();

    for (const it of its) {
      const cod = normalizarCodigo(it.codigo_fhl);
      if (!cod) continue;
      codigosEnEstePedido.add(cod);

      const qty = Number(it.cantidad || 0);
      const pu = Number(it.precio_unitario || 0);
      const sub = qty * pu;

      let ac = acumFiltros.get(cod);
      if (!ac) {
        ac = {
          codigo_fhl: it.codigo_fhl.trim().toUpperCase(),
          unidades: 0,
          facturacion: 0,
          pedidos: new Set(),
          clientes: new Set(),
          precios: [],
          ultimaVentaMs: null,
          ultimaVentaFecha: null,
        };
        acumFiltros.set(cod, ac);
      }

      ac.unidades += qty;
      ac.facturacion += sub;
      ac.pedidos.add(p.id);
      if (p.cliente_id) ac.clientes.add(p.cliente_id);
      if (pu > 0) ac.precios.push(pu);

      if (!Number.isNaN(pedMs) && (ac.ultimaVentaMs === null || pedMs > ac.ultimaVentaMs)) {
        ac.ultimaVentaMs = pedMs;
        ac.ultimaVentaFecha = p.created_at;
      }

      // Cruce con Tabla B (marcas de vehículos compatibles)
      const marcasCompat = marcasPorFiltro.get(cod);
      if (marcasCompat) {
        for (const m of marcasCompat) {
          let md = marcaDemandaMap.get(m);
          if (!md) {
            md = { filtros: new Set(), unidades: 0, facturacion: 0, pedidos: new Set() };
            marcaDemandaMap.set(m, md);
          }
          md.filtros.add(cod);
          md.unidades += qty;
          md.facturacion += sub;
          md.pedidos.add(p.id);
        }
      }
    }

    // Pares de afinidad dentro del mismo pedido
    const codigosArr = Array.from(codigosEnEstePedido).sort(compararCodigoFiltro);
    for (let i = 0; i < codigosArr.length; i++) {
      for (let j = i + 1; j < codigosArr.length; j++) {
        const key = `${codigosArr[i]}|||${codigosArr[j]}`;
        let par = afinidadParesMap.get(key);
        if (!par) {
          par = { codigoA: codigosArr[i], codigoB: codigosArr[j], pedidos: new Set() };
          afinidadParesMap.set(key, par);
        }
        par.pedidos.add(p.id);
      }
    }
  }

  const totalFacturacionFiltros = Array.from(acumFiltros.values()).reduce(
    (acc, a) => acc + a.facturacion,
    0
  );

  // Construir y clasificar ABC por facturación descendente
  const filtrosPreABC = Array.from(acumFiltros.values()).sort(
    (a, b) => b.facturacion - a.facturacion || b.unidades - a.unidades || compararCodigoFiltro(a.codigo_fhl, b.codigo_fhl)
  );

  let acumPctABC = 0;
  const rankingsFiltros: EstadisticaFiltro[] = filtrosPreABC.map((ac) => {
    const cat = catalogoPorCodigo.get(ac.codigo_fhl);
    const factRed = redondear2(ac.facturacion);
    const partPct =
      totalFacturacionFiltros > 0 ? redondear2((ac.facturacion / totalFacturacionFiltros) * 100) : 0;

    let claseABC: ClaseABC = 'SIN_VENTAS';
    if (ac.unidades > 0 || ac.facturacion > 0) {
      const prevAcum = acumPctABC;
      acumPctABC = Math.min(100, acumPctABC + partPct);
      if (prevAcum < 80) claseABC = 'A';
      else if (prevAcum < 95) claseABC = 'B';
      else claseABC = 'C';
    }

    const pedCount = ac.pedidos.size;
    return {
      codigo_fhl: ac.codigo_fhl,
      enCatalogo: Boolean(cat),
      esFHL: esCodigoFiltroFHL(ac.codigo_fhl),
      descripcion: cat?.descripcion_aplicacion || null,
      equivalencias: cat?.equivalencias || null,
      dimensiones: cat?.dimensiones || null,
      precioCatalogo: cat?.precio ?? null,
      activoWeb: Boolean(cat?.activo),
      unidadesVendidas: ac.unidades,
      facturacionTotal: factRed,
      participacionFacturacionPct: partPct,
      participacionAcumuladaPct: ac.unidades > 0 ? redondear2(acumPctABC) : 100,
      claseABC,
      pedidosCount: pedCount,
      clientesUnicosCount: ac.clientes.size,
      promedioUnidadesPorPedido: pedCount > 0 ? redondear2(ac.unidades / pedCount) : 0,
      precioPromedioVendido: ac.unidades > 0 ? redondear2(ac.facturacion / ac.unidades) : 0,
      precioMinVendido: ac.precios.length > 0 ? Math.min(...ac.precios) : 0,
      precioMaxVendido: ac.precios.length > 0 ? Math.max(...ac.precios) : 0,
      ultimaVentaFecha: ac.ultimaVentaFecha,
      diasDesdeUltimaVenta:
        ac.ultimaVentaMs !== null ? Math.max(0, Math.round((refMs - ac.ultimaVentaMs) / MS_DIA)) : null,
      marcasCompatibles: Array.from(marcasPorFiltro.get(ac.codigo_fhl) || []).sort(),
    };
  });

  const afinidadFiltros: ParAfinidadFiltro[] = Array.from(afinidadParesMap.values())
    .sort((a, b) => b.pedidos.size - a.pedidos.size)
    .slice(0, 20)
    .map((p) => ({
      codigoA: p.codigoA,
      codigoB: p.codigoB,
      pedidosJuntos: p.pedidos.size,
      porcentajePedidos:
        pedidosPeriodo.length > 0 ? redondear2((p.pedidos.size / pedidosPeriodo.length) * 100) : 0,
    }));

  const aplicacionesPorMarca = new Map<string, number>();
  for (const v of vehiculosActivos) {
    const m = (v.marca || '').trim().toUpperCase();
    if (!m) continue;
    aplicacionesPorMarca.set(m, (aplicacionesPorMarca.get(m) || 0) + 1);
  }

  const demandaPorMarcaVehiculo: EstadisticaMarcaVehiculo[] = Array.from(marcaDemandaMap.entries())
    .map(([marca, md]) => ({
      marca,
      filtrosDistintosVendidos: md.filtros.size,
      unidadesAsociadas: md.unidades,
      facturacionAsociada: redondear2(md.facturacion),
      pedidosAsociados: md.pedidos.size,
      aplicacionesEnCatalogo: aplicacionesPorMarca.get(marca) || 0,
    }))
    .sort((a, b) => b.unidadesAsociadas - a.unidadesAsociadas);

  // -------------------------------------------------------------------------
  // 5. Rankings y Segmentación de Clientes
  // -------------------------------------------------------------------------
  const pedidosPeriodoPorCli = new Map<string, Pedido[]>();
  for (const p of pedidosPeriodo) {
    if (!p.cliente_id) continue;
    const arr = pedidosPeriodoPorCli.get(p.cliente_id) || [];
    arr.push(p);
    pedidosPeriodoPorCli.set(p.cliente_id, arr);
  }

  const pedidosHistoricosActivosPorCli = new Map<string, Pedido[]>();
  for (const p of pedidosNoEliminados) {
    if (!p.cliente_id || p.estado === 'cancelado') continue;
    const arr = pedidosHistoricosActivosPorCli.get(p.cliente_id) || [];
    arr.push(p);
    pedidosHistoricosActivosPorCli.set(p.cliente_id, arr);
  }

  const clientesParaRanking = datos.clientes.filter((c) => {
    if (c.eliminado && !(pedidosPeriodoPorCli.get(c.id)?.length)) return false;
    return coincideFiltroCliente(c.id);
  });

  const rankingsClientes: EstadisticaCliente[] = clientesParaRanking
    .map((c) => {
      const pedsPer = pedidosPeriodoPorCli.get(c.id) || [];
      const pedsHist = pedidosHistoricosActivosPorCli.get(c.id) || [];
      const factCli = redondear2(pedsPer.reduce((acc, p) => acc + calcularMontoPedido(p), 0));
      const udsCli = pedsPer.reduce((acc, p) => acc + calcularUnidadesPedido(p), 0);

      const unidadesPorCod = new Map<string, number>();
      for (const p of pedsPer) {
        for (const it of getItemsPedidoFiltrados(p.id)) {
          const cod = normalizarCodigo(it.codigo_fhl);
          if (!cod) continue;
          unidadesPorCod.set(cod, (unidadesPorCod.get(cod) || 0) + Number(it.cantidad || 0));
        }
      }

      let filtroFavorito: { codigo_fhl: string; unidades: number } | null = null;
      for (const [cod, uds] of unidadesPorCod.entries()) {
        if (!filtroFavorito || uds > filtroFavorito.unidades) {
          filtroFavorito = { codigo_fhl: cod, unidades: uds };
        }
      }

      const fechasHist = pedsHist
        .map((p) => new Date(p.created_at).getTime())
        .filter((ms) => !Number.isNaN(ms))
        .sort((a, b) => a - b);

      const primeraCompraFecha =
        fechasHist.length > 0 ? new Date(fechasHist[0]).toISOString() : null;
      const ultimaCompraMs = fechasHist.length > 0 ? fechasHist[fechasHist.length - 1] : null;
      const ultimaCompraFecha = ultimaCompraMs !== null ? new Date(ultimaCompraMs).toISOString() : null;
      const diasDesdeUltimaCompra =
        ultimaCompraMs !== null ? Math.max(0, Math.round((refMs - ultimaCompraMs) / MS_DIA)) : null;

      let frecuenciaPromedioDias: number | null = null;
      if (fechasHist.length >= 2) {
        const spanDias = (fechasHist[fechasHist.length - 1] - fechasHist[0]) / MS_DIA;
        frecuenciaPromedioDias = redondear2(spanDias / (fechasHist.length - 1));
      }

      const pagoInfo = pagoClienteMap.get(c.id);
      const listaObj = c.lista_precio_id ? listasMap.get(c.lista_precio_id) : undefined;

      return {
        cliente: c,
        listaPrecioNombre: listaObj?.nombre || 'Sin lista asignada',
        pedidosPeriodo: pedsPer.length,
        pedidosHistoricos: pedsHist.length,
        unidadesPeriodo: udsCli,
        facturacionPeriodo: factCli,
        participacionPct: facturacionTotal > 0 ? redondear2((factCli / facturacionTotal) * 100) : 0,
        ticketPromedio: pedsPer.length > 0 ? redondear2(factCli / pedsPer.length) : 0,
        codigosDistintosPeriodo: unidadesPorCod.size,
        filtroFavorito,
        primeraCompraFecha,
        ultimaCompraFecha,
        diasDesdeUltimaCompra,
        frecuenciaPromedioDias,
        deudaActual: pagoInfo?.deudaActual ?? 0,
        saldoAFavor: pagoInfo?.saldoAFavor ?? 0,
        saldoNeto: pagoInfo?.saldoNeto ?? 0,
        diasPromedioPago: pagoInfo?.diasPromedioSaldado ?? null,
        categoriaVelocidadPago: pagoInfo?.categoriaVelocidad ?? 'sin_datos',
      };
    })
    .sort((a, b) => b.facturacionPeriodo - a.facturacionPeriodo || b.unidadesPeriodo - a.unidadesPeriodo);

  const construirSegmentacion = (obtenerEtiqueta: (ec: EstadisticaCliente) => string): SegmentoEstadistica[] => {
    const mapa = new Map<string, { clientes: number; pedidos: number; unidades: number; facturacion: number }>();
    for (const ec of rankingsClientes) {
      const etiq = obtenerEtiqueta(ec) || 'Sin especificar';
      const cur = mapa.get(etiq) || { clientes: 0, pedidos: 0, unidades: 0, facturacion: 0 };
      cur.clientes += 1;
      cur.pedidos += ec.pedidosPeriodo;
      cur.unidades += ec.unidadesPeriodo;
      cur.facturacion += ec.facturacionPeriodo;
      mapa.set(etiq, cur);
    }

    return Array.from(mapa.entries())
      .map(([etiqueta, val]) => ({
        etiqueta,
        clientesCount: val.clientes,
        pedidosCount: val.pedidos,
        unidades: val.unidades,
        facturacion: redondear2(val.facturacion),
        participacionPct:
          facturacionTotal > 0 ? redondear2((val.facturacion / facturacionTotal) * 100) : 0,
        ticketPromedio: val.pedidos > 0 ? redondear2(val.facturacion / val.pedidos) : 0,
      }))
      .sort((a, b) => b.facturacion - a.facturacion || b.clientesCount - a.clientesCount);
  };

  const segmentacionClientes = {
    porTipoCliente: construirSegmentacion((ec) => ec.cliente.tipo_cliente || 'Sin especificar'),
    porListaPrecio: construirSegmentacion((ec) => ec.listaPrecioNombre),
    porPlazoPago: construirSegmentacion((ec) => ec.cliente.plazo_pago || 'Sin especificar'),
    porCondicionIva: construirSegmentacion((ec) => ec.cliente.condicion_iva || 'Sin especificar'),
    porProvincia: construirSegmentacion((ec) => ec.cliente.provincia || 'Sin especificar'),
  };

  const top5Facturacion = rankingsClientes
    .slice(0, 5)
    .reduce((acc, c) => acc + c.facturacionPeriodo, 0);
  const concentracionTop5Pct =
    facturacionTotal > 0 ? redondear2((top5Facturacion / facturacionTotal) * 100) : 0;

  // -------------------------------------------------------------------------
  // 6. Cobranzas, Velocidad de Pago, Medios de Pago & Aging
  // -------------------------------------------------------------------------
  const topMasRapidos = clientesPagoFiltrados
    .filter((cp) => cp.pedidosSaldadosCount > 0 && cp.diasDeudaMasAntigua <= 20)
    .sort((a, b) => {
      const dA = a.diasPromedioSaldado ?? Number.MAX_SAFE_INTEGER;
      const dB = b.diasPromedioSaldado ?? Number.MAX_SAFE_INTEGER;
      return dA - dB || b.totalPagado - a.totalPagado;
    })
    .slice(0, 10);

  const topMasLentos = clientesPagoFiltrados
    .filter((cp) => cp.pedidosActivosCount > 0 || cp.deudaActual > 0.01)
    .sort((a, b) => {
      const dA = Math.max(a.diasEfectivoConAbiertos ?? 0, a.diasDeudaMasAntigua);
      const dB = Math.max(b.diasEfectivoConAbiertos ?? 0, b.diasDeudaMasAntigua);
      return dB - dA || b.deudaActual - a.deudaActual;
    })
    .slice(0, 10);

  const metodosMap = new Map<string, { cantidad: number; monto: number }>();
  for (const ing of ingresosPeriodo) {
    const cur = metodosMap.get(ing.metodo) || { cantidad: 0, monto: 0 };
    cur.cantidad += 1;
    cur.monto = redondear2(cur.monto + ing.monto);
    metodosMap.set(ing.metodo, cur);
  }
  const porMetodoPago: MetodoPagoEstadistica[] = Array.from(metodosMap.entries())
    .map(([metodo, val]) => ({
      metodo,
      etiqueta: etiquetaMetodoPago(metodo),
      cantidad: val.cantidad,
      monto: redondear2(val.monto),
      porcentaje: cobranzaPeriodo > 0 ? redondear2((val.monto / cobranzaPeriodo) * 100) : 0,
      promedio: val.cantidad > 0 ? redondear2(val.monto / val.cantidad) : 0,
    }))
    .sort((a, b) => b.monto - a.monto);

  const agingBuckets: Record<TramoAging, { cantidad: number; monto: number }> = {
    '0-15': { cantidad: 0, monto: 0 },
    '16-30': { cantidad: 0, monto: 0 },
    '31-60': { cantidad: 0, monto: 0 },
    '60+': { cantidad: 0, monto: 0 },
  };
  for (const cp of clientesPagoFiltrados) {
    for (const ped of cp.detallePedidosPago) {
      if (ped.deudaRestante > 0.01 && ped.tramoAging) {
        agingBuckets[ped.tramoAging].cantidad += 1;
        agingBuckets[ped.tramoAging].monto = redondear2(
          agingBuckets[ped.tramoAging].monto + ped.deudaRestante
        );
      }
    }
  }

  const totalDeudaAging =
    agingBuckets['0-15'].monto +
    agingBuckets['16-30'].monto +
    agingBuckets['31-60'].monto +
    agingBuckets['60+'].monto +
    (filtros.clienteId || filtros.tipoCliente || filtros.listaPrecioId || filtros.plazoPago
      ? Math.max(
          0,
          redondear2(
            deudaTotalActual -
              (agingBuckets['0-15'].monto +
                agingBuckets['16-30'].monto +
                agingBuckets['31-60'].monto +
                agingBuckets['60+'].monto)
          )
        )
      : totalDeudaAnteriorPendiente);

  const montoDeudaAnteriorAging =
    filtros.clienteId || filtros.tipoCliente || filtros.listaPrecioId || filtros.plazoPago
      ? Math.max(
          0,
          redondear2(
            deudaTotalActual -
              (agingBuckets['0-15'].monto +
                agingBuckets['16-30'].monto +
                agingBuckets['31-60'].monto +
                agingBuckets['60+'].monto)
          )
        )
      : totalDeudaAnteriorPendiente;

  const agingDeuda: AgingDeudaItem[] = [
    {
      tramo: '0-15 días',
      cantidadPedidos: agingBuckets['0-15'].cantidad,
      monto: agingBuckets['0-15'].monto,
      porcentaje: totalDeudaAging > 0 ? redondear2((agingBuckets['0-15'].monto / totalDeudaAging) * 100) : 0,
    },
    {
      tramo: '16-30 días',
      cantidadPedidos: agingBuckets['16-30'].cantidad,
      monto: agingBuckets['16-30'].monto,
      porcentaje: totalDeudaAging > 0 ? redondear2((agingBuckets['16-30'].monto / totalDeudaAging) * 100) : 0,
    },
    {
      tramo: '31-60 días',
      cantidadPedidos: agingBuckets['31-60'].cantidad,
      monto: agingBuckets['31-60'].monto,
      porcentaje: totalDeudaAging > 0 ? redondear2((agingBuckets['31-60'].monto / totalDeudaAging) * 100) : 0,
    },
    {
      tramo: '+60 días',
      cantidadPedidos: agingBuckets['60+'].cantidad,
      monto: agingBuckets['60+'].monto,
      porcentaje: totalDeudaAging > 0 ? redondear2((agingBuckets['60+'].monto / totalDeudaAging) * 100) : 0,
    },
    {
      tramo: 'Deuda anterior',
      cantidadPedidos: montoDeudaAnteriorAging > 0.01 ? cantCargosDeudaAnteriorPendiente : 0,
      monto: montoDeudaAnteriorAging,
      porcentaje: totalDeudaAging > 0 ? redondear2((montoDeudaAnteriorAging / totalDeudaAging) * 100) : 0,
    },
  ];

  // -------------------------------------------------------------------------
  // 7. Operación de Pedidos, Tamaños y Alertas
  // -------------------------------------------------------------------------
  const montosPedidos = pedidosPeriodo.map((p) => calcularMontoPedido(p));
  const unidadesPedidos = pedidosPeriodo.map((p) => calcularUnidadesPedido(p));

  const tramosMontoDef = [
    { tramo: 'Hasta $50.000', min: 0, max: 50_000 },
    { tramo: '$50.000 - $150.000', min: 50_000, max: 150_000 },
    { tramo: '$150.000 - $300.000', min: 150_000, max: 300_000 },
    { tramo: 'Más de $300.000', min: 300_000, max: Infinity },
  ];

  const bucketsMonto: BucketTamanoPedido[] = tramosMontoDef.map((t) => {
    const subset = pedidosPeriodo.filter((p) => {
      const m = calcularMontoPedido(p);
      return m >= t.min && (t.max === Infinity ? true : m < t.max);
    });
    const monto = redondear2(subset.reduce((acc, p) => acc + calcularMontoPedido(p), 0));
    return {
      tramo: t.tramo,
      cantidad: subset.length,
      monto,
      porcentaje: pedidosPeriodo.length > 0 ? redondear2((subset.length / pedidosPeriodo.length) * 100) : 0,
    };
  });

  const tramosUnidadesDef = [
    { tramo: '1 - 5 uds', min: 0, max: 6 },
    { tramo: '6 - 15 uds', min: 6, max: 16 },
    { tramo: '16 - 30 uds', min: 16, max: 31 },
    { tramo: '+30 uds', min: 31, max: Infinity },
  ];

  const bucketsUnidades: BucketTamanoPedido[] = tramosUnidadesDef.map((t) => {
    const subset = pedidosPeriodo.filter((p) => {
      const u = calcularUnidadesPedido(p);
      return u >= t.min && (t.max === Infinity ? true : u < t.max);
    });
    const monto = redondear2(subset.reduce((acc, p) => acc + calcularMontoPedido(p), 0));
    return {
      tramo: t.tramo,
      cantidad: subset.length,
      monto,
      porcentaje: pedidosPeriodo.length > 0 ? redondear2((subset.length / pedidosPeriodo.length) * 100) : 0,
    };
  });

  const alertasPendientesAntiguos: AlertaOperativaPedido[] = [];
  const alertasEntregadosImpagos: AlertaOperativaPedido[] = [];

  for (const p of pedidosBaseCliente) {
    if (p.estado === 'cancelado') continue;
    const pedMs = new Date(p.created_at).getTime();
    const diasTrans = Number.isNaN(pedMs) ? 0 : Math.max(0, Math.round((refMs - pedMs) / MS_DIA));
    const fifo = porPedidoFIFO.get(p.id);
    const deudaRest = fifo?.deudaRestante ?? Number(p.total || 0);
    const cliNombre = clientesMap.get(p.cliente_id)?.nombre || p.cliente?.nombre || 'Cliente';

    if (p.estado === 'pendiente' && diasTrans > 7) {
      alertasPendientesAntiguos.push({
        pedidoId: p.id,
        codigoPedido: formatearCodigo(p.numero_secuencial, p.created_at),
        clienteId: p.cliente_id,
        clienteNombre: cliNombre,
        fecha: p.created_at,
        diasTranscurridos: diasTrans,
        total: redondear2(Number(p.total || 0)),
        deudaRestante: deudaRest,
        estado: p.estado,
      });
    }

    if (p.estado === 'entregado' && deudaRest > 0.01 && diasTrans > 15) {
      alertasEntregadosImpagos.push({
        pedidoId: p.id,
        codigoPedido: formatearCodigo(p.numero_secuencial, p.created_at),
        clienteId: p.cliente_id,
        clienteNombre: cliNombre,
        fecha: p.created_at,
        diasTranscurridos: diasTrans,
        total: redondear2(Number(p.total || 0)),
        deudaRestante: deudaRest,
        estado: p.estado,
      });
    }
  }

  alertasPendientesAntiguos.sort((a, b) => b.diasTranscurridos - a.diasTranscurridos);
  alertasEntregadosImpagos.sort((a, b) => b.deudaRestante - a.deudaRestante);

  const pedidosCancelados: AlertaOperativaPedido[] = pedidosCanceladosEnRango
    .map((p) => {
      const pedMs = new Date(p.created_at).getTime();
      return {
        pedidoId: p.id,
        codigoPedido: formatearCodigo(p.numero_secuencial, p.created_at),
        clienteId: p.cliente_id,
        clienteNombre: clientesMap.get(p.cliente_id)?.nombre || p.cliente?.nombre || 'Cliente',
        fecha: p.created_at,
        diasTranscurridos: Number.isNaN(pedMs) ? 0 : Math.max(0, Math.round((refMs - pedMs) / MS_DIA)),
        total: redondear2(Number(p.total || 0)),
        deudaRestante: 0,
        estado: p.estado,
      };
    })
    .sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  // -------------------------------------------------------------------------
  // 8. Salud del Catálogo, Parque Vehicular, Listas de Precios e Integridad
  // -------------------------------------------------------------------------
  const enPapelera = datos.filtrosCatalogo.filter((f) => Boolean(f.eliminado)).length;
  const activosWeb = filtrosActivosCatalogo.filter((f) => f.activo !== false).length;
  const ocultosWeb = filtrosActivosCatalogo.length - activosWeb;
  const codigosSinImagen: string[] = [];
  const codigosSinPrecio: string[] = [];
  const codigosHuerfanos: string[] = [];
  let conEquivalencias = 0;

  for (const f of filtrosActivosCatalogo) {
    const cod = normalizarCodigo(f.codigo_fhl);
    if (!tieneImagenValida(f.imagen_url)) codigosSinImagen.push(cod);
    if (typeof f.precio !== 'number' || f.precio <= 0) codigosSinPrecio.push(cod);
    if (f.equivalencias && f.equivalencias.trim().length > 0) conEquivalencias += 1;
    if (!marcasPorFiltro.has(cod)) codigosHuerfanos.push(cod);
  }
  codigosSinImagen.sort(compararCodigoFiltro);
  codigosSinPrecio.sort(compararCodigoFiltro);
  codigosHuerfanos.sort(compararCodigoFiltro);

  // Parque vehicular (Tabla B)
  const vehiculosPorMarca = new Map<string, { aplicaciones: number; filtros: Set<string> }>();
  const vehiculosPorFiltro = new Map<string, { aplicaciones: number; marcas: Set<string> }>();
  for (const v of vehiculosActivos) {
    const marca = (v.marca || '').trim().toUpperCase();
    const cod = normalizarCodigo(v.filtro_asociado);
    if (marca) {
      const bm = vehiculosPorMarca.get(marca) || { aplicaciones: 0, filtros: new Set() };
      bm.aplicaciones += 1;
      if (cod) bm.filtros.add(cod);
      vehiculosPorMarca.set(marca, bm);
    }
    if (cod) {
      const bf = vehiculosPorFiltro.get(cod) || { aplicaciones: 0, marcas: new Set() };
      bf.aplicaciones += 1;
      if (marca) bf.marcas.add(marca);
      vehiculosPorFiltro.set(cod, bf);
    }
  }

  const topMarcasCatalogo = Array.from(vehiculosPorMarca.entries())
    .map(([marca, d]) => ({
      marca,
      aplicaciones: d.aplicaciones,
      filtrosUnicos: d.filtros.size,
    }))
    .sort((a, b) => b.aplicaciones - a.aplicaciones)
    .slice(0, 15);

  const topFiltrosMasVehiculos = Array.from(vehiculosPorFiltro.entries())
    .map(([codigo_fhl, d]) => ({
      codigo_fhl,
      aplicaciones: d.aplicaciones,
      marcas: d.marcas.size,
    }))
    .sort((a, b) => b.aplicaciones - a.aplicaciones)
    .slice(0, 12);

  // Listas de precios
  const itemsPorListaMap = new Map<string, ItemListaPrecio[]>();
  for (const il of datos.itemsListaPrecio) {
    const arr = itemsPorListaMap.get(il.lista_id) || [];
    arr.push(il);
    itemsPorListaMap.set(il.lista_id, arr);
  }

  const clientesPorLista = new Map<string, number>();
  for (const c of datos.clientes) {
    if (c.eliminado || !c.lista_precio_id) continue;
    clientesPorLista.set(c.lista_precio_id, (clientesPorLista.get(c.lista_precio_id) || 0) + 1);
  }

  const factPorLista = new Map<string, { fact: number; peds: number }>();
  for (const p of pedidosPeriodo) {
    const cli = clientesMap.get(p.cliente_id);
    if (!cli?.lista_precio_id) continue;
    const cur = factPorLista.get(cli.lista_precio_id) || { fact: 0, peds: 0 };
    cur.fact = redondear2(cur.fact + calcularMontoPedido(p));
    cur.peds += 1;
    factPorLista.set(cli.lista_precio_id, cur);
  }

  const listasPreciosResumen: ResumenListaPrecioSistema[] = datos.listasPrecios
    .filter((l) => !l.eliminado)
    .map((l) => {
      const its = itemsPorListaMap.get(l.id) || [];
      const precios = its.map((x) => Number(x.precio || 0)).filter((x) => x > 0);
      const fp = factPorLista.get(l.id) || { fact: 0, peds: 0 };
      return {
        id: l.id,
        nombre: l.nombre,
        tipoAjuste: l.tipo_ajuste,
        porcentaje: Number(l.porcentaje || 0),
        esPredeterminada: Boolean(l.es_predeterminada),
        itemsCargados: its.length,
        coberturaCatalogoPct:
          catalogoTotalActivos > 0 ? redondear2((its.length / catalogoTotalActivos) * 100) : 0,
        clientesAsignados: clientesPorLista.get(l.id) || 0,
        facturacionPeriodo: fp.fact,
        pedidosPeriodo: fp.peds,
        precioPromedio: promedio(precios) ?? 0,
      };
    })
    .sort((a, b) => b.facturacionPeriodo - a.facturacionPeriodo || b.clientesAsignados - a.clientesAsignados);

  const codigosFueraDeCatalogo: CodigoFueraCatalogo[] = rankingsFiltros
    .filter((rf) => !rf.enCatalogo && rf.unidadesVendidas > 0)
    .map((rf) => ({
      codigo_fhl: rf.codigo_fhl,
      unidades: rf.unidadesVendidas,
      facturacion: rf.facturacionTotal,
      pedidosCount: rf.pedidosCount,
      esFHL: rf.esFHL,
    }))
    .sort((a, b) => b.facturacion - a.facturacion);

  const clientesActivosSistema = datos.clientes.filter((c) => !c.eliminado);

  return {
    rango,
    granularidadUsada,
    kpis,
    evolucionTemporal,
    distribucionDiaSemana,
    porEstadoLogistico,
    porEstadoPago,
    rankingsFiltros,
    afinidadFiltros,
    demandaPorMarcaVehiculo,
    rankingsClientes,
    segmentacionClientes,
    concentracionTop5Pct,
    cobranzas: {
      clientesPago: clientesPagoFiltrados,
      topMasRapidos,
      topMasLentos,
      porMetodoPago,
      agingDeuda,
    },
    operacionPedidos: {
      ticketMin: montosPedidos.length > 0 ? redondear2(Math.min(...montosPedidos)) : 0,
      ticketMediana: mediana(montosPedidos) ?? 0,
      ticketPromedio,
      ticketMax: montosPedidos.length > 0 ? redondear2(Math.max(...montosPedidos)) : 0,
      unidadesMin: unidadesPedidos.length > 0 ? Math.min(...unidadesPedidos) : 0,
      unidadesMediana: mediana(unidadesPedidos) ?? 0,
      unidadesPromedio: promedioUnidadesPorPedido,
      unidadesMax: unidadesPedidos.length > 0 ? Math.max(...unidadesPedidos) : 0,
      bucketsMonto,
      bucketsUnidades,
      alertasPendientesAntiguos,
      alertasEntregadosImpagos,
      pedidosCancelados,
    },
    saludSistema: {
      catalogo: {
        total: catalogoTotalActivos,
        activosWeb,
        ocultosWeb,
        enPapelera,
        conImagen: catalogoTotalActivos - codigosSinImagen.length,
        sinImagen: codigosSinImagen.length,
        conPrecio: catalogoTotalActivos - codigosSinPrecio.length,
        sinPrecio: codigosSinPrecio.length,
        conEquivalencias,
        sinEquivalencias: catalogoTotalActivos - conEquivalencias,
        conVehiculos: catalogoTotalActivos - codigosHuerfanos.length,
        huerfanosSinVehiculos: codigosHuerfanos.length,
        codigosSinImagen,
        codigosSinPrecio,
        codigosHuerfanos,
      },
      parqueVehicular: {
        totalAplicaciones: vehiculosActivos.length,
        marcasUnicas: vehiculosPorMarca.size,
        topMarcasCatalogo,
        topFiltrosMasVehiculos,
      },
      listasPrecios: listasPreciosResumen,
      totalPreciosPersonalizadosCliente: datos.preciosCliente.length,
      integridad: {
        codigosFueraDeCatalogo,
        clientesSinListaPrecio: clientesActivosSistema
          .filter((c) => !c.lista_precio_id)
          .map((c) => ({ id: c.id, nombre: c.nombre })),
        clientesSinCuit: clientesActivosSistema
          .filter((c) => !c.cuit || !c.cuit.trim())
          .map((c) => ({ id: c.id, nombre: c.nombre })),
        clientesSinDireccion: clientesActivosSistema
          .filter((c) => !c.direccion || !c.direccion.trim())
          .map((c) => ({ id: c.id, nombre: c.nombre })),
      },
    },
  };
}

/**
 * Consulta analítica dedicada para responder "¿Quién pidió tal filtro?"
 * dentro del período y filtros globales activos.
 */
export function consultarDetalleFiltro(
  datos: DatosCrudosEstadisticas,
  filtros: FiltrosEstadisticas,
  codigoFiltro: string
): DetalleConsultaFiltro {
  const codNorm = normalizarCodigo(codigoFiltro);
  const fechaRef = datos.fechaReferencia || new Date();
  const rango = resolverRangoFechas(filtros, fechaRef);

  const clientesMap = new Map<string, Cliente>();
  for (const c of datos.clientes) {
    clientesMap.set(c.id, c);
  }
  const itemsPorPedido = agruparItemsPorPedido(datos.pedidos, datos.itemsPedido);

  const infoCatalogo =
    datos.filtrosCatalogo.find((f) => !f.eliminado && normalizarCodigo(f.codigo_fhl) === codNorm) || null;
  const vehiculosCompatibles = datos.vehiculos.filter(
    (v) => !v.eliminado && normalizarCodigo(v.filtro_asociado) === codNorm
  );
  const marcasCompatibles = Array.from(
    new Set(vehiculosCompatibles.map((v) => (v.marca || '').trim().toUpperCase()).filter(Boolean))
  ).sort();

  const coincideFiltroCliente = (clienteId: string | null | undefined): boolean => {
    if (filtros.clienteId && clienteId !== filtros.clienteId) return false;
    const cli = clienteId ? clientesMap.get(clienteId) : undefined;
    if (filtros.tipoCliente && (cli?.tipo_cliente || 'Sin especificar') !== filtros.tipoCliente) return false;
    if (filtros.listaPrecioId) {
      if (filtros.listaPrecioId === '__SIN_LISTA__') {
        if (cli?.lista_precio_id) return false;
      } else if (cli?.lista_precio_id !== filtros.listaPrecioId) {
        return false;
      }
    }
    if (filtros.plazoPago && (cli?.plazo_pago || 'Sin especificar') !== filtros.plazoPago) return false;
    return true;
  };

  const excluirCancelados = !filtros.incluirCancelados && filtros.estadoLogistico !== 'cancelado';

  const pedidosPeriodo = datos.pedidos.filter((p) => {
    if (p.eliminado) return false;
    if (!coincideFiltroCliente(p.cliente_id)) return false;
    if (!esFechaEnRango(p.created_at, rango.inicio, rango.fin)) return false;
    if (excluirCancelados && p.estado === 'cancelado') return false;
    if (filtros.estadoLogistico !== 'todos' && p.estado !== filtros.estadoLogistico) return false;
    return true;
  });

  let facturacionTotalPeriodoTodos = 0;
  for (const p of pedidosPeriodo) {
    const its = itemsPorPedido.get(p.id) || [];
    for (const it of its) {
      if (filtros.soloFiltrosFHL && !esCodigoFiltroFHL(it.codigo_fhl)) continue;
      facturacionTotalPeriodoTodos += Number(it.cantidad || 0) * Number(it.precio_unitario || 0);
    }
  }

  let unidadesTotales = 0;
  let facturacionTotal = 0;
  const precios: number[] = [];
  let ultimaVentaMs: number | null = null;
  let ultimaVentaFecha: string | null = null;

  const historialPedidos: DetalleConsultaFiltro['historialPedidos'] = [];
  const porClienteMap = new Map<
    string,
    {
      cliente: Cliente | null;
      clienteId: string;
      clienteNombre: string;
      unidades: number;
      pedidosIds: Set<string>;
      facturacion: number;
      ultimaMs: number;
      ultimaFecha: string;
      ultimoPedidoCodigo: string;
      ultimoPedidoId: string;
    }
  >();

  const fechasDatos: number[] = [];

  for (const p of pedidosPeriodo) {
    const its = (itemsPorPedido.get(p.id) || []).filter(
      (it) => normalizarCodigo(it.codigo_fhl) === codNorm
    );
    if (its.length === 0) continue;

    const cli = p.cliente_id ? clientesMap.get(p.cliente_id) || p.cliente || null : null;
    const cliId = p.cliente_id || 'sin-cliente';
    const cliNombre = cli?.nombre || 'Cliente sin ficha';
    const codPedido = formatearCodigo(p.numero_secuencial, p.created_at);
    const pedMs = new Date(p.created_at).getTime();
    if (!Number.isNaN(pedMs)) fechasDatos.push(pedMs);

    let unidadesEnPedido = 0;
    let subtotalEnPedido = 0;

    for (const it of its) {
      const qty = Number(it.cantidad || 0);
      const pu = Number(it.precio_unitario || 0);
      unidadesEnPedido += qty;
      subtotalEnPedido += qty * pu;
      if (pu > 0) precios.push(pu);
    }

    unidadesTotales += unidadesEnPedido;
    facturacionTotal += subtotalEnPedido;

    if (!Number.isNaN(pedMs) && (ultimaVentaMs === null || pedMs > ultimaVentaMs)) {
      ultimaVentaMs = pedMs;
      ultimaVentaFecha = p.created_at;
    }

    historialPedidos.push({
      pedidoId: p.id,
      codigoPedido: codPedido,
      fecha: p.created_at,
      clienteId: cliId,
      clienteNombre: cliNombre,
      estado: p.estado,
      cantidad: unidadesEnPedido,
      precioUnitario: unidadesEnPedido > 0 ? redondear2(subtotalEnPedido / unidadesEnPedido) : 0,
      subtotal: redondear2(subtotalEnPedido),
    });

    const curCli = porClienteMap.get(cliId);
    if (!curCli) {
      porClienteMap.set(cliId, {
        cliente: cli,
        clienteId: cliId,
        clienteNombre: cliNombre,
        unidades: unidadesEnPedido,
        pedidosIds: new Set([p.id]),
        facturacion: subtotalEnPedido,
        ultimaMs: Number.isNaN(pedMs) ? 0 : pedMs,
        ultimaFecha: p.created_at,
        ultimoPedidoCodigo: codPedido,
        ultimoPedidoId: p.id,
      });
    } else {
      curCli.unidades += unidadesEnPedido;
      curCli.pedidosIds.add(p.id);
      curCli.facturacion += subtotalEnPedido;
      if (!Number.isNaN(pedMs) && pedMs >= curCli.ultimaMs) {
        curCli.ultimaMs = pedMs;
        curCli.ultimaFecha = p.created_at;
        curCli.ultimoPedidoCodigo = codPedido;
        curCli.ultimoPedidoId = p.id;
      }
    }
  }

  const granularidad = resolverGranularidad(filtros.granularidad, rango.inicio, rango.fin, fechasDatos);
  const serieMap = new Map<string, PuntoTemporal>();
  for (const hp of historialPedidos) {
    const dt = new Date(hp.fecha);
    if (Number.isNaN(dt.getTime())) continue;
    const { clave, etiqueta } = obtenerClaveTemporal(dt, granularidad);
    const pt = serieMap.get(clave) || {
      clave,
      etiqueta,
      facturacion: 0,
      cobranzas: 0,
      pedidos: 0,
      unidades: 0,
    };
    pt.facturacion = redondear2(pt.facturacion + hp.subtotal);
    pt.pedidos += 1;
    pt.unidades += hp.cantidad;
    serieMap.set(clave, pt);
  }

  const factRed = redondear2(facturacionTotal);
  const clientesCompradores = Array.from(porClienteMap.values())
    .map((c) => ({
      cliente: c.cliente,
      clienteId: c.clienteId,
      clienteNombre: c.clienteNombre,
      unidades: c.unidades,
      pedidosCount: c.pedidosIds.size,
      facturacion: redondear2(c.facturacion),
      precioPromedio: c.unidades > 0 ? redondear2(c.facturacion / c.unidades) : 0,
      participacionPct: unidadesTotales > 0 ? redondear2((c.unidades / unidadesTotales) * 100) : 0,
      ultimaFecha: c.ultimaFecha,
      ultimoPedidoCodigo: c.ultimoPedidoCodigo,
      ultimoPedidoId: c.ultimoPedidoId,
    }))
    .sort((a, b) => b.unidades - a.unidades || b.facturacion - a.facturacion);

  historialPedidos.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  return {
    codigo_fhl: codNorm,
    infoCatalogo,
    vehiculosCompatibles,
    marcasCompatibles,
    resumen: {
      unidadesTotales,
      facturacionTotal: factRed,
      pedidosCount: historialPedidos.length,
      clientesUnicosCount: clientesCompradores.length,
      precioPromedio: unidadesTotales > 0 ? redondear2(facturacionTotal / unidadesTotales) : 0,
      precioMin: precios.length > 0 ? Math.min(...precios) : 0,
      precioMax: precios.length > 0 ? Math.max(...precios) : 0,
      ultimaVentaFecha,
      participacionSobreVentasFiltroPct:
        facturacionTotalPeriodoTodos > 0
          ? redondear2((facturacionTotal / facturacionTotalPeriodoTodos) * 100)
          : 0,
    },
    evolucion: Array.from(serieMap.values()).sort((a, b) => a.clave.localeCompare(b.clave)),
    clientesCompradores,
    historialPedidos,
  };
}
