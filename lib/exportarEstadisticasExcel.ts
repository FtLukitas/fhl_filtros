import {
  etiquetaCategoriaVelocidad,
  etiquetaMetodoPago,
  type DetalleConsultaFiltro,
  type ResultadoEstadisticas,
} from './estadisticas';

function sanitizarNombreArchivo(str: string): string {
  return (str || 'reporte')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'reporte';
}

function sanitizarNombreHoja(nombre: string): string {
  return (nombre || 'Hoja')
    .replace(/[\\/?*[\]:]/g, '-')
    .trim()
    .slice(0, 31) || 'Hoja';
}

function agregarHoja(
  XLSX: typeof import('xlsx'),
  wb: import('xlsx').WorkBook,
  nombre: string,
  rows: Record<string, string | number>[]
): void {
  const data = rows.length > 0 ? rows : [{ Mensaje: 'Sin registros para el período seleccionado' }];
  const ws = XLSX.utils.json_to_sheet(data);
  XLSX.utils.book_append_sheet(wb, ws, sanitizarNombreHoja(nombre));
}

function fechaHoyStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatearFechaISO(fechaStr?: string | null): string {
  if (!fechaStr) return '—';
  const d = new Date(fechaStr);
  if (Number.isNaN(d.getTime())) return fechaStr;
  return d.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/**
 * Exporta todas las dimensiones analíticas del panel en un libro Excel multi-hoja (.xlsx).
 */
export async function exportarEstadisticasGeneralExcel(
  resultado: ResultadoEstadisticas,
  etiquetaPeriodo: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const { kpis } = resultado;

  // Hoja 1: Resumen KPIs
  const filasKpis: Record<string, string | number>[] = [
    { Categoria: 'Período Analizado', Indicador: 'Rango', Valor: etiquetaPeriodo },
    { Categoria: 'Período Analizado', Indicador: 'Granularidad', Valor: resultado.granularidadUsada },
    { Categoria: 'Ventas', Indicador: 'Facturación Total ($)', Valor: kpis.facturacionTotal },
    { Categoria: 'Ventas', Indicador: 'Cobranza del Período ($)', Valor: kpis.cobranzaPeriodo },
    { Categoria: 'Ventas', Indicador: 'Ratio Cobranza / Facturación (%)', Valor: kpis.ratioCobranzaFacturacionPct },
    { Categoria: 'Ventas', Indicador: 'Pedidos Activos', Valor: kpis.pedidosActivosCount },
    { Categoria: 'Ventas', Indicador: 'Ticket Promedio ($)', Valor: kpis.ticketPromedio },
    { Categoria: 'Ventas', Indicador: 'Unidades Vendidas', Valor: kpis.unidadesVendidas },
    { Categoria: 'Ventas', Indicador: 'Promedio Unidades / Pedido', Valor: kpis.promedioUnidadesPorPedido },
    { Categoria: 'Ventas', Indicador: 'Códigos Distintos Vendidos', Valor: kpis.codigosDistintosVendidos },
    { Categoria: 'Ventas', Indicador: 'Pedidos Cancelados', Valor: kpis.pedidosCanceladosCount },
    { Categoria: 'Ventas', Indicador: 'Monto Cancelado ($)', Valor: kpis.montoCancelado },
    { Categoria: 'Ventas', Indicador: 'Tasa de Cancelación (%)', Valor: kpis.tasaCancelacionPct },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Deuda Total Pendiente ($)', Valor: kpis.deudaTotalActual },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Deuda Vencida > 30 días ($)', Valor: kpis.deudaVencidaMas30 },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Clientes con Deuda', Valor: kpis.clientesConDeudaCount },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Saldo a Favor Acumulado ($)', Valor: kpis.saldoAFavorTotalActual },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Días Promedio Cobro Global', Valor: kpis.diasPromedioCobroGlobal ?? 'N/D' },
    { Categoria: 'Cuentas Corrientes', Indicador: 'Mediana Días Cobro', Valor: kpis.diasMedianaCobroGlobal ?? 'N/D' },
    { Categoria: 'Clientes', Indicador: 'Clientes Activos en Período', Valor: kpis.clientesActivosPeriodo },
    { Categoria: 'Clientes', Indicador: 'Clientes Registrados Activos', Valor: kpis.clientesRegistradosActivos },
    { Categoria: 'Clientes', Indicador: 'Clientes Nuevos', Valor: kpis.clientesNuevosPeriodo },
    { Categoria: 'Clientes', Indicador: 'Clientes Recurrentes (2+ pedidos)', Valor: kpis.clientesRecurrentesPeriodo },
    { Categoria: 'Clientes', Indicador: 'Tasa de Recompra (%)', Valor: kpis.tasaRecompraPct },
    { Categoria: 'Clientes', Indicador: 'Concentración Top 5 Clientes (%)', Valor: resultado.concentracionTop5Pct },
    { Categoria: 'Catálogo', Indicador: 'Total Filtros Activos', Valor: kpis.catalogoTotalActivos },
    { Categoria: 'Catálogo', Indicador: 'Filtros con Ventas en Período', Valor: kpis.catalogoVendidosPeriodo },
    { Categoria: 'Catálogo', Indicador: 'Filtros Sin Ventas en Período', Valor: kpis.catalogoSinVentasPeriodo },
    { Categoria: 'Catálogo', Indicador: 'Rotación del Catálogo (%)', Valor: kpis.rotacionCatalogoPct },
  ];
  agregarHoja(XLSX, wb, 'Resumen KPIs', filasKpis);

  // Hoja 2: Evolución Temporal
  const filasEvolucion = resultado.evolucionTemporal.map((pt) => ({
    Periodo: pt.etiqueta,
    Clave: pt.clave,
    Facturacion_ARS: pt.facturacion,
    Cobranzas_ARS: pt.cobranzas,
    Pedidos: pt.pedidos,
    Unidades: pt.unidades,
  }));
  agregarHoja(XLSX, wb, 'Evolucion Temporal', filasEvolucion);

  // Hoja 3: Ranking Filtros
  const filasFiltros = resultado.rankingsFiltros.map((f, idx) => ({
    Posicion: idx + 1,
    Codigo_FHL: f.codigo_fhl,
    En_Catalogo: f.enCatalogo ? 'Sí' : 'No',
    Tipo: f.esFHL ? 'Filtro FHL' : 'Manual / Accesorio',
    Clase_ABC: f.claseABC,
    Unidades_Vendidas: f.unidadesVendidas,
    Facturacion_ARS: f.facturacionTotal,
    Participacion_Pct: f.participacionFacturacionPct,
    Acumulado_Pct: f.participacionAcumuladaPct,
    Pedidos: f.pedidosCount,
    Clientes_Unicos: f.clientesUnicosCount,
    Promedio_Uds_Pedido: f.promedioUnidadesPorPedido,
    Precio_Promedio_ARS: f.precioPromedioVendido,
    Precio_Min_ARS: f.precioMinVendido,
    Precio_Max_ARS: f.precioMaxVendido,
    Ultima_Venta: formatearFechaISO(f.ultimaVentaFecha),
    Dias_Desde_Ultima_Venta: f.diasDesdeUltimaVenta ?? 'N/D',
    Marcas_Compatibles: f.marcasCompatibles.join(', '),
    Aplicacion: f.descripcion || '',
  }));
  agregarHoja(XLSX, wb, 'Ranking Filtros', filasFiltros);

  // Hoja 4: Ranking Clientes
  const filasClientes = resultado.rankingsClientes.map((c, idx) => ({
    Posicion: idx + 1,
    Cliente: c.cliente.nombre,
    Tipo_Cliente: c.cliente.tipo_cliente || 'Sin especificar',
    Lista_Precios: c.listaPrecioNombre,
    Plazo_Pago: c.cliente.plazo_pago || 'Sin especificar',
    Pedidos_Periodo: c.pedidosPeriodo,
    Pedidos_Historicos: c.pedidosHistoricos,
    Unidades_Periodo: c.unidadesPeriodo,
    Facturacion_Periodo_ARS: c.facturacionPeriodo,
    Participacion_Pct: c.participacionPct,
    Ticket_Promedio_ARS: c.ticketPromedio,
    Codigos_Distintos: c.codigosDistintosPeriodo,
    Filtro_Favorito: c.filtroFavorito ? `${c.filtroFavorito.codigo_fhl} (${c.filtroFavorito.unidades})` : '—',
    Ultima_Compra: formatearFechaISO(c.ultimaCompraFecha),
    Dias_Sin_Comprar: c.diasDesdeUltimaCompra ?? 'N/D',
    Frecuencia_Recompra_Dias: c.frecuenciaPromedioDias ?? 'N/D',
    Deuda_Actual_ARS: c.deudaActual,
    Saldo_A_Favor_ARS: c.saldoAFavor,
    Dias_Promedio_Pago: c.diasPromedioPago ?? 'N/D',
    Velocidad_Pago: etiquetaCategoriaVelocidad(c.categoriaVelocidadPago),
  }));
  agregarHoja(XLSX, wb, 'Ranking Clientes', filasClientes);

  // Hoja 5: Velocidad de Pago
  const filasPagos = resultado.cobranzas.clientesPago.map((cp) => ({
    Cliente: cp.cliente.nombre,
    Plazo_Acordado: cp.cliente.plazo_pago || 'Sin especificar',
    Categoria_Velocidad: etiquetaCategoriaVelocidad(cp.categoriaVelocidad),
    Dias_Promedio_Saldado: cp.diasPromedioSaldado ?? 'N/D',
    Dias_Mediana_Saldado: cp.diasMedianaSaldado ?? 'N/D',
    Dias_Efectivo_Con_Abiertos: cp.diasEfectivoConAbiertos ?? 'N/D',
    Dias_Deuda_Mas_Antigua: cp.diasDeudaMasAntigua,
    Pedidos_Activos: cp.pedidosActivosCount,
    Saldados: cp.pedidosSaldadosCount,
    Parciales: cp.pedidosParcialesCount,
    Impagos: cp.pedidosImpagosCount,
    Total_Comprado_ARS: cp.totalComprado,
    Cargos_Manuales_ARS: cp.totalCargosManuales,
    Total_Pagado_ARS: cp.totalPagado,
    Deuda_Actual_ARS: cp.deudaActual,
    Saldo_A_Favor_ARS: cp.saldoAFavor,
    Tasa_Cobranza_Pct: cp.tasaCobranzaPct,
    Metodo_Preferido: cp.metodoPagoPreferido ? etiquetaMetodoPago(cp.metodoPagoPreferido) : '—',
  }));
  agregarHoja(XLSX, wb, 'Velocidad de Pago', filasPagos);

  // Hoja 6: Catálogo y Sistema
  const { catalogo, parqueVehicular, listasPrecios } = resultado.saludSistema;
  const filasSistema: Record<string, string | number>[] = [
    { Bloque: 'Catálogo', Indicador: 'Filtros Activos', Valor: catalogo.total },
    { Bloque: 'Catálogo', Indicador: 'Visibles en Web', Valor: catalogo.activosWeb },
    { Bloque: 'Catálogo', Indicador: 'Ocultos en Web', Valor: catalogo.ocultosWeb },
    { Bloque: 'Catálogo', Indicador: 'En Papelera', Valor: catalogo.enPapelera },
    { Bloque: 'Catálogo', Indicador: 'Con Imagen', Valor: catalogo.conImagen },
    { Bloque: 'Catálogo', Indicador: 'Sin Imagen', Valor: catalogo.sinImagen },
    { Bloque: 'Catálogo', Indicador: 'Con Precio Base', Valor: catalogo.conPrecio },
    { Bloque: 'Catálogo', Indicador: 'Sin Precio Base', Valor: catalogo.sinPrecio },
    { Bloque: 'Catálogo', Indicador: 'Con Equivalencias', Valor: catalogo.conEquivalencias },
    { Bloque: 'Catálogo', Indicador: 'Con Vehículos Asociados', Valor: catalogo.conVehiculos },
    { Bloque: 'Catálogo', Indicador: 'Huérfanos (sin vehículos)', Valor: catalogo.huerfanosSinVehiculos },
    { Bloque: 'Vehículos', Indicador: 'Total Aplicaciones (Tabla B)', Valor: parqueVehicular.totalAplicaciones },
    { Bloque: 'Vehículos', Indicador: 'Marcas Únicas', Valor: parqueVehicular.marcasUnicas },
    { Bloque: 'Tarifas', Indicador: 'Precios Especiales por Cliente', Valor: resultado.saludSistema.totalPreciosPersonalizadosCliente },
    ...listasPrecios.map((lp) => ({
      Bloque: `Lista: ${lp.nombre}`,
      Indicador: `${lp.itemsCargados} ítems (${lp.coberturaCatalogoPct}% cob.) | ${lp.clientesAsignados} clientes`,
      Valor: lp.facturacionPeriodo,
    })),
  ];
  agregarHoja(XLSX, wb, 'Catalogo y Sistema', filasSistema);

  const nombreArchivo = `estadisticas_fhl_${sanitizarNombreArchivo(etiquetaPeriodo)}_${fechaHoyStr()}.xlsx`;
  XLSX.writeFile(wb, nombreArchivo);
}

/**
 * Exporta el detalle de compradores y pedidos para un código de filtro específico.
 */
export async function exportarConsultaFiltroExcel(
  detalle: DetalleConsultaFiltro,
  etiquetaPeriodo: string
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const filasClientes = detalle.clientesCompradores.map((c, idx) => ({
    Posicion: idx + 1,
    Filtro: detalle.codigo_fhl,
    Periodo: etiquetaPeriodo,
    Cliente: c.clienteNombre,
    Tipo_Cliente: c.cliente?.tipo_cliente || '—',
    Unidades_Pedidas: c.unidades,
    Participacion_Pct: c.participacionPct,
    Pedidos: c.pedidosCount,
    Facturacion_ARS: c.facturacion,
    Precio_Promedio_ARS: c.precioPromedio,
    Ultimo_Pedido: `#${c.ultimoPedidoCodigo}`,
    Ultima_Fecha: formatearFechaISO(c.ultimaFecha),
  }));
  agregarHoja(XLSX, wb, `Clientes ${detalle.codigo_fhl}`, filasClientes);

  const filasPedidos = detalle.historialPedidos.map((p) => ({
    Pedido: `#${p.codigoPedido}`,
    Fecha: formatearFechaISO(p.fecha),
    Cliente: p.clienteNombre,
    Estado: p.estado.toUpperCase(),
    Cantidad: p.cantidad,
    Precio_Unitario_ARS: p.precioUnitario,
    Subtotal_ARS: p.subtotal,
  }));
  agregarHoja(XLSX, wb, `Pedidos ${detalle.codigo_fhl}`, filasPedidos);

  const nombreArchivo = `filtro_${sanitizarNombreArchivo(detalle.codigo_fhl)}_${fechaHoyStr()}.xlsx`;
  XLSX.writeFile(wb, nombreArchivo);
}
