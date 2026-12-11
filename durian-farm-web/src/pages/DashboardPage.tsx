import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AddGardenWizardModal } from '../components/AddGardenWizardModal';
import { AdminLayout } from '../components/AdminLayout';
import { CloudSunIcon, RefreshIcon } from '../components/Icons';
import { PetaniDashboardView } from '../components/PetaniDashboardView';
import { ROUTES } from '../router';
import {
  normalizeDashboardSummary,
  type GardenItem,
  type NormalizedDashboardSummary,
  type WeatherRecordItem,
} from '../types/api';
import {
  describeRoleScope,
  formatDateId,
  formatDecimalId,
  formatNumberId,
  formatRoleLabel,
} from '../utils/format';
import { JUST_REGISTERED_SESSION_KEY } from './RegisterPage';

interface DashboardPageProps {
  onNavigate: (path: string) => void;
}

type WeatherPanelState = 'loading' | 'needs_selection' | 'available' | 'unavailable' | 'error';

const WEATHER_GARDEN_STORAGE_KEY = 'df_dashboard_weather_garden_id';

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum tersedia';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateId(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateId(iso)}, ${hh}.${mm}`;
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { roles } = useAuth();
  if (!roles.includes('super_admin')) {
    return <PetaniDashboardView onNavigate={onNavigate} />;
  }
  return <SuperAdminDashboardView onNavigate={onNavigate} />;
}

function SuperAdminDashboardView({ onNavigate }: DashboardPageProps) {
  const { user, roles, permissions } = useAuth();
  const [summary, setSummary] = useState<NormalizedDashboardSummary | null>(null);
  const [summaryUpdatedAt, setSummaryUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showAddGarden, setShowAddGarden] = useState(false);
  const [accountCreatedNotice, setAccountCreatedNotice] = useState(false);

  // Isolated Top Weather Panel state (never blocks or breaks main dashboard)
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [selectedWeatherGardenId, setSelectedWeatherGardenId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.sessionStorage.getItem(WEATHER_GARDEN_STORAGE_KEY) ?? '';
  });
  const [weatherState, setWeatherState] = useState<WeatherPanelState>('loading');
  const [weatherRecord, setWeatherRecord] = useState<WeatherRecordItem | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [fetchingLiveWeather, setFetchingLiveWeather] = useState(false);

  const isSuperAdmin = roles.includes('super_admin');
  const isOwnerRole = (roles.includes('petani') || roles.includes('owner')) && !isSuperAdmin;

  const hasPerm = useCallback(
    (perm: string) => isSuperAdmin || permissions.includes(perm),
    [isSuperAdmin, permissions],
  );

  const canViewTerritory = hasPerm('territory.view');
  const canManageTerritory = hasPerm('territory.manage');
  const canManageGardens = hasPerm('gardens.manage') || canManageTerritory;
  const canViewTrees = hasPerm('trees.view');
  const canViewHarvest = hasPerm('harvest.view') || hasPerm('reports.view');
  const canViewOwnership = hasPerm('ownership.view');
  const canViewSyncLogs = hasPerm('audit.view') || (isSuperAdmin && hasPerm('sync.access'));

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const flag = window.sessionStorage.getItem(JUST_REGISTERED_SESSION_KEY);
    if (flag) {
      setAccountCreatedNotice(true);
      window.sessionStorage.removeItem(JUST_REGISTERED_SESSION_KEY);
    }
  }, []);

  const fetchSummaryWithRetry = useCallback(async (fresh: boolean, signal?: AbortSignal) => {
    try {
      const data = await apiClient.dashboardSummary({ fresh, signal });
      return normalizeDashboardSummary(data);
    } catch (firstErr) {
      if (firstErr instanceof DOMException && firstErr.name === 'AbortError') {
        throw firstErr;
      }
      if (firstErr instanceof ApiError && (firstErr.status === 401 || firstErr.status === 403)) {
        throw firstErr;
      }
      const retryData = await apiClient.dashboardSummary({ fresh, signal });
      return normalizeDashboardSummary(retryData);
    }
  }, []);

  const loadSummary = useCallback(
    async (fresh = false, signal?: AbortSignal) => {
      if (fresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const normalized = await fetchSummaryWithRetry(fresh, signal);
        if (!signal?.aborted) {
          setSummary(normalized);
          setSummaryUpdatedAt(new Date().toISOString());
          setError(null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) return;
        if (!signal?.aborted) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Koneksi ke server sedang terganggu. Tekan Coba muat ulang untuk memperbarui.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchSummaryWithRetry],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(false, controller.signal);
    return () => controller.abort();
  }, [loadSummary]);

  // Load accessible gardens for explicit weather location selection (never silently guessing when > 1)
  const loadWeatherForGarden = useCallback(async (gardenId: string, signal?: AbortSignal) => {
    setWeatherState('loading');
    setWeatherError(null);
    try {
      const w = await apiClient.weatherLatest(gardenId, signal);
      if (signal?.aborted) return;
      if (!w) {
        setWeatherRecord(null);
        setWeatherState('unavailable');
      } else {
        setWeatherRecord(w);
        setWeatherState('available');
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (signal?.aborted) return;
      if (err instanceof ApiError && err.status === 404) {
        setWeatherRecord(null);
        setWeatherState('unavailable');
      } else {
        setWeatherError(
          err instanceof ApiError
            ? err.message
            : 'Data cuaca gagal dimuat dari layanan cuaca.',
        );
        setWeatherState('error');
      }
    }
  }, []);

  const initWeatherPanel = useCallback(
    async (signal?: AbortSignal) => {
      if (!canViewTerritory) {
        setWeatherState('unavailable');
        return;
      }
      setWeatherState('loading');
      setWeatherError(null);
      try {
        const res = await apiClient.gardens({ per_page: 50 }, signal);
        if (signal?.aborted) return;
        const list = res?.items ?? [];
        setGardens(list);

        if (list.length === 0) {
          setWeatherRecord(null);
          setWeatherState('unavailable');
          return;
        }

        if (list.length === 1) {
          const singleId = list[0].id;
          setSelectedWeatherGardenId(singleId);
          await loadWeatherForGarden(singleId, signal);
          return;
        }

        // Multiple gardens in scope: honor explicit user choice if still valid; never pick silently
        const storedValid = list.find((g) => g.id === selectedWeatherGardenId);
        if (storedValid) {
          await loadWeatherForGarden(storedValid.id, signal);
        } else {
          setSelectedWeatherGardenId('');
          setWeatherRecord(null);
          setWeatherState('needs_selection');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (signal?.aborted) return;
        setWeatherError(
          err instanceof ApiError
            ? err.message
            : 'Gagal memuat daftar lokasi kebun untuk panel cuaca.',
        );
        setWeatherState('error');
      }
    },
    [canViewTerritory, loadWeatherForGarden, selectedWeatherGardenId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void initWeatherPanel(controller.signal);
    return () => controller.abort();
  }, [initWeatherPanel]);

  function handleSelectWeatherGarden(nextId: string) {
    setSelectedWeatherGardenId(nextId);
    if (typeof window !== 'undefined') {
      if (nextId) {
        window.sessionStorage.setItem(WEATHER_GARDEN_STORAGE_KEY, nextId);
      } else {
        window.sessionStorage.removeItem(WEATHER_GARDEN_STORAGE_KEY);
      }
    }
    if (nextId) {
      void loadWeatherForGarden(nextId);
    } else {
      setWeatherRecord(null);
      setWeatherState('needs_selection');
    }
  }

  async function handleTriggerWeatherFetch() {
    if (!selectedWeatherGardenId) return;
    setFetchingLiveWeather(true);
    setWeatherError(null);
    try {
      const fresh = await apiClient.weatherFetch({ garden_id: selectedWeatherGardenId });
      if (fresh) {
        setWeatherRecord(fresh);
        setWeatherState('available');
      } else {
        await loadWeatherForGarden(selectedWeatherGardenId);
      }
    } catch (err) {
      setWeatherError(
        err instanceof ApiError
          ? err.message
          : 'Gagal mengambil cuaca terbaru dari penyedia eksternal.',
      );
      setWeatherState('error');
    } finally {
      setFetchingLiveWeather(false);
    }
  }

  const ownerNeedsFirstGarden =
    isOwnerRole && canManageGardens && summary !== null && summary.territory.gardens === 0;

  const selectedGardenObj = gardens.find((g) => g.id === selectedWeatherGardenId) ?? null;
  const weatherConditionText =
    weatherRecord?.weather_condition || weatherRecord?.condition || null;
  const weatherHumidity =
    weatherRecord?.humidity_percent ?? weatherRecord?.humidity_pct ?? null;
  const weatherTimestamp =
    weatherRecord?.recorded_at || weatherRecord?.fetched_at || weatherRecord?.created_at || null;

  const maxTrendWeight = Math.max(
    1,
    ...(summary?.harvestTrend.map((t) => t.total_weight_kg) ?? [1]),
  );

  // Sync status derivation (Design Spec §5.4 — never assume normal when unavailable)
  const syncStatusObj = summary?.syncStatus ?? null;
  const syncStateInfo: {
    label: string;
    tone: 'success' | 'warning' | 'error' | 'neutral';
    detail: string;
  } = (() => {
    if (loading && !summary) {
      return {
        label: 'Memuat status sinkronisasi…',
        tone: 'neutral',
        detail: 'Memeriksa ringkasan sinkronisasi perangkat lapangan.',
      };
    }
    if (!syncStatusObj) {
      return {
        label: 'Status sinkronisasi belum tersedia',
        tone: 'neutral',
        detail: isSuperAdmin
          ? 'API ringkasan saat ini belum mengembalikan metrik sinkronisasi.'
          : 'Ringkasan antrean sinkronisasi global ditampilkan untuk Super Admin berizin.',
      };
    }
    if (syncStatusObj.failed_count > 0 && syncStatusObj.conflict_count > 0) {
      return {
        label: 'Perlu ditinjau (Gagal & Konflik)',
        tone: 'error',
        detail: `Terdapat ${formatNumberId(syncStatusObj.failed_count)} transaksi gagal dan ${formatNumberId(syncStatusObj.conflict_count)} konflik sinkronisasi.`,
      };
    }
    if (syncStatusObj.failed_count > 0) {
      return {
        label: 'Gagal sebagian — Perlu ditinjau',
        tone: 'error',
        detail: `${formatNumberId(syncStatusObj.failed_count)} transaksi gagal diproses server.`,
      };
    }
    if (syncStatusObj.conflict_count > 0) {
      return {
        label: 'Konflik — Perlu ditinjau',
        tone: 'warning',
        detail: `${formatNumberId(syncStatusObj.conflict_count)} transaksi memiliki konflik data.`,
      };
    }
    return {
      label: 'Normal / Tersinkron',
      tone: 'success',
      detail: `${formatNumberId(syncStatusObj.synced_count)} transaksi lapangan tersinkron tanpa kendala aktif.`,
    };
  })();

  function renderMetricValue(
    isAvailable: boolean | undefined,
    formatted: string,
    unit?: string,
  ) {
    if (loading && !summary) {
      return <span className="skeleton-line" aria-label="Memuat nilai" />;
    }
    if (!summary || isAvailable === false) {
      return <span className="kpi-unit" style={{ marginLeft: 0 }}>Belum tersedia</span>;
    }
    return (
      <>
        {formatted}
        {unit ? <span className="kpi-unit">{unit}</span> : null}
      </>
    );
  }

  return (
    <AdminLayout
      activePage="dashboard"
      breadcrumbTitle="Dashboard"
      onNavigate={onNavigate}
    >
      {accountCreatedNotice && (
        <div className="alert-box alert-box--info" role="status">
          <span>
            Akun berhasil dibuat.{' '}
            {isOwnerRole
              ? 'Langkah berikutnya adalah mendaftarkan kebun pertama Anda.'
              : 'Selamat datang di Dashboard Durian Farm.'}
          </span>
        </div>
      )}

      {/* Header Konteks Dashboard */}
      <header className="workspace-hero" aria-labelledby="dashboard-greeting">
        <div>
          <p className="section-kicker">
            {user?.organization?.name
              ? `${user.organization.name} • ${roles[0] ? formatRoleLabel(roles[0]) : 'Pengguna'}`
              : roles[0]
                ? formatRoleLabel(roles[0])
                : 'Dashboard'}
          </p>
          <h1 id="dashboard-greeting" className="workspace-hero-title">
            Dashboard{user?.name ? ` — ${user.name}` : ''}
          </h1>
          <p className="workspace-hero-sub">
            {describeRoleScope(roles)}
            {summaryUpdatedAt ? ` • Data dimuat ${formatDateTimeId(summaryUpdatedAt)}` : ''}
          </p>
        </div>

        <div className="page-header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={refreshing || loading}
            onClick={() => {
              void loadSummary(true);
              if (selectedWeatherGardenId) {
                void loadWeatherForGarden(selectedWeatherGardenId);
              }
            }}
          >
            <RefreshIcon size={15} />
            <span>{refreshing ? 'Memperbarui…' : 'Perbarui'}</span>
          </button>
        </div>
      </header>

      {/* Error ringkasan utama — mempertahankan nilai lama jika masih valid */}
      {error && (
        <div className="alert-box alert-box--error" role="alert">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>
              {error}
              {summary && summaryUpdatedAt
                ? ` Menampilkan data terakhir pada ${formatDateTimeId(summaryUpdatedAt)}.`
                : ''}
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadSummary(true)}
            >
              Coba muat ulang
            </button>
          </div>
        </div>
      )}

      {/* State khusus Owner tanpa kebun (Design Spec §6) */}
      {ownerNeedsFirstGarden ? (
        <section className="card onboarding-banner" aria-labelledby="owner-onboarding-title">
          <div className="onboarding-banner-body">
            <span className="status-badge status-badge--warning" style={{ justifySelf: 'start' }}>
              <span>Kebun belum didaftarkan</span>
            </span>
            <h2 id="owner-onboarding-title" className="panel-heading" style={{ marginTop: 6 }}>
              Belum ada kebun dalam cakupan akun Anda
            </h2>
            <p className="text-body text-secondary">
              Akun Anda sudah aktif, namun kebun belum didaftarkan. Pilih desa, blok yang
              disetujui, dan nama kebun untuk mulai mengelola pohon serta panen.
            </p>
          </div>
          <div className="onboarding-banner-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowAddGarden(true)}
            >
              Daftarkan kebun
            </button>
          </div>
        </section>
      ) : (
        <>
          {isSuperAdmin ? (
            <>
              {/* 1. PERLU PERHATIAN — Antrean tindak lanjut terverifikasi (Design Spec §3.1) */}
              {(() => {
                const syncIssues =
                  syncStatusObj !== null &&
                  (syncStatusObj.failed_count > 0 || syncStatusObj.conflict_count > 0);
                const incompleteGardens = summary?.territory.incompleteLocationGardens ?? 0;
                const missingPlantingTrees = summary?.territory.treesMissingPlantingData ?? 0;
                const hasAttentionItems =
                  syncIssues || incompleteGardens > 0 || missingPlantingTrees > 0;

                return (
                  <section className="card admin-attention-panel" aria-labelledby="attention-heading">
                    <div className="page-header-row" style={{ marginBottom: hasAttentionItems ? 14 : 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <h2 id="attention-heading" className="panel-heading" style={{ margin: 0 }}>
                          Perlu Perhatian
                        </h2>
                        <span
                          className={
                            syncStateInfo.tone === 'neutral'
                              ? 'status-badge'
                              : `status-badge status-badge--${syncStateInfo.tone}`
                          }
                        >
                          <span>{syncStateInfo.label}</span>
                        </span>
                      </div>
                      {canViewSyncLogs && (
                        <button
                          type="button"
                          className="text-link-btn"
                          onClick={() => onNavigate(ROUTES.adminSync)}
                        >
                          Log Sinkronisasi →
                        </button>
                      )}
                    </div>

                    {loading && !summary ? (
                      <p className="text-sm text-secondary" role="status" style={{ marginTop: 8 }}>
                        Memeriksa antrean tindak lanjut operasional…
                      </p>
                    ) : hasAttentionItems ? (
                      <ul className="attention-list">
                        {syncIssues && (
                          <li className="attention-item attention-item--alert">
                            <div>
                              <strong>Sinkronisasi mobile memerlukan peninjauan</strong>
                              <p className="text-sm text-secondary" style={{ marginTop: 2 }}>
                                {syncStateInfo.detail}
                              </p>
                            </div>
                            {canViewSyncLogs && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-compact"
                                onClick={() => onNavigate(ROUTES.adminSync)}
                              >
                                Tinjau log
                              </button>
                            )}
                          </li>
                        )}
                        {incompleteGardens > 0 && (
                          <li className="attention-item">
                            <div>
                              <strong>
                                {formatNumberId(incompleteGardens)} kebun belum melengkapi lokasi
                              </strong>
                              <p className="text-sm text-secondary" style={{ marginTop: 2 }}>
                                Kebun belum tertaut ke Desa dan Blok operasional.
                              </p>
                            </div>
                            {canViewTerritory && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-compact"
                                onClick={() => onNavigate(ROUTES.gardens)}
                              >
                                Buka Kebun
                              </button>
                            )}
                          </li>
                        )}
                        {missingPlantingTrees > 0 && (
                          <li className="attention-item">
                            <div>
                              <strong>
                                {formatNumberId(missingPlantingTrees)} pohon belum memiliki data tanam
                              </strong>
                              <p className="text-sm text-secondary" style={{ marginTop: 2 }}>
                                Tanggal tanam atau umur awal pohon belum tercatat.
                              </p>
                            </div>
                            {canViewTrees && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-compact"
                                onClick={() => onNavigate(ROUTES.trees)}
                              >
                                Tinjau Pohon
                              </button>
                            )}
                          </li>
                        )}
                      </ul>
                    ) : (
                      <p className="text-sm text-secondary" style={{ marginTop: 6 }}>
                        {syncStateInfo.detail} Tidak ada antrean data kebun atau pohon yang memerlukan tindak lanjut mendesak.
                      </p>
                    )}
                  </section>
                );
              })()}

              {/* 2. RINGKASAN OPERASIONAL — Maksimal 4 kartu inti (Design Spec §3.1) */}
              <section aria-labelledby="core-metrics-heading">
                <div className="territory-panel-head" style={{ marginBottom: 12 }}>
                  <div>
                    <h2 id="core-metrics-heading" className="panel-heading" style={{ margin: 0 }}>
                      Ringkasan Operasional
                    </h2>
                    <p className="text-sm text-secondary">
                      Gambaran inti wilayah, populasi pohon, petani, dan hasil panen dalam cakupan Admin.
                    </p>
                  </div>
                </div>

                <div className="kpi-grid admin-kpi-grid">
                  <article className="kpi-card">
                    <span className="kpi-label">Kebun &amp; Wilayah</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasTerritoryData,
                        formatNumberId(summary?.territory.gardens),
                        'kebun',
                      )}
                    </span>
                    <span className="kpi-sub">
                      {summary?.hasTerritoryData
                        ? `${formatNumberId(summary.territory.villages)} desa • ${formatNumberId(summary.territory.blocks)} blok`
                        : 'Cakupan desa dan blok aktif'}
                    </span>
                    <div className="kpi-links-inline">
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.gardens)}
                      >
                        Kebun →
                      </button>
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.villages)}
                      >
                        Desa →
                      </button>
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.blocks)}
                      >
                        Blok →
                      </button>
                    </div>
                  </article>

                  <article className="kpi-card">
                    <span className="kpi-label">Pohon Durian</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasTerritoryData,
                        formatNumberId(summary?.territory.trees),
                        'pohon',
                      )}
                    </span>
                    <span className="kpi-sub">Populasi pohon dalam cakupan</span>
                    {canViewTrees && (
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.trees)}
                      >
                        Lihat pohon durian →
                      </button>
                    )}
                  </article>

                  <article className="kpi-card">
                    <span className="kpi-label">Petani</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasActorsData,
                        formatNumberId(summary?.actors.owners),
                        'profil',
                      )}
                    </span>
                    <span className="kpi-sub">Profil petani / pemilik terdaftar</span>
                    {canViewOwnership && (
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.actors)}
                      >
                        Lihat data petani →
                      </button>
                    )}
                  </article>

                  <article className="kpi-card">
                    <span className="kpi-label">Hasil Panen</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasHarvestData,
                        formatDecimalId(summary?.harvestTotals.totalWeightKg),
                        'kg',
                      )}
                    </span>
                    <span className="kpi-sub">
                      {summary?.hasHarvestData
                        ? `${formatNumberId(summary.harvestTotals.totalFruits)} buah • seluruh catatan`
                        : 'Periode mengikuti histori panen API'}
                    </span>
                    {canViewHarvest && (
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.harvestSessions)}
                      >
                        Buka sesi panen →
                      </button>
                    )}
                  </article>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* PETANI — Ringkasan Kebun Saya & Metrik Utama (sederhana, tanpa master admin) */}
              <section className="territory-panel" aria-labelledby="petani-summary-heading">
                <div className="territory-panel-head">
                  <div>
                    <h2
                      id="petani-summary-heading"
                      className="panel-heading"
                      style={{ margin: 0 }}
                    >
                      Ringkasan Kebun Saya
                    </h2>
                    <p className="text-sm text-secondary">
                      Ringkasan kebun, populasi pohon, dan hasil panen dalam cakupan akun Anda.
                    </p>
                  </div>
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

                <div className="kpi-grid">
                  <article className="kpi-card">
                    <span className="kpi-label">Kebun Saya</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasTerritoryData,
                        formatNumberId(summary?.territory.gardens),
                        'kebun',
                      )}
                    </span>
                    <button
                      type="button"
                      className="kpi-link"
                      onClick={() => onNavigate(ROUTES.gardens)}
                    >
                      Kelola kebun saya →
                    </button>
                  </article>

                  <article className="kpi-card">
                    <span className="kpi-label">Total Pohon Durian</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasTerritoryData,
                        formatNumberId(summary?.territory.trees),
                        'pohon',
                      )}
                    </span>
                    {canViewTrees ? (
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.trees)}
                      >
                        Lihat pohon durian →
                      </button>
                    ) : (
                      <span className="kpi-sub">Populasi pohon pada kebun Anda</span>
                    )}
                  </article>

                  <article className="kpi-card">
                    <span className="kpi-label">Hasil Panen</span>
                    <span className="kpi-value">
                      {renderMetricValue(
                        summary?.hasHarvestData,
                        formatDecimalId(summary?.harvestTotals.totalWeightKg),
                        'kg',
                      )}
                    </span>
                    <span className="kpi-sub">
                      {summary?.hasHarvestData
                        ? `${formatNumberId(summary.harvestTotals.totalFruits)} buah • Seluruh catatan kebun`
                        : 'Mengikuti catatan panen kebun Anda'}
                    </span>
                    {canViewHarvest && (
                      <button
                        type="button"
                        className="kpi-link"
                        onClick={() => onNavigate(ROUTES.harvestSessions)}
                      >
                        Buka sesi panen →
                      </button>
                    )}
                  </article>
                </div>
              </section>

              {/* PETANI — Jalan Pintas Tugas Rutin */}
              <section className="card" aria-labelledby="petani-routine-heading">
                <div style={{ marginBottom: 12 }}>
                  <h2 id="petani-routine-heading" className="panel-heading" style={{ margin: 0 }}>
                    Tindakan Rutin Kebun
                  </h2>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Akses cepat untuk perawatan pohon, pengukuran pertumbuhan, dan pencatatan panen.
                  </p>
                </div>

                <div className="quick-actions-grid">
                  {hasPerm('activities.view') && (
                    <>
                      <button
                        type="button"
                        className="quick-action-tile"
                        onClick={() => onNavigate(ROUTES.activityFertilization)}
                      >
                        <span className="quick-action-title">Pemupukan</span>
                        <span className="quick-action-sub">Catat jadwal &amp; dosis pupuk</span>
                      </button>
                      <button
                        type="button"
                        className="quick-action-tile"
                        onClick={() => onNavigate(ROUTES.activitySpraying)}
                      >
                        <span className="quick-action-title">Penyemprotan</span>
                        <span className="quick-action-sub">Catat perawatan &amp; proteksi</span>
                      </button>
                    </>
                  )}
                  {(canViewTrees || hasPerm('trees.measure')) && (
                    <button
                      type="button"
                      className="quick-action-tile"
                      onClick={() => onNavigate(ROUTES.treeMeasurements)}
                    >
                      <span className="quick-action-title">Pengukuran Pohon</span>
                      <span className="quick-action-sub">Perbarui tinggi &amp; diameter</span>
                    </button>
                  )}
                  {canViewHarvest && (
                    <button
                      type="button"
                      className="quick-action-tile"
                      onClick={() => onNavigate(ROUTES.harvestSessions)}
                    >
                      <span className="quick-action-title">Sesi Panen</span>
                      <span className="quick-action-sub">Catat buah &amp; berat panen</span>
                    </button>
                  )}
                </div>
              </section>
            </>
          )}

          {/* Rincian Tren Sesi & Catatan Panen Terbaru dalam Scope (PRD Induk §4.6) */}
          {summary && (
            <div className="two-col-grid">
              <section className="card" aria-labelledby="harvest-trend-heading">
                <div className="page-header-row">
                  <div>
                    <h2 id="harvest-trend-heading" className="panel-heading">
                      Tren Berat Panen (Sesi Terbaru)
                    </h2>
                    <p className="panel-sub">
                      Satuan kilogram (kg) dari maksimal 8 sesi panen terbaru dalam cakupan akun.
                    </p>
                  </div>
                  {canViewHarvest && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => onNavigate(ROUTES.harvestSessions)}
                    >
                      Sesi panen →
                    </button>
                  )}
                </div>

                {summary.harvestTrend.length === 0 ? (
                  <div className="empty-state">
                    <strong>Belum ada sesi panen dalam cakupan ini</strong>
                    <p>Tren berat panen per sesi akan tampil setelah sesi dan hasil panen dicatat.</p>
                  </div>
                ) : (
                  <ul className="variety-list">
                    {summary.harvestTrend.map((point) => {
                      const widthPct = Math.max(
                        4,
                        Math.round((point.total_weight_kg / maxTrendWeight) * 100),
                      );
                      return (
                        <li key={point.session_id} className="variety-item">
                          <div className="variety-meta">
                            <span>
                              <strong>
                                {point.harvest_date ? formatDateId(point.harvest_date) : '-'}
                              </strong>
                              {point.garden_name ? (
                                <span className="text-secondary"> — {point.garden_name}</span>
                              ) : (
                                ''
                              )}
                            </span>
                            <strong>
                              {formatDecimalId(point.total_weight_kg)} kg{' '}
                              <span className="text-secondary" style={{ fontWeight: 400 }}>
                                ({formatNumberId(point.total_fruits)} buah)
                              </span>
                            </strong>
                          </div>
                          <div className="bar-track" aria-hidden="true">
                            <div className="bar-fill" style={{ width: `${widthPct}%` }} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="card" aria-labelledby="latest-harvest-heading">
                <div className="page-header-row">
                  <div>
                    <h2 id="latest-harvest-heading" className="panel-heading">
                      Catatan Panen Terbaru
                    </h2>
                    <p className="panel-sub">5 catatan panen terakhir per pohon dalam cakupan.</p>
                  </div>
                  {canViewHarvest && (
                    <button
                      type="button"
                      className="text-link-btn"
                      onClick={() => onNavigate(ROUTES.harvestSessions)}
                    >
                      Lihat di Sesi Panen →
                    </button>
                  )}
                </div>

                {summary.latestHarvests.length === 0 ? (
                  <div className="empty-state">
                    <strong>Belum ada catatan panen terbaru</strong>
                    <p>Catatan panen pohon akan muncul di sini setelah dicatat pada sesi panen.</p>
                  </div>
                ) : (
                  <div className="table-wrap" tabIndex={0} role="region" aria-label="Catatan panen terbaru">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Tanggal</th>
                          <th>Pohon &amp; Kebun</th>
                          <th>Hasil</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summary.latestHarvests.map((h) => (
                          <tr key={h.id}>
                            <td>{h.harvest_date ? formatDateId(h.harvest_date) : '-'}</td>
                            <td>
                              <strong>{h.tree_name || h.tree_code || '-'}</strong>
                              <div className="text-sm text-secondary">
                                {h.garden_name ?? '-'}
                                {h.variety_name ? ` • ${h.variety_name}` : ''}
                              </div>
                            </td>
                            <td>
                              <strong>{formatDecimalId(h.total_weight_kg)} kg</strong>
                              <div className="text-sm text-secondary">
                                {formatNumberId(h.fruit_count)} buah
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {/* CUACA KEBUN — Diletakkan sebagai panel sekunder agar tidak mendominasi prioritas Admin */}
          <section className="weather-banner" aria-labelledby="dashboard-weather-heading">
            <div className="weather-banner-head">
              <div className="weather-banner-title-group">
                <span className="weather-icon-badge" aria-hidden="true">
                  <CloudSunIcon size={18} />
                </span>
                <div>
                  <h2 id="dashboard-weather-heading" className="panel-heading" style={{ margin: 0 }}>
                    Cuaca Kebun
                  </h2>
                  <p className="text-sm text-secondary">
                    {selectedGardenObj
                      ? `Lokasi acuan: ${selectedGardenObj.name}${
                          selectedGardenObj.block?.village?.name
                            ? ` (${selectedGardenObj.block.village.name})`
                            : ''
                        }`
                      : gardens.length > 1
                        ? 'Pilih salah satu kebun untuk melihat kondisi cuaca'
                        : 'Berdasarkan integrasi cuaca kebun dalam cakupan akun'}
                  </p>
                </div>
              </div>

              <div className="row-actions">
                {gardens.length > 1 && (
                  <select
                    aria-label="Pilih lokasi kebun untuk panel cuaca"
                    className="field-input weather-garden-select"
                    value={selectedWeatherGardenId}
                    onChange={(e) => handleSelectWeatherGarden(e.target.value)}
                  >
                    <option value="">Pilih kebun ({gardens.length} tersedia)…</option>
                    {gardens.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                        {g.block?.village?.name ? ` — ${g.block.village.name}` : ''}
                      </option>
                    ))}
                  </select>
                )}

                {selectedWeatherGardenId && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    disabled={weatherState === 'loading' || fetchingLiveWeather}
                    onClick={() => void loadWeatherForGarden(selectedWeatherGardenId)}
                  >
                    {weatherState === 'loading' ? 'Memuat cuaca…' : 'Muat ulang cuaca'}
                  </button>
                )}

                {selectedWeatherGardenId && canManageTerritory && (
                  <button
                    type="button"
                    className="btn btn-outline btn-compact"
                    disabled={fetchingLiveWeather}
                    onClick={() => void handleTriggerWeatherFetch()}
                  >
                    {fetchingLiveWeather ? 'Mengambil…' : 'Ambil dari provider'}
                  </button>
                )}
              </div>
            </div>

            {weatherState === 'loading' && (
              <div role="status" aria-live="polite" className="text-sm text-secondary">
                Memuat cuaca…
              </div>
            )}

            {weatherState === 'needs_selection' && (
              <div className="text-sm text-secondary">
                Akun Anda memiliki akses ke {formatNumberId(gardens.length)} kebun. Pilih kebun di
                kanan atas untuk menampilkan cuaca lokasi terkait.
              </div>
            )}

            {weatherState === 'unavailable' && (
              <div className="text-sm text-secondary">
                {gardens.length === 0
                  ? 'Belum tersedia — belum ada kebun dalam cakupan akun Anda.'
                  : 'Data cuaca belum tersedia dari layanan untuk lokasi kebun ini.'}
              </div>
            )}

            {weatherState === 'error' && (
              <div className="alert-box alert-box--error" role="alert">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                  <span>{weatherError || 'Data cuaca gagal dimuat.'}</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() =>
                      selectedWeatherGardenId
                        ? void loadWeatherForGarden(selectedWeatherGardenId)
                        : void initWeatherPanel()
                    }
                  >
                    Coba lagi
                  </button>
                </div>
              </div>
            )}

            {weatherState === 'available' && weatherRecord && (
              <div className="weather-metrics-strip">
                <div className="weather-metric-cell">
                  <span className="meta-tile-label">Kondisi</span>
                  <span className="meta-tile-value">
                    {weatherConditionText || 'Belum tersedia'}
                  </span>
                  {weatherRecord.source && (
                    <span className="meta-tile-sub">Sumber: {weatherRecord.source}</span>
                  )}
                </div>

                <div className="weather-metric-cell">
                  <span className="meta-tile-label">Suhu Udara</span>
                  <span className="meta-tile-value">
                    {weatherRecord.temperature_c != null
                      ? `${formatDecimalId(weatherRecord.temperature_c)} °C`
                      : 'Belum tersedia'}
                  </span>
                </div>

                <div className="weather-metric-cell">
                  <span className="meta-tile-label">Kelembapan</span>
                  <span className="meta-tile-value">
                    {weatherHumidity != null
                      ? `${formatDecimalId(weatherHumidity)} %`
                      : 'Belum tersedia'}
                  </span>
                </div>

                {weatherRecord.rainfall_mm != null && (
                  <div className="weather-metric-cell">
                    <span className="meta-tile-label">Curah Hujan</span>
                    <span className="meta-tile-value">
                      {formatDecimalId(weatherRecord.rainfall_mm)} mm
                    </span>
                  </div>
                )}

                {weatherRecord.wind_speed != null && (
                  <div className="weather-metric-cell">
                    <span className="meta-tile-label">Kecepatan Angin</span>
                    <span className="meta-tile-value">{formatDecimalId(weatherRecord.wind_speed)}</span>
                  </div>
                )}

                <div className="weather-metric-cell">
                  <span className="meta-tile-label">Waktu Pembaruan Data</span>
                  <span className="meta-tile-value">{formatDateTimeId(weatherTimestamp)}</span>
                  <span className="meta-tile-sub">Data tersimpan/cache server</span>
                </div>
              </div>
            )}
          </section>
        </>
      )}

      <AddGardenWizardModal
        open={showAddGarden}
        onClose={() => setShowAddGarden(false)}
        onCreated={() => {
          setAccountCreatedNotice(false);
          void loadSummary(true);
          void initWeatherPanel();
        }}
      />
    </AdminLayout>
  );
}
