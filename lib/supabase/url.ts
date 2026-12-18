/**
 * Alamat proyek Supabase yang sudah dibersihkan dari kesalahan umum pada env:
 * spasi, garis miring atau titik di akhir, atau akhiran endpoint seperti /rest/v1, /auth/v1, /storage/v1.
 * Layanan Storage menolak alamat yang salah dengan "invalid tenant id".
 */
export function supabaseUrl(): string {
    return (process.env.NEXT_PUBLIC_SUPABASE_URL || '')
        .trim()
        .replace(/\/(rest|auth|storage|realtime|graphql|functions)\/v1.*$/i, '')
        .replace(/\/+$/, '')
        // titik di ujung nama host ("...supabase.co.") membuat Storage gagal membaca tenant id
        .replace(/\.+$/, '')
}
