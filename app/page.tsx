import { Suspense } from 'react';
import type { Metadata } from 'next';
import CatalogoClient from './components/CatalogoClient';

export const metadata: Metadata = {
  title: 'FHL Filtros - Catálogo Industrial de Filtros de Habitáculo',
  description:
    'Buscá filtros de habitáculo por vehículo o código de equivalencia cruzada en el catálogo oficial de FHL Filtros.',
};

export default function FHLPage() {
  return (
    <main id="main-content" className="flex-1 bg-gray-50 p-4 sm:p-6 md:p-10 text-slate-800">
      <div className="max-w-6xl mx-auto">
        <header className="mb-8 md:mb-10 text-center">
          <h1 className="text-xl sm:text-2xl font-bold text-blue-900 tracking-tight uppercase">
            Catálogo Industrial de Filtros de Habitáculo
          </h1>
          <p className="text-slate-600 text-xs sm:text-sm mt-1">
            Buscá por vehículo o por código FHL / equivalencia OEM
          </p>
        </header>

        <Suspense
          fallback={
            <div className="py-16 flex items-center justify-center text-sm font-medium text-slate-600">
              Cargando catálogo...
            </div>
          }
        >
          <CatalogoClient />
        </Suspense>
      </div>
    </main>
  );
}
