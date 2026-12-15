import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { RefreshIcon } from '../components/Icons';
import { PetaniDashboardView } from '../components/PetaniDashboardView';
import { ROUTES } from '../router';
import { normalizeDashboardSummary, type NormalizedDashboardSummary } from '../types/api';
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

interface VerifiedAttentionItem {
  id: string;
  entityLabel: string;
  title: string;
  reason: string;
  tone: 'alert' | 'warning';
  actionLabel?: string;
  targetPath?: string;
}

function SuperAdminDashboardView({ onNavigate }: DashboardPageProps) {
  const { user, roles, permissions } = useAuth();
  const [summary, setSummary] = useState<NormalizedDashboardSummary | null>(null);
  const [summaryUpdatedAt, setSummaryUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountCreatedNotice, setAccountCreatedNotice] = useState(false);

  const isSuperAdmin = roles.includes('super_admin');

  const hasPerm = useCallback(
    (perm: string) => isSuperAdmin || permissions.includes(perm),
    [isSuperAdmin, permissions],
  );

  const canViewTerritory = hasPerm('territory.view');
  const canViewTrees = hasPerm('trees.view');
  const canMeasureTrees = hasPerm('trees.measure') || canViewTrees;
  const canViewActivities = hasPerm('activities.view');
  const canViewHarvest = hasPerm('harvest.view') || hasPerm('reports.view');
  const canViewSales = hasPerm('sales.view');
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

  const syncStatusObj = summary?.syncStatus ?? null;

  const attentionItems: VerifiedAttentionItem[] = [];
  if (syncStatusObj && (syncStatusObj.failed_count > 0 || syncStatusObj.conflict_count > 0)) {
    const parts: string[] = [];
    if (syncStatusObj.failed_count > 0) {
      parts.push(`${formatNumberId(syncStatusObj.failed_count)} transaksi gagal diproses server`);
    }
    if (syncStatusObj.conflict_count > 0) {
      parts.push(`${formatNumberId(syncStatusObj.conflict_count)} transaksi mengalami konflik data`);
    }
    const syncQuery =
      syncStatusObj.failed_count > 0 && syncStatusObj.conflict_count === 0
        ? '?sync_status=failed'
        : syncStatusObj.conflict_count > 0 && syncStatusObj.failed_count === 0
          ? '?sync_status=conflict'
          : '';
    attentionItems.push({
      id: 'sync-issues',
      entityLabel: 'Sinkronisasi Mobile',
      title: `${formatNumberId(syncStatusObj.failed_count + syncStatusObj.conflict_count)} transaksi sinkronisasi perlu ditinjau`,
      reason: `${parts.join(' dan ')}.`,
      tone: 'alert',
      actionLabel: canViewSyncLogs ? 'Tinjau Log Sinkronisasi' : undefined,
      targetPath: canViewSyncLogs ? `${ROUTES.adminSync}${syncQuery}` : undefined,
    });
  }

  const incompleteGardens = summary?.territory.incompleteLocationGardens ?? 0;
  if (incompleteGardens > 0) {
    attentionItems.push({
      id: 'incomplete-gardens',
      entityLabel: 'Kebun Durian',
      title: `${formatNumberId(incompleteGardens)} kebun belum melengkapi lokasi`,
      reason:
        'Kebun belum ditautkan ke Desa dan Blok operasional sehingga referensi wilayah kebun belum lengkap.',
      tone: 'warning',
      actionLabel: canViewTerritory ? 'Tinjau Kebun Belum Lengkap' : undefined,
      targetPath: canViewTerritory ? `${ROUTES.gardens}?loc=incomplete` : undefined,
    });
  }

  const missingPlantingTrees = summary?.territory.treesMissingPlantingData ?? 0;
  if (missingPlantingTrees > 0) {
    attentionItems.push({
      id: 'missing-planting-trees',
      entityLabel: 'Pohon Durian',
      title: `${formatNumberId(missingPlantingTrees)} pohon belum memiliki data tanam`,
      reason: 'Tanggal tanam atau umur awal pohon belum tercatat pada data pohon.',
      tone: 'warning',
      actionLabel: canViewTrees ? 'Buka Daftar Pohon' : undefined,
      targetPath: canViewTrees ? ROUTES.trees : undefined,
    });
  }

  const activeTreeStatusCount =
    summary?.treesByStatus.find((s) => s.status === 'active')?.total ?? null;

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

  const activityRows30d = summary
    ? [
        {
          key: 'fertilizations',
          label: 'Pemupukan',
          count: summary.activitiesLast30Days.fertilizations,
          path: canViewActivities ? `${ROUTES.activities}?type=fertilization` : null,
        },
        {
          key: 'sprayings',
          label: 'Penyemprotan',
          count: summary.activitiesLast30Days.sprayings,
          path: canViewActivities ? `${ROUTES.activities}?type=spraying` : null,
        },
        {
          key: 'flowerings',
          label: 'Pembungaan',
          count: summary.activitiesLast30Days.flowerings,
          path: canViewActivities ? `${ROUTES.activities}?type=flowering` : null,
        },
        {
          key: 'fruit_developments',
          label: 'Perkembangan Buah',
          count: summary.activitiesLast30Days.fruitDevelopments,
          path: canViewActivities ? `${ROUTES.activities}?type=fruit_development` : null,
        },
        {
          key: 'measurements',
          label: 'Pengukuran Pohon',
          count: summary.activitiesLast30Days.measurements,
          path: canMeasureTrees ? ROUTES.treeMeasurements : null,
        },
      ]
    : [];

  const totalActivities30d = activityRows30d.reduce((acc, r) => acc + r.count, 0);

  return (
    <AdminLayout
      activePage="dashboard"
      breadcrumbTitle="Dashboard"
      onNavigate={onNavigate}
    >
      {accountCreatedNotice && (
        <div className="alert-box alert-box--info" role="status">
          <span>Akun berhasil dibuat. Selamat datang di Dashboard Durian Farm.</span>
        </div>
      )}

      {/* 1. Header Konteks Workspace */}
      <header className="workspace-hero" aria-labelledby="dashboard-greeting">
        <div>
          <p className="section-kicker">
            {user?.organization?.name
              ? `${user.organization.name} • ${roles[0] ? formatRoleLabel(roles[0]) : 'Super Admin'}`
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
            onClick={() => void loadSummary(true)}
          >
            <RefreshIcon size={15} />
            <span>{refreshing ? 'Memperbarui…' : 'Perbarui'}</span>
          </button>
        </div>
      </header>

      {/* Error ringkasan — mempertahankan data terakhir yang masih valid */}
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

      {/* 2. Perlu Perhatian — hanya ditampilkan jika ada antrean tindak lanjut terverifikasi (Design Spec §3.2) */}
      {attentionItems.length > 0 && (
        <section className="card admin-attention-panel" aria-labelledby="attention-heading">
          <div className="page-header-row" style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h2 id="attention-heading" className="panel-heading" style={{ margin: 0 }}>
                Perlu Perhatian
              </h2>
              <span className="status-badge status-badge--warning">
                <span aria-hidden="true">!</span>
                <span>{formatNumberId(attentionItems.length)} tindak lanjut</span>
              </span>
            </div>
          </div>

          <ul className="attention-list">
            {attentionItems.map((item) => (
              <li
                key={item.id}
                className={
                  item.tone === 'alert'
                    ? 'attention-item attention-item--alert'
                    : 'attention-item'
                }
              >
                <div>
                  <span className="text-sm text-secondary" style={{ display: 'block', fontWeight: 600 }}>
                    {item.entityLabel}
                  </span>
                  <strong>{item.title}</strong>
                  <p className="text-sm text-secondary" style={{ marginTop: 2 }}>
                    {item.reason}
                  </p>
                </div>
                {item.actionLabel && item.targetPath && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => onNavigate(item.targetPath!)}
                  >
                    {item.actionLabel}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 3. Ringkasan Operasional — maksimal 4 metrik inti dengan sumber tepercaya (Design Spec §3.1) */}
      <section aria-labelledby="core-metrics-heading">
        <div className="territory-panel-head" style={{ marginBottom: 12 }}>
          <div>
            <h2 id="core-metrics-heading" className="panel-heading" style={{ margin: 0 }}>
              Ringkasan Operasional
            </h2>
            <p className="text-sm text-secondary">
              Cakupan wilayah operasional, populasi pohon, profil petani, dan hasil panen tercatat.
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
                ? `${formatNumberId(summary.territory.villages)} desa • ${formatNumberId(summary.territory.blocks)} blok dalam cakupan`
                : 'Cakupan desa dan blok operasional'}
            </span>
            {canViewTerritory && (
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
                  Wilayah →
                </button>
              </div>
            )}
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
            <span className="kpi-sub">
              {activeTreeStatusCount !== null
                ? `${formatNumberId(activeTreeStatusCount)} pohon berstatus aktif`
                : 'Populasi pohon dalam cakupan'}
            </span>
            {canViewTrees && (
              <button
                type="button"
                className="kpi-link"
                onClick={() => onNavigate(ROUTES.trees)}
              >
                Lihat daftar pohon →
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
            <span className="kpi-sub">Profil petani / pemilik kebun terdaftar</span>
            {canViewOwnership && (
              <button
                type="button"
                className="kpi-link"
                onClick={() => onNavigate(ROUTES.actors)}
              >
                Kelola profil petani →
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
                ? `${formatNumberId(summary.harvestTotals.totalFruits)} buah tercatat${
                    canViewSales && summary.revenueGrossIdr !== null
                      ? ` • Revenue Rp ${formatNumberId(Math.round(summary.revenueGrossIdr))}`
                      : ''
                  }`
                : 'Seluruh catatan hasil panen'}
            </span>
            {canViewHarvest && (
              <button
                type="button"
                className="kpi-link"
                onClick={() => onNavigate(ROUTES.harvestSessions)}
              >
                Buka ruang kerja panen →
              </button>
            )}
          </article>
        </div>
      </section>

      {/* 4. Aktivitas & Panen Terbaru — terbatas, berorientasi tindak lanjut (Design Spec §3.1) */}
      {summary && (canViewActivities || canMeasureTrees || canViewHarvest) && (
        <div className="two-col-grid">
          {(canViewActivities || canMeasureTrees) && (
            <section className="card" aria-labelledby="recent-activities-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="recent-activities-heading" className="panel-heading">
                    Aktivitas Perawatan (30 Hari Terakhir)
                  </h2>
                  <p className="panel-sub">
                    {formatNumberId(totalActivities30d)} catatan perawatan &amp; pengukuran pohon dalam 30 hari terakhir.
                  </p>
                </div>
                {canViewActivities && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => onNavigate(ROUTES.activities)}
                  >
                    Ruang kerja aktivitas →
                  </button>
                )}
              </div>

              <ul className="variety-list" style={{ marginTop: 12 }}>
                {activityRows30d.map((row) => (
                  <li
                    key={row.key}
                    className="variety-item"
                    style={{
                      paddingBlock: 8,
                      borderBottom: '1px solid var(--divider)',
                    }}
                  >
                    <div className="variety-meta">
                      {row.path ? (
                        <button
                          type="button"
                          className="table-primary-link"
                          onClick={() => onNavigate(row.path!)}
                        >
                          {row.label}
                        </button>
                      ) : (
                        <span>{row.label}</span>
                      )}
                      <strong className="tabular-nums">
                        {formatNumberId(row.count)} catatan
                      </strong>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canViewHarvest && (
            <section className="card" aria-labelledby="latest-harvest-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="latest-harvest-heading" className="panel-heading">
                    Catatan Panen Terbaru
                  </h2>
                  <p className="panel-sub">5 catatan panen pohon terakhir dalam cakupan Admin.</p>
                </div>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate(ROUTES.harvestSessions)}
                >
                  Lihat di Sesi Panen →
                </button>
              </div>

              {summary.latestHarvests.length === 0 ? (
                <div className="empty-state" style={{ marginTop: 12 }}>
                  <strong>Belum ada catatan panen terbaru</strong>
                  <p>Catatan panen per pohon akan tampil di sini setelah dicatat pada sesi panen.</p>
                </div>
              ) : (
                <div
                  className="table-wrap"
                  tabIndex={0}
                  role="region"
                  aria-labelledby="latest-harvest-heading"
                  style={{ marginTop: 12 }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Tanggal</th>
                        <th scope="col">Pohon &amp; Kebun</th>
                        <th scope="col">Hasil</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.latestHarvests.map((h) => (
                        <tr key={h.id}>
                          <td className="tabular-nums">
                            {h.harvest_date ? formatDateId(h.harvest_date) : '—'}
                          </td>
                          <td>
                            <strong>{h.tree_name || h.tree_code || '—'}</strong>
                            <div className="text-sm text-secondary">
                              {h.garden_name ?? '—'}
                              {h.variety_name ? ` • ${h.variety_name}` : ''}
                            </div>
                          </td>
                          <td className="tabular-nums">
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
          )}
        </div>
      )}
    </AdminLayout>
  );
}
