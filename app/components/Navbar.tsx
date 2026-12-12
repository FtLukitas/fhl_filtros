'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  const links = [
    { name: 'Inicio', href: '/' },
    { name: 'Quiénes Somos', href: '/quienes-somos' },
  ];

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        toggleBtnRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  return (
    <nav
      className="bg-blue-900 border-b border-blue-800 sticky top-0 z-[110] shadow-sm"
      aria-label="Navegación principal"
    >
      <div className="max-w-6xl mx-auto px-4">
        <div className="flex justify-between items-center h-20 md:h-24">
          <Link
            href="/"
            className="flex items-center focus-visible:ring-2 focus-visible:ring-white rounded-md focus-visible:outline-none"
            aria-label="FHL Filtros - Ir al inicio"
          >
            <Image
              src="/logo.png"
              alt=""
              width={140}
              height={64}
              priority
              className="h-14 md:h-16 w-auto object-contain hover:opacity-85 transition-opacity motion-reduce:transition-none"
            />
          </Link>

          <button
            ref={toggleBtnRef}
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center p-2 text-white rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-white transition-colors cursor-pointer"
            aria-label={isOpen ? 'Cerrar menú de navegación móvil' : 'Abrir menú de navegación móvil'}
            aria-expanded={isOpen}
            aria-controls="mobile-navigation"
          >
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              {isOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16m-7 6h7" />
              )}
            </svg>
          </button>

          <ul className="hidden md:flex items-center gap-3">
            {links.map((link) => {
              const isActive = pathname === link.href;
              const className = `px-4 py-2.5 rounded-md text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none ${
                isActive
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-white hover:text-blue-900 hover:bg-slate-50'
              }`;

              return (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    className={className}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {link.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        <div
          id="mobile-navigation"
          hidden={!isOpen}
          className="md:hidden pb-5 pt-1"
        >
          <ul className="flex flex-col gap-2">
            {links.map((link) => {
              const isActive = pathname === link.href;
              const className = `block px-4 py-3 min-h-[44px] rounded-md text-base font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                isActive
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'text-slate-800 bg-slate-50 hover:bg-slate-100 hover:text-blue-900'
              }`;

              return (
                <li key={link.name}>
                  <Link
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className={className}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {link.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </nav>
  );
}
