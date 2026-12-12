import { NextResponse } from 'next/server';
import { firmarToken, COOKIE_NAME } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const username = typeof body?.username === 'string' ? body.username : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    const envUser = process.env.ADMIN_USER;
    const envPass = process.env.ADMIN_PASSWORD;
    const envSecret = process.env.ADMIN_SECRET;

    if (!envUser || !envPass || !envSecret) {
      return NextResponse.json(
        { error: 'Credenciales de administración no configuradas en el servidor' },
        { status: 500 }
      );
    }

    if (username !== envUser || password !== envPass) {
      return NextResponse.json(
        { error: 'Usuario o contraseña incorrectos' },
        { status: 401 }
      );
    }

    const token = await firmarToken({
      user: username,
      timestamp: Date.now(),
    });

    const response = NextResponse.json({ ok: true, message: 'Sesión iniciada' });
    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 24 * 60 * 60, // 30 días
    });

    return response;
  } catch (error) {
    console.error('Error en login:', error);
    return NextResponse.json(
      { error: 'Error interno del servidor' },
      { status: 500 }
    );
  }
}
