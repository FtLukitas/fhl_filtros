'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';

export interface ConfirmOptions {
  titulo: string;
  mensaje: string;
  confirmarTexto?: string;
  cancelarTexto?: string;
  variante?: 'danger' | 'primary';
}

interface ConfirmDialogProps {
  open: boolean;
  titulo: string;
  mensaje: string;
  confirmarTexto?: string;
  cancelarTexto?: string;
  variante?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  open,
  titulo,
  mensaje,
  confirmarTexto = 'Confirmar',
  cancelarTexto = 'Cancelar',
  variante = 'primary',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const raf = requestAnimationFrame(() => {
      cancelBtnRef.current?.focus();
    });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Tab') {
        const botones = [cancelBtnRef.current, confirmBtnRef.current].filter(
          (b): b is HTMLButtonElement => Boolean(b)
        );
        if (botones.length === 2) {
          if (document.activeElement === botones[0] && e.shiftKey) {
            e.preventDefault();
            botones[1].focus();
          } else if (document.activeElement === botones[1] && !e.shiftKey) {
            e.preventDefault();
            botones[0].focus();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKey);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
      if (prevFocus && typeof prevFocus.focus === 'function' && prevFocus.isConnected) {
        prevFocus.focus();
      }
    };
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1100] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="space-y-2">
          <h2 id={titleId} className="text-base font-black text-slate-900">
            {titulo}
          </h2>
          <p id={descId} className="text-sm text-slate-600 whitespace-pre-line leading-relaxed">
            {mensaje}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={onCancel}
            className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 cursor-pointer"
          >
            {cancelarTexto}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            onClick={onConfirm}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-white text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
              variante === 'danger'
                ? 'bg-red-700 hover:bg-red-800 focus-visible:ring-red-600'
                : 'bg-blue-900 hover:bg-blue-800 focus-visible:ring-blue-600'
            }`}
          >
            {confirmarTexto}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Hook que reemplaza window.confirm() por un diálogo accesible no bloqueante.
 */
export function useConfirmDialog() {
  const [estado, setEstado] = useState<(ConfirmOptions & { open: boolean }) | null>(null);
  const resolverRef = useRef<((ok: boolean) => void) | null>(null);

  const confirmar = useCallback((opciones: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setEstado({ ...opciones, open: true });
    });
  }, []);

  const handleConfirm = useCallback(() => {
    setEstado(null);
    resolverRef.current?.(true);
    resolverRef.current = null;
  }, []);

  const handleCancel = useCallback(() => {
    setEstado(null);
    resolverRef.current?.(false);
    resolverRef.current = null;
  }, []);

  const dialogo = (
    <ConfirmDialog
      open={Boolean(estado?.open)}
      titulo={estado?.titulo || ''}
      mensaje={estado?.mensaje || ''}
      confirmarTexto={estado?.confirmarTexto}
      cancelarTexto={estado?.cancelarTexto}
      variante={estado?.variante}
      onConfirm={handleConfirm}
      onCancel={handleCancel}
    />
  );

  return { confirmar, dialogo };
}
