'use client';

import React from 'react';

interface MarkdownViewerProps {
  content: string;
}

export default function MarkdownViewer({ content }: MarkdownViewerProps) {
  if (!content || !content.trim()) {
    return null;
  }

  // Parsear texto en bloques: código, encabezados, tablas, citas, listas, párrafos
  const lineas = content.split('\n');
  const bloques: React.ReactNode[] = [];

  let i = 0;
  while (i < lineas.length) {
    const linea = lineas[i];
    const trimmed = linea.trim();

    // 0. Bloques de código (```)
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lineas.length && !lineas[i].trim().startsWith('```')) {
        codeLines.push(lineas[i]);
        i++;
      }
      if (i < lineas.length && lineas[i].trim().startsWith('```')) {
        i++;
      }
      bloques.push(
        <pre
          key={`code-${i}`}
          aria-label={lang ? `Bloque de código ${lang}` : 'Bloque de código'}
          className="my-2 p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 1. Encabezados (manteniendo jerarquía h2 -> h3 -> h4 dentro de contenedores con h1)
    if (linea.startsWith('### ')) {
      bloques.push(
        <h4 key={i} className="text-xs font-black text-slate-900 mt-2.5 mb-1">
          {renderizarFormatoInline(linea.slice(4))}
        </h4>
      );
      i++;
      continue;
    }
    if (linea.startsWith('## ')) {
      bloques.push(
        <h3 key={i} className="text-sm font-black text-slate-900 mt-3 mb-1.5 border-b border-slate-200 pb-1">
          {renderizarFormatoInline(linea.slice(3))}
        </h3>
      );
      i++;
      continue;
    }
    if (linea.startsWith('# ')) {
      bloques.push(
        <h2 key={i} className="text-base font-black text-slate-900 mt-3 mb-2">
          {renderizarFormatoInline(linea.slice(2))}
        </h2>
      );
      i++;
      continue;
    }

    // 2. Citas (> texto)
    if (trimmed.startsWith('> ')) {
      const quoteLines: string[] = [];
      while (i < lineas.length && lineas[i].trim().startsWith('> ')) {
        quoteLines.push(lineas[i].trim().slice(2));
        i++;
      }
      bloques.push(
        <blockquote key={`quote-${i}`} className="my-2 px-3 py-2 border border-blue-200 bg-blue-50/50 text-slate-700 italic rounded-lg">
          {quoteLines.map((q, qIdx) => (
            <p key={qIdx} className="leading-relaxed">
              {renderizarFormatoInline(q)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // 3. Tablas Markdown (| col | col |)
    if (trimmed.startsWith('|') && trimmed.includes('|')) {
      const lineasTabla: string[] = [];
      while (i < lineas.length && lineas[i].trim().startsWith('|')) {
        lineasTabla.push(lineas[i]);
        i++;
      }

      const splitRow = (rowStr: string) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());

      if (lineasTabla.length >= 2) {
        const headerCols = splitRow(lineasTabla[0]);
        const isSeparatorRow = /^[\s|:-]+$/.test(lineasTabla[1]) && lineasTabla[1].includes('-');
        const rowStartIndex = isSeparatorRow ? 2 : 1;
        const dataRows = lineasTabla.slice(rowStartIndex).map(splitRow);

        bloques.push(
          <div key={`table-${i}`} className="my-2.5 overflow-x-auto border border-slate-200 rounded-lg shadow-2xs">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                <tr>
                  {headerCols.map((h, hIdx) => (
                    <th scope="col" key={hIdx} className="p-2 whitespace-nowrap">
                      {renderizarFormatoInline(h)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {dataRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    {headerCols.map((_, cIdx) => (
                      <td key={cIdx} className="p-2 text-slate-800">
                        {renderizarFormatoInline(row[cIdx] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // 4. Listas ordenadas (1. item)
    if (/^\d+\.\s+/.test(trimmed)) {
      const itemsOrdenados: string[] = [];
      while (i < lineas.length && /^\d+\.\s+/.test(lineas[i].trim())) {
        itemsOrdenados.push(lineas[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }

      bloques.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1 pl-5 list-decimal text-slate-800">
          {itemsOrdenados.map((it, itIdx) => (
            <li key={itIdx}>{renderizarFormatoInline(it)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 5. Listas con viñetas (* o -)
    if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
      const itemsLista: string[] = [];
      while (
        i < lineas.length &&
        (lineas[i].trim().startsWith('* ') || lineas[i].trim().startsWith('- '))
      ) {
        itemsLista.push(lineas[i].trim().replace(/^[*-]\s+/, ''));
        i++;
      }

      bloques.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-5 list-disc text-slate-800">
          {itemsLista.map((it, itIdx) => (
            <li key={itIdx}>{renderizarFormatoInline(it)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 6. Párrafo estándar o línea vacía
    if (trimmed === '') {
      bloques.push(<div key={`br-${i}`} className="h-1.5" />);
    } else {
      bloques.push(
        <p key={i} className="my-1 text-slate-800 leading-relaxed">
          {renderizarFormatoInline(linea)}
        </p>
      );
    }
    i++;
  }

  return <div className="space-y-0.5">{bloques}</div>;
}

// Helper para parsear **negrita**, *cursiva* y `codigo`
function renderizarFormatoInline(texto: string): React.ReactNode {
  if (!texto) return '';

  const partes = texto.split(/(\*\*[^*]+?\*\*|`[^`]+?`|\*[^*]+?\*)/g);

  return partes.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-black text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={index}
          className="bg-slate-200/80 text-slate-900 font-mono font-bold px-1.5 py-0.5 rounded text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={index} className="italic text-slate-800">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}
