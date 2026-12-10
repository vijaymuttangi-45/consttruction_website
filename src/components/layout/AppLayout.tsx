import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  Users,
  CalendarCheck,
  Package,
  ShoppingCart,
  Truck,
  IndianRupee,
  CheckSquare,
  Camera,
  ShieldAlert,
  FileText,
  BarChart3,
  Bell,
  History,
  Settings,
  Search,
  Sun,
  Moon,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Building2,
  User as UserIcon,
  ClipboardCheck,
  FileCheck2,
  ClipboardSignature,
} from 'lucide-react';
import { Logo } from '@/components/common/Logo';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useNotifications } from '@/hooks/useCompanyData';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { ROLE_LABELS } from '@/utils/permissions';
import { GlobalSearchModal } from './GlobalSearchModal';

const NAV_ITEMS = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban },
  { label: 'Workers', to: '/workers', icon: Users },
  { label: 'Attendance', to: '/attendance', icon: CalendarCheck },
  { label: 'Materials & Inventory', to: '/materials', icon: Package },
  { label: 'Procurement & Purchases', to: '/procurement', icon: ShoppingCart },
  { label: 'Suppliers', to: '/suppliers', icon: Truck },
  { label: 'Budget & Expenses', to: '/expenses', icon: IndianRupee },
  { label: 'Tasks & Schedule', to: '/tasks', icon: CheckSquare },
  { label: 'Site Monitoring', to: '/monitoring', icon: Camera },
  { label: 'Safety Management', to: '/safety', icon: ShieldAlert },
  { label: 'Documents', to: '/documents', icon: FileText },
  { label: 'RFIs', to: '/rfis', icon: FileText },
  { label: 'Submittals', to: '/submittals', icon: FileCheck2 },
  { label: 'Change Orders', to: '/change-orders', icon: ClipboardSignature },
  { label: 'Punch List', to: '/punch-list', icon: ClipboardCheck },
  { label: 'Client Access', to: '/client-access', icon: Users },
  { label: 'Reports & Analytics', to: '/reports', icon: BarChart3 },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Activity History', to: '/activity', icon: History },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const { profile, memberships, activeCompany, activeRole, switchCompany, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  useRealtimeSync();
  const { data: notifications = [] } = useNotifications();
  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const visibleNavItems = NAV_ITEMS.filter((item) => item.to !== '/client-access' || activeRole === 'admin');

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex flex-col border-r border-navy-800/40 bg-navy-950 text-slate-200 transition-all duration-200 lg:static ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="flex items-center focus:outline-none"
          >
            <Logo collapsed={collapsed} light />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:inline-flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isNotifications = item.to === '/notifications';
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-accent-500 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {isNotifications && unreadCount > 0 && !collapsed && (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {!collapsed && (
          <div className="border-t border-white/10 p-3">
            <div className="rounded-xl bg-white/5 px-3 py-2.5 text-xs">
              <p className="truncate font-semibold text-white">{activeCompany?.name || 'BuildTrack'}</p>
              <p className="mt-0.5 text-[11px] text-accent-400">
                {activeRole ? ROLE_LABELS[activeRole] : 'Member'}
              </p>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Navigation */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex w-44 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 transition hover:border-navy-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 sm:w-72"
            >
              <Search className="h-4 w-4 shrink-0" />
              <span className="truncate">Global search...</span>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {memberships.length > 1 && (
              <div className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800 md:flex">
                <Building2 className="h-4 w-4 text-navy-600 dark:text-accent-400" />
                <select
                  value={activeCompany?.id || ''}
                  onChange={(e) => switchCompany(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none dark:text-slate-200"
                  aria-label="Switch Company"
                >
                  {memberships.map((m) => (
                    <option key={m.company_id} value={m.company_id} className="dark:bg-slate-900">
                      {m.company?.name || m.company_id}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle Light/Dark Mode"
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-amber-400" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/profile')}
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-2.5 py-1.5 text-left transition hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-navy-900 text-xs font-bold text-white dark:bg-accent-500">
                {profile?.full_name?.[0]?.toUpperCase() || <UserIcon className="h-3.5 w-3.5" />}
              </div>
              <div className="hidden sm:block">
                <p className="max-w-[120px] truncate text-xs font-semibold text-navy-900 dark:text-white">
                  {profile?.full_name || 'Account'}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {activeRole ? ROLE_LABELS[activeRole] : 'User'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              aria-label="Logout"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
