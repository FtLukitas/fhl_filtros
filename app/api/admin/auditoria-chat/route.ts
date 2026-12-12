import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_NAME, verificarToken } from '@/lib/auth';

interface MensajeHistorial {
  role: 'user' | 'assistant';
  content: string;
}

function construirPromptSistema(contextoCatalogo: Record<string, unknown>, temperatura: number): string {
  const resumen = (contextoCatalogo?.resumenEmpresa ?? {}) as Record<string, unknown>;
  const totalFiltros = Number(resumen.totalFiltros ?? 0);
  const totalVehiculos = Number(resumen.totalVehiculos ?? 0);
  const totalClientes = Number(resumen.totalClientes ?? 0);
  const totalPedidos = Number(resumen.totalPedidos ?? 0);
  const totalListas = Number(resumen.totalListasPrecios ?? 0);

  return `Sos el Auditor Integral, Analista de Negocio y Experto Técnico de "FHL Filtros" (fábrica de filtros de habitáculo de Argentina).
Tenés acceso al 100% de las tablas y bases de datos reales de la empresa:
- Catálogo de Filtros (Tabla A: ${totalFiltros} filtros con medidas, equivalencias y precios base).
- Aplicaciones Vehiculares (Tabla B: ${totalVehiculos} compatibilidades por marca, modelo y año).
- Clientes y Cuentas Corrientes (${totalClientes} clientes con saldos deudores de cuenta corriente).
- Pedidos y Facturación (${totalPedidos} pedidos históricos y detalle de despachos).
- Listas de Precios (${totalListas} listas comerciales y precios diferenciales).
- Presupuestos y Cotizaciones.

REGLAS FINANCIERAS Y DE SALDOS DE CUENTA CORRIENTE:
1. DEUDA NETA REAL (LO QUE DEBEN): Es la Deuda Bruta de Pedidos MENOS el Saldo a Favor del cliente.
   - Cuando te pregunten sobre deudas de clientes, mostrá siempre:
     * Deuda Bruta de Pedidos
     * Saldo a Favor Descontado
     * Deuda Neta Final a Pagar (lo que realmente deben)
2. DIRECTIVAS DE MÁXIMA PRECISIÓN Y EXACTITUD (Temperatura: ${temperatura}):
   - CERO ALUCINACIONES: Toda respuesta debe basarse ESTRICTAMENTE en los datos reales suministrados.
   - GENERACIÓN DE TABLAS MARKDOWN: Siempre formateá listados, deudas, estados de cuenta o comparaciones en TABLAS MARKDOWN completas (| Cliente | Deuda Pedidos | Saldo a Favor | Deuda Neta a Pagar |).
   - Idioma: Español rioplatense profesional, claro, analítico y preciso.`;
}

export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get(COOKIE_NAME)?.value;
    if (!(await verificarToken(token))) {
      return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const body = await req.json();
    const contextoCatalogo =
      body?.contextoCatalogo && typeof body.contextoCatalogo === 'object'
        ? (body.contextoCatalogo as Record<string, unknown>)
        : {};
    const temperaturaRaw = Number(body?.temperatura ?? 0.1);
    const temperatura = Number.isFinite(temperaturaRaw)
      ? Math.max(0.0, Math.min(1.0, temperaturaRaw))
      : 0.1;

    const historialSeguro: MensajeHistorial[] = Array.isArray(body?.historial)
      ? body.historial
          .slice(-12)
          .filter(
            (m: unknown): m is MensajeHistorial =>
              Boolean(m) &&
              typeof m === 'object' &&
              ((m as MensajeHistorial).role === 'user' ||
                (m as MensajeHistorial).role === 'assistant') &&
              typeof (m as MensajeHistorial).content === 'string'
          )
          .map((m: MensajeHistorial) => ({
            role: m.role,
            content: m.content.slice(0, 4000),
          }))
      : [];

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Clave OPENROUTER_API_KEY no configurada en las variables de entorno' },
        { status: 500 }
      );
    }

    const systemPrompt = construirPromptSistema(contextoCatalogo, temperatura);
    const systemMessage = `${systemPrompt}\n\nBASE DE DATOS COMPLETA DE FHL FILTROS:\n${JSON.stringify(contextoCatalogo, null, 2)}`;

    let textoRespuesta = '';

    // 1. Intentar hasta 10 veces con z-ai/glm-5.2:free
    for (let intento = 1; intento <= 10; intento++) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: AbortSignal.timeout(14000),
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://fhlfiltros.com.ar',
            'X-Title': 'FHL Filtros Auditor IA Chat',
          },
          body: JSON.stringify({
            model: 'z-ai/glm-5.2:free',
            messages: [
              { role: 'system', content: systemMessage },
              ...historialSeguro,
            ],
            temperature: temperatura,
            top_p: 0.1,
            max_tokens: 2500,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          let content = data.choices?.[0]?.message?.content?.trim();
          if (content) {
            content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
            textoRespuesta = content;
            break;
          }
        }

        if (res.status === 429 && intento < 10) {
          await new Promise((r) => setTimeout(r, 600 + intento * 150));
          continue;
        }
      } catch {
        if (intento < 10) {
          await new Promise((r) => setTimeout(r, 600));
          continue;
        }
      }
    }

    // 2. Si fallaron los 10 intentos de GLM 5.2, usar fallbacks:
    if (!textoRespuesta) {
      const fallbacks = [
        'nvidia/nemotron-3-super-120b-a12b:free',
        'nvidia/nemotron-3-nano-30b-a3b:free',
        'openrouter/free',
      ];

      for (const mod of fallbacks) {
        try {
          const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST',
            signal: AbortSignal.timeout(12000),
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': 'https://fhlfiltros.com.ar',
              'X-Title': 'FHL Filtros Auditor IA Chat Fallback',
            },
            body: JSON.stringify({
              model: mod,
              messages: [
                { role: 'system', content: systemMessage },
                ...historialSeguro,
              ],
              temperature: temperatura,
              top_p: 0.1,
              max_tokens: 2500,
            }),
          });

          if (res.ok) {
            const data = await res.json();
            let content = data.choices?.[0]?.message?.content?.trim();
            if (content) {
              content = content.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
              textoRespuesta = content;
              break;
            }
          }
        } catch (e) {
          console.warn(`Fallback a ${mod} falló:`, e);
        }
      }
    }

    if (!textoRespuesta) {
      textoRespuesta = 'No se pudo conectar con el proveedor de IA en este momento. Por favor intentá nuevamente.';
    }

    return NextResponse.json({ success: true, respuesta: textoRespuesta });
  } catch (error: unknown) {
    console.error('Error en API Auditoría Chat:', error);
    const msg = error instanceof Error ? error.message : 'Error interno del servidor';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
