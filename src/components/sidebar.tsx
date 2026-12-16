'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import { useTheme } from 'next-themes';
import {
  LayoutDashboard,
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Tags,
  Users,
  Settings,
  LogOut,
  ChevronsLeft,
  ChevronsRight,
  Menu,
  X,
  Sun,
  Moon,
  Monitor,
} from 'lucide-react';
import { api } from '@/lib/client/api';
import { BrandLogo } from './brand-logo';

type IconType = ComponentType<{ className?: string }>;

type NavItem = {
  href: string;
  label: string;
  icon: IconType;
};

const COLLAPSED_KEY = 'fb.sidebar.collapsed';

const collapsedStore = (() => {
  const listeners = new Set<() => void>();
  return {
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    get() {
      return typeof window !== 'undefined' && localStorage.getItem(COLLAPSED_KEY) === '1';
    },
    set(next: boolean) {
      localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      listeners.forEach((cb) => cb());
    },
  };
})();

const mountedStore = {
  subscribe(cb: () => void) {
    void cb;
    return () => {};
  },
  get() {
    return true;
  },
  getServer() {
    return false;
  },
};

export function Sidebar({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(collapsedStore.subscribe, collapsedStore.get, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    document.documentElement.style.setProperty('--sidebar-width', collapsed ? '5rem' : '15rem');
  }, [collapsed]);

  function toggleCollapsed() {
    collapsedStore.set(!collapsed);
  }

  const items: NavItem[] = [
    { href: '/', label: 'Dashboard', icon: LayoutDashboard },
    { href: '/transactions', label: 'Transações', icon: ArrowLeftRight },
    { href: '/installments', label: 'Parcelamentos', icon: CalendarClock },
    { href: '/cards', label: 'Meus Cartões', icon: CreditCard },
    { href: '/classes', label: 'Classes', icon: Tags },
    ...(isAdmin ? [{ href: '/admin/users', label: 'Usuários', icon: Users }] : []),
    { href: '/settings', label: 'Configurações', icon: Settings },
  ];

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/login');
    router.refresh();
  }

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface/80 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2">
          <BrandLogo className="h-6 w-6" />
          <span className="font-semibold text-foreground">FinanceBoard</span>
        </div>
        <button
          onClick={() => setMobileOpen(true)}
          aria-label="Abrir menu"
          className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-overlay lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={[
          'fixed top-0 left-0 z-40 flex h-dvh flex-col transition-all duration-200 ease-out lg:top-4 lg:left-4 lg:h-[calc(100dvh-2rem)]',
          'p-3 lg:p-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          collapsed ? 'lg:w-20' : 'lg:w-60',
          'w-72',
        ].join(' ')}
      >
        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface-elevated shadow-lg">
          <div className="flex items-center justify-center gap-2 px-4 py-4">
            <Link href="/" className="flex items-center gap-2 overflow-hidden">
              <BrandLogo className="h-8 w-8 shrink-0" />
              {!collapsed && (
                <span className="truncate text-base font-semibold text-foreground">FinanceBoard</span>
              )}
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              aria-label="Fechar menu"
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-2 py-2">
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => {
                const active = item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      onClick={() => setMobileOpen(false)}
                      className={[
                        'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        collapsed ? 'lg:justify-center lg:px-2' : '',
                        active
                          ? 'bg-primary-soft text-primary-soft-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      ].join(' ')}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span className={collapsed ? 'lg:hidden' : ''}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-auto border-t border-border px-2 py-2">
            <ThemeToggle collapsed={collapsed} />

            <div
              className={[
                'mt-1 flex items-center gap-3 rounded-lg px-3 py-2',
                collapsed ? 'lg:justify-center lg:px-2' : '',
              ].join(' ')}
              title={collapsed ? name : undefined}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-soft-foreground">
                {name.charAt(0).toUpperCase()}
              </div>
              {!collapsed && (
                <span className="truncate text-sm font-medium text-foreground">{name}</span>
              )}
            </div>

            <button
              onClick={logout}
              title={collapsed ? 'Sair' : undefined}
              className={[
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-danger',
                collapsed ? 'lg:justify-center lg:px-2' : '',
              ].join(' ')}
            >
              <LogOut className="h-5 w-5 shrink-0" />
              <span className={collapsed ? 'lg:hidden' : ''}>Sair</span>
            </button>

            <button
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
              className={[
                'mt-2 hidden w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground lg:flex',
                collapsed ? 'lg:justify-center lg:px-2' : '',
              ].join(' ')}
            >
              {collapsed ? <ChevronsRight className="h-5 w-5" /> : <ChevronsLeft className="h-5 w-5" />}
              <span className={collapsed ? 'lg:hidden' : ''}>Recolher</span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function ThemeToggle({ collapsed }: { collapsed: boolean }) {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(mountedStore.subscribe, mountedStore.get, mountedStore.getServer);

  if (!mounted) {
    return (
      <div
        className={[
          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground',
          collapsed ? 'lg:justify-center lg:px-2' : '',
        ].join(' ')}
      >
        <Monitor className="h-5 w-5 shrink-0" />
        <span className={collapsed ? 'lg:hidden' : ''}>Tema</span>
      </div>
    );
  }

  const next =
    theme === 'system' ? (resolvedTheme === 'dark' ? 'light' : 'dark') : theme === 'dark' ? 'light' : 'system';
  const Icon = theme === 'system' ? Monitor : theme === 'dark' ? Moon : Sun;
  const label = theme === 'system' ? 'Tema: sistema' : theme === 'dark' ? 'Tema: escuro' : 'Tema: claro';

  return (
    <button
      onClick={() => setTheme(next)}
      title={collapsed ? label : undefined}
      aria-label={label}
      className={[
        'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground',
        collapsed ? 'lg:justify-center lg:px-2' : '',
      ].join(' ')}
    >
      <Icon className="h-5 w-5 shrink-0" />
      <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
    </button>
  );
}
