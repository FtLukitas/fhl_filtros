'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import AdminHeader from './AdminHeader';
import NovedadEstadisticasModal from './NovedadEstadisticasModal';

export default function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const esLogin = pathname === '/admin/login';
  const [sesionConfirmada, setSesionConfirmada] = useState(false);

  useEffect(() => {
    if (esLogin) return;

    let cancelado = false;
    fetch('/api/auth/check')
      .then((res) => {
        if (cancelado) return;
        if (!res.ok) {
          setSesionConfirmada(false);
          router.replace('/admin/login');
        } else {
          setSesionConfirmada(true);
        }
      })
      .catch(() => {
        if (cancelado) return;
        setSesionConfirmada(false);
        router.replace('/admin/login');
      });

    return () => {
      cancelado = true;
    };
  }, [esLogin, pathname, router]);

  // Si estamos en la pantalla de login, renderizar pantalla completa sin contenedor ni navbar
  if (esLogin) {
    return <>{children}</>;
  }

  if (!sesionConfirmada) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3" role="status" aria-live="polite">
          <div className="h-8 w-8 border-[3px] border-blue-900 border-t-transparent rounded-full animate-spin motion-reduce:animate-none" aria-hidden="true" />
          <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">
            Verificando sesión...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      <AdminHeader />
      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>
      <NovedadEstadisticasModal />
    </div>
  );
}
