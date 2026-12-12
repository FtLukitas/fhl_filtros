import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Quiénes Somos | FHL Filtros',
  description:
    'Conocé la trayectoria, misión y compromiso de FHL Filtros, especialistas en filtros de habitáculo para la industria automotriz.',
};

export default function QuienesSomos() {
  return (
    <main id="main-content" className="flex-1 bg-white py-14 px-4 sm:px-6">
      <div className="max-w-4xl mx-auto">
        <header className="mb-12 flex items-center gap-4">
          <div className="w-2 h-14 bg-red-600 rounded-full shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold text-blue-900 italic uppercase leading-none">
              Quiénes Somos
            </h1>
            <p className="text-slate-600 text-xs font-bold uppercase tracking-widest mt-2">
              Trayectoria y Calidad Industrial
            </p>
          </div>
        </header>

        <section className="space-y-8 text-slate-700 leading-relaxed text-base sm:text-lg max-w-prose">
          <p>
            En <span className="font-bold text-blue-900">FHL Filtros</span>, nos especializamos en
            la fabricación de soluciones de filtrado de alta eficiencia para la industria automotriz.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-2 max-w-none">
            <div className="bg-slate-50 p-6 sm:p-8 rounded-lg border border-slate-200 shadow-xs">
              <h2 className="font-bold text-blue-900 mb-3 text-xl">Misión</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Garantizar la pureza del aire en el habitáculo, aplicando tecnología de precisión y
                estándares industriales en cada uno de nuestros procesos.
              </p>
            </div>

            <div className="bg-slate-50 p-6 sm:p-8 rounded-lg border border-slate-200 shadow-xs">
              <h2 className="font-bold text-blue-900 mb-3 text-xl">Compromiso</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Proveer productos confiables que aseguren el máximo rendimiento de los sistemas de
                climatización y la protección técnica de cada vehículo.
              </p>
            </div>
          </div>

          <p>
            Nuestra identidad combina la disciplina técnica con un enfoque orientado a resultados,
            asegurando que cada componente cumpla con las especificaciones más exigentes del
            mercado nacional.
          </p>
        </section>
      </div>
    </main>
  );
}
