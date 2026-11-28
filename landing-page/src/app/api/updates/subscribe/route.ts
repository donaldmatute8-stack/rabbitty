import { NextResponse, type NextRequest } from 'next/server';

/**
 * Proxy same-origin de la landing hacia la API de la app.
 * Así el formulario de rabbitty.me/updates no necesita CORS ni conoce secretos.
 */
export async function POST(req: NextRequest) {
  const body = await req.text();
  try {
    const res = await fetch('https://app.rabbitty.me/api/updates/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      cache: 'no-store',
    });
    const text = await res.text();
    return new NextResponse(text, {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'No pudimos conectar con Rabbitty. Intenta de nuevo.' },
      { status: 502 },
    );
  }
}
