import { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AdminLayout, WorkspaceShell } from './components/AdminLayout';
import { ActivitiesPage } from './pages/ActivitiesPage';
import { ActorsPage } from './pages/ActorsPage';
import { AdminPage } from './pages/AdminPage';
import { BlockDetailPage } from './pages/BlockDetailPage';
import { BlocksPage } from './pages/BlocksPage';
import { DashboardPage } from './pages/DashboardPage';
import { GardenDetailPage } from './pages/GardenDetailPage';
import { GardensPage } from './pages/GardensPage';
import { HarvestPage } from './pages/HarvestPage';
import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/LoginPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { ProductsPage } from './pages/ProductsPage';
import { QrCodesPage } from './pages/QrCodesPage';
import { RegisterPage } from './pages/RegisterPage';
import { TreeDetailPage } from './pages/TreeDetailPage';
import { TreesPage } from './pages/TreesPage';
import { VarietiesPage } from './pages/VarietiesPage';
import { VillageDetailPage } from './pages/VillageDetailPage';
import { VillagesPage } from './pages/VillagesPage';
import {
  isProtectedWorkspaceRoute,
  isSuperAdminOnlyRoute,
  parseRoute,
  resolveEffectiveRoute,
  ROUTES,
  routeToPath,
  type AppRoute,
} from './router';
import { ThemeProvider } from './theme/ThemeContext';

function readCurrentRoute(): AppRoute {
  if (typeof window === 'undefined') {
    return { page: 'landing', qrToken: null };
  }
  return parseRoute(window.location.pathname, window.location.search);
}

function readCurrentSearch(): string {
  if (typeof window === 'undefined') {
    return '';
  }
  return window.location.search;
}

function renderWorkspacePage(
  effectiveRoute: AppRoute,
  searchQuery: string,
  isSuperAdmin: boolean,
  navigate: (path: string, replace?: boolean) => void,
) {
  if (isSuperAdminOnlyRoute(effectiveRoute) && !isSuperAdmin) {
    return (
      <AdminLayout
        activePage="dashboard"
        breadcrumbTitle="Akses Ditolak"
        onNavigate={navigate}
      >
        <section className="card" role="alert" aria-labelledby="forbidden-page-title">
          <span className="status-badge status-badge--error" style={{ justifySelf: 'start' }}>
            <span aria-hidden="true">!</span>
            <span>Akses terbatas</span>
          </span>
          <h1 id="forbidden-page-title" className="page-title" style={{ marginTop: 10 }}>
            Halaman ini hanya untuk Super Admin
          </h1>
          <p className="text-body text-secondary" style={{ marginTop: 6, maxWidth: '60ch' }}>
            Pengelolaan master Desa, Blok, Petani, Varietas Durian, dan administrasi sistem hanya
            tersedia bagi Super Admin. Silakan kembali ke Dashboard atau Kebun Saya.
          </p>
          <div className="row-actions" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(ROUTES.dashboard)}
            >
              Kembali ke Dashboard
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate(ROUTES.gardens)}
            >
              Buka Kebun Saya
            </button>
          </div>
        </section>
      </AdminLayout>
    );
  }

  switch (effectiveRoute.page) {
    case 'dashboard':
      return <DashboardPage onNavigate={navigate} />;
    case 'villages':
      return <VillagesPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'villageDetail':
      return (
        <VillageDetailPage
          villageId={effectiveRoute.villageId}
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'blocks':
      return <BlocksPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'blockDetail':
      return (
        <BlockDetailPage
          blockId={effectiveRoute.blockId}
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'gardens':
      return <GardensPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'gardenDetail':
      return (
        <GardenDetailPage
          gardenId={effectiveRoute.gardenId}
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'trees':
      return <TreesPage mode="trees" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'treeMeasurements':
      return <TreesPage mode="measurements" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'treeDetail':
      return (
        <TreeDetailPage
          treeId={effectiveRoute.treeId}
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'qrCodes':
      return <QrCodesPage onNavigate={navigate} />;
    case 'varieties':
      return <VarietiesPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'products':
      return <ProductsPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'activities':
      return <ActivitiesPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'activityFertilization':
      return (
        <ActivitiesPage
          fixedMode="fertilization"
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'activitySpraying':
      return (
        <ActivitiesPage fixedMode="spraying" searchQuery={searchQuery} onNavigate={navigate} />
      );
    case 'activityFloweringFruit':
      return (
        <ActivitiesPage
          fixedMode="flowering_fruit"
          searchQuery={searchQuery}
          onNavigate={navigate}
        />
      );
    case 'harvest':
      return <HarvestPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'harvestSeasons':
      return <HarvestPage fixedView="seasons" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'harvestSessions':
      return <HarvestPage fixedView="sessions" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'actors':
    case 'legacyWorkers':
      return <ActorsPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'admin':
      return <AdminPage searchQuery={searchQuery} onNavigate={navigate} />;
    case 'adminRoles':
      return <AdminPage fixedMode="roles" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'adminAudit':
      return <AdminPage fixedMode="audit" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'adminSync':
      return <AdminPage fixedMode="sync" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'adminTrash':
      return <AdminPage fixedMode="trash" searchQuery={searchQuery} onNavigate={navigate} />;
    case 'monitoring':
      return <MonitoringPage onNavigate={navigate} />;
    default:
      return <DashboardPage onNavigate={navigate} />;
  }
}

function AppRouter() {
  const {
    user,
    roles,
    loading,
    returnPath,
    setReturnPath,
    recordNavigationActivity,
  } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const [route, setRoute] = useState<AppRoute>(readCurrentRoute);
  const [searchQuery, setSearchQuery] = useState<string>(readCurrentSearch);

  const navigate = useCallback(
    (path: string, replace = false) => {
      if (typeof window === 'undefined') {
        return;
      }
      const targetUrl = new URL(path, window.location.origin);
      const nextPathWithSearch = `${targetUrl.pathname}${targetUrl.search}`;
      const currentPathWithSearch = `${window.location.pathname}${window.location.search}`;

      if (nextPathWithSearch !== currentPathWithSearch) {
        if (replace) {
          window.history.replaceState(null, '', nextPathWithSearch);
        } else {
          window.history.pushState(null, '', nextPathWithSearch);
          if (user) {
            recordNavigationActivity();
          }
        }
      }
      setRoute(parseRoute(targetUrl.pathname, targetUrl.search));
      setSearchQuery(targetUrl.search);
    },
    [user, recordNavigationActivity],
  );

  useEffect(() => {
    function handlePopState() {
      setRoute(readCurrentRoute());
      setSearchQuery(readCurrentSearch());
      if (user) {
        recordNavigationActivity();
      }
    }
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [user, recordNavigationActivity]);

  const effectiveRoute = resolveEffectiveRoute(route, Boolean(user));

  useEffect(() => {
    if (loading) {
      return;
    }
    if (!user && isProtectedWorkspaceRoute(route)) {
      const targetReturn = `${routeToPath(route)}${searchQuery}`;
      setReturnPath(targetReturn);
    }
    if (user && (route.page === 'login' || route.page === 'register') && returnPath) {
      const destination = returnPath;
      setReturnPath(null);
      navigate(destination, true);
      return;
    }
    if (route.page === 'legacyWorkers' && Boolean(user)) {
      navigate(ROUTES.actors, true);
      return;
    }
    const desiredPath = routeToPath(effectiveRoute);
    const currentPath = routeToPath(route);
    if (desiredPath !== currentPath) {
      navigate(desiredPath, true);
    }
  }, [effectiveRoute, route, searchQuery, loading, user, returnPath, setReturnPath, navigate]);

  if (loading && route.page !== 'landing') {
    return (
      <main className="auth-page">
        <div className="auth-main">
          <div className="card auth-card" role="status" aria-live="polite">
            <p className="text-body text-secondary">Memeriksa sesi masuk Anda…</p>
          </div>
        </div>
      </main>
    );
  }

  if (effectiveRoute.page === 'login') {
    return <LoginPage onNavigate={navigate} />;
  }

  if (effectiveRoute.page === 'register') {
    return <RegisterPage onNavigate={navigate} />;
  }

  if (effectiveRoute.page === 'landing' || !isProtectedWorkspaceRoute(effectiveRoute)) {
    return (
      <LandingPage
        initialQrToken={effectiveRoute.page === 'landing' ? effectiveRoute.qrToken : null}
        isFocusedQrView={effectiveRoute.page === 'landing' && Boolean(effectiveRoute.qrToken)}
        onNavigate={navigate}
      />
    );
  }

  // Persistent WorkspaceShell stays mounted across all authenticated route changes
  return (
    <WorkspaceShell onNavigate={navigate}>
      {renderWorkspacePage(effectiveRoute, searchQuery, isSuperAdmin, navigate)}
    </WorkspaceShell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ThemeProvider>
  );
}
