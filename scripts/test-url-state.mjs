import assert from 'node:assert/strict';

const { construirUrlQuery, urlActualConQuery } = await import('../lib/url-state.ts');

console.log('='.repeat(70));
console.log('PRUEBAS DE URL STATE (HISTORIAL DEL NAVEGADOR)');
console.log('='.repeat(70));

// 1. Agregar params desde cero y omitir defaults
{
  const inicial = new URLSearchParams('');
  assert.strictEqual(urlActualConQuery('/admin/productos', inicial), '/admin/productos');

  const conTab = construirUrlQuery('/admin/productos', inicial, {
    tab: 'vehiculos',
    pagina: null,
  });
  assert.strictEqual(conTab, '/admin/productos?tab=vehiculos');

  const conPapelera = construirUrlQuery('/admin/productos', new URLSearchParams('tab=vehiculos'), {
    papelera: true,
    pagina: null,
  });
  assert.strictEqual(conPapelera, '/admin/productos?tab=vehiculos&papelera=1');
  console.log('  OK [1]: Alta de params y serialización boolean true -> "1".');
}

// 2. Eliminar params con null, undefined, '' o false
{
  const vigente = new URLSearchParams('tab=filtros&visibilidad=visibles&papelera=1&pagina=3');
  const limpio = construirUrlQuery('/admin/productos', vigente, {
    tab: null,
    visibilidad: '',
    papelera: false,
    pagina: undefined,
  });
  assert.strictEqual(limpio, '/admin/productos');
  console.log('  OK [2]: Limpieza de params falsy y retorno a pathname base.');
}

// 3. Preservar params ajenos (ej. Facturador ?pedidoId=...&clienteId=...)
{
  const vigente = new URLSearchParams('pedidoId=ped-123&clienteId=cli-9');
  const abrirNuevoCliente = construirUrlQuery('/admin/facturador', vigente, {
    clienteVista: 'nuevo',
  });
  assert.strictEqual(
    abrirNuevoCliente,
    '/admin/facturador?pedidoId=ped-123&clienteId=cli-9&clienteVista=nuevo'
  );

  const volverSelector = construirUrlQuery(
    '/admin/facturador',
    new URLSearchParams('pedidoId=ped-123&clienteId=cli-9&clienteVista=nuevo'),
    { clienteVista: null }
  );
  assert.strictEqual(volverSelector, '/admin/facturador?pedidoId=ped-123&clienteId=cli-9');
  console.log('  OK [3]: Preservación de parámetros existentes al cambiar subvista.');
}

// 4. Detección de destino idéntico al actual (evitar entradas duplicadas en history)
{
  const vigente = new URLSearchParams('estado=con_deuda');
  const actual = urlActualConQuery('/admin/clientes', vigente);
  const destino = construirUrlQuery('/admin/clientes', vigente, { estado: 'con_deuda' });
  assert.strictEqual(destino, actual);

  const destinoDefault = construirUrlQuery('/admin/clientes', new URLSearchParams(''), {
    estado: null,
  });
  assert.strictEqual(destinoDefault, '/admin/clientes');
  console.log('  OK [4]: Detección de URL sin cambios evita duplicar estados.');
}

console.log('\nTodas las pruebas de url-state pasaron correctamente.');
