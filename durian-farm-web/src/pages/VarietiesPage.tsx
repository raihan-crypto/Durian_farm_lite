import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type { DurianVarietyItem } from '../types/api';
import { formatNumberId } from '../utils/format';

interface VarietiesPageProps {
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

export function VarietiesPage({ searchQuery = '', onNavigate }: VarietiesPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('varieties.manage');

  const queryParams = useMemo(() => new URLSearchParams(searchQuery), [searchQuery]);
  const detailId = queryParams.get('detail')?.trim() || '';

  const [items, setItems] = useState<DurianVarietyItem[]>([]);
  const [search, setSearch] = useState(() => queryParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>(() => {
    const raw = queryParams.get('status');
    return raw === 'active' || raw === 'inactive' ? raw : 'all';
  });
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Detail record state (reuses loaded list item and refreshes from detail endpoint)
  const [detailItem, setDetailItem] = useState<DurianVarietyItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Create / Edit modal state
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DurianVarietyItem | null>(null);
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [characteristics, setCharacteristics] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation modal state (only triggered from detail page)
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const listStateQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    return params.toString();
  }, [search, statusFilter]);

  const visibleItems = useMemo(() => {
    if (statusFilter === 'active') return items.filter((it) => it.is_active !== false);
    if (statusFilter === 'inactive') return items.filter((it) => it.is_active === false);
    return items;
  }, [items, statusFilter]);

  const backToListPath = listStateQuery ? `${ROUTES.varieties}?${listStateQuery}` : ROUTES.varieties;

  useEffect(() => {
    if (detailId || typeof window === 'undefined' || window.location.pathname !== ROUTES.varieties) {
      return;
    }
    const desiredSearch = listStateQuery ? `?${listStateQuery}` : '';
    if (window.location.search !== desiredSearch) {
      window.history.replaceState(null, '', `${ROUTES.varieties}${desiredSearch}`);
    }
  }, [detailId, listStateQuery]);

  const loadVarieties = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.varieties(
          { search: search.trim() || undefined, per_page: 50 },
          signal,
        );
        if (!signal?.aborted) setItems(res?.items ?? []);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat varietas.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [search],
  );

  useEffect(() => {
    const controller = new AbortController();
    const t = setTimeout(() => void loadVarieties(controller.signal), 200);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [loadVarieties]);

  const loadVarietyDetail = useCallback(
    async (targetId: string, signal?: AbortSignal) => {
      setDetailLoading(true);
      setDetailError(null);
      try {
        const data = await apiClient.varietyDetail(targetId, signal);
        if (!signal?.aborted) {
          setDetailItem(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setDetailError(
            err instanceof ApiError ? err.message : 'Gagal memuat detail varietas durian.',
          );
        }
      } finally {
        if (!signal?.aborted) {
          setDetailLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (!detailId) {
      setDetailItem(null);
      setDetailError(null);
      setShowDelete(false);
      return;
    }
    const cached = items.find((it) => it.id === detailId) ?? null;
    if (cached) {
      setDetailItem((prev) => (prev?.id === detailId ? prev : cached));
    }
    const controller = new AbortController();
    void loadVarietyDetail(detailId, controller.signal);
    return () => controller.abort();
  }, [detailId, loadVarietyDetail]);

  const activeVariety = useMemo(() => {
    if (!detailId) return null;
    if (detailItem?.id === detailId) return detailItem;
    return items.find((it) => it.id === detailId) ?? null;
  }, [detailId, detailItem, items]);

  function openDetail(item: DurianVarietyItem) {
    setFeedback(null);
    setDetailError(null);
    setDetailItem(item);
    const params = new URLSearchParams(listStateQuery);
    params.set('detail', item.id);
    onNavigate(`${ROUTES.varieties}?${params.toString()}`);
  }

  function openCreate() {
    setEditing(null);
    setName('');
    setOrigin('');
    setCharacteristics('');
    setDescription('');
    setIsActive(true);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(item: DurianVarietyItem) {
    setEditing(item);
    setName(item.name);
    setOrigin(item.origin ?? '');
    setCharacteristics(item.characteristics ?? '');
    setDescription(item.description ?? '');
    setIsActive(item.is_active !== false);
    setFormError(null);
    setShowForm(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama varietas wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      // FR-NAV-06 & Design Spec §5: variety code is never created or edited client-side
      const payload = {
        name: name.trim(),
        origin: origin.trim() || undefined,
        characteristics: characteristics.trim() || undefined,
        description: description.trim() || undefined,
        is_active: isActive,
      };
      if (editing) {
        const updated = await apiClient.updateVariety(editing.id, payload);
        setDetailItem((prev) => (prev?.id === editing.id ? updated : prev));
        setFeedback(`Varietas "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createVariety(payload);
        setFeedback(`Varietas "${payload.name}" berhasil ditambahkan.`);
      }
      setShowForm(false);
      void loadVarieties();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan varietas.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!activeVariety) return;
    setDeleting(true);
    setDetailError(null);
    try {
      await apiClient.deleteVariety(activeVariety.id);
      setShowDelete(false);
      setFeedback('Data dipindahkan ke Data Terhapus.');
      void loadVarieties();
      onNavigate(backToListPath);
    } catch (err) {
      setShowDelete(false);
      setDetailError(
        err instanceof ApiError
          ? err.message
          : 'Varietas tidak dapat dihapus karena masih digunakan oleh data pohon. Silakan nonaktifkan varietas ini.',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AdminLayout
      activePage="varieties"
      breadcrumbTitle={
        detailId
          ? activeVariety
            ? `Varietas Durian / ${activeVariety.name}`
            : 'Detail Varietas Durian'
          : 'Varietas Durian'
      }
      onNavigate={onNavigate}
    >
      {detailId ? (
        <>
          {feedback && (
            <div className="alert-box alert-box--info" role="status">
              <span className="alert-icon" aria-hidden="true">
                ✓
              </span>
              <span>{feedback}</span>
            </div>
          )}

          {detailError && (
            <div
              className="alert-box alert-box--error"
              role="alert"
              style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="alert-icon" aria-hidden="true">
                  !
                </span>
                <span>{detailError}</span>
              </div>
              {!activeVariety && (
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => onNavigate(backToListPath)}
                >
                  Kembali ke daftar
                </button>
              )}
            </div>
          )}

          {detailLoading && !activeVariety ? (
            <div className="card" role="status">
              <p className="text-body text-secondary">Memuat detail varietas durian…</p>
            </div>
          ) : activeVariety ? (
            <section className="card" aria-labelledby="variety-detail-title">
              <nav className="breadcrumb-trail" aria-label="Jejak katalog varietas">
                <button
                  type="button"
                  className="breadcrumb-link"
                  onClick={() => onNavigate(backToListPath)}
                >
                  Varietas Durian
                </button>
                <span aria-hidden="true">/</span>
                <span>{activeVariety.name}</span>
              </nav>

              <div className="page-header-row">
                <div>
                  <span
                    className={
                      activeVariety.is_active !== false
                        ? 'status-badge status-badge--success'
                        : 'status-badge'
                    }
                  >
                    <span aria-hidden="true">
                      {activeVariety.is_active !== false ? '✓' : '○'}
                    </span>
                    <span>{activeVariety.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                  </span>
                  <h1 id="variety-detail-title" className="page-title" style={{ marginTop: 8 }}>
                    {activeVariety.name}
                  </h1>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Kode Varietas:{' '}
                    {activeVariety.code ? (
                      <strong className="inline-code">{activeVariety.code}</strong>
                    ) : (
                      <span>Kode belum tersedia</span>
                    )}
                  </p>
                </div>

                {canManage && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      aria-label={`Edit Varietas ${activeVariety.name}`}
                      onClick={() => openEdit(activeVariety)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      aria-label={`Hapus Varietas ${activeVariety.name}`}
                      onClick={() => setShowDelete(true)}
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>

              <div className="meta-grid" style={{ marginTop: 18 }}>
                <div className="meta-tile">
                  <span className="meta-tile-label">Kode Varietas</span>
                  <span className="meta-tile-value">
                    {activeVariety.code || 'Belum tersedia'}
                  </span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Asal Daerah</span>
                  <span className="meta-tile-value">
                    {activeVariety.origin || 'Belum tersedia'}
                  </span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Pohon Terdaftar</span>
                  <span className="meta-tile-value">
                    {formatNumberId(activeVariety.trees_count ?? 0)} pohon
                  </span>
                </div>
              </div>

              <div className="meta-grid" style={{ marginTop: 16 }}>
                <div className="meta-tile">
                  <span className="meta-tile-label">Karakteristik Buah</span>
                  <span className="meta-tile-value">
                    {activeVariety.characteristics || 'Belum tercatat'}
                  </span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Deskripsi</span>
                  <span className="meta-tile-value">
                    {activeVariety.description || 'Belum tercatat'}
                  </span>
                </div>
              </div>
            </section>
          ) : null}
        </>
      ) : (
        <section className="card">
          <div className="page-header-row">
            <div>
              <h1 className="page-title">Varietas Durian</h1>
              <p className="text-body text-secondary">
                {formatNumberId(visibleItems.length)} varietas durian terdaftar beserta kode varietasnya.
              </p>
            </div>
            {canManage && (
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                Tambah Varietas
              </button>
            )}
          </div>

          <search
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            <input
              type="search"
              aria-label="Cari varietas atau kode"
              className="field-input search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama atau kode varietas…"
            />
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              aria-controls="varieties-filter-panel"
              onClick={() => setShowFilters((prev) => !prev)}
            >
              Filter{statusFilter !== 'all' ? ' (1)' : ''}
            </button>
          </search>

          {showFilters && (
            <div
              id="varieties-filter-panel"
              className="filter-panel"
              role="region"
              aria-label="Filter varietas durian"
              style={{ marginTop: 12 }}
            >
              <div className="field">
                <label htmlFor="var-status-filter" className="field-label">
                  Status Varietas
                </label>
                <select
                  id="var-status-filter"
                  className="field-input"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                >
                  <option value="all">Semua Status</option>
                  <option value="active">Aktif</option>
                  <option value="inactive">Nonaktif</option>
                </select>
              </div>
              <div
                className="field"
                style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-compact"
                  disabled={statusFilter === 'all'}
                  onClick={() => setStatusFilter('all')}
                >
                  Reset filter
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => setShowFilters(false)}
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {statusFilter !== 'all' && (
            <div className="active-chips-row" aria-label="Filter aktif">
              <button
                type="button"
                className="filter-chip"
                onClick={() => setStatusFilter('all')}
              >
                <span>Status: {statusFilter === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                <span aria-hidden="true">×</span>
              </button>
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
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadVarieties()}
              >
                Coba lagi
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat katalog varietas…
            </p>
          ) : visibleItems.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              {search.trim() || statusFilter !== 'all' ? (
                <>
                  <strong>Tidak ada varietas yang cocok</strong>
                  <p>Periksa kembali kata kunci pencarian atau filter status varietas.</p>
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setSearch('');
                        setStatusFilter('all');
                      }}
                    >
                      Reset semua
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <strong>Belum ada data varietas untuk ditampilkan.</strong>
                  <p>Tambahkan varietas durian agar dapat dipilih saat mendaftarkan pohon.</p>
                </>
              )}
            </div>
          ) : (
            <>
              <div
                className="table-wrap territory-desktop-table"
                tabIndex={0}
                role="region"
                aria-label="Daftar varietas durian"
                style={{ marginTop: 20 }}
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Kode</th>
                      <th scope="col">Nama Varietas</th>
                      <th scope="col">Asal</th>
                      <th scope="col">Pohon</th>
                      <th scope="col">Status</th>
                      <th scope="col">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleItems.map((v) => (
                      <tr key={v.id}>
                        <td>
                          {v.code ? (
                            <span className="inline-code">{v.code}</span>
                          ) : (
                            <span className="text-sm text-secondary">Kode belum tersedia</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="table-primary-link"
                            onClick={() => openDetail(v)}
                          >
                            {v.name}
                          </button>
                          {v.description && (
                            <div className="text-sm text-secondary">{v.description}</div>
                          )}
                        </td>
                        <td>{v.origin || 'Belum tersedia'}</td>
                        <td>{formatNumberId(v.trees_count ?? 0)} pohon</td>
                        <td>
                          <span
                            className={
                              v.is_active !== false
                                ? 'status-badge status-badge--success'
                                : 'status-badge'
                            }
                          >
                            <span aria-hidden="true">{v.is_active !== false ? '✓' : '○'}</span>
                            <span>{v.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            aria-label={`Selengkapnya Varietas ${v.name}`}
                            onClick={() => openDetail(v)}
                          >
                            Selengkapnya
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="territory-mobile-list" style={{ marginTop: 16 }}>
                {visibleItems.map((v) => (
                  <article key={v.id} className="garden-mobile-card">
                    <div className="garden-mobile-head">
                      <div>
                        <h2 className="garden-mobile-title">{v.name}</h2>
                        <p className="text-body" style={{ marginTop: 4 }}>
                          {v.code ? (
                            <>
                              Kode Varietas: <strong className="inline-code">{v.code}</strong>
                            </>
                          ) : (
                            <span className="text-secondary">Kode belum tersedia</span>
                          )}
                        </p>
                      </div>
                      <span className="status-badge status-badge--info">
                        <span>{formatNumberId(v.trees_count ?? 0)} pohon</span>
                      </span>
                    </div>
                    <p className="text-sm text-secondary">
                      Asal: {v.origin || 'Belum tersedia'} •{' '}
                      {v.is_active !== false ? 'Aktif' : 'Nonaktif'}
                    </p>
                    <div className="garden-mobile-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        aria-label={`Selengkapnya Varietas ${v.name}`}
                        onClick={() => openDetail(v)}
                      >
                        Selengkapnya
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <ModalDialog
        open={showForm}
        titleId="var-title"
        onClose={() => setShowForm(false)}
        busy={saving}
        wide
      >
        <h2 id="var-title">{editing ? 'Edit Varietas Durian' : 'Tambah Varietas Durian'}</h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">
              !
            </span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSave} className="auth-form">
          {editing && (
            <div className="card-raised">
              <p className="text-sm">
                <strong>Kode Varietas (Read-only):</strong>{' '}
                {editing.code ? (
                  <span className="inline-code">{editing.code}</span>
                ) : (
                  <span className="text-secondary">Kode belum tersedia</span>
                )}
              </p>
            </div>
          )}
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="v-name" className="field-label">
                Nama Varietas
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <input
              id="v-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="v-origin" className="field-label">
              Asal Daerah (Opsional)
            </label>
            <input
              id="v-origin"
              type="text"
              className="field-input"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="v-char" className="field-label">
              Karakteristik Buah (Opsional)
            </label>
            <input
              id="v-char"
              type="text"
              className="field-input"
              value={characteristics}
              onChange={(e) => setCharacteristics(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="v-desc" className="field-label">
              Deskripsi (Opsional)
            </label>
            <input
              id="v-desc"
              type="text"
              className="field-input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Varietas aktif (dapat dipilih saat mendaftarkan pohon baru)</span>
          </label>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showDelete && Boolean(activeVariety)}
        titleId="variety-delete-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="variety-delete-title">Pindahkan Varietas ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Varietas <strong>{activeVariety?.name}</strong> akan dipindahkan ke Data Terhapus. Data
          dapat dipulihkan oleh Super Admin sesuai kebijakan sistem.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deleting}
            onClick={() => setShowDelete(false)}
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
