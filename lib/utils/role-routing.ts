/**
 * Penentuan "rumah" pengguna setelah login: aplikasi mobile (petugas lapangan)
 * atau dashboard kantor. Dipakai oleh halaman login, halaman utama, dan guard mobile
 * agar semuanya konsisten.
 */

/** Peran lapangan yang bekerja lewat aplikasi mobile. */
export const FIELD_ROLE_CODES = ['DELIVERY_DRIVER', 'MECHANIC', 'FLEET_DRIVER', 'SALES_STAFF'] as const

/** Peran yang wajib memilih kendaraan sebelum memakai aplikasi (perjalanan, BBM, penjualan keliling). */
export const VEHICLE_ROLE_CODES = ['FLEET_DRIVER', 'SALES_STAFF'] as const

export type RoleLike = { role_code?: string | null; role_name?: string | null }

const norm = (v?: string | null) => (v ?? '').trim().toUpperCase()

/** Peran lama bernama "Driver" (tanpa kode baku) tetap dianggap peran lapangan. */
function isFieldRole(r: RoleLike): boolean {
    return (FIELD_ROLE_CODES as readonly string[]).includes(norm(r.role_code)) || norm(r.role_name) === 'DRIVER'
}

/**
 * True bila SEMUA peran pengguna adalah peran lapangan. Pengguna yang juga memegang peran kantor
 * (mis. Manajer + Mekanik) tetap masuk ke dashboard.
 */
export function isFieldOnlyUser(roles: RoleLike[] | null | undefined): boolean {
    if (!roles || roles.length === 0) return false
    return roles.every(isFieldRole)
}

export function homePathForRoles(roles: RoleLike[] | null | undefined): '/mobile' | '/dashboard' {
    return isFieldOnlyUser(roles) ? '/mobile' : '/dashboard'
}

/** Perlu memilih kendaraan? Hanya peran yang memakai perjalanan/BBM/penjualan keliling. */
export function needsVehicle(roles: RoleLike[] | null | undefined): boolean {
    return (roles ?? []).some(
        r => (VEHICLE_ROLE_CODES as readonly string[]).includes(norm(r.role_code)) || norm(r.role_name) === 'DRIVER'
    )
}
