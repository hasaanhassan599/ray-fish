import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@supabase/ssr'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  // Demo mode: no Supabase configured -> allow everything (localStorage demo)
  if (!url || !key || url.includes('YOUR_PROJECT_REF')) return supabaseResponse

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() { return request.cookies.getAll() },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
      },
    },
  })

  const { data: { user } } = await supabase.auth.getUser()
  const isAuthRoute = request.nextUrl.pathname.startsWith('/login') || request.nextUrl.pathname.startsWith('/auth')
  const isPublicAsset = request.nextUrl.pathname.startsWith('/_next') || request.nextUrl.pathname === '/favicon.ico'
  if (!user && !isAuthRoute && !isPublicAsset) {
    const u = request.nextUrl.clone()
    u.pathname = '/login'
    return NextResponse.redirect(u)
  }
  if (user && request.nextUrl.pathname === '/login') {
    const u = request.nextUrl.clone()
    u.pathname = '/dashboard'
    return NextResponse.redirect(u)
  }
  return supabaseResponse
}
