import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

/**
 * Middleware for open-source mode.
 * No authentication required - all routes are accessible.
 */
export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Redirect root to dashboard
  if (pathname === '/') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  // Redirect old auth routes to dashboard
  if (pathname.startsWith('/sign-in') || pathname.startsWith('/sign-up') || pathname === '/org-selection') {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    // Skip Next.js internals and all static files
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
  ],
}
