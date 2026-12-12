'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export interface AccessibleModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  backdropClassName?: string;
  panelClassName?: string;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
}

/**
 * Contenedor modal accesible con soporte de teclado (Escape + focus trap),
 * restauración de foco al cerrar y bloqueo seguro del scroll del documento.
 */
export default function AccessibleModal({
  open,
  onClose,
  labelledBy,
  children,
  maxWidthClass = 'max-w-lg',
  zIndexClass = 'z-50',
  backdropClassName = 'bg-slate-900/60 backdrop-blur-xs',
  panelClassName = 'bg-white rounded-xl shadow-2xl border border-slate-200',
  closeOnBackdrop = true,
  closeOnEscape = true,
}: AccessibleModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previoFocus = document.activeElement as HTMLElement | null;
    const previoOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Enfocar primer elemento interactivo o el panel si no existe ninguno
    const frameId = requestAnimationFrame(() => {
      const panel = panelRef.current;
      if (!panel) return;
      if (!panel.contains(document.activeElement)) {
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length > 0) {
          focusables[0].focus();
        } else {
          panel.focus();
        }
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape) {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab') {
        const panel = panelRef.current;
        if (!panel) return;
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);

        if (focusables.length === 0) {
          e.preventDefault();
          panel.focus();
          return;
        }

        const primero = focusables[0];
        const ultimo = focusables[focusables.length - 1];
        const activo = document.activeElement as HTMLElement | null;

        if (e.shiftKey) {
          if (!activo || activo === primero || !panel.contains(activo)) {
            e.preventDefault();
            ultimo.focus();
          }
        } else if (!activo || activo === ultimo || !panel.contains(activo)) {
          e.preventDefault();
          primero.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previoOverflow;
      if (previoFocus && typeof previoFocus.focus === 'function' && previoFocus.isConnected) {
        previoFocus.focus();
      }
    };
  }, [open, closeOnEscape]);

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} ${backdropClassName} flex items-center justify-center p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={() => {
        if (closeOnBackdrop) onClose();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto focus:outline-none ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
}
