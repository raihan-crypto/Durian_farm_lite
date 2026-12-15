import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import {
  EMPTY_TERRITORY_FILTER,
  TerritoryFilterControl,
  type TerritoryFilterValue,
} from '../components/TerritoryFilterControl';
import { ROUTES } from '../router';
import type { BlockItem, PaginationMeta, VillageItem } from '../types/api';
import { formatDecimalId, formatNumberId } from '../utils/format';

interface BlocksPageProps {
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function parsePositivePage(raw: string | null): number {
  const parsed = Number.parseInt(raw ?? '1', 10);
  return Number.isFinite(parsed) && parsed > 1 ? parsed : 1;
}

function parseApprovalStatus(raw: string | null): string {
  return raw === 'approved' || raw === 'pending_addition' || raw === 'pending_deletion' ? raw : '';
}

function renderApprovalBadge(status: string) {
  if (status === 'pending_addition') {
    return (
      <div>
        <span className="status-badge status-badge--warning">
          <span aria-hidden="true">●</span>
          <span>Menunggu Persetujuan</span>
        </span>
        <div className="text-sm text-secondary" style={{ marginTop: 2 }}>
          Tindakan berikutnya: Admin
        </div>
      </div>
    );
  }
  if (status === 'pending_deletion') {
    return (
      <div>
        <span className="status-badge status-badge--error">
          <span aria-hidden="true">!</span>
          <span>Pengajuan Hapus</span>
        </span>
        <div className="text-sm text-secondary" style={{ marginTop: 2 }}>
          Tindakan berikutnya: Admin (Data Terhapus jika disetujui)
        </div>
      </div>
    );
  }
  return (
    <span className="status-badge status-badge--success">
      <span aria-hidden="true">✓</span>
      <span>Disetujui</span>
    </span>
  );
}

export function BlocksPage({ searchQuery = '', onNavigate }: BlocksPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('territory.manage');
  const canRequest = false;

  const initialParams = useMemo(() => new URLSearchParams(searchQuery), []);

  const [items, setItems] = useState<BlockItem[]>([]);
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [villagesError, setVillagesError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });
  const [search, setSearch] = useState(() => initialParams.get('q') ?? '');
  const [debouncedSearch, setDebouncedSearch] = useState(() =>
    (initialParams.get('q') ?? '').trim(),
  );
  const [territoryFilter, setTerritoryFilter] = useState<TerritoryFilterValue>(() => ({
    ...EMPTY_TERRITORY_FILTER,
    provinceName: initialParams.get('prov') ?? '',
    regencyName: initialParams.get('reg') ?? '',
    districtName: initialParams.get('dist') ?? '',
    villageId: initialParams.get('vid') ?? '',
    villageName: initialParams.get('vname') ?? '',
  }));
  const [filterApprovalStatus, setFilterApprovalStatus] = useState(() =>
    parseApprovalStatus(initialParams.get('status')),
  );
  const [page, setPage] = useState(() => parsePositivePage(initialParams.get('page')));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create/Edit modal
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BlockItem | null>(null);
  const [villageId, setVillageId] = useState('');
  const [name, setName] = useState('');
  const [areaHectares, setAreaHectares] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sensitive action confirmation modals (Approve/Reject & Delete)
  const [confirmingApproval, setConfirmingApproval] = useState<{
    item: BlockItem;
    action: 'approve' | 'reject';
  } | null>(null);
  const [processingApproval, setProcessingApproval] = useState(false);
  const [deletingItem, setDeletingItem] = useState<BlockItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(searchQuery);
    const nextSearch = params.get('q') ?? '';
    setSearch(nextSearch);
    setDebouncedSearch(nextSearch.trim());
    setTerritoryFilter({
      ...EMPTY_TERRITORY_FILTER,
      provinceName: params.get('prov') ?? '',
      regencyName: params.get('reg') ?? '',
      districtName: params.get('dist') ?? '',
      villageId: params.get('vid') ?? '',
      villageName: params.get('vname') ?? '',
    });
    setFilterApprovalStatus(parseApprovalStatus(params.get('status')));
    setPage(parsePositivePage(params.get('page')));
  }, [searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const next = search.trim();
      setDebouncedSearch((prev) => {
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
      if (filterApprovalStatus) params.set('status', filterApprovalStatus);
      if (page > 1) params.set('page', String(page));
      return params.toString();
    },
    [
      territoryFilter.provinceName,
      territoryFilter.regencyName,
      territoryFilter.districtName,
      territoryFilter.villageId,
      territoryFilter.villageName,
      filterApprovalStatus,
      page,
    ],
  );

  const listStateQuery = useMemo(
    () => buildListQuery(debouncedSearch),
    [buildListQuery, debouncedSearch],
  );

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.pathname !== ROUTES.blocks) {
      return;
    }
    const desiredSearch = listStateQuery ? `?${listStateQuery}` : '';
    if (window.location.search !== desiredSearch) {
      window.history.replaceState(null, '', `${ROUTES.blocks}${desiredSearch}`);
    }
  }, [listStateQuery]);

  function openBlockDetail(targetBlockId: string) {
    const currentQuery = buildListQuery(search.trim());
    if (typeof window !== 'undefined' && window.location.pathname === ROUTES.blocks) {
      const desiredSearch = currentQuery ? `?${currentQuery}` : '';
      if (window.location.search !== desiredSearch) {
        window.history.replaceState(null, '', `${ROUTES.blocks}${desiredSearch}`);
      }
    }
    const base = ROUTES.blockDetail(targetBlockId);
    onNavigate(currentQuery ? `${base}?return=${encodeURIComponent(currentQuery)}` : base);
  }

  const loadVillageOptions = useCallback(async (signal?: AbortSignal) => {
    setVillagesError(null);
    try {
      const res = await apiClient.villages({ per_page: 100 }, signal);
      if (!signal?.aborted) {
        setVillages(res?.items ?? []);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (!signal?.aborted) {
        setVillagesError('Daftar wilayah belum dapat dimuat. Coba lagi.');
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadVillageOptions(controller.signal);
    return () => controller.abort();
  }, [loadVillageOptions]);

  const loadBlocks = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsForbidden(false);
      try {
        const res = await apiClient.blocks(
          {
            search: debouncedSearch || undefined,
            province: territoryFilter.provinceName || undefined,
            regency: territoryFilter.regencyName || undefined,
            district: territoryFilter.districtName || undefined,
            village_id: territoryFilter.villageId || undefined,
            approval_status: filterApprovalStatus || undefined,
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
            setError('Anda tidak memiliki izin untuk melihat daftar blok.');
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar blok.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      debouncedSearch,
      territoryFilter.provinceName,
      territoryFilter.regencyName,
      territoryFilter.districtName,
      territoryFilter.villageId,
      filterApprovalStatus,
      page,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadBlocks(controller.signal);
    return () => controller.abort();
  }, [loadBlocks]);

  function openCreate() {
    setEditing(null);
    setVillageId(territoryFilter.villageId || (villages.length === 1 ? villages[0].id : ''));
    setName('');
    setAreaHectares('');
    setDescription('');
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(item: BlockItem) {
    setEditing(item);
    setVillageId(item.village_id);
    setName(item.name);
    setAreaHectares(item.area_hectares != null ? String(item.area_hectares) : '');
    setDescription(item.description ?? '');
    setFormError(null);
    setShowForm(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!villageId) {
      setFormError('Pilih desa terlebih dahulu.');
      return;
    }
    if (!name.trim()) {
      setFormError('Nama blok wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        village_id: villageId,
        name: name.trim(),
        area_hectares: areaHectares.trim() ? Number(areaHectares) : null,
        description: description.trim() || undefined,
      };
      if (editing) {
        await apiClient.updateBlock(editing.id, payload);
        setFeedback(`Blok "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createBlock(payload);
        setFeedback(
          canRequest
            ? `Permohonan blok "${payload.name}" berhasil diajukan.`
            : `Blok "${payload.name}" berhasil ditambahkan.`,
        );
      }
      setShowForm(false);
      void loadBlocks();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan data blok.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmApproval() {
    if (!confirmingApproval) return;
    const { item, action } = confirmingApproval;
    setProcessingApproval(true);
    setError(null);
    try {
      if (action === 'approve') {
        await apiClient.approveBlock(item.id);
        setFeedback(`Pengajuan blok "${item.name}" berhasil disetujui.`);
      } else {
        await apiClient.rejectBlock(item.id);
        setFeedback(`Pengajuan blok "${item.name}" telah ditolak.`);
      }
      setConfirmingApproval(null);
      void loadBlocks();
    } catch (err) {
      setConfirmingApproval(null);
      setError(err instanceof ApiError ? err.message : 'Gagal memproses persetujuan blok.');
    } finally {
      setProcessingApproval(false);
    }
  }

  async function handleDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteBlock(deletingItem.id);
      setFeedback(
        canRequest
          ? `Permohonan penghapusan blok "${deletingItem.name}" berhasil diajukan.`
          : `Blok "${deletingItem.name}" dipindahkan ke Data Terhapus.`,
      );
      setDeletingItem(null);
      void loadBlocks();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus blok.');
      setDeletingItem(null);
    } finally {
      setDeleting(false);
    }
  }

  const hasSearchOrFilter = Boolean(
    debouncedSearch ||
      territoryFilter.provinceName ||
      territoryFilter.regencyName ||
      territoryFilter.districtName ||
      territoryFilter.villageId ||
      filterApprovalStatus,
  );

  function resetPanelFilters() {
    setTerritoryFilter(EMPTY_TERRITORY_FILTER);
    setFilterApprovalStatus('');
    setPage(1);
  }

  function resetAllFilters() {
    setSearch('');
    setDebouncedSearch('');
    resetPanelFilters();
  }

  return (
    <AdminLayout
      activePage="blocks"
      breadcrumbTitle="Blok"
      onNavigate={onNavigate}
    >
      <section className="card">
        <nav className="tab-strip" aria-label="Bagian Wilayah" style={{ marginBottom: 14 }}>
          <a
            href={ROUTES.villages}
            className="tab-btn"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ROUTES.villages);
            }}
          >
            Desa
          </a>
          <a
            href={ROUTES.blocks}
            className="tab-btn is-active"
            aria-current="page"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ROUTES.blocks);
            }}
          >
            Blok
          </a>
        </nav>

        <div className="page-header-row">
          <div>
            <h1 className="page-title">Daftar Blok Perkebunan</h1>
            <p className="text-body text-secondary">
              Total {formatNumberId(pagination.total)} blok operasional pada cakupan wilayah Anda.
            </p>
          </div>
          {(canManage || canRequest) && (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              {canRequest ? 'Ajukan Blok Baru' : 'Tambah Blok'}
            </button>
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <TerritoryFilterControl
            idPrefix="blocks"
            maxLevel="village"
            searchValue={search}
            searchPlaceholder="Cari nama blok…"
            searchAriaLabel="Cari nama blok"
            onSearchChange={setSearch}
            territory={territoryFilter}
            onTerritoryChange={(next) => {
              setTerritoryFilter(next);
              setPage(1);
            }}
            statusValue={filterApprovalStatus}
            statusLabel="Status"
            statusOptions={[
              { value: 'approved', label: 'Disetujui' },
              { value: 'pending_addition', label: 'Menunggu Persetujuan' },
              { value: 'pending_deletion', label: 'Pengajuan Hapus' },
            ]}
            onStatusChange={(next) => {
              setFilterApprovalStatus(next);
              setPage(1);
            }}
            onResetFilters={resetPanelFilters}
          />
        </div>

        {feedback && (
          <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">✓</span>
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
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
            {!isForbidden && (
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadBlocks()}
              >
                Coba lagi
              </button>
            )}
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            Memuat daftar blok…
          </p>
        ) : items.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            {hasSearchOrFilter ? (
              <>
                <strong>Tidak ada blok yang cocok</strong>
                <p>Ubah filter desa, status, atau kata kunci pencarian untuk melihat blok lainnya.</p>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={resetAllFilters}
                  >
                    Reset semua
                  </button>
                </div>
              </>
            ) : (
              <>
                <strong>Belum ada data blok operasional untuk ditampilkan.</strong>
                <p>Blok operasional muncul setelah memiliki kebun aktif atau pengajuan baru.</p>
              </>
            )}
          </div>
        ) : (
          <>
            <div
              className="table-wrap territory-desktop-table"
              tabIndex={0}
              role="region"
              aria-label="Daftar blok"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Blok</th>
                    <th scope="col">Desa Induk</th>
                    <th scope="col">Luas (Ha)</th>
                    <th scope="col">Kebun &amp; Pohon</th>
                    <th scope="col">Status</th>
                    <th scope="col">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const isPending =
                      item.approval_status === 'pending_addition' ||
                      item.approval_status === 'pending_deletion';
                    return (
                      <tr key={item.id}>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => openBlockDetail(item.id)}
                          >
                            {item.name}
                          </button>
                          {item.block_code && (
                            <div className="text-sm text-secondary">Kode: {item.block_code}</div>
                          )}
                        </td>
                        <td>
                          {item.village ? (
                            <button
                              type="button"
                              className="breadcrumb-link"
                              onClick={() => onNavigate(ROUTES.villageDetail(item.village_id))}
                            >
                              {item.village.name}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          {item.area_hectares != null
                            ? `${formatDecimalId(item.area_hectares)} Ha`
                            : '—'}
                        </td>
                        <td>
                          {formatNumberId(item.gardens_count)} kebun •{' '}
                          {formatNumberId(item.trees_count)} pohon
                        </td>
                        <td>{renderApprovalBadge(item.approval_status)}</td>
                        <td>
                          <div className="row-actions-split">
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Lihat detail Blok ${item.name}`}
                              onClick={() => openBlockDetail(item.id)}
                            >
                              Lihat detail
                            </button>
                            <div className="row-actions-secondary">
                              {canManage && isPending && (
                                <>
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-compact"
                                    aria-label={`Setujui Blok ${item.name}`}
                                    onClick={() =>
                                      setConfirmingApproval({ item, action: 'approve' })
                                    }
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-danger-outline btn-compact"
                                    aria-label={`Tolak Blok ${item.name}`}
                                    onClick={() =>
                                      setConfirmingApproval({ item, action: 'reject' })
                                    }
                                  >
                                    Tolak
                                  </button>
                                </>
                              )}
                              {canManage && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-compact"
                                  aria-label={`Edit Blok ${item.name}`}
                                  onClick={() => openEdit(item)}
                                >
                                  Edit
                                </button>
                              )}
                              {(canManage ||
                                (canRequest && item.approval_status === 'approved')) && (
                                <button
                                  type="button"
                                  className="btn btn-danger-outline btn-compact"
                                  aria-label={`${canRequest ? 'Ajukan Hapus' : 'Hapus'} Blok ${item.name}`}
                                  onClick={() => setDeletingItem(item)}
                                >
                                  {canRequest ? 'Ajukan Hapus' : 'Hapus'}
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="territory-mobile-list" style={{ marginTop: 16 }}>
              {items.map((item) => {
                const isPending =
                  item.approval_status === 'pending_addition' ||
                  item.approval_status === 'pending_deletion';
                return (
                  <article key={item.id} className="garden-mobile-card">
                    <div className="garden-mobile-head">
                      <div>
                        <h2 className="garden-mobile-title">{item.name}</h2>
                        <p className="text-sm text-secondary">
                          Desa {item.village?.name ?? '—'}
                          {item.block_code ? ` • Kode ${item.block_code}` : ''}
                        </p>
                      </div>
                      {renderApprovalBadge(item.approval_status)}
                    </div>
                    <p className="text-sm text-secondary">
                      {item.area_hectares != null
                        ? `Luas ${formatDecimalId(item.area_hectares)} Ha • `
                        : ''}
                      {formatNumberId(item.gardens_count)} kebun •{' '}
                      {formatNumberId(item.trees_count)} pohon
                    </p>
                    <div className="garden-mobile-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => openBlockDetail(item.id)}
                      >
                        Lihat detail
                      </button>
                      {canManage && isPending && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setConfirmingApproval({ item, action: 'approve' })}
                          >
                            Setujui
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline"
                            onClick={() => setConfirmingApproval({ item, action: 'reject' })}
                          >
                            Tolak
                          </button>
                        </>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          aria-label={`Edit Blok ${item.name}`}
                          onClick={() => openEdit(item)}
                        >
                          Edit
                        </button>
                      )}
                      {(canManage || (canRequest && item.approval_status === 'approved')) && (
                        <button
                          type="button"
                          className="btn btn-danger-outline"
                          aria-label={`${canRequest ? 'Ajukan Hapus' : 'Hapus'} Blok ${item.name}`}
                          onClick={() => setDeletingItem(item)}
                        >
                          {canRequest ? 'Ajukan Hapus' : 'Hapus'}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {pagination.last_page > 1 && (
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
          </>
        )}
      </section>

      <ModalDialog
        open={showForm}
        titleId="block-modal-title"
        onClose={() => setShowForm(false)}
        busy={saving}
        wide
      >
        <h2 id="block-modal-title">
          {editing ? 'Edit Blok' : canRequest ? 'Ajukan Blok Baru' : 'Tambah Blok Baru'}
        </h2>
        {villagesError && (
          <div
            className="alert-box alert-box--error"
            role="alert"
            style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
          >
            <span>{villagesError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadVillageOptions()}
            >
              Coba lagi
            </button>
          </div>
        )}
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSave} className="auth-form" noValidate>
          <fieldset className="form-section-fieldset">
            <legend className="form-section-legend">1. Wilayah Induk</legend>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="bf-village" className="field-label">
                  Desa
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <select
                id="bf-village"
                className="field-input"
                value={villageId}
                disabled={saving || Boolean(villagesError)}
                onChange={(e) => setVillageId(e.target.value)}
              >
                <option value="">-- Pilih desa --</option>
                {villages.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.district ? ` — Kec. ${v.district}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </fieldset>

          <fieldset className="form-section-fieldset">
            <legend className="form-section-legend">2. Identitas &amp; Ukuran Blok</legend>
            <div className="form-grid-2">
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="bf-name" className="field-label">
                    Nama Blok
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <input
                  id="bf-name"
                  type="text"
                  className="field-input"
                  value={name}
                  disabled={!villageId || saving}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={!villageId ? 'Pilih desa terlebih dahulu' : 'Contoh: Blok Utara'}
                />
              </div>
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="bf-area" className="field-label">
                    Luas (Ha)
                  </label>
                  <span className="field-required">Opsional</span>
                </div>
                <input
                  id="bf-area"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  className="field-input"
                  value={areaHectares}
                  disabled={!villageId || saving}
                  onChange={(e) => setAreaHectares(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="bf-desc" className="field-label">
                  Keterangan Tambahan
                </label>
                <span className="field-required">Opsional</span>
              </div>
              <input
                id="bf-desc"
                type="text"
                className="field-input"
                value={description}
                disabled={!villageId || saving}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </fieldset>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !villageId}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmingApproval)}
        titleId="block-approval-confirm-title"
        onClose={() => setConfirmingApproval(null)}
        busy={processingApproval}
      >
        <h2 id="block-approval-confirm-title">
          {confirmingApproval?.action === 'approve'
            ? 'Setujui Pengajuan Blok?'
            : 'Tolak Pengajuan Blok?'}
        </h2>
        <p className="text-body text-secondary">
          {confirmingApproval?.action === 'approve' ? (
            confirmingApproval.item.approval_status === 'pending_deletion' ? (
              <>
                Menyetujui pengajuan hapus untuk blok{' '}
                <strong>{confirmingApproval.item.name}</strong>
                {confirmingApproval.item.village?.name
                  ? ` (Desa ${confirmingApproval.item.village.name})`
                  : ''}{' '}
                akan memindahkan blok ke Pusat Data Terhapus sesuai aturan ketergantungan kebun.
              </>
            ) : (
              <>
                Blok <strong>{confirmingApproval?.item.name}</strong>
                {confirmingApproval?.item.village?.name
                  ? ` pada Desa ${confirmingApproval.item.village.name}`
                  : ''}{' '}
                akan diaktifkan sehingga dapat digunakan untuk pendaftaran kebun.
              </>
            )
          ) : (
            <>
              Pengajuan pada blok <strong>{confirmingApproval?.item.name}</strong>
              {confirmingApproval?.item.village?.name
                ? ` (Desa ${confirmingApproval.item.village.name})`
                : ''}{' '}
              akan ditolak dan status pengajuannya dibatalkan.
            </>
          )}
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={processingApproval}
            onClick={() => setConfirmingApproval(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className={
              confirmingApproval?.action === 'approve' ? 'btn btn-primary' : 'btn btn-danger'
            }
            disabled={processingApproval}
            onClick={() => void handleConfirmApproval()}
          >
            {processingApproval
              ? 'Memproses…'
              : confirmingApproval?.action === 'approve'
                ? 'Setujui'
                : 'Tolak Pengajuan'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(deletingItem)}
        titleId="block-del-title"
        onClose={() => setDeletingItem(null)}
        busy={deleting}
      >
        <h2 id="block-del-title">
          {canRequest ? 'Ajukan Penghapusan Blok?' : 'Pindahkan Blok ke Data Terhapus?'}
        </h2>
        <p className="text-body text-secondary">
          {canRequest ? (
            <>
              Permohonan penghapusan untuk blok <strong>{deletingItem?.name}</strong> akan dikirimkan
              ke Admin untuk ditinjau.
            </>
          ) : (
            <>
              Blok <strong>{deletingItem?.name}</strong>
              {deletingItem?.village?.name ? ` (Desa ${deletingItem.village.name})` : ''} akan
              dipindahkan ke Pusat Data Terhapus. Blok yang masih memiliki kebun aktif tidak dapat
              dihapus.
            </>
          )}
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deleting}
            onClick={() => setDeletingItem(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deleting}
            onClick={() => void handleDelete()}
          >
            {deleting ? 'Memproses…' : canRequest ? 'Ajukan Hapus' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
