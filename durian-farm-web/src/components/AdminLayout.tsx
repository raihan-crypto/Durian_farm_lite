import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useAuth } from '../auth/AuthContext';
import { env } from '../config/env';
import { ROUTES } from '../router';
import { formatRoleLabel } from '../utils/format';
import {
  CalendarRangeIcon,
  ChevronDownIcon,
  ClipboardLeafIcon,
  CloseXIcon,
  CloudSunIcon,
  DashboardIcon,
  DropletSprayIcon,
  FileAuditIcon,
  FlowerFruitIcon,
  GardenPlotIcon,
  GlobeHomeIcon,
  HarvestScaleIcon,
  LayersIcon,
  LeafMarkIcon,
  LogOutIcon,
  MapPinIcon,
  MenuBarsIcon,
  PackageBoxIcon,
  QrGridIcon,
  RefreshIcon,
  RulerIcon,
  ShieldCheckIcon,
  SidebarCollapseIcon,
  TagIcon,
  TrashArchiveIcon,
  TreeCanopyIcon,
  UserCheckIcon,
} from './Icons';
import { ModalDialog } from './ModalDialog';
import { ThemeSwitcher } from './ThemeSwitcher';

export type AdminNavKey =
  | 'dashboard'
  | 'villages'
  | 'blocks'
  | 'gardens'
  | 'garden-overview'
  | 'garden-trees'
  | 'garden-notes'
  | 'garden-harvest'
  | 'actors'
  | 'actors-petani'
  | 'varieties'
  | 'trees'
  | 'tree-measurements'
  | 'products'
  | 'activities'
  | 'act-fertilization'
  | 'act-spraying'
  | 'act-flowering-fruit'
  | 'harvest'
  | 'harvest-seasons'
  | 'harvest-sessions'
  | 'harvest-sales'
  | 'harvest-reports'
  | 'admin'
  | 'admin-users'
  | 'admin-orgs'
  | 'admin-roles'
  | 'qrCodes'
  | 'admin-audit'
  | 'admin-sync'
  | 'admin-trash'
  | 'monitoring';

export interface ActiveGardenContext {
  id: string;
  name: string;
  gardenCode?: string | null;
  locationLabel?: string | null;
}

interface AdminLayoutProps {
  activePage: AdminNavKey;
  breadcrumbTitle: string;
  activeGarden?: ActiveGardenContext | null;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

type SidebarGroupId = 'territory' | 'trees' | 'activities' | 'harvest' | 'system' | 'garden-context';

interface SidebarLeafItem {
  key: AdminNavKey;
  matchKeys?: AdminNavKey[];
  label: string;
  path: string;
}

interface SidebarGroup {
  id: SidebarGroupId;
  title: string;
  items: SidebarLeafItem[];
}

interface WorkspaceShellContextValue {
  syncPageChrome: (
    activePage: AdminNavKey,
    breadcrumbTitle: string,
    activeGarden?: ActiveGardenContext | null,
  ) => void;
}

const WorkspaceShellContext = createContext<WorkspaceShellContextValue | null>(null);

const SIDEBAR_COLLAPSE_STORAGE_KEY = 'durian_farm_sidebar_collapsed';
const SIDEBAR_ACCORDION_STORAGE_KEY = 'durian_farm_sidebar_open_groups_v1';
const SIDEBAR_SCROLL_STORAGE_KEY = 'durian_farm_sidebar_scroll_v1';

function loadStoredOpenGroups(): Record<SidebarGroupId, boolean> {
  const defaults: Record<SidebarGroupId, boolean> = {
    territory: true,
    trees: true,
    activities: false,
    harvest: false,
    system: false,
    'garden-context': true,
  };
  if (typeof window === 'undefined') {
    return defaults;
  }
  try {
    const raw = window.localStorage.getItem(SIDEBAR_ACCORDION_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<SidebarGroupId, boolean>>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

function renderNavIcon(key: AdminNavKey) {
  switch (key) {
    case 'dashboard':
      return <DashboardIcon size={17} />;
    case 'monitoring':
      return <CloudSunIcon size={17} />;
    case 'villages':
      return <MapPinIcon size={17} />;
    case 'blocks':
      return <LayersIcon size={17} />;
    case 'gardens':
    case 'garden-overview':
      return <GardenPlotIcon size={17} />;
    case 'garden-trees':
      return <TreeCanopyIcon size={17} />;
    case 'garden-notes':
      return <ClipboardLeafIcon size={17} />;
    case 'garden-harvest':
      return <HarvestScaleIcon size={17} />;
    case 'actors':
    case 'actors-petani':
      return <UserCheckIcon size={17} />;
    case 'varieties':
      return <TagIcon size={17} />;
    case 'trees':
      return <TreeCanopyIcon size={17} />;
    case 'tree-measurements':
      return <RulerIcon size={17} />;
    case 'products':
      return <PackageBoxIcon size={17} />;
    case 'activities':
    case 'act-fertilization':
      return <ClipboardLeafIcon size={17} />;
    case 'act-spraying':
      return <DropletSprayIcon size={17} />;
    case 'act-flowering-fruit':
      return <FlowerFruitIcon size={17} />;
    case 'harvest-seasons':
      return <CalendarRangeIcon size={17} />;
    case 'harvest':
    case 'harvest-sessions':
    case 'harvest-sales':
    case 'harvest-reports':
      return <HarvestScaleIcon size={17} />;
    case 'admin':
    case 'admin-users':
    case 'admin-orgs':
    case 'admin-roles':
      return <ShieldCheckIcon size={17} />;
    case 'qrCodes':
      return <QrGridIcon size={17} />;
    case 'admin-audit':
      return <FileAuditIcon size={17} />;
    case 'admin-sync':
      return <RefreshIcon size={17} />;
    case 'admin-trash':
      return <TrashArchiveIcon size={17} />;
  }
}

function isItemActive(item: SidebarLeafItem, activePage: AdminNavKey): boolean {
  if (item.key === activePage) return true;
  return Boolean(item.matchKeys?.includes(activePage));
}

function isPlainLeftClick(e: MouseEvent<HTMLAnchorElement>): boolean {
  return e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
}

interface WorkspaceShellProps {
  initialActivePage?: AdminNavKey;
  initialBreadcrumbTitle?: string;
  onNavigate: (path: string) => void;
  children: ReactNode;
}

/**
 * Persistent Authenticated Shell per PRD_WEB_UI_NAVIGATION_AND_MINOR_IMPROVEMENTS (FR-NAV-01..FR-NAV-15):
 * - Mounted once across authenticated route transitions so the sidebar never remounts or resets scroll.
 * - Independent scroll container on .sidebar-nav with scrollIntoView({ block: 'nearest', behavior: 'instant' })
 *   applied ONLY when an activated route item lies outside the visible sidebar viewport.
 * - Route destinations use semantic <a href> links; group accordions use <button aria-expanded>.
 * - Global topbar holds ONLY mobile drawer toggle, Breadcrumb, and ThemeSwitcher (never entity create buttons).
 */
export function WorkspaceShell({
  initialActivePage = 'dashboard',
  initialBreadcrumbTitle = 'Dashboard',
  onNavigate,
  children,
}: WorkspaceShellProps) {
  const { user, roles, permissions, logout, sessionWarning, extendActiveSession } = useAuth();
  const baseAccordionId = useId();

  const [activePage, setActivePage] = useState<AdminNavKey>(initialActivePage);
  const [breadcrumbTitle, setBreadcrumbTitle] = useState<string>(initialBreadcrumbTitle);
  const [activeGarden, setActiveGarden] = useState<ActiveGardenContext | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === '1';
  });
  const [openGroups, setOpenGroups] = useState<Record<SidebarGroupId, boolean>>(
    loadStoredOpenGroups,
  );
  const [openAdminGroup, setOpenAdminGroup] = useState<SidebarGroupId | null>(null);
  const lastAutoSyncedPageRef = useRef<AdminNavKey | null>(null);
  const [collapsedTooltip, setCollapsedTooltip] = useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);
  const sidebarNavRef = useRef<HTMLElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const sidebarCloseRef = useRef<HTMLButtonElement | null>(null);
  const wasSidebarOpenRef = useRef(false);
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const syncPageChrome = useCallback(
    (
      nextPage: AdminNavKey,
      nextBreadcrumb: string,
      nextGarden?: ActiveGardenContext | null,
    ) => {
      setActivePage((prev) => (prev === nextPage ? prev : nextPage));
      setBreadcrumbTitle((prev) => (prev === nextBreadcrumb ? prev : nextBreadcrumb));
      if (nextGarden !== undefined) {
        setActiveGarden((prev) => {
          if (nextGarden === null) return prev === null ? prev : null;
          if (
            prev &&
            prev.id === nextGarden.id &&
            prev.name === nextGarden.name &&
            prev.gardenCode === nextGarden.gardenCode &&
            prev.locationLabel === nextGarden.locationLabel
          ) {
            return prev;
          }
          return nextGarden;
        });
      }
    },
    [],
  );

  const contextValue = useMemo<WorkspaceShellContextValue>(
    () => ({ syncPageChrome }),
    [syncPageChrome],
  );

  // Update SPA document title on route/breadcrumb change
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `${breadcrumbTitle} | ${env.appName}`;
    }
  }, [breadcrumbTitle]);

  const isSuperAdmin = roles.includes('super_admin');

  const hasPermission = useCallback(
    (perm: string) => isSuperAdmin || permissions.includes(perm),
    [isSuperAdmin, permissions],
  );

  // Role-differentiated sidebar mapping:
  // - Super Admin: UNCHANGED full 5-group administrative navigation
  // - Petani: 5 clean destinations per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN §5.1:
  //   Dashboard (direct top), Kebun, Pohon, Aktivitas/Perawatan, Panen + contextual active garden group.
  const petaniPrimaryLinks: SidebarLeafItem[] = useMemo(() => {
    if (isSuperAdmin) return [];
    const links: SidebarLeafItem[] = [];
    if (hasPermission('territory.view')) {
      links.push({
        key: 'gardens',
        matchKeys: ['garden-overview'],
        label: 'Kebun',
        path: ROUTES.gardens,
      });
    }
    if (hasPermission('trees.view')) {
      links.push({
        key: 'trees',
        matchKeys: ['garden-trees', 'tree-measurements'],
        label: 'Pohon',
        path: ROUTES.trees,
      });
    }
    if (hasPermission('activities.view')) {
      links.push({
        key: 'activities',
        matchKeys: ['garden-notes', 'act-fertilization', 'act-spraying', 'act-flowering-fruit'],
        label: 'Aktivitas/Perawatan',
        path: ROUTES.activities,
      });
    }
    if (hasPermission('harvest.view') || hasPermission('reports.view') || hasPermission('sales.view')) {
      links.push({
        key: 'harvest',
        matchKeys: [
          'harvest-seasons',
          'harvest-sessions',
          'harvest-sales',
          'harvest-reports',
        ],
        label: 'Panen',
        path: ROUTES.harvest,
      });
    }
    return links;
  }, [isSuperAdmin, hasPermission, activeGarden]);

  const sidebarGroups: SidebarGroup[] = useMemo(() => {
    const groups: SidebarGroup[] = [];

    if (!isSuperAdmin) {
      if (activeGarden) {
        const gardenBase = ROUTES.gardenDetail(activeGarden.id);
        const contextItems: SidebarLeafItem[] = [
          {
            key: 'garden-overview',
            label: 'Dashboard Kebun',
            path: gardenBase,
          },
        ];
        if (hasPermission('trees.view')) {
          contextItems.push({
            key: 'garden-trees',
            label: 'Pohon Kebun',
            path: `${gardenBase}?tab=trees`,
          });
        }
        if (hasPermission('activities.view')) {
          contextItems.push({
            key: 'garden-notes',
            label: 'Catatan Kebun',
            path: `${gardenBase}?tab=notes`,
          });
        }
        if (hasPermission('harvest.view') || hasPermission('reports.view') || hasPermission('sales.view')) {
          contextItems.push({
            key: 'garden-harvest',
            label: 'Panen Kebun',
            path: `${gardenBase}?tab=harvest`,
          });
        }

        groups.push({
          id: 'garden-context',
          title: `Kebun Aktif: ${activeGarden.name}`,
          items: contextItems,
        });
      }

      return groups;
    }

    // SUPER ADMIN — Four task-oriented groups per PRD_ADMIN_WORKSPACE_UX_REDESIGN (FR-AUX-12)
    // & ADMIN_WORKSPACE_UX_DESIGN_SPEC §2.1:
    // 1. Wilayah & Kebun: Wilayah (tab Desa & Blok), Kebun
    const territoryItems: SidebarLeafItem[] = [];
    if (hasPermission('territory.view')) {
      territoryItems.push(
        {
          key: 'villages',
          matchKeys: ['blocks'],
          label: 'Wilayah',
          path: ROUTES.villages,
        },
        {
          key: 'gardens',
          matchKeys: ['garden-overview'],
          label: 'Kebun',
          path: ROUTES.gardens,
        },
      );
    }
    if (territoryItems.length > 0) {
      groups.push({
        id: 'territory',
        title: 'Wilayah & Kebun',
        items: territoryItems,
      });
    }

    // 2. Pohon & Perawatan: Pohon (Daftar & Pengukuran), Aktivitas, Varietas, Produk Pertanian, Pusat QR
    const treeCareItems: SidebarLeafItem[] = [];
    if (hasPermission('trees.view') || hasPermission('trees.measure')) {
      treeCareItems.push({
        key: 'trees',
        matchKeys: ['tree-measurements'],
        label: 'Pohon',
        path: ROUTES.trees,
      });
    }
    if (hasPermission('activities.view')) {
      treeCareItems.push({
        key: 'activities',
        matchKeys: ['act-fertilization', 'act-spraying', 'act-flowering-fruit'],
        label: 'Aktivitas',
        path: ROUTES.activities,
      });
    }
    if (hasPermission('varieties.view') || hasPermission('varieties.manage') || hasPermission('trees.view')) {
      treeCareItems.push({ key: 'varieties', label: 'Varietas', path: ROUTES.varieties });
    }
    if (hasPermission('products.view') || hasPermission('activities.view')) {
      treeCareItems.push({
        key: 'products',
        label: 'Produk Pertanian',
        path: ROUTES.products,
      });
    }
    if (hasPermission('trees.view')) {
      treeCareItems.push({
        key: 'qrCodes',
        label: 'Pusat QR',
        path: ROUTES.qrCodes,
      });
    }
    if (treeCareItems.length > 0) {
      groups.push({
        id: 'trees',
        title: 'Pohon & Perawatan',
        items: treeCareItems,
      });
    }

    // 3. Panen: Panen (tab Sesi & Hasil, Penjualan & Revenue, Laporan & Ekspor, Musim Panen)
    const harvestItems: SidebarLeafItem[] = [];
    if (hasPermission('harvest.view') || hasPermission('reports.view') || hasPermission('sales.view')) {
      harvestItems.push({
        key: 'harvest',
        matchKeys: ['harvest-seasons', 'harvest-sessions', 'harvest-sales', 'harvest-reports'],
        label: 'Panen',
        path: ROUTES.harvest,
      });
    }
    if (harvestItems.length > 0) {
      groups.push({
        id: 'harvest',
        title: 'Panen',
        items: harvestItems,
      });
    }

    // 4. Administrasi: Petani, Pengguna & Akses, Audit Log, Log Sinkronisasi, Pusat Data Terhapus
    const adminItems: SidebarLeafItem[] = [];
    if (hasPermission('ownership.view')) {
      adminItems.push({
        key: 'actors-petani',
        matchKeys: ['actors'],
        label: 'Petani',
        path: ROUTES.actors,
      });
    }
    if (
      hasPermission('roles.view') ||
      hasPermission('users.view') ||
      hasPermission('users.manage') ||
      hasPermission('organizations.view')
    ) {
      adminItems.push({
        key: 'admin-roles',
        matchKeys: ['admin', 'admin-users', 'admin-orgs'],
        label: 'Pengguna & Akses',
        path: ROUTES.adminRoles,
      });
    }
    if (hasPermission('audit.view')) {
      adminItems.push({
        key: 'admin-audit',
        label: 'Audit Log',
        path: ROUTES.adminAudit,
      });
    }
    if (hasPermission('audit.view') || (isSuperAdmin && hasPermission('sync.access'))) {
      adminItems.push({
        key: 'admin-sync',
        label: 'Log Sinkronisasi',
        path: ROUTES.adminSync,
      });
    }
    if (isSuperAdmin) {
      adminItems.push({
        key: 'admin-trash',
        label: 'Pusat Data Terhapus',
        path: ROUTES.adminTrash,
      });
    }
    if (adminItems.length > 0) {
      groups.push({
        id: 'system',
        title: 'Administrasi',
        items: adminItems,
      });
    }

    return groups;
  }, [hasPermission, isSuperAdmin, activeGarden]);

  // Restore saved sidebar scroll position once on initial shell mount
  useLayoutEffect(() => {
    const nav = sidebarNavRef.current;
    if (!nav || typeof window === 'undefined') return;
    try {
      const saved = Number(window.sessionStorage.getItem(SIDEBAR_SCROLL_STORAGE_KEY) || 0);
      if (Number.isFinite(saved) && saved > 0) {
        nav.scrollTop = saved;
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  function persistSidebarScroll() {
    const nav = sidebarNavRef.current;
    if (!nav || typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(SIDEBAR_SCROLL_STORAGE_KEY, String(nav.scrollTop));
    } catch {
      // Ignore storage errors
    }
  }

  // Auto-open parent accordion group on route change (exclusive for Super Admin; all closed on Dashboard)
  useLayoutEffect(() => {
    const activeGroup = sidebarGroups.find((g) =>
      g.items.some((it) => isItemActive(it, activePage)),
    );

    if (isSuperAdmin) {
      if (lastAutoSyncedPageRef.current !== activePage) {
        lastAutoSyncedPageRef.current = activePage;
        setOpenAdminGroup(activePage === 'dashboard' ? null : (activeGroup?.id ?? null));
      }
    } else if (activeGroup && !openGroups[activeGroup.id]) {
      setOpenGroups((prev) => {
        if (prev[activeGroup.id]) return prev;
        const next = { ...prev, [activeGroup.id]: true };
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(SIDEBAR_ACCORDION_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Ignore storage errors
          }
        }
        return next;
      });
      return;
    }

    const nav = sidebarNavRef.current;
    if (!nav) return;
    const activeLink = nav.querySelector<HTMLElement>('[aria-current="page"]');
    if (!activeLink) return;

    const navRect = nav.getBoundingClientRect();
    const itemRect = activeLink.getBoundingClientRect();
    if (navRect.height > 0 && (itemRect.top < navRect.top || itemRect.bottom > navRect.bottom)) {
      activeLink.scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior });
      persistSidebarScroll();
    }
  }, [activePage, sidebarGroups, openGroups, isSuperAdmin]);

  function toggleGroup(id: SidebarGroupId) {
    if (isSuperAdmin) {
      setOpenAdminGroup((prev) => (prev === id ? null : id));
      return;
    }
    setOpenGroups((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SIDEBAR_ACCORDION_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }

  function showCollapsedTooltip(el: HTMLElement, label: string) {
    if (!sidebarCollapsed) return;
    const rect = el.getBoundingClientRect();
    setCollapsedTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  }

  function hideCollapsedTooltip() {
    setCollapsedTooltip(null);
  }

  useEffect(() => {
    if (!collapsedTooltip) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setCollapsedTooltip(null);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [collapsedTooltip]);

  function toggleDesktopCollapse() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, next ? '1' : '0');
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }

  function handleRouteLinkClick(e: MouseEvent<HTMLAnchorElement>, path: string) {
    if (!isPlainLeftClick(e)) {
      return;
    }
    e.preventDefault();
    persistSidebarScroll();
    const wasDrawerOpen = sidebarOpen;
    setSidebarOpen(false);
    onNavigate(path);
    if (wasDrawerOpen && typeof document !== 'undefined') {
      requestAnimationFrame(() => {
        document.getElementById('workspace-main')?.focus({ preventScroll: true });
      });
    }
  }

  // Escape closes mobile drawer & manage drawer focus
  useEffect(() => {
    if (sidebarOpen) {
      wasSidebarOpenRef.current = true;
      requestAnimationFrame(() => {
        sidebarCloseRef.current?.focus();
      });
      function handleKeyDown(e: KeyboardEvent) {
        if (e.key === 'Escape') {
          setSidebarOpen(false);
          requestAnimationFrame(() => {
            menuToggleRef.current?.focus();
          });
        }
      }
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    } else if (wasSidebarOpenRef.current) {
      wasSidebarOpenRef.current = false;
    }
  }, [sidebarOpen]);

  async function confirmLogout() {
    setLoggingOut(true);
    try {
      await logout();
      onNavigate(ROUTES.login);
    } finally {
      setLoggingOut(false);
      setShowLogoutDialog(false);
    }
  }

  const portalSubtitle = isSuperAdmin ? 'Super Admin' : 'Petani';

  const primaryRoleLabel = roles[0] ? formatRoleLabel(roles[0]) : portalSubtitle;
  const userInitial = (user?.name?.trim()?.[0] ?? 'D').toUpperCase();
  const layoutClassName = sidebarCollapsed ? 'admin-layout is-collapsed' : 'admin-layout';
  const isDashboardActive = activePage === 'dashboard';

  return (
    <WorkspaceShellContext.Provider value={contextValue}>
      <div className={layoutClassName}>
        <a href="#workspace-main" className="skip-link">
          Langsung ke konten utama
        </a>

        <div
          className={sidebarOpen ? 'sidebar-scrim is-open' : 'sidebar-scrim'}
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />

        <aside
          id="admin-sidebar-nav"
          className={sidebarOpen ? 'admin-sidebar is-open' : 'admin-sidebar'}
          aria-label="Portal perkebunan"
        >
          <div className="sidebar-header">
            <a
              href={ROUTES.landing}
              className="brand"
              onClick={(e) => handleRouteLinkClick(e, ROUTES.landing)}
            >
              <span className="brand-mark">
                <LeafMarkIcon size={18} />
              </span>
              {!sidebarCollapsed && (
                <span className="brand-copy">
                  <span className="brand-name">{env.appName}</span>
                  <span className="brand-sub">{portalSubtitle}</span>
                </span>
              )}
              {sidebarCollapsed && <span className="sr-only">{env.appName}</span>}
            </a>
            <button
              type="button"
              className="sidebar-icon-btn sidebar-collapse-btn"
              aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
              onClick={toggleDesktopCollapse}
            >
              <SidebarCollapseIcon size={17} collapsed={sidebarCollapsed} />
            </button>
            <button
              ref={sidebarCloseRef}
              type="button"
              className="sidebar-icon-btn sidebar-close"
              aria-label="Tutup menu"
              onClick={() => {
                setSidebarOpen(false);
                requestAnimationFrame(() => {
                  menuToggleRef.current?.focus();
                });
              }}
            >
              <CloseXIcon size={18} />
            </button>
          </div>

          <nav
            ref={sidebarNavRef}
            className="sidebar-nav"
            aria-label="Menu utama"
            onScroll={persistSidebarScroll}
          >
            {/* Direct top-level link: Dashboard */}
            <div className="sidebar-direct-top">
              <a
                href={ROUTES.dashboard}
                className={isDashboardActive ? 'sidebar-item is-active' : 'sidebar-item'}
                aria-current={isDashboardActive ? 'page' : undefined}
                aria-label={sidebarCollapsed ? 'Dashboard' : undefined}
                onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, 'Dashboard')}
                onMouseLeave={hideCollapsedTooltip}
                onFocus={(e) => showCollapsedTooltip(e.currentTarget, 'Dashboard')}
                onBlur={hideCollapsedTooltip}
                onClick={(e) => handleRouteLinkClick(e, ROUTES.dashboard)}
              >
                <span className="sidebar-item-icon">
                  <DashboardIcon size={17} />
                </span>
                {!sidebarCollapsed && <span className="sidebar-item-label">Dashboard</span>}
                {sidebarCollapsed && <span className="sr-only">Dashboard</span>}
              </a>
              {!isSuperAdmin && petaniPrimaryLinks.length > 0 && (
                <ul className="sidebar-list" style={{ marginTop: 4 }}>
                  {petaniPrimaryLinks.map((item) => {
                    const isActive = isItemActive(item, activePage);
                    return (
                      <li key={item.key}>
                        <a
                          href={item.path}
                          className={isActive ? 'sidebar-item is-active' : 'sidebar-item'}
                          aria-current={isActive ? 'page' : undefined}
                          aria-label={sidebarCollapsed ? item.label : undefined}
                          onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
                          onMouseLeave={hideCollapsedTooltip}
                          onFocus={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
                          onBlur={hideCollapsedTooltip}
                          onClick={(e) => handleRouteLinkClick(e, item.path)}
                        >
                          <span className="sidebar-item-icon">{renderNavIcon(item.key)}</span>
                          {!sidebarCollapsed && (
                            <span className="sidebar-item-label">{item.label}</span>
                          )}
                          {sidebarCollapsed && <span className="sr-only">{item.label}</span>}
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Accessible Accordion Groups (exclusive for Super Admin) */}
            {sidebarGroups.map((group) => {
              const isExpanded = isSuperAdmin
                ? openAdminGroup === group.id
                : openGroups[group.id];
              const hasActiveChild = group.items.some((it) => isItemActive(it, activePage));
              const panelId = `${baseAccordionId}-group-${group.id}`;

              if (sidebarCollapsed) {
                return (
                  <div key={group.id} className="sidebar-group sidebar-group--collapsed">
                    <div
                      className="sidebar-collapsed-sep"
                      role="separator"
                      aria-label={group.title}
                    />
                    <ul className="sidebar-list">
                      {group.items.map((item) => {
                        const isActive = isItemActive(item, activePage);
                        return (
                          <li key={item.key}>
                            <a
                              href={item.path}
                              className={isActive ? 'sidebar-item is-active' : 'sidebar-item'}
                              aria-current={isActive ? 'page' : undefined}
                              aria-label={item.label}
                              onMouseEnter={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
                              onMouseLeave={hideCollapsedTooltip}
                              onFocus={(e) => showCollapsedTooltip(e.currentTarget, item.label)}
                              onBlur={hideCollapsedTooltip}
                              onClick={(e) => handleRouteLinkClick(e, item.path)}
                            >
                              <span className="sidebar-item-icon">{renderNavIcon(item.key)}</span>
                              <span className="sr-only">{item.label}</span>
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              }

              return (
                <div key={group.id} className="sidebar-group">
                  <button
                    type="button"
                    className={
                      hasActiveChild && !isExpanded
                        ? 'sidebar-accordion-trigger has-active-child'
                        : 'sidebar-accordion-trigger'
                    }
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => toggleGroup(group.id)}
                  >
                    <span className="sidebar-accordion-label">
                      <span>{group.title}</span>
                      {hasActiveChild && !isExpanded && (
                        <>
                          <span className="sidebar-active-dot" aria-hidden="true" />
                          <span className="sr-only">(berisi halaman aktif)</span>
                        </>
                      )}
                    </span>
                    <span
                      className={isExpanded ? 'sidebar-chevron is-open' : 'sidebar-chevron'}
                      aria-hidden="true"
                    >
                      <ChevronDownIcon size={14} />
                    </span>
                  </button>

                  <ul id={panelId} className="sidebar-list sidebar-sublist" hidden={!isExpanded}>
                    {group.items.map((item) => {
                      const isActive = isItemActive(item, activePage);
                      return (
                        <li key={item.key}>
                          <a
                            href={item.path}
                            className={isActive ? 'sidebar-item is-active' : 'sidebar-item'}
                            aria-current={isActive ? 'page' : undefined}
                            onClick={(e) => handleRouteLinkClick(e, item.path)}
                          >
                            <span className="sidebar-item-icon">{renderNavIcon(item.key)}</span>
                            <span className="sidebar-item-label">{item.label}</span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>

          <div className="sidebar-footer">
            <a
              href={ROUTES.landing}
              className="sidebar-utility-link"
              onClick={(e) => handleRouteLinkClick(e, ROUTES.landing)}
            >
              <GlobeHomeIcon size={16} />
              {!sidebarCollapsed && <span>Halaman Publik</span>}
              {sidebarCollapsed && <span className="sr-only">Halaman Publik</span>}
            </a>

            <div className="sidebar-account">
              {!sidebarCollapsed ? (
                <>
                  <span className="sidebar-avatar" aria-hidden="true">
                    {userInitial}
                  </span>
                  <div className="sidebar-account-meta">
                    <span className="sidebar-account-name">{user?.name || 'Pengguna'}</span>
                    <span className="sidebar-account-role">{primaryRoleLabel}</span>
                  </div>
                  <button
                    type="button"
                    className="sidebar-icon-btn sidebar-logout-btn"
                    title="Keluar dari akun"
                    aria-label="Keluar dari akun"
                    onClick={() => setShowLogoutDialog(true)}
                  >
                    <LogOutIcon size={16} />
                    <span className="sidebar-logout-label">Keluar</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="sidebar-icon-btn sidebar-logout-btn"
                  title="Keluar dari akun"
                  aria-label="Keluar dari akun"
                  onClick={() => setShowLogoutDialog(true)}
                >
                  <LogOutIcon size={17} />
                </button>
              )}
            </div>
          </div>
          {sidebarCollapsed && collapsedTooltip && (
            <div
              className="sidebar-floating-tooltip"
              style={{ top: collapsedTooltip.top, left: collapsedTooltip.left }}
              aria-hidden="true"
            >
              {collapsedTooltip.label}
            </div>
          )}
        </aside>

        <div className="admin-main-col" inert={sidebarOpen || undefined}>
          <header className="admin-topbar">
            <div className="topbar-left">
              <button
                ref={menuToggleRef}
                type="button"
                className="btn btn-secondary sidebar-toggle"
                aria-label="Buka menu"
                aria-expanded={sidebarOpen}
                aria-controls="admin-sidebar-nav"
                onClick={() => setSidebarOpen(true)}
              >
                <MenuBarsIcon size={17} />
                <span>Menu</span>
              </button>
              <nav aria-label="Breadcrumb">
                <p className="breadcrumb">
                  <a
                    href={ROUTES.dashboard}
                    className="breadcrumb-root"
                    onClick={(e) => handleRouteLinkClick(e, ROUTES.dashboard)}
                  >
                    Dashboard
                  </a>
                  {breadcrumbTitle !== 'Dashboard' && (
                    <>
                      <span className="breadcrumb-sep" aria-hidden="true">
                        /
                      </span>
                      <strong>{breadcrumbTitle}</strong>
                    </>
                  )}
                </p>
              </nav>
            </div>

            <div className="topbar-right">
              <ThemeSwitcher />
            </div>
          </header>

          <main id="workspace-main" className="admin-content" tabIndex={-1}>
            {sessionWarning && (
              <div
                className="alert-box alert-box--info session-warning-banner"
                role="status"
                aria-live="polite"
                style={{ marginBottom: 16 }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 12,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                  }}
                >
                  <span>
                    {sessionWarning.kind === 'daily'
                      ? `Batas sesi login harian akan berakhir pada pukul 23.59 WIB (${Math.floor(
                          sessionWarning.remainingSeconds / 60,
                        )}:${String(sessionWarning.remainingSeconds % 60).padStart(
                          2,
                          '0',
                        )} tersisa). Simpan pekerjaan Anda; setelah itu Anda perlu masuk kembali dengan email dan kata sandi.`
                      : `Sesi aktif Anda akan berakhir dalam ${Math.floor(
                          sessionWarning.remainingSeconds / 60,
                        )}:${String(sessionWarning.remainingSeconds % 60).padStart(
                          2,
                          '0',
                        )} karena tidak ada aktivitas.`}
                  </span>
                  {sessionWarning.kind === 'idle' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={extendActiveSession}
                    >
                      Lanjutkan sesi
                    </button>
                  )}
                </div>
              </div>
            )}
            {children}
          </main>
        </div>

        <ModalDialog
          open={showLogoutDialog}
          titleId="logout-dialog-title"
          onClose={() => setShowLogoutDialog(false)}
          busy={loggingOut}
        >
          <h2 id="logout-dialog-title">Keluar dari {env.appName}?</h2>
          <p className="text-body text-secondary">
            Sesi aktif dan status login harian pada semua tab browser ini akan diakhiri. Anda perlu
            memasukkan email dan kata sandi lagi untuk masuk kembali.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              autoFocus
              disabled={loggingOut}
              onClick={() => setShowLogoutDialog(false)}
            >
              Batal
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={loggingOut}
              onClick={() => void confirmLogout()}
            >
              {loggingOut ? 'Keluar…' : 'Keluar'}
            </button>
          </div>
        </ModalDialog>
      </div>
    </WorkspaceShellContext.Provider>
  );
}

/**
 * Page wrapper that syncs active sidebar key & breadcrumb title to the persistent
 * <WorkspaceShell> without remounting the sidebar or placing create buttons in the global topbar.
 */
export function AdminLayout({
  activePage,
  breadcrumbTitle,
  activeGarden,
  onNavigate,
  children,
}: AdminLayoutProps) {
  const shell = useContext(WorkspaceShellContext);

  useLayoutEffect(() => {
    shell?.syncPageChrome(activePage, breadcrumbTitle, activeGarden);
  }, [shell, activePage, breadcrumbTitle, activeGarden]);

  if (shell) {
    return <>{children}</>;
  }

  return (
    <WorkspaceShell
      initialActivePage={activePage}
      initialBreadcrumbTitle={breadcrumbTitle}
      onNavigate={onNavigate}
    >
      {children}
    </WorkspaceShell>
  );
}
