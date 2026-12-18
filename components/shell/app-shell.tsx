'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { LogOut, Lock, Search, X, Home, User, ChevronDown } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/components/providers/auth-provider'
import { BrandLogo, BrandName, useBranding } from '@/components/brand'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  ALL_MENU_ITEMS, DASHBOARD_HREF, KIND_STYLE, MENU_MODULES, findMenuItem,
  type MenuItem, type MenuKind, type MenuModule,
} from '@/lib/navigation/menu'

const KIND_ORDER: MenuKind[] = ['transaksi', 'master', 'laporan', 'pengaturan']
const MAX_TABS = 8

/* ------------------------------------------------------------------ */
/* Kisi menu modul (popup ubin berwarna seperti Accurate)             */
/* ------------------------------------------------------------------ */
function ModulePanel({ module, onClose }: { module: MenuModule; onClose: () => void }) {
  const { hasPermission, loading } = useAuth()
  const items = [...module.items].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))

  return (
    <div className="fixed left-12 top-12 z-50 max-h-[calc(100vh-4rem)] w-[calc(100vw-3.5rem)] max-w-xl overflow-y-auto rounded-md border bg-white p-4 shadow-xl sm:left-14">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-base font-semibold text-slate-700">{module.label}</h3>
        <div className="hidden items-center gap-3 text-[10px] text-slate-500 sm:flex">
          {KIND_ORDER.filter(k => items.some(i => i.kind === k)).map(k => (
            <span key={k} className="flex items-center gap-1">
              <span className={cn('h-2 w-2 rounded-full border', KIND_STYLE[k].tile)} />
              {KIND_STYLE[k].label}
            </span>
          ))}
        </div>
      </div>
      <div className="mb-3 h-0.5 w-full bg-gradient-to-r from-blue-600 via-violet-500 to-transparent" />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {items.map(item => {
          const allowed = loading || hasPermission(item.permission)
          const style = KIND_STYLE[item.kind]
          const Icon = item.icon
          const content = (
            <>
              <Icon className={cn('h-6 w-6', style.icon)} />
              <span className="line-clamp-2 text-center text-[11px] font-medium leading-tight text-slate-700">{item.label}</span>
              {!allowed && <Lock className="absolute right-1 top-1 h-3 w-3 text-red-500" />}
            </>
          )
          const cls = cn('relative flex h-[76px] flex-col items-center justify-center gap-1.5 rounded-md border p-1.5 transition-colors', style.tile, !allowed && 'cursor-not-allowed opacity-50')
          return allowed ? (
            <Link key={item.href + item.label} href={item.href} onClick={onClose} className={cls}>{content}</Link>
          ) : (
            <div key={item.href + item.label} className={cls} title="Akses ditolak - hubungi administrator">{content}</div>
          )
        })}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Rel ikon di kiri                                                    */
/* ------------------------------------------------------------------ */
function Rail() {
  const pathname = usePathname()
  const [open, setOpen] = useState<string | null>(null)
  const active = findMenuItem(pathname || '')

  useEffect(() => { setOpen(null) }, [pathname])

  const openModule = MENU_MODULES.find(m => m.id === open)

  return (
    <>
      <nav className="flex w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto bg-gradient-to-b from-slate-900 to-indigo-950 py-2 sm:w-14">
        <Link
          href={DASHBOARD_HREF}
          title="Dasbor"
          className={cn('flex h-10 w-10 items-center justify-center rounded-md text-slate-300 hover:bg-white/10', pathname === DASHBOARD_HREF && 'bg-pink-600 text-white')}
        >
          <Home className="h-5 w-5" />
        </Link>
        {MENU_MODULES.map(m => {
          const Icon = m.icon
          const isActive = open === m.id || (!open && active && m.items.some(i => i.href === active.href) && MENU_MODULES.find(x => x.items.some(i => i.href === active.href))?.id === m.id)
          return (
            <button
              key={m.id}
              title={m.label}
              aria-label={m.label}
              onClick={() => setOpen(open === m.id ? null : m.id)}
              className={cn('flex h-10 w-10 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-white/10', isActive && 'bg-pink-600 text-white hover:bg-pink-600')}
            >
              <Icon className="h-5 w-5" />
            </button>
          )
        })}
      </nav>
      {openModule && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(null)} />
          <ModulePanel module={openModule} onClose={() => setOpen(null)} />
        </>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Pencarian menu                                                      */
/* ------------------------------------------------------------------ */
function MenuSearch() {
  const router = useRouter()
  const { hasPermission } = useAuth()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const results = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return []
    return ALL_MENU_ITEMS.filter(i => `${i.label} ${i.module} ${i.keywords || ''}`.toLowerCase().includes(s)).slice(0, 8)
  }, [q])

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const go = (item: MenuItem) => {
    if (!hasPermission(item.permission)) return toast.error('Anda tidak memiliki akses ke menu ini')
    setQ(''); setOpen(false); router.push(item.href)
  }

  return (
    <div ref={ref} className="relative hidden w-72 md:block">
      <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
      <input
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === 'Enter' && results[0]) go(results[0]) }}
        placeholder="Cari menu... (mis. faktur, pelanggan)"
        className="h-8 w-full rounded bg-white/10 pl-8 pr-2 text-sm text-white placeholder:text-slate-300 focus:bg-white focus:text-slate-900 focus:outline-none focus:placeholder:text-slate-400"
      />
      {open && results.length > 0 && (
        <div className="absolute left-0 top-9 z-50 w-full overflow-hidden rounded-md border bg-white shadow-lg">
          {results.map(r => {
            const Icon = r.icon
            return (
              <button key={r.href + r.label} onClick={() => go(r)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100">
                <Icon className={cn('h-4 w-4', KIND_STYLE[r.kind].icon)} />
                <span className="flex-1">{r.label}</span>
                <span className="text-[10px] text-slate-400">{r.module}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tab kerja                                                           */
/* ------------------------------------------------------------------ */
type Tab = { key: string; title: string; path: string }

function TabBar() {
  const pathname = usePathname() || ''
  const router = useRouter()
  const [tabs, setTabs] = useState<Tab[]>([])
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('nb-tabs')
      if (saved) setTabs(JSON.parse(saved))
    } catch { /* abaikan */ }
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const item = findMenuItem(pathname)
    if (!item) return
    setTabs(prev => {
      const exists = prev.find(t => t.key === item.href)
      let next: Tab[]
      if (exists) next = prev.map(t => (t.key === item.href ? { ...t, path: pathname } : t))
      else {
        next = [...prev, { key: item.href, title: item.label, path: pathname }]
        if (next.length > MAX_TABS) next = next.slice(next.length - MAX_TABS)
      }
      try { sessionStorage.setItem('nb-tabs', JSON.stringify(next)) } catch { /* abaikan */ }
      return next
    })
  }, [pathname, ready])

  const activeKey = pathname === DASHBOARD_HREF ? DASHBOARD_HREF : findMenuItem(pathname)?.href

  const close = (tab: Tab) => {
    const idx = tabs.findIndex(t => t.key === tab.key)
    const next = tabs.filter(t => t.key !== tab.key)
    setTabs(next)
    try { sessionStorage.setItem('nb-tabs', JSON.stringify(next)) } catch { /* abaikan */ }
    if (activeKey === tab.key) router.push(next[idx - 1]?.path || next[idx]?.path || DASHBOARD_HREF)
  }

  const tabBase = 'flex h-9 shrink-0 items-center rounded-t border border-b-0 text-[15px]'
  const tabOn = 'border-transparent bg-[var(--acc-pink)] font-semibold text-white'
  const tabOff = 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-50'

  return (
    <div className="acc-no-print flex h-11 shrink-0 items-end gap-1 overflow-x-auto border-b border-slate-300 bg-white px-2 pt-1.5">
      <Link
        href={DASHBOARD_HREF}
        className={cn(tabBase, 'gap-1.5 px-4', activeKey === DASHBOARD_HREF ? tabOn : tabOff)}
      >
        Dasbor
      </Link>
      {tabs.map(tab => {
        const on = activeKey === tab.key
        return (
          <div key={tab.key} className={cn(tabBase, on ? tabOn : tabOff)}>
            <Link href={tab.path} className="max-w-[180px] truncate pl-4 pr-3">{tab.title}</Link>
            <button
              onClick={() => close(tab)}
              aria-label={`Tutup tab ${tab.title}`}
              className={cn('mr-2 rounded p-0.5', on ? 'text-white/90 hover:bg-white/20' : 'text-slate-400 hover:bg-slate-200 hover:text-red-600')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

function UserBlock({ email }: { email: string }) {
  const { name, ready } = useBranding()
  return (
    <div className="hidden min-w-0 max-w-[16rem] text-right leading-tight lg:block">
      <div className="truncate text-[15px] font-semibold">{ready ? name : ''}</div>
      <div className="truncate text-xs text-slate-300">{email.split('@')[0]}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Cangkang aplikasi                                                   */
/* ------------------------------------------------------------------ */
export function AppShell({ userEmail, children }: { userEmail: string; children: React.ReactNode }) {
  const handleLogout = async () => {
    const t = toast.loading('Sedang keluar...')
    try {
      await createClient().auth.signOut()
      localStorage.clear(); sessionStorage.clear()
      window.location.href = '/login'
    } catch (e) {
      console.error('Logout error:', e)
      toast.error('Gagal keluar', { id: t })
    }
  }

  return (
    <div className="flex h-screen flex-col bg-slate-100">
      {/* Bilah atas */}
      <header className="flex h-12 shrink-0 items-center gap-3 bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 px-3 text-white">
        <Link href={DASHBOARD_HREF} className="flex items-center gap-2">
          <BrandLogo className="h-7 w-7 bg-white/90 p-0.5" textClassName="text-sm" />
          <span className="max-w-[40vw] truncate text-sm font-semibold tracking-wide"><BrandName className="!bg-white/20" /></span>
        </Link>
        <div className="flex-1" />
        <MenuSearch />
        <UserBlock email={userEmail} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-white/10" aria-label="Menu akun">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/15"><User className="h-4 w-4" /></span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>Akun Saya</DropdownMenuLabel>
            <DropdownMenuLabel className="pt-0 text-xs font-normal text-muted-foreground">{userEmail}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-red-600">
              <LogOut className="mr-2 h-4 w-4" /> Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="flex min-h-0 flex-1">
        <Rail />
        <div className="flex min-w-0 flex-1 flex-col">
          <TabBar />
          <main className="acc-scroll flex-1 overflow-y-auto bg-white p-3 sm:p-5">{children}</main>
        </div>
      </div>
    </div>
  )
}
