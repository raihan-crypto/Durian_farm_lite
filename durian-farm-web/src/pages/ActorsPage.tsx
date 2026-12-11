import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import type { OwnerItem, PaginationMeta } from '../types/api';
import { formatNumberId } from '../utils/format';

interface ActorsPageProps {
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function formatOwnerCategory(ownerType?: string | null): string {
  if (ownerType === 'cooperative') return 'Kelompok Tani / Koperasi';
  if (ownerType === 'organization') return 'Organisasi / Perusahaan';
  return 'Perorangan';
}

export function ActorsPage({ onNavigate }: ActorsPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canView = isSuperAdmin || permissions.includes('ownership.view');
  const canManage = isSuperAdmin || permissions.includes('ownership.manage');

  const [owners, setOwners] = useState<OwnerItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [ownerTypeFilter, setOwnerTypeFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isForbidden, setIsForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create / Edit modal
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [ownerType, setOwnerType] = useState('individual');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Soft delete confirmation modal
  const [deletingItem, setDeletingItem] = useState<OwnerItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadPetaniProfiles = useCallback(
    async (signal?: AbortSignal) => {
      if (!canView) {
        setLoading(false);
        setIsForbidden(true);
        return;
      }
      setLoading(true);
      setError(null);
      setIsForbidden(false);
      try {
        const res = await apiClient.owners(
          {
            search: appliedSearch || undefined,
            owner_type: ownerTypeFilter || undefined,
            page,
            per_page: 20,
          },
          signal,
        );
        if (!signal?.aborted) {
          setOwners(res?.items ?? []);
          if (res?.pagination) setPagination(res.pagination);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          if (err instanceof ApiError && err.status === 403) {
            setIsForbidden(true);
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar profil Petani.');
          }
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [canView, appliedSearch, ownerTypeFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadPetaniProfiles(controller.signal);
    return () => controller.abort();
  }, [loadPetaniProfiles]);

  function openCreate() {
    setEditingId(null);
    setName('');
    setOwnerType('individual');
    setPhone('');
    setEmail('');
    setAddress('');
    setFormError(null);
    setShowForm(true);
  }

  function openEditOwner(item: OwnerItem) {
    setEditingId(item.id);
    setName(item.name);
    setOwnerType(item.owner_type || 'individual');
    setPhone(item.phone ?? '');
    setEmail(item.email ?? '');
    setAddress(item.address ?? '');
    setFormError(null);
    setShowForm(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        name: name.trim(),
        owner_type: ownerType,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        address: address.trim() || undefined,
      };
      if (editingId) {
        await apiClient.updateOwner(editingId, payload);
        setFeedback(`Profil Petani "${payload.name}" berhasil diperbarui.`);
      } else {
        await apiClient.createOwner(payload);
        setFeedback(`Profil Petani "${payload.name}" berhasil ditambahkan.`);
      }
      setShowForm(false);
      void loadPetaniProfiles();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan profil Petani.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteOwner(deletingItem.id);
      setFeedback(`Profil Petani "${deletingItem.name}" dipindahkan ke Data Terhapus.`);
      setDeletingItem(null);
      void loadPetaniProfiles();
    } catch (err) {
      setDeletingItem(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Profil Petani tidak dapat dihapus karena masih terhubung dengan kebun aktif.',
      );
    } finally {
      setDeleting(false);
    }
  }

  const hasActiveFilter = Boolean(appliedSearch || ownerTypeFilter);

  return (
    <AdminLayout
      activePage="actors-petani"
      breadcrumbTitle="Petani"
      onNavigate={onNavigate}
    >
      <section className="card">
        <div className="page-header-row">
          <div>
            <h1 className="page-title">Petani</h1>
            <p className="text-body text-secondary">
              Kelola profil Petani dan kategori kepemilikan dalam cakupan akun Anda. Hubungan kebun
              dikelola langsung pada detail masing-masing kebun.
            </p>
          </div>
          <div className="page-header-actions">
            <form
              className="search-form"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedSearch(search.trim());
                setPage(1);
              }}
            >
              <label htmlFor="petani-search" className="sr-only">
                Cari petani
              </label>
              <input
                id="petani-search"
                type="search"
                className="field-input search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama atau kontak…"
              />
              {search && (
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => {
                    setSearch('');
                    setAppliedSearch('');
                    setPage(1);
                  }}
                >
                  Bersihkan
                </button>
              )}
            </form>

            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((prev) => !prev)}
            >
              Filter{ownerTypeFilter ? ' (1)' : ''}
            </button>

            {canManage && (
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                Tambah Petani
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="filter-panel" aria-label="Filter daftar petani">
            <div className="field">
              <label htmlFor="petani-owner-type-filter" className="field-label">
                Kategori Kepemilikan
              </label>
              <select
                id="petani-owner-type-filter"
                className="field-input"
                value={ownerTypeFilter}
                onChange={(e) => {
                  setOwnerTypeFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Semua Kategori</option>
                <option value="individual">Perorangan</option>
                <option value="cooperative">Kelompok Tani / Koperasi</option>
                <option value="organization">Organisasi / Perusahaan</option>
              </select>
            </div>
            <div className="field" style={{ alignSelf: 'end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!ownerTypeFilter}
                onClick={() => {
                  setOwnerTypeFilter('');
                  setPage(1);
                }}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {hasActiveFilter && (
          <div className="active-chips-row">
            {appliedSearch && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setSearch('');
                  setAppliedSearch('');
                  setPage(1);
                }}
              >
                <span>Kata kunci: {appliedSearch}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {ownerTypeFilter && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setOwnerTypeFilter('');
                  setPage(1);
                }}
              >
                <span>Kategori: {formatOwnerCategory(ownerTypeFilter)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setSearch('');
                setAppliedSearch('');
                setOwnerTypeFilter('');
                setPage(1);
              }}
            >
              Reset filter
            </button>
          </div>
        )}

        {feedback && (
          <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">✓</span>
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadPetaniProfiles()}
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {isForbidden ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Akses ditolak</strong>
            <p>Akun Anda tidak memiliki izin untuk melihat profil Petani pada cakupan ini.</p>
          </div>
        ) : loading ? (
          <p className="text-body text-secondary" role="status" style={{ marginTop: 20 }}>
            Memuat daftar profil Petani…
          </p>
        ) : owners.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>
              {hasActiveFilter
                ? 'Tidak ada profil Petani yang cocok'
                : 'Belum ada data Petani dalam cakupan ini'}
            </strong>
            <p>
              {hasActiveFilter
                ? 'Coba ubah kata kunci pencarian atau reset filter kategori.'
                : 'Profil Petani yang terdaftar atau ditambahkan pada cakupan kebun akan tampil di sini.'}
            </p>
            {hasActiveFilter && (
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => {
                    setSearch('');
                    setAppliedSearch('');
                    setOwnerTypeFilter('');
                    setPage(1);
                  }}
                >
                  Hapus pencarian &amp; filter
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div
              className="table-wrap territory-desktop-table"
              tabIndex={0}
              role="region"
              aria-label="Daftar profil petani"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Petani</th>
                    <th scope="col">Kategori</th>
                    <th scope="col">Kontak</th>
                    <th scope="col">Alamat</th>
                    <th scope="col">Kebun Terhubung</th>
                    {canManage && <th scope="col">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {owners.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <strong>{o.name}</strong>
                      </td>
                      <td>{formatOwnerCategory(o.owner_type)}</td>
                      <td>{o.phone || o.email || 'Belum tersedia'}</td>
                      <td>{o.address || 'Belum tersedia'}</td>
                      <td>{formatNumberId(o.gardens_count ?? 0)} kebun</td>
                      {canManage && (
                        <td>
                          <div className="row-actions-split">
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Edit Petani ${o.name}`}
                              onClick={() => openEditOwner(o)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-compact"
                              aria-label={`Hapus Petani ${o.name}`}
                              onClick={() => setDeletingItem(o)}
                            >
                              Hapus
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="territory-mobile-list" style={{ marginTop: 16 }}>
              {owners.map((o) => (
                <article key={o.id} className="garden-mobile-card">
                  <div className="garden-mobile-head">
                    <div>
                      <h2 className="garden-mobile-title">{o.name}</h2>
                      <p className="text-sm text-secondary">{formatOwnerCategory(o.owner_type)}</p>
                    </div>
                    <span className="status-badge status-badge--info">
                      <span>{formatNumberId(o.gardens_count ?? 0)} kebun</span>
                    </span>
                  </div>
                  <p className="text-sm text-secondary">
                    Kontak: {o.phone || o.email || 'Belum tersedia'}
                  </p>
                  {o.address && (
                    <p className="text-sm text-secondary">Alamat: {o.address}</p>
                  )}
                  {canManage && (
                    <div className="garden-mobile-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => openEditOwner(o)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-outline"
                        onClick={() => setDeletingItem(o)}
                      >
                        Hapus
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>

            {pagination.last_page > 1 && (
              <div className="pagination-bar">
                <span className="text-sm text-secondary">
                  Halaman {pagination.current_page} dari {pagination.last_page} (
                  {formatNumberId(pagination.total)} profil)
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
        titleId="actor-modal-title"
        onClose={() => setShowForm(false)}
        busy={saving}
        wide
      >
        <h2 id="actor-modal-title">{editingId ? 'Edit Profil Petani' : 'Tambah Profil Petani'}</h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSave} className="auth-form">
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="act-name" className="field-label">
                Nama Lengkap
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <input
              id="act-name"
              type="text"
              className="field-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
            />
          </div>

          <div className="field">
            <label htmlFor="act-otype" className="field-label">
              Kategori Kepemilikan
            </label>
            <select
              id="act-otype"
              className="field-input"
              value={ownerType}
              onChange={(e) => setOwnerType(e.target.value)}
            >
              <option value="individual">Perorangan</option>
              <option value="cooperative">Kelompok Tani / Koperasi</option>
              <option value="organization">Organisasi / Perusahaan</option>
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="act-phone" className="field-label">
                Nomor Telepon (Opsional)
              </label>
              <input
                id="act-phone"
                type="tel"
                className="field-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
              />
            </div>

            <div className="field">
              <label htmlFor="act-email" className="field-label">
                Email (Opsional)
              </label>
              <input
                id="act-email"
                type="email"
                className="field-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="act-addr" className="field-label">
              Alamat (Opsional)
            </label>
            <textarea
              id="act-addr"
              className="field-input"
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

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
              {saving ? 'Menyimpan…' : 'Simpan profil'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(deletingItem)}
        titleId="actor-delete-title"
        onClose={() => setDeletingItem(null)}
        busy={deleting}
      >
        <h2 id="actor-delete-title">Hapus Profil Petani?</h2>
        <p className="text-body text-secondary">
          Profil Petani <strong>{deletingItem?.name}</strong> akan dipindahkan ke Data Terhapus.
          {deletingItem && (deletingItem.gardens_count ?? 0) > 0
            ? ' Profil yang masih memiliki hubungan kepemilikan kebun aktif akan ditolak oleh sistem.'
            : ' Data dapat dipulihkan oleh Super Admin sesuai masa retensi.'}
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
            onClick={() => void handleConfirmDelete()}
          >
            {deleting ? 'Menghapus…' : 'Pindahkan ke Data Terhapus'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
