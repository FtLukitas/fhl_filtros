'use client';

import { useEffect, useRef, useState } from 'react';
import { comprimirAWebP, subirImagenProducto, eliminarImagenProducto } from '@/lib/supabase-storage';
import AccessibleModal from '@/app/components/AccessibleModal';

interface ImagenUploaderProps {
  codigoFhl: string;
  imagenes: string[];
  onGuardar: (nuevasImagenes: string[]) => Promise<boolean>;
  onCerrar: () => void;
}

export default function ImagenUploader({
  codigoFhl,
  imagenes: imagenesIniciales,
  onGuardar,
  onCerrar,
}: ImagenUploaderProps) {
  const [imagenes, setImagenes] = useState<string[]>(imagenesIniciales);
  const [pendientesEliminar, setPendientesEliminar] = useState<string[]>([]);
  const [recienSubidas, setRecienSubidas] = useState<string[]>([]);
  const [erroresImg, setErroresImg] = useState<Record<string, boolean>>({});
  const [subiendo, setSubiendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recienSubidasRef = useRef<string[]>([]);

  useEffect(() => {
    recienSubidasRef.current = recienSubidas;
  }, [recienSubidas]);

  const limpiarStorageSeguro = async (urls: string[]) => {
    for (const url of urls) {
      if (url.includes('supabase.co')) {
        try {
          await eliminarImagenProducto(url);
        } catch (err) {
          console.error('Error limpiando imagen en Storage:', err);
        }
      }
    }
  };

  const handleCancelarYCerrar = async () => {
    if (subiendo || guardando) return;
    // Si el usuario subió fotos nuevas y cancela sin guardar, limpiar blobs huérfanos
    if (recienSubidasRef.current.length > 0) {
      await limpiarStorageSeguro(recienSubidasRef.current);
    }
    onCerrar();
  };

  const handleSubirArchivos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setSubiendo(true);
    setError(null);
    const urlsNuevas: string[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setProgreso(`Comprimiendo y subiendo ${i + 1}/${files.length} (${file.name})...`);

        // Comprimir a WebP
        const webpBlob = await comprimirAWebP(file, 1200, 0.82);

        // Subir a Storage
        const urlPublica = await subirImagenProducto(webpBlob, codigoFhl);
        urlsNuevas.push(urlPublica);
      }

      setImagenes((prev) => [...prev, ...urlsNuevas]);
      setRecienSubidas((prev) => [...prev, ...urlsNuevas]);
    } catch (err: unknown) {
      console.error(err);
      if (urlsNuevas.length > 0) {
        await limpiarStorageSeguro(urlsNuevas);
      }
      const msg = err instanceof Error ? err.message : 'Error al procesar y subir imágenes';
      setError(msg);
    } finally {
      setSubiendo(false);
      setProgreso(null);
      e.target.value = '';
    }
  };

  const handleEliminarImagen = (index: number) => {
    const urlAEliminar = imagenes[index];
    setImagenes((prev) => prev.filter((_, idx) => idx !== index));

    if (urlAEliminar.includes('supabase.co')) {
      setPendientesEliminar((prev) => (prev.includes(urlAEliminar) ? prev : [...prev, urlAEliminar]));
    }
  };

  const handleGuardarCambios = async () => {
    setGuardando(true);
    setError(null);
    try {
      const ok = await onGuardar(imagenes);
      if (!ok) {
        setError('No se pudieron guardar las imágenes en la base de datos. Revisá el error e intentá nuevamente.');
        return;
      }

      // Solo eliminar de Storage tras confirmar que la BD quedó actualizada
      if (pendientesEliminar.length > 0) {
        await limpiarStorageSeguro(pendientesEliminar);
      }
      onCerrar();
    } catch (err: unknown) {
      console.error(err);
      const msg = err instanceof Error ? err.message : 'Error al guardar los cambios.';
      setError(msg);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <AccessibleModal
      open={true}
      onClose={handleCancelarYCerrar}
      labelledBy="uploader-titulo"
      maxWidthClass="max-w-xl"
      zIndexClass="z-[1000]"
    >
      <div className="bg-white rounded-lg shadow-2xl w-full p-6 fhl-zoom-in max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
          <div>
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-widest">
              Galería de Producto
            </span>
            <h2 id="uploader-titulo" className="text-xl font-black text-slate-900">
              Imágenes para {codigoFhl}
            </h2>
          </div>
          <button
            type="button"
            onClick={handleCancelarYCerrar}
            disabled={subiendo || guardando}
            aria-label="Cerrar"
            className="text-slate-600 hover:text-slate-900 p-2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-md hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-red-800 text-xs font-semibold">
            {error}
          </div>
        )}

        {/* Zona de subida */}
        <div className="mb-6">
          <label className="border-2 border-dashed border-slate-300 hover:border-blue-500 focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-blue-600 bg-slate-50 hover:bg-blue-50/30 rounded-md p-6 flex flex-col items-center justify-center cursor-pointer transition-all">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-blue-900 mb-2" aria-hidden="true">
              <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
              <polyline points="17 8 12 3 7 8" />
              <line x1="12" y1="3" x2="12" y2="15" />
            </svg>
            <span className="text-sm font-bold text-slate-800">
              Hacé click para seleccionar fotos
            </span>
            <span className="text-xs text-slate-600 mt-0.5">
              Se convertirán automáticamente a WebP de alta compresión
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={subiendo || guardando}
              onChange={handleSubirArchivos}
              className="sr-only"
            />
          </label>

          {progreso && (
            <div role="status" className="mt-3 flex items-center justify-center gap-2 text-xs font-semibold text-blue-900 bg-blue-50 py-2 rounded-md">
              <div className="h-3.5 w-3.5 border-2 border-blue-900 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
              <span>{progreso}</span>
            </div>
          )}
        </div>

        {/* Lista de miniaturas */}
        <div>
          <h3 className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-2">
            Imágenes cargadas ({imagenes.length})
          </h3>

          {imagenes.length === 0 ? (
            <p className="text-xs text-slate-600 italic py-4 text-center bg-slate-50 rounded-md border border-slate-100">
              No hay fotos cargadas para este filtro aún.
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 max-h-56 overflow-y-auto p-1">
              {imagenes.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative group rounded-md overflow-hidden border border-slate-200 bg-slate-50 aspect-square flex items-center justify-center p-1"
                >
                  {erroresImg[url] ? (
                    <div className="text-center p-2 text-[11px] font-semibold text-slate-600">
                      Error al cargar imagen
                    </div>
                  ) : (
                    <img
                      src={url}
                      alt={`Foto ${idx + 1} de ${codigoFhl}`}
                      onError={() => setErroresImg((prev) => ({ ...prev, [url]: true }))}
                      className="w-full h-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleEliminarImagen(idx)}
                    disabled={guardando}
                    aria-label={`Eliminar foto ${idx + 1} de ${codigoFhl}`}
                    className="absolute top-1.5 right-1.5 p-1.5 min-w-[32px] min-h-[32px] inline-flex items-center justify-center bg-red-700/95 hover:bg-red-800 text-white rounded-md text-xs font-bold transition-all shadow-xs cursor-pointer sm:opacity-85 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                    </svg>
                  </button>
                  {idx === 0 && (
                    <span className="absolute bottom-1 left-1 bg-blue-900 text-white text-[11px] font-bold px-1.5 py-0.5 rounded shadow">
                      Principal
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCancelarYCerrar}
            disabled={subiendo || guardando}
            className="px-4 py-2 min-h-[40px] text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleGuardarCambios}
            disabled={subiendo || guardando}
            className="px-5 py-2 min-h-[40px] text-xs font-bold text-white bg-blue-900 hover:bg-blue-800 rounded-md transition-colors shadow cursor-pointer disabled:opacity-50"
          >
            {guardando ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
}
