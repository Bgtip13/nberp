'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/components/providers/auth-provider'
import { setCompanyInfo } from '@/lib/company-info'

/** Memuat data perusahaan sekali setelah login untuk dipakai di kop PDF. */
export function CompanyInfoLoader() {
  const { user } = useAuth()

  useEffect(() => {
    if (!user) return
    const supabase = createClient()
    supabase
      .from('company_settings')
      .select('company_name, address, city, phone, email, npwp')
      .order('created_at')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!data) return
        setCompanyInfo({
          name: data.company_name,
          address: [data.address, data.city].filter(Boolean).join(', '),
          phone: data.phone,
          email: data.email,
          npwp: data.npwp,
        })
      })
  }, [user])

  return null
}
