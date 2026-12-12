'use client';

import { useState, useRef } from 'react';
import type { WorkBook } from 'xlsx';
import { supabase } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/supabase-pagination';
import AccessibleModal from '@/app/components/AccessibleModal';
import { useConfirmDialog } from '@/app/components/ConfirmDialog';
import type { ListaPrecio } from '@/lib/types';

interface ImportadorExcelListaPrecioProps {
  lista: ListaPrecio;
  abierto: boolean;
  onCerrar: () => void;
  onFinalizado: () => void;
}

interface ItemPrecio {
  codigo_fhl: string;
  precio: number;
  codigoOriginal?: string;
  fueMapeado?: boolean;
  nota?: string;
  valido: boolean;
  precioActual?: number | null;
  existeEnCatalogo?: boolean;
  diferenciaPorcentaje?: number | null;
}

interface DiagnosticoAuditoria {
  scoreSalud: number;
  dictamen: string;
  resumen: string;
  modeloUsado?: string;
}

interface ItemNormalizadoIA {
  codigo_fhl?: string;
  precio?: number;
  codigoOriginal?: string;
  fueMapeado?: boolean;
  nota?: string;
}

function obtenerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

export default function ImportadorExcelListaPrecio({
  lista,
  abierto,
  onCerrar,
  onFinalizado,
}: ImportadorExcelListaPrecioProps) {
  const [arrastrando, setArrastrando] = useState(false);
  const [procesando, setProcesando] = useState(false);
  const [auditandoIA, setAuditandoIA] = useState(false);

  // Multi-hoja
  const [workbook, setWorkbook] = useState<WorkBook | null>(null);
  const [hojas, setHojas] = useState<string[]>([]);
  const [hojaSeleccionada, setHojaSeleccionada] = useState<string>('');

  // Lista de items cargados
  const [items, setItems] = useState<ItemPrecio[]>([]);
  const [diagnosticoIA, setDiagnosticoIA] = useState<DiagnosticoAuditoria | null>(null);

  // Opciones de importación y vista (por defecto seguro: merge)
  const [modoCarga, setModoCarga] = useState<'reemplazar' | 'merge'>('merge');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'cambios' | 'nuevos' | 'invalidos'>('todos');
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState<number>(0);
  const [filtroBusqueda, setFiltroBusqueda] = useState('');
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  // Edición inline de precio por codigo_fhl (estable ante filtros)
  const [editandoCodigo, setEditandoCodigo] = useState<string | null>(null);
  const [precioEditadoInput, setPrecioEditadoInput] = useState<string>('');
  const editInputRef = useRef<HTMLInputElement | null>(null);

  const { confirmar, dialogo } = useConfirmDialog();

  if (!abierto) return null;

  const normalizarClave = (str: string) => {
    return str
      .toLowerCase()
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  };

  const limpiarPrecio = (val: unknown): number => {
    if (val === undefined || val === null) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;

    let str = String(val).trim().replace(/[$ \s]/g, '');
    if (!str) return 0;

    if (str.includes('.') && str.includes(',')) {
      if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (str.includes(',')) {
      str = str.replace(',', '.');
    }

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  };

  // Procesa una hoja específica del workbook
  const procesarHoja = async (wb: WorkBook, sheetName: string) => {
    const XLSX = await import('xlsx');
    const sheet = wb.Sheets[sheetName];
    if (!sheet) {
      setMensajeError(`No se encontró la hoja "${sheetName}" en el archivo.`);
      return;
    }

    const filasJson: Record<string, unknown>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (filasJson.length === 0) {
      setMensajeError(`La hoja "${sheetName}" está vacía o no contiene filas con datos.`);
      setItems([]);
      return;
    }

    const primeraFila = filasJson[0];
    const keys = Object.keys(primeraFila);

    let keyCodigo = keys.find((k) => {
      const norm = normalizarClave(k);
      return (
        norm.includes('codigofhl') ||
        norm.includes('codfhl') ||
        norm === 'codigo' ||
        norm === 'cod' ||
        norm === 'filtro' ||
        norm === 'articulo' ||
        norm === 'producto' ||
        norm === 'item'
      );
    });

    let keyPrecio = keys.find((k) => {
      const norm = normalizarClave(k);
      return (
        norm.includes('precio') ||
        norm.includes('valor') ||
        norm.includes('importe') ||
        norm.includes('tarifa') ||
        norm.includes('monto') ||
        norm.includes('mayorista') ||
        norm.includes('costo')
      );
    });

    if (!keyCodigo && keys.length > 0) keyCodigo = keys[0];
    if (!keyPrecio && keys.length > 1) keyPrecio = keys[1];

    if (!keyCodigo || !keyPrecio) {
      setMensajeError(`No se pudieron detectar las columnas de Código y Precio en la hoja "${sheetName}".`);
      setItems([]);
      return;
    }

    // Consultar precios actuales de esta lista y catálogo existente con paginación completa
    const [preciosLista, catalogo] = await Promise.all([
      fetchAllRows<{ codigo_fhl: string; precio: number }>('items_lista_precio', {
        select: 'codigo_fhl, precio',
        applyFilter: (q) => q.eq('lista_id', lista.id),
      }),
      fetchAllRows<{ codigo_fhl: string }>('Tabla A', {
        select: 'codigo_fhl',
        applyFilter: (q) => q.or('eliminado.is.null,eliminado.eq.false'),
      }),
    ]);

    const mapaPreciosActuales = new Map<string, number>();
    preciosLista.forEach((item) => {
      if (item.codigo_fhl) {
        mapaPreciosActuales.set(item.codigo_fhl.trim().toUpperCase(), Number(item.precio));
      }
    });

    const setCatalogo = new Set<string>();
    catalogo.forEach((f) => {
      if (f.codigo_fhl) {
        setCatalogo.add(f.codigo_fhl.trim().toUpperCase());
      }
    });

    const listaParsed: ItemPrecio[] = [];
    const codigosVistos = new Set<string>();

    for (const row of filasJson) {
      const rawCod = String(row[keyCodigo] || '').trim();
      if (!rawCod) continue;

      const codUpper = rawCod.toUpperCase();
      const rawPrecio = row[keyPrecio];
      const precioNum = limpiarPrecio(rawPrecio);

      if (codigosVistos.has(codUpper)) continue;
      codigosVistos.add(codUpper);

      const precioActual = mapaPreciosActuales.has(codUpper)
        ? mapaPreciosActuales.get(codUpper)!
        : null;
      const existeEnCatalogo = setCatalogo.has(codUpper);
      const diferenciaPorcentaje =
        precioActual !== null && precioActual > 0
          ? ((precioNum - precioActual) / precioActual) * 100
          : null;

      listaParsed.push({
        codigo_fhl: codUpper,
        precio: precioNum,
        codigoOriginal: rawCod,
        valido: precioNum > 0,
        nota: precioNum <= 0 ? 'Precio en $0 o inválido' : undefined,
        precioActual,
        existeEnCatalogo,
        diferenciaPorcentaje,
      });
    }

    if (listaParsed.length === 0) {
      setMensajeError('No se encontraron filas con códigos y precios válidos en esta hoja.');
      setItems([]);
    } else {
      setItems(listaParsed);
      setMensajeError(null);
    }
  };

  const MAX_FILE_BYTES = 25 * 1024 * 1024;

  // 1. Procesar archivo Excel
  const procesarArchivoExcel = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setMensajeError('Formato no válido. Seleccioná un archivo .xlsx, .xls o .csv.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setMensajeError('El archivo supera el límite permitido de 25 MB.');
      return;
    }

    setProcesando(true);
    setMensajeError(null);
    setDiagnosticoIA(null);

    try {
      const XLSX = await import('xlsx');
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      setWorkbook(wb);
      setHojas(wb.SheetNames);
      const primerHoja = wb.SheetNames[0] || '';
      setHojaSeleccionada(primerHoja);

      await procesarHoja(wb, primerHoja);
    } catch (err: unknown) {
      console.error(err);
      setMensajeError(`Error al leer archivo: ${obtenerMensajeError(err, 'Formato no soportado')}`);
    } finally {
      setProcesando(false);
    }
  };

  // Cambio de hoja en archivo multi-hoja
  const handleCambiarHoja = async (nuevaHoja: string) => {
    if (!workbook) return;
    setHojaSeleccionada(nuevaHoja);
    setProcesando(true);
    try {
      await procesarHoja(workbook, nuevaHoja);
    } finally {
      setProcesando(false);
    }
  };

  // Edición inline estable por codigo_fhl
  const handleIniciarEdicion = (codigo: string, precioActual: number) => {
    setEditandoCodigo(codigo);
    setPrecioEditadoInput(String(precioActual));
    requestAnimationFrame(() => editInputRef.current?.focus());
  };

  const handleConfirmarEdicion = (codigo: string) => {
    const val = parseFloat(precioEditadoInput);
    if (isNaN(val) || val < 0) {
      setEditandoCodigo(null);
      return;
    }

    setItems((prev) =>
      prev.map((item) => {
        if (item.codigo_fhl !== codigo) return item;
        const diff =
          item.precioActual !== null && item.precioActual !== undefined && item.precioActual > 0
            ? ((val - item.precioActual) / item.precioActual) * 100
            : null;
        return {
          ...item,
          precio: val,
          valido: val > 0,
          nota: val <= 0 ? 'Precio en $0 o inválido' : undefined,
          diferenciaPorcentaje: diff,
        };
      })
    );
    setEditandoCodigo(null);
  };

  // Quitar fila del preview por codigo_fhl
  const handleEliminarFila = (codigo: string) => {
    setItems((prev) => prev.filter((item) => item.codigo_fhl !== codigo));
  };

  // 3. Ejecutar Auditoría y Normalización con IA (conservando filas 151+)
  const ejecutarAuditoriaIA = async () => {
    if (items.length === 0) return;
    setAuditandoIA(true);
    setMensajeError(null);

    try {
      const dbFiltros = await fetchAllRows<{ codigo_fhl: string; equivalencias: string | null; precio: number }>('Tabla A', {
        select: 'codigo_fhl, equivalencias, precio',
        applyFilter: (q) => q.eq('eliminado', false),
      });

      const res = await fetch('/api/admin/auditoria-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'normalizar_precios',
          filas: items.map((it) => ({ codigo: it.codigoOriginal || it.codigo_fhl, precio: it.precio })),
          catalogoReferencia: dbFiltros,
        }),
      });

      if (!res.ok) {
        throw new Error('Error de conexión con el motor de IA.');
      }

      const data = await res.json();
      if (!data.success || !data.auditoria) {
        throw new Error('Respuesta inválida del auditor IA.');
      }

      const normList: ItemNormalizadoIA[] = Array.isArray(data.auditoria.items)
        ? (data.auditoria.items as ItemNormalizadoIA[])
        : [];
      const normPorOriginal = new Map<string, ItemNormalizadoIA>();
      normList.forEach((it) => {
        const origKey = String(it.codigoOriginal || it.codigo_fhl || '').trim().toUpperCase();
        if (origKey) normPorOriginal.set(origKey, it);
      });

      const itemsCombinados: ItemPrecio[] = items.map((orig, idx) => {
        const keyOrig = (orig.codigoOriginal || orig.codigo_fhl).trim().toUpperCase();
        const norm = normPorOriginal.get(keyOrig) ?? (idx < normList.length ? normList[idx] : null);
        if (!norm) return orig;

        const numPrecio = Number(norm.precio ?? orig.precio ?? 0);
        const nuevoCod = String(norm.codigo_fhl || orig.codigo_fhl).trim().toUpperCase();
        const precioActual = orig.precioActual ?? null;
        const diff =
          precioActual !== null && precioActual > 0
            ? ((numPrecio - precioActual) / precioActual) * 100
            : null;

        return {
          codigo_fhl: nuevoCod,
          precio: numPrecio,
          codigoOriginal: norm.codigoOriginal ?? orig.codigoOriginal,
          fueMapeado: norm.fueMapeado ?? orig.fueMapeado ?? false,
          nota: norm.nota ?? orig.nota,
          valido: numPrecio > 0,
          precioActual,
          existeEnCatalogo: orig.existeEnCatalogo ?? true,
          diferenciaPorcentaje: diff,
        };
      });

      setItems(itemsCombinados);
      setDiagnosticoIA({
        scoreSalud: data.auditoria.scoreSalud ?? 95,
        dictamen: data.auditoria.dictamen ?? 'Aprobado',
        resumen: data.auditoria.resumen ?? 'Planilla normalizada con éxito por IA.',
        modeloUsado: data.modeloUsado,
      });
    } catch (err: unknown) {
      console.warn('Fallo en auditoría IA:', err);
      setMensajeError(
        obtenerMensajeError(err, 'No se pudo completar la auditoría con IA. Podés importar directamente.')
      );
    } finally {
      setAuditandoIA(false);
    }
  };

  // 4. Descargar Excel Limpio
  const handleDescargarExcelLimpio = async () => {
    try {
      const XLSX = await import('xlsx');
      const rows = items
        .filter((it) => it.valido)
        .map((it) => ({
          'Filtro': it.codigo_fhl,
          'Precio': it.precio,
          'Precio Anterior': it.precioActual ?? 0,
          'Variacion %': it.diferenciaPorcentaje ? `${it.diferenciaPorcentaje.toFixed(1)}%` : '0%',
        }));

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 18 }, { wch: 16 }, { wch: 16 }, { wch: 14 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Lista_Precios');
      XLSX.writeFile(wb, `lista_${lista.nombre.toLowerCase().replace(/[^a-z0-9]/g, '_')}.xlsx`);
    } catch (err: unknown) {
      console.error('Error al generar Excel:', err);
      setMensajeError(obtenerMensajeError(err, 'Error al generar el Excel limpio.'));
    }
  };

  // 5. Descargar Plantilla en Blanco
  const handleDescargarPlantilla = async () => {
    try {
      const XLSX = await import('xlsx');
      const filtros = await fetchAllRows<{ codigo_fhl: string; precio: number }>('Tabla A', {
        select: 'codigo_fhl, precio',
        orderBy: 'codigo_fhl',
        ascending: true,
        applyFilter: (q) => q.eq('eliminado', false),
      });

      const rows = filtros.map((f) => ({
        'Filtro': f.codigo_fhl || '',
        'Precio': f.precio ? Number(f.precio) : 0,
      }));

      const ws = XLSX.utils.json_to_sheet(rows);
      ws['!cols'] = [{ wch: 18 }, { wch: 16 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Plantilla');
      XLSX.writeFile(wb, `plantilla_${lista.nombre.toLowerCase().replace(/[^a-z0-9]/g, '_')}.xlsx`);
    } catch (err: unknown) {
      console.error('Error al generar plantilla:', err);
      setMensajeError(obtenerMensajeError(err, 'Error al generar la plantilla.'));
    }
  };

  // 6. Guardar en Base de Datos (con sincronización rápida por lotes)
  const handleGuardarEnBaseDeDatos = async () => {
    const validosRaw = items.filter((i) => i.valido && i.precio > 0);
    if (validosRaw.length === 0) {
      setMensajeError('No hay ítems válidos para importar.');
      return;
    }

    if (modoCarga === 'reemplazar') {
      const confirmado = await confirmar({
        titulo: `Reemplazar toda la lista "${lista.nombre}"`,
        mensaje: `Se eliminarán todos los precios actuales de "${lista.nombre}" y se cargarán estos ${validosRaw.length} precios. Esta acción no se puede deshacer.`,
        confirmarTexto: 'Sí, reemplazar lista',
        cancelarTexto: 'Cancelar',
        variante: 'danger',
      });
      if (!confirmado) return;
    }

    // Deduplicar por codigo_fhl en caso de mapeo IA múltiple al mismo código
    const mapaUnicos = new Map<string, ItemPrecio>();
    for (const item of validosRaw) {
      mapaUnicos.set(item.codigo_fhl.trim().toUpperCase(), item);
    }
    const validos = Array.from(mapaUnicos.values());

    setGuardando(true);
    setProgreso(0);
    setMensajeError(null);

    try {
      // 1. Consultar códigos existentes en Tabla A con paginación completa para garantizar 0 huérfanos
      const dbFiltros = await fetchAllRows<{ codigo_fhl: string }>('Tabla A', {
        select: 'codigo_fhl',
        applyFilter: (q) => q.or('eliminado.is.null,eliminado.eq.false'),
      });

      const setExistentesA = new Set(dbFiltros.map((f) => f.codigo_fhl.trim().toUpperCase()));

      // Insertar en Tabla A aquellos códigos válidos que no existan aún
      const faltantesA = [];
      const codigosFaltantesVistos = new Set<string>();
      for (const item of validos) {
        const cod = item.codigo_fhl.trim().toUpperCase();
        if (!setExistentesA.has(cod) && !codigosFaltantesVistos.has(cod)) {
          codigosFaltantesVistos.add(cod);
          faltantesA.push({
            codigo_fhl: cod,
            precio: item.precio,
            activo: false,
            eliminado: false,
          });
        }
      }

      if (faltantesA.length > 0) {
        const { error: errInsertA } = await supabase.from('Tabla A').insert(faltantesA);
        if (errInsertA) {
          throw new Error(`Error al dar de alta filtros en Catálogo: ${errInsertA.message}`);
        }
      }

      // 2. Guardar en items_lista_precio
      if (modoCarga === 'reemplazar') {
        const { error: errDel } = await supabase
          .from('items_lista_precio')
          .delete()
          .eq('lista_id', lista.id);

        if (errDel) throw errDel;
      }

      const batchSize = 200;
      const totalLotes = Math.ceil(validos.length / batchSize);

      for (let i = 0; i < totalLotes; i++) {
        const lote = validos.slice(i * batchSize, (i + 1) * batchSize).map((item) => ({
          lista_id: lista.id,
          codigo_fhl: item.codigo_fhl.trim().toUpperCase(),
          precio: item.precio,
        }));

        const { error: errUpsert } = await supabase
          .from('items_lista_precio')
          .upsert(lote, { onConflict: 'lista_id,codigo_fhl' });

        if (errUpsert) throw errUpsert;

        setProgreso(Math.round(((i + 1) / totalLotes) * 70));
      }

      // 3. Si lista es Mayorista Base, sincronizar Tabla A.precio en lotes de 25 en paralelo
      if (lista.nombre.toLowerCase().trim().includes('mayorista base')) {
        const batchSizeA = 25;
        for (let i = 0; i < validos.length; i += batchSizeA) {
          const chunk = validos.slice(i, i + batchSizeA);
          const resultados = await Promise.all(
            chunk.map((item) =>
              supabase
                .from('Tabla A')
                .update({ precio: item.precio })
                .eq('codigo_fhl', item.codigo_fhl.trim().toUpperCase())
            )
          );
          const fallido = resultados.find((r) => r.error);
          if (fallido?.error) {
            throw new Error(`Error al sincronizar precio en Catálogo Base: ${fallido.error.message}`);
          }
          setProgreso(70 + Math.round(((i + chunk.length) / validos.length) * 30));
        }
      } else {
        setProgreso(100);
      }

      const { error: errTipo } = await supabase
        .from('listas_precios')
        .update({ tipo_ajuste: 'excel' })
        .eq('id', lista.id);
      if (errTipo) throw errTipo;

      onFinalizado();
      onCerrar();
    } catch (err: unknown) {
      console.error('Error al guardar precios en Supabase:', err);
      setMensajeError(obtenerMensajeError(err, 'Error al guardar precios en la base de datos.'));
    } finally {
      setGuardando(false);
    }
  };

  // Filtrado de items
  const itemsFiltrados = items.filter((it) => {
    // Filtro por texto
    if (filtroBusqueda) {
      const q = filtroBusqueda.toLowerCase().trim();
      const matchCod = it.codigo_fhl.toLowerCase().includes(q);
      const matchOrig = it.codigoOriginal && it.codigoOriginal.toLowerCase().includes(q);
      if (!matchCod && !matchOrig) return false;
    }

    // Filtro rápido de estado
    if (filtroEstado === 'cambios') {
      return (
        it.precioActual !== null &&
        it.precioActual !== undefined &&
        Math.abs(it.precio - it.precioActual) > 0.01
      );
    }
    if (filtroEstado === 'nuevos') {
      return it.precioActual === null || it.precioActual === undefined || !it.existeEnCatalogo;
    }
    if (filtroEstado === 'invalidos') {
      return !it.valido || it.precio <= 0;
    }

    return true;
  });

  const limiteMostrar = mostrarTodas ? itemsFiltrados.length : 150;
  const itemsMostrados = itemsFiltrados.slice(0, limiteMostrar);

  const totalValidos = items.filter((i) => i.valido).length;
  const totalInvalidos = items.filter((i) => !i.valido || i.precio <= 0).length;
  const totalConCambios = items.filter(
    (i) =>
      i.precioActual !== null &&
      i.precioActual !== undefined &&
      Math.abs(i.precio - i.precioActual) > 0.01
  ).length;
  const totalNuevos = items.filter(
    (i) => i.precioActual === null || i.precioActual === undefined || !i.existeEnCatalogo
  ).length;
  const totalMapeados = items.filter((i) => i.fueMapeado).length;

  return (
    <AccessibleModal
      open={abierto}
      onClose={guardando || auditandoIA ? () => {} : onCerrar}
      labelledBy="modal-excel-title"
      maxWidthClass="max-w-4xl"
      zIndexClass="z-50"
    >
      <div className="p-6 flex flex-col max-h-[90vh]">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-blue-900 uppercase tracking-widest bg-blue-50 px-2 py-0.5 rounded border border-blue-100">
                Lista de Precios
              </span>
              <span className="text-xs font-bold text-slate-800">
                {lista.nombre}
              </span>
            </div>
            <h2 id="modal-excel-title" className="text-base font-black text-slate-900 mt-1">
              Importar Precios desde Excel / CSV
            </h2>
          </div>

          <button
            type="button"
            onClick={onCerrar}
            disabled={guardando || auditandoIA}
            aria-label="Cerrar importador de precios"
            className="text-slate-500 hover:text-slate-800 p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* CONTENIDO PRINCIPAL */}
        <div className="flex-1 overflow-y-auto space-y-4 pr-1">

          {/* Si aún no se cargó nada: Mostrar zona de carga con Drag & Drop real */}
          {items.length === 0 ? (
            <div className="space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setArrastrando(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setArrastrando(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setArrastrando(false);
                  const f = e.dataTransfer.files?.[0];
                  if (f) procesarArchivoExcel(f);
                }}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all ${
                  arrastrando
                    ? 'border-blue-600 bg-blue-50/80 scale-[1.01]'
                    : 'border-slate-300 hover:border-blue-800 bg-slate-50/50'
                }`}
              >
                <input
                  type="file"
                  id="input-excel-lista"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) procesarArchivoExcel(f);
                  }}
                  className="sr-only"
                />
                <label htmlFor="input-excel-lista" className="cursor-pointer flex flex-col items-center justify-center space-y-3">
                  <div className={`p-4 rounded-full transition-colors ${arrastrando ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-900'}`}>
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <span className="text-sm font-bold text-slate-800">
                    {procesando
                      ? 'Leyendo planilla...'
                      : arrastrando
                      ? 'Soltá tu archivo aquí'
                      : 'Hacé clic para seleccionar tu archivo Excel (.xlsx / .csv) o arrastralo aquí'}
                  </span>
                  <span className="text-xs text-slate-600">
                    Detecta automáticamente columnas de código (FHL o equivalencias) y precios.
                  </span>
                </label>
              </div>

              {/* Descargar Plantilla */}
              <div className="flex items-center justify-between gap-3 flex-wrap p-3.5 bg-blue-50/60 rounded-lg border border-blue-100 text-xs">
                <div className="space-y-0.5">
                  <span className="font-bold text-blue-900 block">
                    ¿Querés una plantilla en blanco con todos tus códigos FHL?
                  </span>
                  <span className="text-slate-600">
                    Descargá un Excel con el catálogo actual para colocar los precios a mano.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDescargarPlantilla}
                  className="px-3.5 py-2 min-h-[36px] bg-white hover:bg-slate-50 border border-blue-200 text-blue-900 font-bold rounded-md transition-colors shadow-2xs whitespace-nowrap cursor-pointer"
                >
                  Descargar Plantilla
                </button>
              </div>
            </div>
          ) : (
            /* Si ya se cargaron items: Mostrar Previsualización completa y acciones */
            <div className="space-y-4">
              {/* Barra Multi-Hoja (si el archivo tiene > 1 hoja) */}
              {hojas.length > 1 && (
                <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3 flex items-center justify-between gap-3 text-xs flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-blue-900">Este archivo tiene {hojas.length} pestañas:</span>
                    <label htmlFor="selector-hoja-excel" className="text-slate-600">
                      Seleccioná la hoja con la lista de precios:
                    </label>
                  </div>
                  <select
                    id="selector-hoja-excel"
                    value={hojaSeleccionada}
                    onChange={(e) => handleCambiarHoja(e.target.value)}
                    disabled={procesando}
                    className="min-h-[34px] border border-blue-300 rounded px-2.5 py-1 text-xs font-bold text-blue-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-900 cursor-pointer"
                  >
                    {hojas.map((h) => (
                      <option key={h} value={h}>
                        Hoja: {h}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Badges de Resumen + Botón Opcional IA */}
              <div className="flex items-center justify-between gap-3 flex-wrap bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold bg-slate-200 text-slate-900 px-2.5 py-1 rounded-md">
                    Total: {items.length}
                  </span>
                  <span className="text-xs font-bold bg-green-100 text-green-900 px-2.5 py-1 rounded-md">
                    {totalValidos} válidos
                  </span>
                  {totalConCambios > 0 && (
                    <span className="text-xs font-bold bg-amber-100 text-amber-900 px-2.5 py-1 rounded-md">
                      {totalConCambios} cambian de precio
                    </span>
                  )}
                  {totalNuevos > 0 && (
                    <span className="text-xs font-bold bg-purple-100 text-purple-900 px-2.5 py-1 rounded-md">
                      +{totalNuevos} nuevos en lista
                    </span>
                  )}
                  {totalInvalidos > 0 && (
                    <span className="text-xs font-bold bg-red-100 text-red-900 px-2.5 py-1 rounded-md">
                      {totalInvalidos} en $0
                    </span>
                  )}
                  {totalMapeados > 0 && (
                    <span className="text-xs font-bold bg-blue-100 text-blue-900 px-2.5 py-1 rounded-md">
                      {totalMapeados} mapeados
                    </span>
                  )}
                </div>

                {/* Botón OPCIONAL de Auditoría IA */}
                <button
                  type="button"
                  onClick={ejecutarAuditoriaIA}
                  disabled={auditandoIA}
                  className="px-3 py-2 min-h-[36px] bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  title="Cruza equivalencias de Mann, Wega, Fram y normaliza precios con IA"
                >
                  {auditandoIA ? (
                    <>
                      <div className="h-3.5 w-3.5 border-2 border-indigo-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                      <span>Auditando con IA...</span>
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      </svg>
                      <span>Auditar y Normalizar con IA</span>
                    </>
                  )}
                </button>
              </div>

              {/* Diagnóstico IA si se ejecutó */}
              {diagnosticoIA && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-black text-emerald-950">
                      Diagnóstico IA: {diagnosticoIA.dictamen} ({diagnosticoIA.scoreSalud}% de salud)
                    </span>
                    <span className="text-[11px] text-emerald-900 font-bold">
                      Motor: {diagnosticoIA.modeloUsado?.includes('glm') ? 'Z.ai GLM 5.2' : 'Nemotron Super 120B'}
                    </span>
                  </div>
                  <p className="text-slate-700 font-medium">
                    {diagnosticoIA.resumen}
                  </p>
                </div>
              )}

              {/* Opciones de carga */}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <span className="text-xs font-bold text-slate-700 block">Modo de actualización:</span>
                <div className="flex items-center gap-4 flex-wrap text-xs font-semibold text-slate-800">
                  <label htmlFor="modo-carga-merge" className="flex items-center gap-1.5 cursor-pointer py-1">
                    <input
                      id="modo-carga-merge"
                      type="radio"
                      name="modoCarga"
                      checked={modoCarga === 'merge'}
                      onChange={() => setModoCarga('merge')}
                      className="text-blue-900 focus:ring-blue-900"
                    />
                    <span>Actualizar/Agregar solo estos códigos (Recomendado)</span>
                  </label>

                  <label htmlFor="modo-carga-reemplazar" className="flex items-center gap-1.5 cursor-pointer py-1">
                    <input
                      id="modo-carga-reemplazar"
                      type="radio"
                      name="modoCarga"
                      checked={modoCarga === 'reemplazar'}
                      onChange={() => setModoCarga('reemplazar')}
                      className="text-blue-900 focus:ring-blue-900"
                    />
                    <span>Reemplazar lista completa ({totalValidos} ítems)</span>
                  </label>
                </div>
              </div>

              {/* Filtros Rápidos y Buscador */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar precios por estado">
                  <button
                    type="button"
                    aria-pressed={filtroEstado === 'todos'}
                    onClick={() => setFiltroEstado('todos')}
                    className={`px-2.5 py-1.5 min-h-[34px] rounded text-xs font-bold transition-colors cursor-pointer ${
                      filtroEstado === 'todos'
                        ? 'bg-blue-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Todos ({items.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={filtroEstado === 'cambios'}
                    onClick={() => setFiltroEstado('cambios')}
                    className={`px-2.5 py-1.5 min-h-[34px] rounded text-xs font-bold transition-colors cursor-pointer ${
                      filtroEstado === 'cambios'
                        ? 'bg-amber-700 text-white'
                        : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    Con Cambios ({totalConCambios})
                  </button>
                  <button
                    type="button"
                    aria-pressed={filtroEstado === 'nuevos'}
                    onClick={() => setFiltroEstado('nuevos')}
                    className={`px-2.5 py-1.5 min-h-[34px] rounded text-xs font-bold transition-colors cursor-pointer ${
                      filtroEstado === 'nuevos'
                        ? 'bg-purple-800 text-white'
                        : 'bg-purple-50 text-purple-900 hover:bg-purple-100'
                    }`}
                  >
                    Nuevos ({totalNuevos})
                  </button>
                  <button
                    type="button"
                    aria-pressed={filtroEstado === 'invalidos'}
                    onClick={() => setFiltroEstado('invalidos')}
                    className={`px-2.5 py-1.5 min-h-[34px] rounded text-xs font-bold transition-colors cursor-pointer ${
                      filtroEstado === 'invalidos'
                        ? 'bg-red-700 text-white'
                        : 'bg-red-50 text-red-900 hover:bg-red-100'
                    }`}
                  >
                    $0 / Inválidos ({totalInvalidos})
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="busqueda-codigo-lista" className="sr-only">
                    Buscar código en la lista
                  </label>
                  <input
                    id="busqueda-codigo-lista"
                    type="search"
                    placeholder="Buscar código en la lista..."
                    value={filtroBusqueda}
                    onChange={(e) => setFiltroBusqueda(e.target.value)}
                    className="px-3 py-1.5 min-h-[34px] text-xs bg-white border border-slate-300 rounded-md w-48 font-bold text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <span className="text-[11px] text-slate-600 font-medium">
                    {itemsFiltrados.length} fila(s)
                  </span>
                </div>
              </div>

              {/* Tabla de Preview con Edición Inline y Exclusión */}
              <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold sticky top-0 uppercase tracking-wider">
                    <tr>
                      <th scope="col" className="p-2.5">Código FHL</th>
                      <th scope="col" className="p-2.5">Origen / Catálogo</th>
                      <th scope="col" className="p-2.5 text-right">Precio Actual</th>
                      <th scope="col" className="p-2.5 text-right">Nuevo Precio (Excel)</th>
                      <th scope="col" className="p-2.5 text-center">Variación</th>
                      <th scope="col" className="p-2.5 text-center">Estado</th>
                      <th scope="col" className="p-2.5 text-center w-14">Quitar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {itemsMostrados.map((it) => (
                      <tr key={it.codigo_fhl} className="hover:bg-slate-50 transition-colors">
                        <td className="p-2 font-bold font-mono text-slate-900">
                          {it.codigo_fhl}
                        </td>
                        <td className="p-2 text-slate-600">
                          {it.fueMapeado ? (
                            <span className="text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-100 px-1.5 py-0.5 rounded">
                              Mapeado: {it.codigoOriginal}
                            </span>
                          ) : it.existeEnCatalogo ? (
                            <span className="text-[11px] text-slate-600">En catálogo</span>
                          ) : (
                            <span className="text-[11px] font-bold text-purple-800 bg-purple-50 px-1.5 py-0.5 rounded">
                              + Se creará en Catálogo
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-right font-mono text-slate-600 font-medium">
                          {it.precioActual !== null && it.precioActual !== undefined
                            ? `$${it.precioActual.toLocaleString('es-AR', { minimumFractionDigits: 2 })}`
                            : <span className="text-slate-500 italic">Sin precio</span>}
                        </td>
                        <td className="p-2 text-right">
                          {editandoCodigo === it.codigo_fhl ? (
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-slate-500 font-mono" aria-hidden="true">$</span>
                              <input
                                ref={editInputRef}
                                type="number"
                                step="0.01"
                                aria-label={`Nuevo precio para ${it.codigo_fhl}`}
                                value={precioEditadoInput}
                                onChange={(e) => setPrecioEditadoInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleConfirmarEdicion(it.codigo_fhl);
                                  if (e.key === 'Escape') setEditandoCodigo(null);
                                }}
                                onBlur={() => handleConfirmarEdicion(it.codigo_fhl)}
                                className="w-24 px-1.5 py-1 min-h-[30px] border border-blue-600 rounded text-xs font-mono font-bold text-slate-900 bg-white"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleIniciarEdicion(it.codigo_fhl, it.precio)}
                              aria-label={`Editar precio de ${it.codigo_fhl} ($${it.precio.toLocaleString('es-AR', { minimumFractionDigits: 2 })})`}
                              className="font-black font-mono text-blue-900 hover:text-blue-700 hover:underline cursor-pointer py-1 px-1.5"
                              title="Hacé clic para editar este precio"
                            >
                              ${it.precio.toLocaleString('es-AR', { minimumFractionDigits: 2 })}
                            </button>
                          )}
                        </td>
                        <td className="p-2 text-center font-mono font-bold">
                          {it.diferenciaPorcentaje !== null && it.diferenciaPorcentaje !== undefined ? (
                            it.diferenciaPorcentaje > 0 ? (
                              <span className="text-[11px] text-green-800 bg-green-50 px-1.5 py-0.5 rounded">
                                +{it.diferenciaPorcentaje.toFixed(1)}%
                              </span>
                            ) : it.diferenciaPorcentaje < 0 ? (
                              <span className="text-[11px] text-red-800 bg-red-50 px-1.5 py-0.5 rounded">
                                {it.diferenciaPorcentaje.toFixed(1)}%
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-600">0%</span>
                            )
                          ) : (
                            <span className="text-[11px] text-slate-500">—</span>
                          )}
                        </td>
                        <td className="p-2 text-center">
                          {it.valido ? (
                            <span className="text-[11px] font-bold text-green-800 bg-green-50 px-1.5 py-0.5 rounded">
                              Válido
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-red-800 bg-red-50 px-1.5 py-0.5 rounded">
                              {it.nota || 'Precio $0'}
                            </span>
                          )}
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleEliminarFila(it.codigo_fhl)}
                            aria-label={`Quitar ${it.codigo_fhl} de la importación`}
                            className="text-slate-600 hover:text-red-700 p-1.5 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Quitar este filtro de la importación"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Botón para ver todas si son más de 150 */}
              {itemsFiltrados.length > 150 && !mostrarTodas && (
                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarTodas(true)}
                    className="text-xs font-bold text-blue-900 hover:underline cursor-pointer bg-blue-50 px-3 py-1.5 min-h-[34px] rounded-md border border-blue-200"
                  >
                    Ver todas las {itemsFiltrados.length} filas completas
                  </button>
                </div>
              )}

              {/* Progreso al Guardar */}
              {guardando && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold text-slate-700">
                    <span>Guardando precios en la base de datos...</span>
                    <span>{progreso}%</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={progreso}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Progreso de guardado"
                    className="w-full bg-slate-100 rounded-full h-2 overflow-hidden"
                  >
                    <div
                      className="bg-blue-900 h-full transition-all duration-200"
                      style={{ width: `${progreso}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mensaje de error general */}
          {mensajeError && (
            <div role="alert" className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs font-bold rounded-md">
              {mensajeError}
            </div>
          )}
        </div>

        {/* PIE DE ACCIONES */}
        <div className="flex items-center justify-between pt-4 border-t border-slate-100 mt-4 flex-wrap gap-2">
          {items.length > 0 ? (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setWorkbook(null);
                    setHojas([]);
                    setHojaSeleccionada('');
                    setDiagnosticoIA(null);
                  }}
                  disabled={guardando}
                  className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <line x1="19" y1="12" x2="5" y2="12" />
                    <polyline points="12 19 5 12 12 5" />
                  </svg>
                  <span>Cambiar Archivo</span>
                </button>

                <button
                  type="button"
                  onClick={handleDescargarExcelLimpio}
                  disabled={guardando || totalValidos === 0}
                  className="px-3.5 py-2 min-h-[38px] bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors cursor-pointer flex items-center gap-1.5 shadow-2xs disabled:opacity-50"
                  title="Descargar esta lista en formato Excel (.xlsx)"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>Descargar Excel Limpio (.xlsx)</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCerrar}
                  disabled={guardando}
                  className="px-4 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors cursor-pointer"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  onClick={handleGuardarEnBaseDeDatos}
                  disabled={guardando || totalValidos === 0}
                  className="px-5 py-2 min-h-[38px] bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-md transition-colors shadow-xs disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {guardando ? (
                    <>
                      <div className="h-3.5 w-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                      <span>Guardando {totalValidos} precios...</span>
                    </>
                  ) : (
                    <span>Confirmar e Importar {totalValidos} Precios</span>
                  )}
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-end w-full">
              <button
                type="button"
                onClick={onCerrar}
                className="px-4 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-md transition-colors cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
      {dialogo}
    </AccessibleModal>
  );
}
