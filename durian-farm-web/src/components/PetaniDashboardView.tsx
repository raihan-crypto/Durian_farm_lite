import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ROUTES } from '../router';
import {
  extractGrossRevenueIdr,
  type ActivityRecordItem,
  type DashboardSummary,
  type GardenItem,
  type SyncBootstrapPayload,
  type TreeItem,
} from '../types/api';
import {
  formatDateId,
  formatNumberId,
  resolveAreaM2,
} from '../utils/format';
import { JUST_REGISTERED_SESSION_KEY } from '../pages/RegisterPage';
import { AddGardenWizardModal } from './AddGardenWizardModal';
import { AdminLayout } from './AdminLayout';
import { AlertTriangleIcon, RefreshIcon } from './Icons';
import {
  PetaniGardenCard,
  PetaniSummaryCards,
  readLastOpenedGarden,
} from './PetaniSharedCards';

interface PetaniDashboardViewProps {
  onNavigate: (path: string) => void;
}

type PersonalSyncState = 'no_permission' | 'idle' | 'syncing' | 'success' | 'error';
type ActivityKind = 'fertilization' | 'spraying' | 'flowering' | 'fruit_development';

interface RecentActivityEntry {
  key: string;
  kindLabel: string;
  date: string | null;
  sortTime: number;
  gardenId: string | null;
  gardenName: string;
  treeId: string;
  treeLabel: string | null;
}

interface IncompleteReminder {
  key: string;
  title: string;
  detail: string;
  actionLabel: string;
  targetPath: string;
}

const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  fertilization: 'Pemupukan',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan buah',
};

const ACTIVITY_KINDS: ActivityKind[] = [
  'fertilization',
  'spraying',
  'flowering',
  'fruit_development',
];

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum tersedia';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateId(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateId(iso)}, ${hh}.${mm}`;
}

/**
 * Global Dashboard Petani per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN (§6.1) &
 * WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC (§3.1):
 * - No personal "Halo, ..." greeting.
 * - 5 summary cards in Petani scope: Jumlah kebun, Luas total (m²), Jumlah pohon,
 *   Panen (toggle kg/butir without conversion), Revenue bruto (dari penjualan confirmed;
 *   "Belum tersedia" bila belum ada transaksi terkonfirmasi atau tanpa izin sales.view).
 * - "Lanjutkan kebun terakhir" (max 1 card, hidden when no valid history).
 * - "Perlu dilengkapi" (ONLY from verified loaded incomplete garden/tree data; never from API errors).
 * - "Aktivitas terbaru" lintas kebun (date, type, origin garden; opens in garden context).
 * - "Kebun" using shared clickable PetaniGardenCard (no garden number, area or tree population).
 * - No global weather; honest personal sync status gated strictly by backend `sync.access`.
 */
export function PetaniDashboardView({ onNavigate }: PetaniDashboardViewProps) {
  const { user, permissions } = useAuth();
  const canManageGardens =
    permissions.includes('gardens.manage') || permissions.includes('territory.manage');
  const canViewTrees = permissions.includes('trees.view');
  const canManageTrees = permissions.includes('trees.manage');
  const canViewActivities = permissions.includes('activities.view');
  const canViewSales = permissions.includes('sales.view');
  const hasSyncAccess = permissions.includes('sync.access');

  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [gardensLoaded, setGardensLoaded] = useState(false);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddGarden, setShowAddGarden] = useState(false);
  const [accountCreatedNotice, setAccountCreatedNotice] = useState(false);
  const [gardenCreatedNotice, setGardenCreatedNotice] = useState(false);

  // Scoped trees for verified "Perlu dilengkapi" tree reminders (independent of primary metrics)
  const [scopedTrees, setScopedTrees] = useState<TreeItem[]>([]);
  const [treesLoadedOk, setTreesLoadedOk] = useState(false);

  // Cross-garden "Aktivitas terbaru" (independent loading/error state per Design Spec §3.1)
  const [recentActivities, setRecentActivities] = useState<RecentActivityEntry[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  // Personal sync state (honest, never simulated before server confirms)
  const [syncState, setSyncState] = useState<PersonalSyncState>(() =>
    hasSyncAccess ? 'idle' : 'no_permission',
  );
  const [lastSyncInfo, setLastSyncInfo] = useState<{
    serverTime: string;
    gardensCount: number;
    treesCount: number;
  } | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    setSyncState((prev) => {
      if (!hasSyncAccess) return 'no_permission';
      return prev === 'no_permission' ? 'idle' : prev;
    });
  }, [hasSyncAccess]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flag = window.sessionStorage.getItem(JUST_REGISTERED_SESSION_KEY);
    if (flag) {
      setAccountCreatedNotice(true);
      window.sessionStorage.removeItem(JUST_REGISTERED_SESSION_KEY);
    }
  }, []);

  const loadActivities = useCallback(
    async (gardenLookup: Map<string, string>, signal?: AbortSignal) => {
      if (!canViewActivities) {
        setRecentActivities([]);
        setActivitiesError(null);
        return;
      }
      setActivitiesLoading(true);
      setActivitiesError(null);

      try {
        const [careSettled, ...legacySettled] = await Promise.allSettled([
          apiClient.careActivities({ per_page: 5 }, signal).then((res) => res?.items ?? []),
          ...ACTIVITY_KINDS.map((kind) =>
            apiClient
              .activities(kind, { per_page: 5 }, signal)
              .then((res) => ({ kind, items: res?.items ?? [] })),
          ),
        ]);
        if (signal?.aborted) return;

        const careOk = careSettled.status === 'fulfilled';
        const fulfilled = legacySettled.filter(
          (
            r,
          ): r is PromiseFulfilledResult<{ kind: ActivityKind; items: ActivityRecordItem[] }> =>
            r.status === 'fulfilled',
        );

        if (!careOk && fulfilled.length === 0) {
          setRecentActivities([]);
          setActivitiesError('Aktivitas terbaru belum dapat dimuat.');
          return;
        }

        const merged: RecentActivityEntry[] = [];
        const careTypeLabels: Record<string, string> = {
          watering: 'Penyiraman',
          fertilization: 'Pemupukan',
          pruning: 'Pruning',
        };
        if (careOk) {
          for (const item of careSettled.value) {
            const rawDate = item.activity_date || null;
            const parsedTime = rawDate ? Date.parse(rawDate) : 0;
            const gId = item.garden_id ?? item.garden?.id ?? item.tree?.garden_id ?? null;
            const gName =
              item.garden?.name ||
              item.tree?.garden_name ||
              (gId ? gardenLookup.get(gId) : null) ||
              'Kebun';

            merged.push({
              key: `care-${item.id}`,
              kindLabel: careTypeLabels[item.activity_type ?? ''] ?? 'Perawatan',
              date: rawDate,
              sortTime: Number.isFinite(parsedTime) ? parsedTime : 0,
              gardenId: gId,
              gardenName: gName,
              treeId: item.tree_id ?? '',
              treeLabel:
                item.target_type === 'garden'
                  ? 'Per kebun'
                  : item.tree?.tree_name || item.tree?.tree_code || null,
            });
          }
        }

        for (const { value } of fulfilled) {
          for (const item of value.items) {
            const rawDate = item.activity_date || item.flowering_date || item.observation_date || null;
            const parsedTime = rawDate ? Date.parse(rawDate) : 0;
            const gId = item.tree?.garden_id ?? item.tree?.garden?.id ?? null;
            const gName =
              item.tree?.garden_name ||
              item.tree?.garden?.name ||
              (gId ? gardenLookup.get(gId) : null) ||
              'Kebun';

            merged.push({
              key: `${value.kind}-${item.id}`,
              kindLabel: ACTIVITY_KIND_LABELS[value.kind],
              date: rawDate,
              sortTime: Number.isFinite(parsedTime) ? parsedTime : 0,
              gardenId: gId,
              gardenName: gName,
              treeId: item.tree_id ?? '',
              treeLabel: item.tree?.tree_name || item.tree?.tree_code || null,
            });
          }
        }

        merged.sort((a, b) => b.sortTime - a.sortTime);
        setRecentActivities(merged.slice(0, 5));
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setActivitiesError('Aktivitas terbaru belum dapat dimuat.');
        }
      } finally {
        if (!signal?.aborted) {
          setActivitiesLoading(false);
        }
      }
    },
    [canViewActivities],
  );

  const loadDashboard = useCallback(
    async (isRefresh = false, signal?: AbortSignal) => {
      if (!isRefresh) {
        setLoading(true);
      }
      setError(null);

      try {
        const [gardensRes, summaryRes, treesRes] = await Promise.all([
          apiClient.gardens({ per_page: 100 }, signal),
          apiClient.dashboardSummary({ fresh: isRefresh, signal }).catch(() => null),
          canViewTrees && canManageTrees
            ? apiClient
                .trees({ per_page: 50 }, signal)
                .then((res) => ({ ok: true as const, items: res?.items ?? [] }))
                .catch(() => ({ ok: false as const, items: [] as TreeItem[] }))
            : Promise.resolve({ ok: false as const, items: [] as TreeItem[] }),
        ]);

        if (!signal?.aborted) {
          const loadedGardens = gardensRes?.items ?? [];
          setGardens(loadedGardens);
          setGardensLoaded(true);
          setSummary(summaryRes);
          setScopedTrees(treesRes.items);
          setTreesLoadedOk(treesRes.ok);

          const lookup = new Map(loadedGardens.map((g) => [g.id, g.name]));
          void loadActivities(lookup, signal);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) return;
        if (!signal?.aborted) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Data dashboard belum dapat dimuat. Periksa koneksi Anda lalu coba lagi.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [canViewTrees, canManageTrees, loadActivities],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDashboard(false, controller.signal);
    return () => controller.abort();
  }, [loadDashboard]);

  async function handlePersonalSync() {
    if (!hasSyncAccess) {
      setSyncState('no_permission');
      return;
    }
    setSyncState('syncing');
    setSyncError(null);
    try {
      const snapshot: SyncBootstrapPayload = await apiClient.syncBootstrap();
      setLastSyncInfo({
        serverTime: snapshot.server_time,
        gardensCount: snapshot.gardens?.length ?? 0,
        treesCount: snapshot.trees?.length ?? 0,
      });
      setSyncState('success');
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setSyncState('no_permission');
        setSyncError('Server menolak sinkronisasi: izin sync.access belum aktif pada akun ini.');
      } else {
        setSyncState('error');
        setSyncError(
          err instanceof ApiError
            ? err.message
            : 'Sinkronisasi gagal karena kendala koneksi. Data Anda tetap aman; silakan coba lagi.',
        );
      }
    }
  }

  const gardenNameMap = useMemo(
    () => new Map(gardens.map((g) => [g.id, g.name])),
    [gardens],
  );

  // "Lanjutkan kebun terakhir" — max 1 card, strictly validated against current accessible gardens
  const lastOpenedGarden = useMemo(() => {
    if (!gardensLoaded || gardens.length === 0) return null;
    const lastId = readLastOpenedGarden(user?.id);
    if (!lastId) return null;
    return gardens.find((g) => g.id === lastId) ?? null;
  }, [gardens, gardensLoaded, user?.id]);

  // "Perlu dilengkapi" — strictly derived from verified loaded data, never from API failures
  const incompleteReminders = useMemo<IncompleteReminder[]>(() => {
    const list: IncompleteReminder[] = [];

    if (gardensLoaded && !error && canManageGardens) {
      for (const g of gardens) {
        if (!g.block_id) {
          list.push({
            key: `garden-${g.id}`,
            title: g.name,
            detail: 'Lokasi belum lengkap (Provinsi, Kabupaten/Kota, Kecamatan, Desa, Blok & luas m²)',
            actionLabel: 'Lengkapi data',
            targetPath: `${ROUTES.gardenDetail(g.id)}?complete=1`,
          });
        } else {
          const missingArea = resolveAreaM2(g.area_m2, g.area_hectares) == null;
          const missingLocation = !g.address?.trim() && !g.description?.trim();
          if (missingArea || missingLocation) {
            const parts: string[] = [];
            if (missingArea) parts.push('luas kebun (m²)');
            if (missingLocation) parts.push('patokan/deskripsi');
            list.push({
              key: `garden-${g.id}`,
              title: g.name,
              detail: `Belum diisi: ${parts.join(' & ')}`,
              actionLabel: 'Lengkapi info kebun',
              targetPath: `${ROUTES.gardenDetail(g.id)}?tab=info&complete=1`,
            });
          }
        }
        if (list.length >= 3) break;
      }
    }

    if (treesLoadedOk && canManageTrees) {
      for (const t of scopedTrees) {
        const missingPlanting = !t.planted_at && t.planting_age_months == null;
        if (missingPlanting) {
          const fallbackLabel = t.tree_identity_number || t.tree_code;
          const displayTitle = t.tree_name?.trim() || `Pohon ${fallbackLabel}`;
          const originGarden = t.garden?.name || gardenNameMap.get(t.garden_id) || 'Kebun';
          list.push({
            key: `tree-${t.id}`,
            title: displayTitle,
            detail: `${originGarden} · Data tanam belum lengkap (tanggal tanam/umur belum diisi)`,
            actionLabel: 'Lengkapi data pohon',
            targetPath: `${ROUTES.treeDetail(t.id)}?complete=1`,
          });
        }
        if (list.length >= 5) break;
      }
    }

    return list;
  }, [
    gardensLoaded,
    error,
    canManageGardens,
    gardens,
    treesLoadedOk,
    canManageTrees,
    scopedTrees,
    gardenNameMap,
  ]);

  const filteredGardens = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return gardens;
    return gardens.filter((g) => {
      const hay = [g.name, g.block?.name, g.block?.village?.name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [gardens, search]);

  const gardensCount = summary?.territory?.gardens_count ?? gardens.length;
  const totalAreaM2 = useMemo(() => {
    if (
      typeof summary?.territory?.total_area_m2 === 'number' &&
      Number.isFinite(summary.territory.total_area_m2) &&
      summary.territory.total_area_m2 > 0
    ) {
      return summary.territory.total_area_m2;
    }
    const summed = gardens.reduce((acc, g) => {
      const m2 = resolveAreaM2(g.area_m2, g.area_hectares);
      return acc + (m2 ?? 0);
    }, 0);
    return summed > 0 ? summed : null;
  }, [summary, gardens]);

  const totalTreesCount = useMemo(() => {
    if (typeof summary?.territory?.trees_count === 'number') {
      return summary.territory.trees_count;
    }
    return gardens.reduce((acc, g) => acc + (g.trees_count ?? 0), 0);
  }, [summary, gardens]);

  const harvestWeightKg =
    typeof summary?.harvest_totals?.total_weight_kg === 'number'
      ? summary.harvest_totals.total_weight_kg
      : typeof summary?.harvest?.total_weight_kg === 'number'
        ? summary.harvest.total_weight_kg
        : 0;

  const harvestFruitCount =
    typeof summary?.harvest_totals?.total_fruits === 'number'
      ? summary.harvest_totals.total_fruits
      : typeof summary?.harvest?.total_fruits === 'number'
        ? summary.harvest.total_fruits
        : 0;

  return (
    <AdminLayout
      activePage="dashboard"
      breadcrumbTitle="Dashboard Petani"
      activeGarden={null}
      onNavigate={onNavigate}
    >
      {accountCreatedNotice && (
        <div className="alert-box alert-box--info" role="status">
          <span>
            Akun berhasil dibuat. Langkah berikutnya adalah mendaftarkan kebun pertama Anda.
          </span>
        </div>
      )}

      {gardenCreatedNotice && (
        <div className="alert-box alert-box--success" role="status">
          <span>
            Kebun berhasil dibuat. Lengkapi lokasi, blok, dan luas kebun melalui Lengkapi data.
          </span>
        </div>
      )}

      <h1 className="sr-only">Dashboard Petani</h1>

      {error && (
        <div className="alert-box alert-box--error" role="alert">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadDashboard(true)}
            >
              Coba muat ulang
            </button>
          </div>
        </div>
      )}

      {/* 1. Ringkasan — 5 Kartu Ringkasan Utama Scope Petani */}
      <PetaniSummaryCards
        gardensValue={`${formatNumberId(gardensCount)} kebun`}
        totalAreaM2={totalAreaM2}
        treesCount={totalTreesCount}
        harvestWeightKg={harvestWeightKg}
        harvestFruitCount={harvestFruitCount}
        revenueIdr={canViewSales ? extractGrossRevenueIdr(summary) : null}
        loading={loading}
        ariaLabel="Ringkasan kebun dan panen Petani"
      />

      {/* 2. Tindakan yang perlu dilakukan — hanya tampil bila ada data kebun/pohon terverifikasi belum lengkap */}
      {!loading && incompleteReminders.length > 0 && (
        <section
          className="card petani-reminder-section"
          aria-labelledby="petani-reminders-heading"
        >
          <div className="petani-reminder-heading-row">
            <div className="petani-reminder-title-group">
              <span className="petani-reminder-alert-icon" aria-hidden="true">
                <AlertTriangleIcon size={16} />
              </span>
              <h2 id="petani-reminders-heading" className="panel-heading" style={{ margin: 0 }}>
                Perlu dilengkapi
              </h2>
            </div>
            <span className="status-badge status-badge--warning">
              <AlertTriangleIcon size={13} />
              <span>Perlu tindakan</span>
            </span>
            <span
              className="petani-reminder-count"
              aria-label={`${incompleteReminders.length} data perlu dilengkapi`}
            >
              {formatNumberId(incompleteReminders.length)} item
            </span>
          </div>
          <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
            Selesaikan kelengkapan data kebun atau pohon berikut langsung pada objek terkait.
          </p>
          <div className="petani-list-stack" style={{ marginTop: 14 }}>
            {incompleteReminders.map((rem) => (
              <div key={rem.key} className="petani-reminder-row">
                <div className="petani-activity-row-main">
                  <strong>{rem.title}</strong>
                  <span className="text-sm text-secondary">{rem.detail}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => onNavigate(rem.targetPath)}
                >
                  {rem.actionLabel}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 3. Akses ke kebun — Lanjutkan kebun terakhir (maks 1 kartu) + Daftar Kebun */}
      {!loading && lastOpenedGarden && (
        <section className="card" aria-labelledby="petani-last-garden-heading">
          <h2 id="petani-last-garden-heading" className="panel-heading" style={{ margin: 0 }}>
            Lanjutkan kebun terakhir
          </h2>
          <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
            Kembali ke kebun yang terakhir Anda buka.
          </p>
          <div className="petani-last-garden-wrap" style={{ marginTop: 14 }}>
            <PetaniGardenCard
              garden={lastOpenedGarden}
              onOpen={(gardenId) => onNavigate(ROUTES.gardenDetail(gardenId))}
            />
          </div>
        </section>
      )}

      {/* Kebun — Kartu seragam, klik kartu membuka Dashboard Kebun */}
      <section className="card" aria-labelledby="petani-gardens-heading">
        <div className="page-header-row">
          <div>
            <h2 id="petani-gardens-heading" className="panel-heading" style={{ margin: 0 }}>
              Kebun
            </h2>
            <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
              Pilih kartu kebun untuk membuka Dashboard Kebun.
            </p>
          </div>

          <div className="page-header-actions">
            {gardens.length > 3 && (
              <div className="search-form" role="search">
                <label htmlFor="petani-dashboard-garden-search" className="sr-only">
                  Cari kebun
                </label>
                <input
                  id="petani-dashboard-garden-search"
                  type="search"
                  className="field-input search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama kebun, desa, atau blok…"
                />
              </div>
            )}
            {canManageGardens && gardens.length > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-compact"
                onClick={() => setShowAddGarden(true)}
              >
                Daftarkan kebun
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div role="status" aria-live="polite" style={{ marginTop: 18, display: 'grid', gap: 10 }}>
            <span className="skeleton-line" style={{ maxWidth: 260 }} />
            <span className="skeleton-line" style={{ maxWidth: 420 }} />
            <p className="text-sm text-secondary">Memuat daftar kebun Anda…</p>
          </div>
        ) : gardens.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 18 }}>
            <strong>Belum ada kebun terdaftar</strong>
            <p>Daftarkan kebun pertama Anda dengan mengisi nama kebun.</p>
            {canManageGardens && (
              <div style={{ marginTop: 14 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowAddGarden(true)}
                >
                  Daftarkan kebun
                </button>
              </div>
            )}
          </div>
        ) : filteredGardens.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 18 }}>
            <strong>Tidak ada kebun yang cocok dengan pencarian</strong>
            <p>Coba kata kunci lain atau bersihkan pencarian untuk melihat seluruh kebun Anda.</p>
            <div style={{ marginTop: 12 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSearch('')}>
                Bersihkan pencarian
              </button>
            </div>
          </div>
        ) : (
          <div className="petani-garden-grid" style={{ marginTop: 18 }}>
            {filteredGardens.map((g) => (
              <PetaniGardenCard
                key={g.id}
                garden={g}
                onOpen={(gardenId) => onNavigate(ROUTES.gardenDetail(gardenId))}
              />
            ))}
          </div>
        )}
      </section>

      {/* 4. Aktivitas terbaru lintas kebun (error terisolasi; disembunyikan jika kosong) */}
      {canViewActivities &&
        (activitiesLoading || Boolean(activitiesError) || recentActivities.length > 0) && (
          <section className="card" aria-labelledby="petani-recent-activities-heading">
            <h2
              id="petani-recent-activities-heading"
              className="panel-heading"
              style={{ margin: 0 }}
            >
              Aktivitas terbaru
            </h2>
            <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
              Catatan terbaru lintas kebun dalam cakupan akun Anda.
            </p>

            {activitiesLoading ? (
              <div
                role="status"
                aria-live="polite"
                style={{ marginTop: 14, display: 'grid', gap: 8 }}
              >
                <span className="skeleton-line" style={{ maxWidth: 240 }} />
                <span className="skeleton-line" style={{ maxWidth: 340 }} />
              </div>
            ) : activitiesError ? (
              <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 14 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                  <span>{activitiesError}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => void loadActivities(gardenNameMap)}
                  >
                    Coba lagi
                  </button>
                </div>
              </div>
            ) : (
              <div className="petani-list-stack" style={{ marginTop: 14 }}>
                {recentActivities.map((act) => {
                  const targetPath = act.gardenId
                    ? `${ROUTES.gardenDetail(act.gardenId)}?tab=notes`
                    : ROUTES.treeDetail(act.treeId);
                  return (
                    <button
                      key={act.key}
                      type="button"
                      className="petani-activity-row-btn"
                      onClick={() => onNavigate(targetPath)}
                    >
                      <div className="petani-activity-row-main">
                        <strong>{act.kindLabel}</strong>
                        <span className="text-sm text-secondary">
                          {act.gardenName}
                          {act.treeLabel ? ` · ${act.treeLabel}` : ''}
                        </span>
                      </div>
                      <span className="text-sm text-secondary tabular-nums">
                        {formatDateId(act.date)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

      {/* Status Sinkronisasi Personal — hanya tampil saat izin sync.access aktif dan ada aksi nyata */}
      {hasSyncAccess && (
        <section className="sync-panel" aria-labelledby="petani-personal-sync-heading">
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 id="petani-personal-sync-heading" className="panel-heading" style={{ margin: 0 }}>
                Sinkronisasi Data Akun
              </h2>
              {syncState === 'idle' && (
                <span className="status-badge status-badge--info">
                  <span>Siap disinkronkan</span>
                </span>
              )}
              {syncState === 'syncing' && (
                <span className="status-badge status-badge--warning">
                  <span>Sedang menyinkronkan…</span>
                </span>
              )}
              {syncState === 'success' && (
                <span className="status-badge status-badge--success">
                  <span aria-hidden="true">✓</span>
                  <span>Berhasil tersinkron</span>
                </span>
              )}
              {syncState === 'error' && (
                <span className="status-badge status-badge--error">
                  <span aria-hidden="true">!</span>
                  <span>Gagal sinkronisasi</span>
                </span>
              )}
            </div>

            <p className="text-sm text-secondary">
              {syncState === 'error'
                ? syncError || 'Sinkronisasi gagal. Tekan Sinkronkan sekarang untuk mencoba lagi.'
                : syncState === 'success' && lastSyncInfo
                  ? `Sinkron terakhir: ${formatDateTimeId(lastSyncInfo.serverTime)} • ${formatNumberId(lastSyncInfo.gardensCount)} kebun & ${formatNumberId(lastSyncInfo.treesCount)} pohon dalam cakupan akun Anda.`
                  : 'Sinkronisasi dibatasi hanya pada kebun dan pohon dalam cakupan akun Anda.'}
            </p>
          </div>

          <div className="sync-panel-stats">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={syncState === 'syncing'}
              onClick={() => void handlePersonalSync()}
            >
              <RefreshIcon size={15} />
              <span>{syncState === 'syncing' ? 'Menyinkronkan…' : 'Sinkronkan sekarang'}</span>
            </button>
          </div>
        </section>
      )}

      <AddGardenWizardModal
        open={showAddGarden}
        onClose={() => setShowAddGarden(false)}
        onCreated={() => {
          setAccountCreatedNotice(false);
          setGardenCreatedNotice(true);
          void loadDashboard(true);
        }}
      />
    </AdminLayout>
  );
}
