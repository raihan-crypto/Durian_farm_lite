import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ROUTES } from '../router';
import type { DurianVarietyItem, GardenItem, PaginationMeta, TreeItem } from '../types/api';
import { formatDateId, formatNumberId } from '../utils/format';
import { AdminLayout } from './AdminLayout';
import { ModalDialog } from './ModalDialog';
import { TREE_STATUS_OPTIONS, TreeStatusBadge } from './TreeStatusBadge';

interface PetaniTreesDashboardProps {
  onNavigate: (path: string) => void;
}

function formatTreeAgeIfAvailable(tree: TreeItem): string | null {
  if (tree.planted_at) {
    return `Tanam ${formatDateId(tree.planted_at)}`;
  }
  if (typeof tree.planting_age_months === 'number' && Number.isFinite(tree.planting_age_months)) {
    const years = Math.floor(tree.planting_age_months / 12);
    const months = tree.planting_age_months % 12;
    if (years > 0 && months > 0) return `${years} thn ${months} bln`;
    if (years > 0) return `${years} tahun`;
    return `${months} bulan`;
  }
  return null;
}

/**
 * Dashboard Pohon for Petani per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN (§6.4 & §6.7)
 * & WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC (§5):
 * - Summarizes ALL trees across all gardens in Petani's account scope.
 * - Clickable tree cards show: kode pohon, nama kebun asal (always), varietas, status,
 *   and umur/tanggal tanam ONLY when available.
 * - Initial Add Tree form asks ONLY Kebun and Varietas; system auto-generates tree code.
 */
export function PetaniTreesDashboard({ onNavigate }: PetaniTreesDashboardProps) {
  const { permissions } = useAuth();
  const canManage = permissions.includes('trees.manage');

  const [items, setItems] = useState<TreeItem[]>([]);
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [varieties, setVarieties] = useState<DurianVarietyItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 18,
    total: 0,
  });

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filterGardenId, setFilterGardenId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Simplified Add Tree modal (ONLY Kebun & Varietas)
  const [showAddTree, setShowAddTree] = useState(false);
  const [gardenId, setGardenId] = useState('');
  const [varietyId, setVarietyId] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setAppliedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.treeVarietyOptions(controller.signal).catch(() => null),
    ]).then(([gRes, vRes]) => {
      if (!controller.signal.aborted) {
        const gList = gRes?.items ?? [];
        setGardens(gList);
        setVarieties(vRes?.items ?? []);
        if (gList.length === 1) {
          setGardenId((prev) => prev || gList[0].id);
        }
      }
    });
    return () => controller.abort();
  }, []);

  const loadTrees = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await apiClient.trees(
          {
            search: appliedSearch || undefined,
            garden_id: filterGardenId || undefined,
            status: filterStatus || undefined,
            page,
            per_page: 18,
          },
          signal,
        );
        if (!signal?.aborted) {
          setItems(res?.items ?? []);
          if (res?.pagination) setPagination(res.pagination);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat daftar pohon.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [appliedSearch, filterGardenId, filterStatus, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadTrees(controller.signal);
    return () => controller.abort();
  }, [loadTrees]);

  async function handleCreateTree(e: FormEvent) {
    e.preventDefault();
    if (!gardenId) {
      setFormError('Pilih kebun terlebih dahulu.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await apiClient.createTree({
        garden_id: gardenId,
        variety_id: varietyId || null,
        status: 'active',
      });
      setShowAddTree(false);
      setVarietyId('');
      setFeedback(
        `Pohon "${created.tree_identity_number || created.tree_code}" berhasil ditambahkan. Data penanaman dapat dilengkapi di Detail Pohon.`,
      );
      void loadTrees();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan pohon.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AdminLayout
      activePage="trees"
      breadcrumbTitle="Dashboard Pohon"
      activeGarden={null}
      onNavigate={onNavigate}
    >
      <header className="workspace-hero" aria-labelledby="petani-trees-heading">
        <div>
          <p className="section-kicker">Cakupan Akun Petani</p>
          <h1 id="petani-trees-heading" className="workspace-hero-title">
            Dashboard Pohon
          </h1>
          <p className="workspace-hero-sub">
            Total {formatNumberId(pagination.total)} pohon di seluruh kebun Anda. Pilih kartu pohon
            untuk melihat pengukuran, QR, dan riwayat.
          </p>
        </div>

        <div className="page-header-actions">
          {canManage && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={gardens.length === 0}
              onClick={() => {
                setFormError(null);
                setShowAddTree(true);
              }}
            >
              Tambah pohon
            </button>
          )}
        </div>
      </header>

      {feedback && (
        <div className="alert-box alert-box--info" role="status">
          <span className="alert-icon" aria-hidden="true">✓</span>
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="alert-box alert-box--error" role="alert">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>{error}</span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadTrees()}
            >
              Coba lagi
            </button>
          </div>
        </div>
      )}

      <section className="card" aria-labelledby="petani-trees-list-heading">
        <div className="page-header-row" style={{ gap: 12, flexWrap: 'wrap' }}>
          <h2 id="petani-trees-list-heading" className="panel-heading" style={{ margin: 0 }}>
            Daftar Pohon ({formatNumberId(pagination.total)})
          </h2>

          <div className="row-actions" style={{ flexWrap: 'wrap' }}>
            <label htmlFor="petani-trees-search" className="sr-only">
              Cari kode atau nama pohon
            </label>
            <input
              id="petani-trees-search"
              type="search"
              className="field-input search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode atau nama pohon…"
            />

            <label htmlFor="petani-trees-garden-filter" className="sr-only">
              Filter kebun
            </label>
            <select
              id="petani-trees-garden-filter"
              className="field-input"
              style={{ width: 'auto', minWidth: 160 }}
              value={filterGardenId}
              onChange={(e) => {
                setFilterGardenId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua kebun</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>

            <label htmlFor="petani-trees-status-filter" className="sr-only">
              Filter status pohon
            </label>
            <select
              id="petani-trees-status-filter"
              className="field-input"
              style={{ width: 'auto', minWidth: 140 }}
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua status</option>
              {TREE_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div role="status" aria-live="polite" style={{ marginTop: 18, display: 'grid', gap: 10 }}>
            <span className="skeleton-line" style={{ maxWidth: 260 }} />
            <span className="skeleton-line" style={{ maxWidth: 420 }} />
            <p className="text-sm text-secondary">Memuat daftar pohon…</p>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 18 }}>
            <strong>
              {appliedSearch || filterGardenId || filterStatus
                ? 'Tidak ada pohon yang cocok dengan filter'
                : 'Belum ada pohon terdaftar'}
            </strong>
            <p>
              {gardens.length === 0
                ? 'Daftarkan kebun terlebih dahulu sebelum menambahkan pohon.'
                : appliedSearch || filterGardenId || filterStatus
                  ? 'Ubah kata kunci atau bersihkan filter untuk melihat seluruh pohon Anda.'
                  : 'Tekan Tambah pohon dengan memilih kebun dan varietas. Kode pohon dibuat otomatis.'}
            </p>
            <div style={{ marginTop: 14, display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {(appliedSearch || filterGardenId || filterStatus) && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearch('');
                    setFilterGardenId('');
                    setFilterStatus('');
                    setPage(1);
                  }}
                >
                  Bersihkan filter
                </button>
              )}
              {canManage && gardens.length > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFormError(null);
                    setShowAddTree(true);
                  }}
                >
                  Tambah pohon
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="petani-tree-grid" style={{ marginTop: 18 }}>
              {items.map((tree) => {
                const displayCode = tree.tree_identity_number || tree.tree_code;
                const gardenName = tree.garden?.name ?? 'Kebun belum tercatat';
                const ageLabel = formatTreeAgeIfAvailable(tree);
                return (
                  <button
                    key={tree.id}
                    type="button"
                    className="petani-tree-card-btn"
                    aria-label={`Buka detail pohon ${displayCode} di ${gardenName}`}
                    onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                  >
                    <div className="petani-tree-card-head">
                      <span className="petani-tree-card-code">{displayCode}</span>
                      <TreeStatusBadge status={tree.status} />
                    </div>
                    {tree.tree_name && (
                      <span className="petani-tree-card-name">{tree.tree_name}</span>
                    )}
                    <div className="petani-tree-card-meta">
                      <span>
                        Kebun: <strong>{gardenName}</strong>
                      </span>
                      <span>
                        Varietas: <strong>{tree.variety?.name ?? 'Belum ditentukan'}</strong>
                      </span>
                      {ageLabel && <span>Umur / Tanam: {ageLabel}</span>}
                    </div>
                  </button>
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

      {/* Modal Tambah Pohon Ringkas (hanya Kebun + Varietas; kode pohon otomatis) */}
      <ModalDialog
        open={showAddTree}
        titleId="petani-add-tree-title"
        onClose={() => setShowAddTree(false)}
        busy={saving}
      >
        <h2 id="petani-add-tree-title">Tambah Pohon</h2>
        <p className="text-sm text-secondary">
          Pilih kebun dan varietas durian. Kode pohon dibuat otomatis oleh sistem; data penanaman
          dapat dilengkapi kemudian di Detail Pohon.
        </p>

        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleCreateTree} className="auth-form" noValidate>
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="pt-add-garden" className="field-label">
                Kebun
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <select
              id="pt-add-garden"
              className="field-input"
              value={gardenId}
              disabled={saving}
              onChange={(e) => {
                setGardenId(e.target.value);
                setFormError(null);
              }}
            >
              <option value="">-- Pilih kebun --</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="pt-add-variety" className="field-label">
              Varietas Durian
            </label>
            <select
              id="pt-add-variety"
              className="field-input"
              value={varietyId}
              disabled={saving}
              onChange={(e) => setVarietyId(e.target.value)}
            >
              <option value="">-- Pilih varietas --</option>
              {varieties.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.code ? ` (${v.code})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowAddTree(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan pohon'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
