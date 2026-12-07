import { NextRequest, NextResponse } from 'next/server';

/**
 * tv.bees.uz — televizor ekranlari shu ilovaning /tv/* sahifalarida:
 *   tv.bees.uz/            -> /tv        (juftlash: 6 xonali kod)
 *   tv.bees.uz/d/<token>   -> /tv/d/...  (shifokor eshigi tepasidagi TV)
 *   tv.bees.uz/c/<token>   -> /tv/c/...  (klinika zali tablosi)
 */
export function middleware(req: NextRequest) {
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').toLowerCase();
  if (!host.startsWith('tv.')) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/tv') || pathname.startsWith('/api/') || pathname.startsWith('/sounds/')) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = pathname === '/' ? '/tv' : `/tv${pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // Next ichki fayllari va statik fayllar middleware'dan o'tmaydi
  matcher: ['/((?!_next/|favicon\\.ico|logo\\.jpg|robots\\.txt).*)'],
};
