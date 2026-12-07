import { NextRequest, NextResponse } from 'next/server';

/**
 * Brauzer -> shu ilova (/api/...) -> Bee's Medical API.
 *
 * API kaliti faqat shu yerda, serverda qo'shiladi (API_KEY env). U brauzerga
 * hech qachon yuborilmaydi, shuning uchun API'ga faqat ilovalar orqali kirish mumkin.
 */
export const dynamic = 'force-dynamic';

const API_URL = (process.env.API_URL || 'http://localhost:4000').replace(/\/$/, '');
const API_KEY = process.env.API_KEY || '';

// Brauzerdan API'ga uzatilmaydigan headerlar.
const DROP_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'transfer-encoding',
  'keep-alive',
  'upgrade',
  'expect',
  'accept-encoding',
  'x-api-key',
]);

// API javobidan brauzerga qaytarilmaydigan headerlar (Node fetch javobni o'zi ochadi).
const DROP_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive']);

async function proxy(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).map(encodeURIComponent).join('/');
  const target = `${API_URL}/api/${path}${req.nextUrl.search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!DROP_REQUEST_HEADERS.has(key.toLowerCase())) headers.set(key, value);
  });
  if (API_KEY) headers.set('x-api-key', API_KEY);

  const hasBody = !['GET', 'HEAD'].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      redirect: 'manual',
      cache: 'no-store',
      // Brauzer uzilsa (masalan, TV oqimi yopilsa) API'ga so'rov ham to'xtasin
      signal: req.signal,
    });
  } catch {
    return NextResponse.json({ statusCode: 502, message: 'API vaqtincha ishlamayapti' }, { status: 502 });
  }

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!DROP_RESPONSE_HEADERS.has(key.toLowerCase())) responseHeaders.append(key, value);
  });
  return new NextResponse(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE, proxy as OPTIONS };
