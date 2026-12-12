import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Hook ligero de resolución en Node 24 para imports relativos TypeScript sin extensión (.ts)
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      !specifier.endsWith('.ts') &&
      !specifier.endsWith('.js') &&
      !specifier.endsWith('.mjs') &&
      !specifier.endsWith('.json')
    ) {
      const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : process.cwd();
      const candidate = path.resolve(parentDir, `${specifier}.ts`);
      if (fs.existsSync(candidate)) {
        return nextResolve(`${specifier}.ts`, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  compararCodigoFiltro,
  ordenarItemsPorCodigoFiltro,
  esCodigoFiltroFHL,
} = await import('../lib/codigos.ts');

const {
  calcularEstadisticasCompletas,
  consultarDetalleFiltro,
  FILTROS_ESTADISTICAS_DEFAULT,
} = await import('../lib/estadisticas.ts');

const { calcularResumenCuentaCliente } = await import('../lib/cuentas-corrientes.ts');

console.log('='.repeat(80));
console.log('PRUEBAS DE ORDENAMIENTO PDF Y MOTOR DE ESTADISTICAS FHL FILTROS');
console.log('='.repeat(80));

// ---------------------------------------------------------------------------
// 1. Pruebas de ordenamiento numérico de códigos de filtro (PDF)
// ---------------------------------------------------------------------------
console.log('\n[TEST 1] Ordenamiento numérico básico (ej. fhl-206, fhl-304, fhl-506)...');
{
  const original = [
    { id: '1', codigo_fhl: 'FHL-506', cantidad: 2, precioUnitario: 100 },
    { id: '2', codigo_fhl: 'FHL-1005', cantidad: 1, precioUnitario: 200 },
    { id: '3', codigo_fhl: 'fhl-206', cantidad: 5, precioUnitario: 150 },
    { id: '4', codigo_fhl: 'FHL-0009', cantidad: 3, precioUnitario: 80 },
    { id: '5', codigo_fhl: 'FHL-304', cantidad: 4, precioUnitario: 120 },
  ];
  const copiaAntes = original.map((x) => x.codigo_fhl);
  const ordenados = ordenarItemsPorCodigoFiltro(original);

  assert.deepStrictEqual(
    ordenados.map((x) => x.codigo_fhl),
    ['FHL-0009', 'fhl-206', 'FHL-304', 'FHL-506', 'FHL-1005']
  );
  // Verificar inmutabilidad del array original
  assert.deepStrictEqual(original.map((x) => x.codigo_fhl), copiaAntes);
  console.log('  OK: Orden numérico ascendente y no mutabilidad verificados.');
}

console.log('\n[TEST 2] Variantes con barra (/2), espacios y accesorios manuales...');
{
  const items = [
    { id: 'a', codigo_fhl: 'FUSIBLE MIC3 10 AMP', cantidad: 1, precioUnitario: 10 },
    { id: 'b', codigo_fhl: 'FHL-1003/2', cantidad: 1, precioUnitario: 10 },
    { id: 'c', codigo_fhl: 'FHL-161/2', cantidad: 1, precioUnitario: 10 },
    { id: 'd', codigo_fhl: 'ESCOBILLA 23 FLEX', cantidad: 1, precioUnitario: 10 },
    { id: 'e', codigo_fhl: 'FHL-161', cantidad: 1, precioUnitario: 10 },
    { id: 'f', codigo_fhl: 'FHL 103', cantidad: 1, precioUnitario: 10 },
    { id: 'g', codigo_fhl: 'FUSIBLE MIC3 5 AMP', cantidad: 1, precioUnitario: 10 },
    { id: 'h', codigo_fhl: 'ESCOBILLA 14 FLEX', cantidad: 1, precioUnitario: 10 },
    { id: 'i', codigo_fhl: 'FHL-1005', cantidad: 1, precioUnitario: 10 },
  ];

  const ordenados = ordenarItemsPorCodigoFiltro(items);
  assert.deepStrictEqual(
    ordenados.map((x) => x.codigo_fhl),
    [
      'FHL 103',
      'FHL-161',
      'FHL-161/2',
      'FHL-1003/2',
      'FHL-1005',
      'ESCOBILLA 14 FLEX',
      'ESCOBILLA 23 FLEX',
      'FUSIBLE MIC3 5 AMP',
      'FUSIBLE MIC3 10 AMP',
    ]
  );

  assert.strictEqual(esCodigoFiltroFHL('fhl-206'), true);
  assert.strictEqual(esCodigoFiltroFHL('FHL-1003/2'), true);
  assert.strictEqual(esCodigoFiltroFHL('ESCOBILLA 23 FLEX'), false);
  assert.ok(compararCodigoFiltro('FHL-206', 'FHL-1005') < 0);
  console.log('  OK: Variantes con barra y accesorios manuales al final en orden natural.');
}

// ---------------------------------------------------------------------------
// 2. Pruebas sintéticas de períodos, consultor de filtro y velocidad de pago
// ---------------------------------------------------------------------------
console.log('\n[TEST 3] Períodos (esta semana / este mes / este año / personalizado) y Consultor de Filtro...');
{
  const fechaRef = new Date(2026, 9, 22, 18, 0, 0); // Jueves 22 Oct 2026 local

  const clientes = [
    {
      id: 'cli-rapido',
      nombre: 'Repuestos Rápido',
      cuit: '20-11111111-1',
      direccion: 'Av. 1',
      tipo_cliente: 'Mayorista',
      plazo_pago: 'Contado',
      lista_precio_id: 'lista-1',
      eliminado: false,
      created_at: '2026-01-10T10:00:00.000Z',
    },
    {
      id: 'cli-lento',
      nombre: 'Lubricentro Lento',
      cuit: '20-22222222-2',
      direccion: 'Av. 2',
      tipo_cliente: 'Distribuidor',
      plazo_pago: 'Cuenta Corriente',
      lista_precio_id: 'lista-1',
      eliminado: false,
      created_at: '2026-01-15T10:00:00.000Z',
    },
    {
      id: 'cli-moroso',
      nombre: 'Taller Moroso',
      cuit: null,
      direccion: null,
      tipo_cliente: 'Mayorista',
      plazo_pago: 'Cuenta Corriente',
      lista_precio_id: null,
      eliminado: false,
      created_at: '2026-02-01T10:00:00.000Z',
    },
  ];

  const pedidos = [
    // Esta semana (Martes 20 Oct 2026) - cli-rapido pide FHL-206 x10 y FHL-304 x2
    {
      id: 'ped-semana',
      numero_secuencial: 10,
      cliente_id: 'cli-rapido',
      presupuesto_id: null,
      estado: 'entregado',
      total: 12000,
      observaciones: null,
      eliminado: false,
      created_at: new Date(2026, 9, 20, 12, 0, 0).toISOString(),
      updated_at: new Date(2026, 9, 20, 12, 0, 0).toISOString(),
    },
    // Este mes pero semana pasada (Miércoles 7 Oct 2026) - cli-lento pide FHL-206 x5
    {
      id: 'ped-mes',
      numero_secuencial: 9,
      cliente_id: 'cli-lento',
      presupuesto_id: null,
      estado: 'confirmado',
      total: 5000,
      observaciones: null,
      eliminado: false,
      created_at: new Date(2026, 9, 7, 12, 0, 0).toISOString(),
      updated_at: new Date(2026, 9, 7, 12, 0, 0).toISOString(),
    },
    // Hace 45 días (7 Sep 2026) - cli-moroso pide FHL-206 x3, sin pagos
    {
      id: 'ped-anio-impago',
      numero_secuencial: 8,
      cliente_id: 'cli-moroso',
      presupuesto_id: null,
      estado: 'entregado',
      total: 3000,
      observaciones: null,
      eliminado: false,
      created_at: new Date(2026, 8, 7, 12, 0, 0).toISOString(),
      updated_at: new Date(2026, 8, 7, 12, 0, 0).toISOString(),
    },
    // Cancelado (no debe contar en ventas activas por defecto)
    {
      id: 'ped-cancelado',
      numero_secuencial: 7,
      cliente_id: 'cli-rapido',
      presupuesto_id: null,
      estado: 'cancelado',
      total: 99000,
      observaciones: null,
      eliminado: false,
      created_at: new Date(2026, 9, 21, 12, 0, 0).toISOString(),
      updated_at: new Date(2026, 9, 21, 12, 0, 0).toISOString(),
    },
  ];

  const itemsPedido = [
    { id: 1, pedido_id: 'ped-semana', codigo_fhl: 'FHL-206', cantidad: 10, precio_unitario: 1000 },
    { id: 2, pedido_id: 'ped-semana', codigo_fhl: 'FHL-304', cantidad: 2, precio_unitario: 1000 },
    { id: 3, pedido_id: 'ped-mes', codigo_fhl: 'FHL-206', cantidad: 5, precio_unitario: 1000 },
    { id: 4, pedido_id: 'ped-anio-impago', codigo_fhl: 'FHL-206', cantidad: 3, precio_unitario: 1000 },
    { id: 5, pedido_id: 'ped-cancelado', codigo_fhl: 'FHL-206', cantidad: 99, precio_unitario: 1000 },
  ];

  // cli-rapido paga en 1 día; cli-lento paga en 14 días (21 Oct); cli-moroso 0 pagos (45 días impago)
  const pagos = [
    {
      id: 'pag-1',
      pedido_id: 'ped-semana',
      cliente_id: 'cli-rapido',
      monto: 12000,
      metodo: 'transferencia',
      nota: null,
      fecha: new Date(2026, 9, 21, 12, 0, 0).toISOString(),
    },
    {
      id: 'pag-2',
      pedido_id: 'ped-mes',
      cliente_id: 'cli-lento',
      monto: 5000,
      metodo: 'efectivo',
      nota: null,
      fecha: new Date(2026, 9, 21, 12, 0, 0).toISOString(),
    },
  ];

  const filtrosCatalogo = [
    {
      id: 1,
      codigo_fhl: 'FHL-206',
      equivalencias: 'WEGA AKX-1',
      dimensiones: '200x100',
      descripcion_aplicacion: 'Peugeot 206',
      imagen_url: 'https://img/206.webp',
      buscador_unificado: 'FHL206',
      precio: 1000,
      activo: true,
      eliminado: false,
    },
    {
      id: 2,
      codigo_fhl: 'FHL-304',
      equivalencias: null,
      dimensiones: null,
      descripcion_aplicacion: 'Fiat Palio',
      imagen_url: null,
      buscador_unificado: 'FHL304',
      precio: 1000,
      activo: true,
      eliminado: false,
    },
    {
      id: 3,
      codigo_fhl: 'FHL-506',
      equivalencias: null,
      dimensiones: null,
      descripcion_aplicacion: 'Sin ventas',
      imagen_url: null,
      buscador_unificado: 'FHL506',
      precio: 0,
      activo: false,
      eliminado: false,
    },
  ];

  const vehiculos = [
    { id: 1, marca: 'PEUGEOT', modelo: '206', version: '1.6', año: '2005', filtro_asociado: 'FHL-206', eliminado: false },
    { id: 2, marca: 'FIAT', modelo: 'PALIO', version: '1.4', año: '2010', filtro_asociado: 'FHL-304', eliminado: false },
  ];

  const listasPrecios = [
    {
      id: 'lista-1',
      nombre: 'Mayorista 1',
      tipo_ajuste: 'excel',
      porcentaje: 0,
      activa: true,
      es_predeterminada: true,
      eliminado: false,
      created_at: '2026-01-01T00:00:00Z',
    },
  ];

  const datos = {
    pedidos,
    itemsPedido,
    clientes,
    pagos,
    movimientosSaldo: [],
    filtrosCatalogo,
    vehiculos,
    listasPrecios,
    itemsListaPrecio: [],
    preciosCliente: [],
    fechaReferencia: fechaRef,
  };

  // Consultor FHL-206: Esta semana
  const detSemana = consultarDetalleFiltro(datos, { ...FILTROS_ESTADISTICAS_DEFAULT, periodo: 'esta_semana' }, 'fhl-206');
  assert.strictEqual(detSemana.resumen.unidadesTotales, 10);
  assert.strictEqual(detSemana.clientesCompradores.length, 1);
  assert.strictEqual(detSemana.clientesCompradores[0].clienteNombre, 'Repuestos Rápido');

  // Consultor FHL-206: Este mes (debe incluir ped-semana + ped-mes = 15 uds, 2 clientes, excluye cancelado)
  const detMes = consultarDetalleFiltro(datos, { ...FILTROS_ESTADISTICAS_DEFAULT, periodo: 'este_mes' }, 'FHL-206');
  assert.strictEqual(detMes.resumen.unidadesTotales, 15);
  assert.strictEqual(detMes.clientesCompradores.length, 2);

  // Consultor FHL-206: Este año (debe incluir los 3 pedidos activos = 18 uds, 3 clientes)
  const detAnio = consultarDetalleFiltro(datos, { ...FILTROS_ESTADISTICAS_DEFAULT, periodo: 'este_anio' }, 'FHL-206');
  assert.strictEqual(detAnio.resumen.unidadesTotales, 18);
  assert.strictEqual(detAnio.clientesCompradores.length, 3);

  // Estadísticas completas en todo el historial
  const stats = calcularEstadisticasCompletas(datos, { ...FILTROS_ESTADISTICAS_DEFAULT, periodo: 'todo' });
  assert.strictEqual(stats.kpis.facturacionTotal, 20000);
  assert.strictEqual(stats.kpis.pedidosActivosCount, 3);
  assert.strictEqual(stats.kpis.pedidosCanceladosCount, 1);
  assert.strictEqual(stats.kpis.unidadesVendidas, 20);
  assert.strictEqual(stats.kpis.catalogoTotalActivos, 3);
  assert.strictEqual(stats.kpis.catalogoSinVentasPeriodo, 1);

  // Filtro sin ventas (FHL-506) presente en ranking con 0 unidades
  const f506 = stats.rankingsFiltros.find((f) => f.codigo_fhl === 'FHL-506');
  assert.ok(f506);
  assert.strictEqual(f506.unidadesVendidas, 0);
  assert.strictEqual(f506.claseABC, 'SIN_VENTAS');

  // Velocidad de pago por cliente
  const pagoRapido = stats.cobranzas.clientesPago.find((c) => c.cliente.id === 'cli-rapido');
  const pagoLento = stats.cobranzas.clientesPago.find((c) => c.cliente.id === 'cli-lento');
  const pagoMoroso = stats.cobranzas.clientesPago.find((c) => c.cliente.id === 'cli-moroso');

  assert.strictEqual(pagoRapido?.diasPromedioSaldado, 1);
  assert.strictEqual(pagoRapido?.categoriaVelocidad, 'inmediato');
  assert.strictEqual(pagoLento?.diasPromedioSaldado, 14);
  assert.strictEqual(pagoLento?.categoriaVelocidad, 'normal');
  assert.strictEqual(pagoMoroso?.deudaActual, 3000);
  assert.strictEqual(pagoMoroso?.diasDeudaMasAntigua, 45);
  assert.strictEqual(pagoMoroso?.categoriaVelocidad, 'muy_lento');
  assert.strictEqual(stats.operacionPedidos.alertasEntregadosImpagos.length, 1);
  assert.strictEqual(stats.operacionPedidos.alertasEntregadosImpagos[0].pedidoId, 'ped-anio-impago');

  console.log('  OK: Períodos, consultor de filtro, sin ventas y velocidad de pago verificados.');
}

// ---------------------------------------------------------------------------
// 3. Prueba de integración con el snapshot real (backups/backup-completo-pre-saldos.json)
// ---------------------------------------------------------------------------
console.log('\n[TEST 4] Integración completa sobre snapshot real de FHL Filtros...');
{
  const raw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'backups/backup-completo-pre-saldos.json'), 'utf8')
  );
  const t = raw.tablas;

  const datosReales = {
    pedidos: t.pedidos || [],
    itemsPedido: t.items_pedido || [],
    clientes: t.clientes || [],
    pagos: t.pagos || [],
    movimientosSaldo: t.movimientos_saldo || [],
    filtrosCatalogo: t['Tabla A'] || [],
    vehiculos: t['Tabla B'] || [],
    listasPrecios: t.listas_precios || [],
    itemsListaPrecio: t.items_lista_precio || [],
    preciosCliente: t.precios_cliente || [],
    fechaReferencia: new Date('2026-10-26T12:00:00.000Z'),
  };

  const statsReales = calcularEstadisticasCompletas(datosReales, {
    ...FILTROS_ESTADISTICAS_DEFAULT,
    periodo: 'todo',
  });

  // Validar que no existan NaN o Infinity en los KPIs
  for (const [k, v] of Object.entries(statsReales.kpis)) {
    if (typeof v === 'number') {
      assert.ok(Number.isFinite(v), `KPI ${k} no es finito: ${v}`);
    }
  }

  // Validar conciliación matemática exacta al centavo contra calcularResumenCuentaCliente
  for (const cp of statsReales.cobranzas.clientesPago) {
    const pedsCli = datosReales.pedidos.filter((p) => p.cliente_id === cp.cliente.id);
    const pagsCli = datosReales.pagos.filter((p) => p.cliente_id === cp.cliente.id);
    const movsCli = datosReales.movimientosSaldo.filter((m) => m.cliente_id === cp.cliente.id);

    const resumenOficial = calcularResumenCuentaCliente({
      pedidos: pedsCli,
      pagos: pagsCli,
      movimientosSaldo: movsCli,
    });

    assert.ok(
      Math.abs(cp.deudaActual - resumenOficial.deudaTotal) < 0.01,
      `Discrepancia deudaActual en ${cp.cliente.nombre}: ${cp.deudaActual} vs ${resumenOficial.deudaTotal}`
    );
    assert.ok(
      Math.abs(cp.saldoAFavor - resumenOficial.saldoAFavor) < 0.01,
      `Discrepancia saldoAFavor en ${cp.cliente.nombre}: ${cp.saldoAFavor} vs ${resumenOficial.saldoAFavor}`
    );
    assert.ok(
      Math.abs(cp.totalComprado - resumenOficial.totalComprado) < 0.01,
      `Discrepancia totalComprado en ${cp.cliente.nombre}: ${cp.totalComprado} vs ${resumenOficial.totalComprado}`
    );
    assert.ok(
      Math.abs(cp.totalPagado - resumenOficial.totalPagado) < 0.01,
      `Discrepancia totalPagado en ${cp.cliente.nombre}: ${cp.totalPagado} vs ${resumenOficial.totalPagado}`
    );
  }

  // Validar consultor de filtro sobre código real del backup (ej. FHL-206 o primer filtro vendido)
  const topFiltro = statsReales.rankingsFiltros[0];
  assert.ok(topFiltro && topFiltro.unidadesVendidas > 0, 'Debe existir al menos un filtro vendido');
  const consultaTop = consultarDetalleFiltro(
    datosReales,
    { ...FILTROS_ESTADISTICAS_DEFAULT, periodo: 'todo' },
    topFiltro.codigo_fhl
  );
  assert.strictEqual(consultaTop.resumen.unidadesTotales, topFiltro.unidadesVendidas);
  assert.strictEqual(consultaTop.resumen.clientesUnicosCount, topFiltro.clientesUnicosCount);

  console.log(
    `  OK: ${statsReales.cobranzas.clientesPago.length} clientes conciliados al centavo. ` +
      `Facturación: $${statsReales.kpis.facturacionTotal.toLocaleString('es-AR')} | ` +
      `Pedidos: ${statsReales.kpis.pedidosActivosCount} | ` +
      `Top filtro: ${topFiltro.codigo_fhl} (${topFiltro.unidadesVendidas} uds).`
  );
}

console.log('\nTODAS LAS PRUEBAS SUPERADAS CON EXITO.\n');
