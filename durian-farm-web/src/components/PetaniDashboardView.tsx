import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ROUTES } from '../router';
import type { GardenItem, SyncBootstrapPayload } from '../types/api';
import {
  describeRoleScope,
  formatAreaM2,
  formatDateId,
  formatGardenNumber,
  formatNumberId,
} from '../utils/format';
import { JUST_REGISTERED_SESSION_KEY } from '../pages/RegisterPage';
import { AddGardenWizardModal } from './AddGardenWizardModal';
import { AdminLayout } from './AdminLayout';
import { RefreshIcon } from './Icons';

interface PetaniDashboardViewProps {
  onNavigate: (path: string) => void;
}

type PersonalSyncState = 'no_permission' | 'idle' | 'syncing' | 'success' | 'error';

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum tersedia';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateId(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateId(iso)}, ${hh}.${mm}`;
}

/**
 * Garden-centric Petani global Dashboard per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN v0.2 (§6.1 & §6.4):
 * - Displays Kebun Saya so Petani can choose a garden to open Dashboard Kebun.
 * - Does NOT display global weather (weather lives inside Dashboard Kebun for the selected garden).
 * - Displays honest personal sync status gated strictly by backend `sync.access` permission.
 */
export function PetaniDashboardView({ onNavigate }: PetaniDashboardViewProps) {
  const { user, roles, permissions } = useAuth();
  const canManageGardens =
    permissions.includes('gardens.manage') || permissions.includes('territory.manage');
  const hasSyncAccess = permissions.includes('sync.access');

  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedAt, setLoadedAt] = useState<string | null>(null);
  const [showAddGarden, setShowAddGarden] = useState(false);
  const [accountCreatedNotice, setAccountCreatedNotice] = useState(false);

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

  const loadGardens = useCallback(async (isRefresh = false, signal?: AbortSignal) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await apiClient.gardens({ per_page: 100 }, signal);
      if (!signal?.aborted) {
        setGardens(res?.items ?? []);
        setLoadedAt(new Date().toISOString());
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (err instanceof ApiError && err.status === 401) return;
      if (!signal?.aborted) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Daftar kebun belum dapat dimuat. Periksa koneksi Anda lalu coba lagi.',
        );
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadGardens(false, controller.signal);
    return () => controller.abort();
  }, [loadGardens]);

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

  const filteredGardens = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return gardens;
    return gardens.filter((g) => {
      const hay = [
        g.name,
        g.garden_code,
        g.block?.name,
        g.block?.village?.name,
        g.address,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [gardens, search]);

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

      {/* Header Konteks Dashboard Petani */}
      <header className="workspace-hero" aria-labelledby="petani-dashboard-heading">
        <div>
          <p className="section-kicker">
            {user?.organization?.name ? `${user.organization.name} • Petani` : 'Petani'}
          </p>
          <h1 id="petani-dashboard-heading" className="workspace-hero-title">
            Halo{user?.name ? `, ${user.name}` : ''}
          </h1>
          <p className="workspace-hero-sub">
            {describeRoleScope(roles)}
            {loadedAt ? ` • Dimuat ${formatDateTimeId(loadedAt)}` : ''}
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={refreshing || loading}
            onClick={() => void loadGardens(true)}
          >
            <RefreshIcon size={15} />
            <span>{refreshing ? 'Memperbarui…' : 'Perbarui'}</span>
          </button>
          {canManageGardens && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowAddGarden(true)}
            >
              Daftarkan kebun
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="alert-box alert-box--error" role="alert">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadGardens(true)}
            >
              Coba muat ulang
            </button>
          </div>
        </div>
      )}

      {/* Kebun Saya — Pilih kebun untuk membuka Dashboard Kebun */}
      <section className="card" aria-labelledby="petani-gardens-heading">
        <div className="page-header-row">
          <div>
            <h2 id="petani-gardens-heading" className="panel-heading" style={{ margin: 0 }}>
              Kebun Saya
            </h2>
            <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
              Pilih kebun untuk membuka Dashboard Kebun (cuaca, info kebun, pohon, catatan kebun,
              dan panen).
            </p>
          </div>

          {gardens.length > 3 && (
            <div className="search-form" role="search">
              <label htmlFor="petani-dashboard-garden-search" className="sr-only">
                Cari kebun saya
              </label>
              <input
                id="petani-dashboard-garden-search"
                type="search"
                className="field-input search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau nomor kebun…"
              />
            </div>
          )}
        </div>

        {loading ? (
          <div role="status" aria-live="polite" style={{ marginTop: 18, display: 'grid', gap: 10 }}>
            <span className="skeleton-line" style={{ maxWidth: 260 }} />
            <span className="skeleton-line" style={{ maxWidth: 420 }} />
            <p className="text-sm text-secondary">Memuat daftar kebun Anda…</p>
          </div>
        ) : gardens.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 18 }}>
            <strong>Belum ada kebun dalam cakupan akun Anda</strong>
            <p>
              Daftarkan kebun pertama Anda dengan memilih desa, blok, nama kebun, dan nomor kebun.
            </p>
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearch('')}
              >
                Bersihkan pencarian
              </button>
            </div>
          </div>
        ) : (
          <div className="petani-garden-grid" style={{ marginTop: 18 }}>
            {filteredGardens.map((g) => {
              const totalTrees = g.trees_count ?? 0;
              const activeTrees = g.active_trees_count;
              const inactiveTrees = g.inactive_trees_count;
              return (
                <article key={g.id} className="petani-garden-card">
                  <div className="petani-garden-card-head">
                    <div style={{ minWidth: 0 }}>
                      <h3 className="petani-garden-card-title">{g.name}</h3>
                      <p className="text-sm text-secondary" style={{ marginTop: 2 }}>
                        {g.block?.village?.name ?? 'Desa belum tercatat'} →{' '}
                        {g.block?.name ?? 'Blok belum tercatat'}
                      </p>
                    </div>
                    {g.garden_code && (
                      <span className="status-badge">
                        <span>No. {formatGardenNumber(g.garden_code)}</span>
                      </span>
                    )}
                  </div>

                  <dl className="petani-garden-meta">
                    <div>
                      <dt className="meta-tile-label">Luas kebun</dt>
                      <dd className="petani-garden-meta-val">
                        {formatAreaM2(g.area_m2, g.area_hectares, 'Belum tercatat')}
                      </dd>
                    </div>
                    <div>
                      <dt className="meta-tile-label">Populasi pohon</dt>
                      <dd className="petani-garden-meta-val">
                        {formatNumberId(totalTrees)} pohon
                        {activeTrees != null && inactiveTrees != null && totalTrees > 0 ? (
                          <span className="text-sm text-secondary" style={{ fontWeight: 400 }}>
                            {' '}
                            ({formatNumberId(activeTrees)} aktif)
                          </span>
                        ) : null}
                      </dd>
                    </div>
                  </dl>

                  <div className="petani-garden-card-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onNavigate(ROUTES.gardenDetail(g.id))}
                    >
                      Buka kebun
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Status Sinkronisasi Personal — hanya cakupan akun/kebun Petani, tanpa log global */}
      <section className="sync-panel" aria-labelledby="petani-personal-sync-heading">
        <div style={{ display: 'grid', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 id="petani-personal-sync-heading" className="panel-heading" style={{ margin: 0 }}>
              Sinkronisasi Data Akun
            </h2>
            {syncState === 'no_permission' && (
              <span className="status-badge">
                <span>Izin belum aktif</span>
              </span>
            )}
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
                <span>Berhasil tersinkron</span>
              </span>
            )}
            {syncState === 'error' && (
              <span className="status-badge status-badge--error">
                <span>Gagal sinkronisasi</span>
              </span>
            )}
          </div>

          <p className="text-sm text-secondary">
            {syncState === 'no_permission'
              ? syncError ||
                'Izin sinkronisasi (sync.access) belum aktif pada akun ini. Data tetap tersimpan langsung saat Anda terhubung.'
              : syncState === 'error'
                ? syncError || 'Sinkronisasi gagal. Tekan Sinkronkan sekarang untuk mencoba lagi.'
                : syncState === 'success' && lastSyncInfo
                  ? `Sinkron terakhir: ${formatDateTimeId(lastSyncInfo.serverTime)} • ${formatNumberId(lastSyncInfo.gardensCount)} kebun & ${formatNumberId(lastSyncInfo.treesCount)} pohon dalam cakupan akun Anda.`
                  : 'Sinkronisasi dibatasi hanya pada kebun dan pohon dalam cakupan akun Anda.'}
          </p>
        </div>

        <div className="sync-panel-stats">
          {hasSyncAccess && (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={syncState === 'syncing'}
              onClick={() => void handlePersonalSync()}
            >
              <RefreshIcon size={15} />
              <span>{syncState === 'syncing' ? 'Menyinkronkan…' : 'Sinkronkan sekarang'}</span>
            </button>
          )}
        </div>
      </section>

      <AddGardenWizardModal
        open={showAddGarden}
        onClose={() => setShowAddGarden(false)}
        onCreated={() => {
          setAccountCreatedNotice(false);
          void loadGardens(true);
        }}
        onViewGarden={(gardenId) => onNavigate(ROUTES.gardenDetail(gardenId))}
      />
    </AdminLayout>
  );
}
