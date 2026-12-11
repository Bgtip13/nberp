/**
 * Data perusahaan untuk kop dokumen (PDF/cetak). Diisi dari tabel company_settings
 * oleh <CompanyInfoLoader /> saat aplikasi dibuka; aman dipanggil dari handler sinkron.
 */
export interface CompanyInfo {
  name: string
  address: string
  phone: string
  email?: string
  npwp?: string
}

let cache: CompanyInfo = {
  name: 'NB Projects',
  address: '',
  phone: '',
}

export function setCompanyInfo(info: Partial<CompanyInfo>) {
  cache = { ...cache, ...Object.fromEntries(Object.entries(info).filter(([, v]) => v != null && v !== '')) } as CompanyInfo
}

export function getCompanyInfo(): CompanyInfo {
  return cache
}
