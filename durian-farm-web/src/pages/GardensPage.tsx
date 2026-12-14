import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AddGardenWizardModal } from '../components/AddGardenWizardModal';
import { AdminLayout } from '../components/AdminLayout';
import { PetaniGardenCard, PetaniSummaryCards } from '../components/PetaniSharedCards';
import {
  EMPTY_TERRITORY_FILTER,
  TerritoryFilterControl,
  type TerritoryFilterValue,
} from '../components/TerritoryFilterControl';
import { ROUTES } from '../router';
import {
  extractGrossRevenueIdr,
  type GardenItem,
  type DashboardSummary,
  type PaginationMeta,
} from '../types/api';
import { formatAreaM2, formatGardenNumber, formatNumberId, resolveAreaM2 } from '../utils/format';

interface GardensPageProps {
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function parsePositivePage(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '1', 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

function parseLocationStatus(raw: string | null): string {
  return raw === 'complete' || raw === 'incomplete' ? raw : '';
}

export function GardensPage({ searchQuery = '', onNavigate }: GardensPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const isOwnerRole =
    (roles.includes('petani') || roles.includes('owner')) &&
    !isSuperAdmin;
  const canManage =
    isSuperAdmin ||
    permissions.includes('gardens.manage') ||
    permissions.includes('territory.manage');
  const canViewSales = isSuperAdmin || permissions.includes('sales.view');

  const initialParams = useMemo(() => new URLSearchParams(searchQuery), []);

  const [items, setItems] = useState<GardenItem[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<DashboardSummary | null>(null);
  const [dashboardSummaryLoading, setDashboardSummaryLoading] = useState(true);
  const [dashboardSummaryError, setDashboardSummaryError] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });

  const [search, setSearch] = useState(() => initialParams.get('q') ?? '');
  const [appliedSearch, setAppliedSearch] = useState(() =>
    (initialParams.get('q') ?? '').trim(),
  );
  const [territoryFilter, setTerritoryFilter] = useState<TerritoryFilterValue>(() => ({
    provinceName: initialParams.get('prov') ?? '',
    regencyName: initialParams.get('reg') ?? '',
    districtName: initialParams.get('dist') ?? '',
    villageId: initialParams.get('vid') ?? '',
    villageName: initialParams.get('vname') ?? '',
    blockId: initialParams.get('bid') ?? '',
    blockName: initialParams.get('bname') ?? '',
  }));
  const [filterLocationStatus, setFilterLocationStatus] = useState(() =>
    parseLocationStatus(initialParams.get('loc')),
  );
  const [page, setPage] = useState(() => parsePositivePage(initialParams.get('page')));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Simplified Create Garden modal
  const [showCreateWizard, setShowCreateWizard] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(searchQuery);
    const nextSearch = params.get('q') ?? '';
    setSearch(nextSearch);
    setAppliedSearch(nextSearch.trim());
    setTerritoryFilter({
      provinceName: params.get('prov') ?? '',
      regencyName: params.get('reg') ?? '',
      districtName: params.get('dist') ?? '',
      villageId: params.get('vid') ?? '',
      villageName: params.get('vname') ?? '',
      blockId: params.get('bid') ?? '',
      blockName: params.get('bname') ?? '',
    });
    setFilterLocationStatus(parseLocationStatus(params.get('loc')));
    setPage(parsePositivePage(params.get('page')));
  }, [searchQuery]);

  useEffect(() => {
    if (!isOwnerRole) {
      setDashboardSummaryLoading(false);
      return;
    }

    const controller = new AbortController();
    setDashboardSummaryLoading(true);
    setDashboardSummaryError(false);

    void apiClient
      .dashboardSummary({ signal: controller.signal })
      .then((summary) => {
        if (!controller.signal.aborted) {
          setDashboardSummary(summary);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setDashboardSummary(null);
          setDashboardSummaryError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDashboardSummaryLoading(false);
        }
      });

    return () => controller.abort();
  }, [isOwnerRole]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      setAppliedSearch((prev) => {
        if (prev !== next) {
          setPage(1);
        }
        return next;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const buildListQuery = useCallback(
    (searchText: string) => {
      const params = new URLSearchParams();
      if (searchText) params.set('q', searchText);
      if (territoryFilter.provinceName) params.set('prov', territoryFilter.provinceName);
      if (territoryFilter.regencyName) params.set('reg', territoryFilter.regencyName);
      if (territoryFilter.districtName) params.set('dist', territoryFilter.districtName);
      if (territoryFilter.villageId) params.set('vid', territoryFilter.villageId);
      if (territoryFilter.villageName) params.set('vname', territoryFilter.villageName);
      if (territoryFilter.blockId) params.set('bid', territoryFilter.blockId);
      if (territoryFilter.blockName) params.set('bname', territoryFilter.blockName);
      if (filterLocationStatus) params.set('loc', filterLocationStatus);
      if (page > 1) params.set('page', String(page));
      return params.toString();
    },
    [
      territoryFilter.provinceName,
      territoryFilter.regencyName,
      territoryFilter.districtName,
      territoryFilter.villageId,
      territoryFilter.villageName,
      territoryFilter.blockId,
      territoryFilter.blockName,
      filterLocationStatus,
      page,
    ],
  );

  const listStateQuery = useMemo(
    () => buildListQuery(appliedSearch),
    [buildListQuery, appliedSearch],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.pathname !== ROUTES.gardens) {
      return;
    }
    const desiredSearch = listStateQuery ? `?${listStateQuery}` : '';
    if (window.location.search !== desiredSearch) {
      window.history.replaceState(null, '', `${ROUTES.gardens}${desiredSearch}`);
    }
  }, [listStateQuery]);

  function openGardenDetail(targetGardenId: string) {
    const currentQuery = buildListQuery(search.trim());
    if (typeof window !== 'undefined' && window.location.pathname === ROUTES.gardens) {
      const desiredSearch = currentQuery ? `?${currentQuery}` : '';
      if (window.location.search !== desiredSearch) {
        window.history.replaceState(null, '', `${ROUTES.gardens}${desiredSearch}`);
      }
    }
    const base = ROUTES.gardenDetail(targetGardenId);
    onNavigate(currentQuery ? `${base}?return=${encodeURIComponent(currentQuery)}` : base);
  }

  const hasSearchOrFilter = Boolean(
    appliedSearch ||
      territoryFilter.provinceName ||
      territoryFilter.regencyName ||
      territoryFilter.districtName ||
      territoryFilter.villageId ||
      territoryFilter.blockId ||
      filterLocationStatus,
  );

  const loadGardens = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsForbidden(false);
      try {
        const res = await apiClient.gardens(
          {
            search: appliedSearch || undefined,
            province: territoryFilter.provinceName || undefined,
            regency: territoryFilter.regencyName || undefined,
            district: territoryFilter.districtName || undefined,
            village_id: territoryFilter.villageId || undefined,
            block_id: territoryFilter.blockId || undefined,
            location_status: (filterLocationStatus as 'complete' | 'incomplete') || undefined,
            page,
            per_page: 15,
          },
          signal,
        );
        if (!signal?.aborted) {
          setItems(res?.items ?? []);
          if (res?.pagination) {
            setPagination(res.pagination);
          }
          setHasLoadedOnce(true);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          return;
        }
        if (!signal?.aborted) {
          if (err instanceof ApiError && err.status === 403) {
            setIsForbidden(true);
            setError('Anda tidak memiliki izin untuk melihat daftar kebun.');
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar kebun.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      appliedSearch,
      territoryFilter.provinceName,
      territoryFilter.regencyName,
      territoryFilter.districtName,
      territoryFilter.villageId,
      territoryFilter.blockId,
      filterLocationStatus,
      page,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadGardens(controller.signal);
    return () => controller.abort();
  }, [loadGardens]);

  function resetPanelFilters() {
    setTerritoryFilter(EMPTY_TERRITORY_FILTER);
    setFilterLocationStatus('');
    setPage(1);
  }

  function clearSearchAndFilters() {
    setSearch('');
    setAppliedSearch('');
    resetPanelFilters();
  }

  const dashboardGardenCount = dashboardSummary?.territory?.gardens_count;
  const dashboardHarvestKg =
    dashboardSummary?.harvest_totals?.total_weight_kg ?? dashboardSummary?.harvest?.total_weight_kg ?? null;
  const dashboardHarvestFruitCount =
    dashboardSummary?.harvest_totals?.total_fruits ?? dashboardSummary?.harvest?.total_fruits ?? null;

  return (
    <AdminLayout
      activePage="gardens"
      breadcrumbTitle="Kebun"
      onNavigate={onNavigate}
    >
      {isOwnerRole && (
        <>
          <PetaniSummaryCards
            gardensValue={
              dashboardGardenCount != null
                ? `${formatNumberId(dashboardGardenCount)} kebun`
                : 'Belum tersedia'
            }
            totalAreaM2={dashboardSummary?.territory?.total_area_m2 ?? null}
            treesCount={dashboardSummary?.territory?.trees_count ?? null}
            harvestWeightKg={dashboardHarvestKg}
            harvestFruitCount={dashboardHarvestFruitCount}
            revenueIdr={canViewSales ? extractGrossRevenueIdr(dashboardSummary) : null}
            loading={dashboardSummaryLoading}
            ariaLabel="Ringkasan seluruh kebun Petani"
          />
          {dashboardSummaryError && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 12 }}>
              Ringkasan belum dapat dimuat. Daftar kebun tetap bisa digunakan.
            </div>
          )}
        </>
      )}

      <section className="card">
        <div className="page-header-row">
          <div>
            <h1 className="page-title">{isOwnerRole ? 'Kebun' : 'Daftar Kebun Durian'}</h1>
            <p className="text-body text-secondary">
              {loading && hasLoadedOnce
                ? 'Memperbarui daftar kebun…'
                : `Total ${formatNumberId(pagination.total)} kebun pada cakupan wilayah Anda.`}
            </p>
          </div>

          {canManage && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateWizard(true)}
            >
              Tambah Kebun
            </button>
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <TerritoryFilterControl
            idPrefix="gardens"
            maxLevel="block"
            searchValue={search}
            searchPlaceholder="Cari nama kebun…"
            searchAriaLabel="Cari nama kebun"
            onSearchChange={setSearch}
            territory={territoryFilter}
            onTerritoryChange={(next) => {
              setTerritoryFilter(next);
              setPage(1);
            }}
            statusValue={filterLocationStatus}
            statusLabel="Status"
            statusOptions={[
              { value: 'complete', label: 'Lokasi Lengkap' },
              { value: 'incomplete', label: 'Lokasi Belum Lengkap' },
            ]}
            onStatusChange={(next) => {
              setFilterLocationStatus(next);
              setPage(1);
            }}
            onResetFilters={resetPanelFilters}
          />
        </div>

        {feedback && (
          <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">
              ✓
            </span>
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div
            className="alert-box alert-box--error"
            role="alert"
            style={{
              marginTop: 16,
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="alert-icon" aria-hidden="true">
                !
              </span>
              <span>{error}</span>
            </div>
            {!isForbidden && (
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadGardens()}
              >
                Coba lagi
              </button>
            )}
          </div>
        )}

        {!hasLoadedOnce && loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            Memuat daftar kebun…
          </p>
        ) : items.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            {hasSearchOrFilter ? (
              <>
                <strong>Tidak ada kebun yang cocok</strong>
                <p>Coba ubah kata kunci pencarian atau hapus filter lokasi yang sedang aktif.</p>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={clearSearchAndFilters}
                  >
                    Hapus pencarian &amp; filter
                  </button>
                </div>
              </>
            ) : (
              <>
                <strong>Belum ada data untuk ditampilkan.</strong>
                <p>Daftarkan kebun pertama Anda untuk mulai mencatat pohon dan hasil panen.</p>
                {canManage && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setShowCreateWizard(true)}
                    >
                      Daftarkan kebun
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          isOwnerRole ? (
            <>
              {/* Kartu Kebun Petani — persegi, dapat dibuka seluruhnya, tanpa Edit/Hapus */}
              <div className="petani-garden-grid petani-garden-grid--square" style={{ marginTop: 20 }}>
                {items.map((item) => (
                  <PetaniGardenCard
                    key={item.id}
                    garden={item}
                    onOpen={(gardenId) => onNavigate(ROUTES.gardenDetail(gardenId))}
                  />
                ))}
              </div>
            </>
          ) : (
            <>
              {/* Tabel Desktop */}
              <div
                className="table-wrap gardens-desktop-table"
                tabIndex={0}
                role="region"
                aria-label="Daftar kebun"
                style={{ marginTop: 20 }}
              >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Kebun</th>
                    <th scope="col">Blok &amp; Desa</th>
                    <th scope="col">Pemilik</th>
                    <th scope="col">Luas &amp; Pohon</th>
                    <th scope="col">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const ownerNames = (item.owners ?? [])
                      .map((o) => o.owner?.name)
                      .filter(Boolean)
                      .join(', ');
                    const totalTrees = item.trees_count ?? 0;
                    const activeTrees = item.active_trees_count;
                    const inactiveTrees = item.inactive_trees_count;
                    return (
                      <tr key={item.id}>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => openGardenDetail(item.id)}
                          >
                            {item.name}
                          </button>
                          {item.garden_code && (
                            <div className="text-sm text-secondary">
                              Nomor: {formatGardenNumber(item.garden_code)}
                            </div>
                          )}
                        </td>
                        <td>
                          <div>
                            {item.block && item.block_id ? (
                              isSuperAdmin ? (
                                <button
                                  type="button"
                                  className="breadcrumb-link"
                                  onClick={() => onNavigate(ROUTES.blockDetail(item.block_id!))}
                                >
                                  {item.block.name}
                                </button>
                              ) : (
                                <span>{item.block.name}</span>
                              )
                            ) : (
                              '—'
                            )}
                          </div>
                          <div className="text-sm text-secondary">
                            {item.block?.village?.name ?? '—'}
                          </div>
                        </td>
                        <td>{ownerNames || '—'}</td>
                        <td>
                          <div>
                            {formatAreaM2(item.area_m2, item.area_hectares, 'Luas belum diisi')}
                          </div>
                          <div className="text-sm text-secondary">
                            {formatNumberId(totalTrees)} pohon
                            {activeTrees != null && inactiveTrees != null
                              ? ` (${formatNumberId(activeTrees)} aktif, ${formatNumberId(inactiveTrees)} nonaktif)`
                              : ''}
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            aria-label={`Lihat selengkapnya Kebun ${item.name}`}
                            onClick={() => openGardenDetail(item.id)}
                          >
                            Lihat selengkapnya
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Kartu Mobile (<= 720px) */}
            <div className="garden-mobile-list" style={{ marginTop: 16 }}>
              {items.map((item) => {
                const totalTrees = item.trees_count ?? 0;
                const activeTrees = item.active_trees_count;
                const inactiveTrees = item.inactive_trees_count;
                return (
                  <article key={item.id} className="garden-mobile-card">
                    <div className="garden-mobile-head">
                      <div>
                        <h2 className="garden-mobile-title">{item.name}</h2>
                        <p className="text-sm text-secondary">
                          {item.block?.village?.name ?? '—'} → {item.block?.name ?? '—'}
                        </p>
                      </div>
                      <span className="status-badge status-badge--info">
                        <span>{formatNumberId(totalTrees)} pohon</span>
                      </span>
                    </div>

                    <p className="text-sm text-secondary">
                      {item.garden_code ? `Nomor ${formatGardenNumber(item.garden_code)} • ` : ''}
                      {resolveAreaM2(item.area_m2, item.area_hectares) != null
                        ? `Luas ${formatAreaM2(item.area_m2, item.area_hectares)}`
                        : 'Luas belum diisi'}
                      {activeTrees != null && inactiveTrees != null
                        ? ` • ${formatNumberId(activeTrees)} aktif, ${formatNumberId(inactiveTrees)} nonaktif`
                        : ''}
                    </p>

                    <div className="garden-mobile-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        aria-label={`Lihat selengkapnya Kebun ${item.name}`}
                        onClick={() => openGardenDetail(item.id)}
                      >
                        Lihat selengkapnya
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
            </>
          )
        )}

        {!loading && items.length > 0 && pagination.last_page > 1 && (
          <div className="pagination-bar">
            <span className="text-sm text-secondary">
              Halaman {pagination.current_page} dari {pagination.last_page}
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pagination.current_page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={pagination.current_page >= pagination.last_page}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </section>

      <AddGardenWizardModal
        open={showCreateWizard}
        onClose={() => setShowCreateWizard(false)}
        onCreated={() => {
          setFeedback('Kebun berhasil dibuat. Lengkapi lokasi, blok, dan luas kebun melalui Lengkapi data.');
          void loadGardens();
        }}
      />
    </AdminLayout>
  );
}
