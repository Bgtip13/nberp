import { supabaseUrl } from '@/lib/supabase/url'
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    supabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
