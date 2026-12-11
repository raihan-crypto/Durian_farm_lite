import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import {
  EMPTY_TERRITORY_FILTER,
  TerritoryFilterControl,
  type TerritoryFilterValue,
} from '../components/TerritoryFilterControl';
import { VillageCatalogModal } from '../components/VillageCatalogModal';
import { ROUTES } from '../router';
import type { PaginationMeta, TerritoryCatalogItem, VillageItem } from '../types/api';
import { formatNumberId } from '../utils/format';

interface VillagesPageProps {
  onNavigate: (path: string) => void;
}

export function VillagesPage({ onNavigate }: VillagesPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('territory.manage');

  const [items, setItems] = useState<VillageItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 15,
    total: 0,
  });
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [territoryFilter, setTerritoryFilter] = useState<TerritoryFilterValue>(EMPTY_TERRITORY_FILTER);
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState<'operational' | 'catalog'>('operational');
  const [catalogLevel, setCatalogLevel] = useState<'province' | 'regency' | 'district' | 'village'>('village');
  const [catalogItems, setCatalogItems] = useState<TerritoryCatalogItem[]>([]);
  const [catalogPagination, setCatalogPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 25,
    total: 0,
  });
  const [catalogPage, setCatalogPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Hierarchical catalog modal state
  const [showCatalogModal, setShowCatalogModal] = useState(false);
  const [editing, setEditing] = useState<VillageItem | null>(null);

  // Soft-delete modal state
  const [deletingItem, setDeletingItem] = useState<VillageItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadVillages = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsForbidden(false);
      try {
        if (viewMode === 'catalog') {
          const res = await apiClient.territoryCatalog(
            {
              level: catalogLevel,
              search: debouncedSearch || undefined,
              page: catalogPage,
              per_page: 25,
            },
            signal,
          );
          if (!signal?.aborted) {
            setCatalogItems(res?.items ?? []);
            if (res?.pagination) setCatalogPagination(res.pagination);
          }
          return;
        }

        const res = await apiClient.villages(
          {
            search: debouncedSearch || undefined,
            province: territoryFilter.provinceName || undefined,
            regency: territoryFilter.regencyName || undefined,
            district: territoryFilter.districtName || undefined,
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
            setError('Anda tidak memiliki izin untuk melihat daftar desa.');
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar desa.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [
      viewMode,
      catalogLevel,
      catalogPage,
      debouncedSearch,
      territoryFilter.provinceName,
      territoryFilter.regencyName,
      territoryFilter.districtName,
      page,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadVillages(controller.signal);
    return () => controller.abort();
  }, [loadVillages]);

  function openCreate() {
    setEditing(null);
    setShowCatalogModal(true);
  }

  function openEdit(item: VillageItem) {
    setEditing(item);
    setShowCatalogModal(true);
  }

  async function handleDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteVillage(deletingItem.id);
      setFeedback('Data dipindahkan ke Data Terhapus.');
      setDeletingItem(null);
      void loadVillages();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus desa.');
      setDeletingItem(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AdminLayout
      activePage="villages"
      breadcrumbTitle="Desa"
      onNavigate={onNavigate}
    >
      <section className="card">
        <nav className="tab-strip" aria-label="Bagian Wilayah" style={{ marginBottom: 14 }}>
          <a
            href={ROUTES.villages}
            className="tab-btn is-active"
            aria-current="page"
            onClick={(e) => {
              e.preventDefault();
              onNavigate(ROUTES.villages);
            }}
          >
            Desa
          </a>
          <a
            href={ROUTES.blocks}
            className="tab-btn"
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
            <h1 className="page-title">
              {viewMode === 'catalog' ? 'Katalog Referensi Wilayah' : 'Desa Operasional'}
            </h1>
            <p className="text-body text-secondary">
              {viewMode === 'catalog'
                ? `Menampilkan ${formatNumberId(catalogPagination.total)} entri referensi wilayah (terpisah dari desa operasional).`
                : `Total ${formatNumberId(pagination.total)} desa operasional yang memiliki blok dan kebun aktif.`}
            </p>
          </div>
          <div className="page-header-actions">
            <div className="tab-strip" role="tablist" aria-label="Mode tampilan desa">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'operational'}
                className={viewMode === 'operational' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => {
                  setViewMode('operational');
                  setPage(1);
                }}
              >
                Desa Operasional
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'catalog'}
                className={viewMode === 'catalog' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => {
                  setViewMode('catalog');
                  setCatalogPage(1);
                }}
              >
                Katalog Referensi
              </button>
            </div>
            {viewMode === 'catalog' && (
              <>
                <label className="sr-only" htmlFor="village-search">
                  Cari referensi wilayah
                </label>
                <input
                  id="village-search"
                  type="search"
                  className="field-input search-input"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setCatalogPage(1);
                  }}
                  placeholder="Cari nama atau kode referensi wilayah…"
                />
              </>
            )}
          </div>
        </div>

        {viewMode === 'operational' ? (
          <div style={{ marginTop: 14 }}>
            <TerritoryFilterControl
              idPrefix="villages"
              maxLevel="district"
              searchValue={search}
              searchPlaceholder="Cari nama desa…"
              searchAriaLabel="Cari nama desa"
              onSearchChange={setSearch}
              territory={territoryFilter}
              onTerritoryChange={(next) => {
                setTerritoryFilter(next);
                setPage(1);
              }}
              onResetFilters={() => {
                setTerritoryFilter(EMPTY_TERRITORY_FILTER);
                setPage(1);
              }}
              extraActions={
                canManage ? (
                  <button type="button" className="btn btn-primary" onClick={openCreate}>
                    Tambah Desa
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <label htmlFor="catalog-level-select" className="field-label" style={{ margin: 0 }}>
              Tingkat wilayah:
            </label>
            <select
              id="catalog-level-select"
              className="field-input"
              style={{ maxWidth: 220 }}
              value={catalogLevel}
              onChange={(e) => {
                setCatalogLevel(e.target.value as 'province' | 'regency' | 'district' | 'village');
                setCatalogPage(1);
              }}
            >
              <option value="province">Provinsi</option>
              <option value="regency">Kabupaten/Kota</option>
              <option value="district">Kecamatan</option>
              <option value="village">Desa / Kelurahan</option>
            </select>
          </div>
        )}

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
                onClick={() => void loadVillages()}
              >
                Coba lagi
              </button>
            )}
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            {viewMode === 'catalog' ? 'Memuat katalog wilayah…' : 'Memuat daftar desa…'}
          </p>
        ) : viewMode === 'catalog' ? (
          catalogItems.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Tidak ada entri katalog yang cocok</strong>
              <p>Ubah kata kunci pencarian atau pilih tingkat wilayah lain.</p>
            </div>
          ) : (
            <>
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Katalog referensi wilayah" style={{ marginTop: 20 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Kode Referensi</th>
                      <th>Nama Wilayah</th>
                      <th>Tingkat</th>
                      <th>Wilayah Administratif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {catalogItems.map((row) => (
                      <tr key={row.id}>
                        <td><code>{row.code}</code></td>
                        <td><strong>{row.name}</strong></td>
                        <td>
                          {row.level === 'province'
                            ? 'Provinsi'
                            : row.level === 'regency'
                              ? 'Kabupaten/Kota'
                              : row.level === 'district'
                                ? 'Kecamatan'
                                : 'Desa / Kelurahan'}
                        </td>
                        <td className="text-sm text-secondary">
                          {row.administrative_path || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pagination-row">
                <span className="text-sm text-secondary">
                  Halaman {catalogPagination.current_page} dari {catalogPagination.last_page}
                </span>
                <div className="pagination-buttons">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={catalogPagination.current_page <= 1}
                    onClick={() => setCatalogPage((p) => Math.max(1, p - 1))}
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={catalogPagination.current_page >= catalogPagination.last_page}
                    onClick={() => setCatalogPage((p) => p + 1)}
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            </>
          )
        ) : items.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            {debouncedSearch || territoryFilter.provinceName || territoryFilter.regencyName || territoryFilter.districtName ? (
              <>
                <strong>Tidak ada desa operasional yang cocok</strong>
                <p>Periksa kembali kata kunci pencarian atau filter wilayah Anda.</p>
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setTerritoryFilter(EMPTY_TERRITORY_FILTER);
                      setPage(1);
                    }}
                  >
                    Hapus filter
                  </button>
                </div>
              </>
            ) : (
              <>
                <strong>Belum ada desa operasional</strong>
                <p>
                  Desa akan muncul di daftar utama setelah memiliki sekurang-kurangnya satu Blok
                  yang digunakan oleh kebun aktif.
                </p>
              </>
            )}
          </div>
        ) : (
          <>
            <div
              className="table-wrap territory-desktop-table"
              tabIndex={0}
              role="region"
              aria-label="Daftar desa"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Nama Desa</th>
                    <th>Wilayah Administratif</th>
                    <th>Blok</th>
                    <th>Kebun</th>
                    <th>Pohon</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <button
                          type="button"
                          className="table-primary-link"
                          onClick={() => onNavigate(ROUTES.villageDetail(item.id))}
                        >
                          {item.name}
                        </button>
                        {item.village_code && (
                          <div className="text-sm text-secondary">Kode: {item.village_code}</div>
                        )}
                      </td>
                      <td>
                        {[
                          item.district ? `Kec. ${item.district}` : null,
                          item.regency,
                          item.province,
                        ]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </td>
                      <td>{formatNumberId(item.blocks_count)}</td>
                      <td>{formatNumberId(item.gardens_count)}</td>
                      <td>{formatNumberId(item.trees_count)}</td>
                      <td>
                        <div className="row-actions-split">
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            onClick={() => onNavigate(ROUTES.villageDetail(item.id))}
                          >
                            Lihat detail
                          </button>
                          {canManage && (
                            <div className="row-actions-secondary">
                              <button
                                type="button"
                                className="btn btn-outline btn-compact"
                                aria-label={`Edit Desa ${item.name}`}
                                onClick={() => openEdit(item)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="btn btn-danger-outline btn-compact"
                                aria-label={`Hapus Desa ${item.name}`}
                                onClick={() => setDeletingItem(item)}
                              >
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="territory-mobile-list" style={{ marginTop: 16 }}>
              {items.map((item) => (
                <article key={item.id} className="garden-mobile-card">
                  <div className="garden-mobile-head">
                    <div>
                      <h2 className="garden-mobile-title">{item.name}</h2>
                      <p className="text-sm text-secondary">
                        {[
                          item.district ? `Kec. ${item.district}` : null,
                          item.regency,
                        ]
                          .filter(Boolean)
                          .join(', ') || 'Wilayah administratif belum lengkap'}
                      </p>
                    </div>
                    {item.village_code && (
                      <span className="status-badge">
                        <span>Kode {item.village_code}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-secondary">
                    {formatNumberId(item.blocks_count)} blok •{' '}
                    {formatNumberId(item.gardens_count)} kebun •{' '}
                    {formatNumberId(item.trees_count)} pohon
                  </p>
                  <div className="garden-mobile-actions">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onNavigate(ROUTES.villageDetail(item.id))}
                    >
                      Lihat detail
                    </button>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          aria-label={`Edit Desa ${item.name}`}
                          onClick={() => openEdit(item)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger-outline"
                          aria-label={`Hapus Desa ${item.name}`}
                          onClick={() => setDeletingItem(item)}
                        >
                          Hapus
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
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

      <VillageCatalogModal
        open={showCatalogModal}
        editing={editing}
        onClose={() => setShowCatalogModal(false)}
        onSaved={(_saved, msg) => {
          setFeedback(msg);
          void loadVillages();
        }}
      />

      <ModalDialog
        open={Boolean(deletingItem)}
        titleId="village-del-title"
        onClose={() => setDeletingItem(null)}
        busy={deleting}
      >
        <h2 id="village-del-title">Pindahkan Desa ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Desa <strong>{deletingItem?.name}</strong> akan dipindahkan ke Data Terhapus. Data dapat
          dipulihkan oleh Super Admin sesuai kebijakan sistem.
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
            {deleting ? 'Memindahkan…' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
