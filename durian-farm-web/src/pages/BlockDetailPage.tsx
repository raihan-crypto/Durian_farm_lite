import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { TerritoryLocationCard } from '../components/TerritoryLocationCard';
import { ROUTES } from '../router';
import type { BlockItem, VillageItem } from '../types/api';
import {
  formatAreaM2,
  formatDecimalId,
  formatGardenNumber,
  formatNumberId,
  resolveAreaM2,
} from '../utils/format';

interface BlockDetailPageProps {
  blockId: string;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function renderApprovalStatus(status: string) {
  if (status === 'pending_addition') {
    return (
      <span className="status-badge status-badge--warning">
        <span aria-hidden="true">●</span>
        <span>Menunggu Persetujuan Penambahan</span>
      </span>
    );
  }
  if (status === 'pending_deletion') {
    return (
      <span className="status-badge status-badge--error">
        <span aria-hidden="true">!</span>
        <span>Menunggu Persetujuan Hapus</span>
      </span>
    );
  }
  return (
    <span className="status-badge status-badge--success">
      <span aria-hidden="true">✓</span>
      <span>Disetujui</span>
    </span>
  );
}

export function BlockDetailPage({
  blockId,
  searchQuery = '',
  onNavigate,
}: BlockDetailPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('territory.manage');
  const canRequest = false;

  const rawReturn = new URLSearchParams(searchQuery).get('return');
  const cleanReturn = rawReturn ? new URLSearchParams(rawReturn).toString() : '';
  const backToBlocksPath = cleanReturn ? `${ROUTES.blocks}?${cleanReturn}` : ROUTES.blocks;

  const [block, setBlock] = useState<BlockItem | null>(null);
  const [villages, setVillages] = useState<VillageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAccessOrNotFound, setIsAccessOrNotFound] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Edit modal
  const [showEdit, setShowEdit] = useState(false);
  const [villageId, setVillageId] = useState('');
  const [name, setName] = useState('');
  const [areaHectares, setAreaHectares] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Sensitive action confirmation modals (Approve/Reject & Delete)
  const [confirmingApproval, setConfirmingApproval] = useState<'approve' | 'reject' | null>(null);
  const [processingApproval, setProcessingApproval] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsAccessOrNotFound(false);
      try {
        const data = await apiClient.blockDetail(blockId, signal);
        if (!signal?.aborted) {
          setBlock(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          return;
        }
        if (!signal?.aborted) {
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setIsAccessOrNotFound(true);
            setError(
              err.status === 403
                ? 'Anda tidak memiliki akses untuk melihat blok ini.'
                : 'Data blok tidak ditemukan atau telah dipindahkan ke Data Terhapus.',
            );
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat detail blok.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [blockId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  useEffect(() => {
    if (!showEdit || villages.length > 0) {
      return;
    }
    const controller = new AbortController();
    apiClient
      .villages({ per_page: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setVillages(res?.items ?? []);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [showEdit, villages.length]);

  function openEditModal() {
    if (!block) return;
    setVillageId(block.village_id);
    setName(block.name);
    setAreaHectares(block.area_hectares != null ? String(block.area_hectares) : '');
    setDescription(block.description ?? '');
    setFormError(null);
    setShowEdit(true);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!block) return;
    if (!villageId) {
      setFormError('Pilih desa induk terlebih dahulu.');
      return;
    }
    if (!name.trim()) {
      setFormError('Nama blok wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.updateBlock(block.id, {
        village_id: villageId,
        name: name.trim(),
        area_hectares: areaHectares.trim() ? Number(areaHectares) : null,
        description: description.trim() || undefined,
      });
      setShowEdit(false);
      setFeedback(`Blok "${name.trim()}" berhasil diperbarui.`);
      void loadDetail();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan perubahan blok.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmApproval() {
    if (!block || !confirmingApproval) return;
    setProcessingApproval(true);
    setError(null);
    try {
      if (confirmingApproval === 'approve') {
        const res = await apiClient.approveBlock(block.id);
        setConfirmingApproval(null);
        if (!res && block.approval_status === 'pending_deletion') {
          onNavigate(backToBlocksPath);
          return;
        }
        setFeedback(`Pengajuan blok "${block.name}" berhasil disetujui.`);
      } else {
        const res = await apiClient.rejectBlock(block.id);
        setConfirmingApproval(null);
        if (!res && block.approval_status === 'pending_addition') {
          onNavigate(backToBlocksPath);
          return;
        }
        setFeedback(`Pengajuan blok "${block.name}" telah ditolak.`);
      }
      void loadDetail();
    } catch (err) {
      setConfirmingApproval(null);
      setError(err instanceof ApiError ? err.message : 'Gagal memproses persetujuan blok.');
    } finally {
      setProcessingApproval(false);
    }
  }

  async function handleDelete() {
    if (!block) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteBlock(block.id);
      setShowDelete(false);
      if (canRequest) {
        setFeedback(`Permohonan penghapusan blok "${block.name}" telah diajukan.`);
        void loadDetail();
      } else {
        onNavigate(backToBlocksPath);
      }
    } catch (err) {
      setShowDelete(false);
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus blok.');
    } finally {
      setDeleting(false);
    }
  }

  const gardens = block?.gardens ?? [];
  const isPending =
    block?.approval_status === 'pending_addition' ||
    block?.approval_status === 'pending_deletion';
  const administrativeText = block
    ? [
        block.name,
        block.village?.name ? `Desa ${block.village.name}` : null,
        block.village?.district ? `Kec. ${block.village.district}` : null,
        block.village?.regency,
        block.village?.province,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <AdminLayout
      activePage="blocks"
      breadcrumbTitle={block ? `Blok / ${block.name}` : 'Detail Blok'}
      onNavigate={onNavigate}
    >
      {feedback && (
        <div className="alert-box alert-box--info" role="status">
          <span className="alert-icon" aria-hidden="true">✓</span>
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          className="alert-box alert-box--error"
          role="alert"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
          {!isAccessOrNotFound && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadDetail()}
            >
              Coba lagi
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="card" role="status">
          <p className="text-body text-secondary">Memuat informasi blok…</p>
        </div>
      ) : block ? (
        <>
          <section className="card" aria-labelledby="block-detail-title">
            <nav className="breadcrumb-trail" aria-label="Jejak wilayah">
              <button
                type="button"
                className="breadcrumb-link"
                onClick={() => onNavigate(backToBlocksPath)}
              >
                Blok
              </button>
              {block.village && (
                <>
                  <span aria-hidden="true">→</span>
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onNavigate(ROUTES.villageDetail(block.village_id))}
                  >
                    Desa {block.village.name}
                  </button>
                </>
              )}
              <span aria-hidden="true">→</span>
              <span>{block.name}</span>
            </nav>

            <div className="page-header-row">
              <div>
                <div style={{ marginBottom: 8 }}>{renderApprovalStatus(block.approval_status)}</div>
                <h1 id="block-detail-title" className="page-title">
                  {block.name}
                </h1>
                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  Kode blok: <strong>{block.block_code || 'Menunggu persetujuan'}</strong>
                </p>
              </div>

              <div className="row-actions">
                {canManage && isPending && (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setConfirmingApproval('approve')}
                    >
                      Setujui
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      onClick={() => setConfirmingApproval('reject')}
                    >
                      Tolak
                    </button>
                  </>
                )}
                {canManage && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Edit Blok ${block.name}`}
                    onClick={openEditModal}
                  >
                    Edit
                  </button>
                )}
                {(canManage || (canRequest && block.approval_status === 'approved')) && (
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    aria-label={`Hapus Blok ${block.name}`}
                    onClick={() => setShowDelete(true)}
                  >
                    {canRequest ? 'Ajukan Hapus' : 'Hapus'}
                  </button>
                )}
              </div>
            </div>

            <div className="meta-grid" style={{ marginTop: 18 }}>
              <div className="meta-tile">
                <span className="meta-tile-label">Desa Induk</span>
                {block.village ? (
                  <button
                    type="button"
                    className="table-primary-link"
                    style={{ textAlign: 'left', justifySelf: 'start' }}
                    onClick={() => onNavigate(ROUTES.villageDetail(block.village_id))}
                  >
                    {block.village.name}
                  </button>
                ) : (
                  <span className="meta-tile-value">Belum tersedia</span>
                )}
                {block.village?.district && (
                  <span className="meta-tile-sub">Kec. {block.village.district}</span>
                )}
              </div>

              <div className="meta-tile">
                <span className="meta-tile-label">Luas Blok</span>
                <span className="meta-tile-value">
                  {block.area_hectares != null
                    ? `${formatDecimalId(block.area_hectares)} Ha`
                    : 'Belum diisi'}
                </span>
              </div>

              <div className="meta-tile">
                <span className="meta-tile-label">Keterangan</span>
                <span className="meta-tile-value" style={{ fontWeight: 500 }}>
                  {block.description || 'Tidak ada catatan tambahan'}
                </span>
              </div>
            </div>

            <div className="summary-ledger-strip" aria-label="Ringkasan cakupan blok">
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Kebun</span>
                <span className="summary-ledger-value">
                  {formatNumberId(block.gardens_count ?? gardens.length)}
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Pohon</span>
                <span className="summary-ledger-value">
                  {formatNumberId(block.trees_count ?? 0)}
                </span>
              </div>
            </div>

            <TerritoryLocationCard
              heading="Lokasi Blok"
              administrativeText={administrativeText}
              addressText={block.description}
              latitude={block.latitude}
              longitude={block.longitude}
              fallbackLatitude={block.village?.latitude}
              fallbackLongitude={block.village?.longitude}
              fallbackLabel="Perkiraan lokasi Desa"
            />
          </section>

          <section className="card" aria-labelledby="block-gardens-heading">
            <div className="page-header-row">
              <div>
                <h2 id="block-gardens-heading" className="panel-heading">
                  Daftar Kebun di {block.name}
                </h2>
                <p className="panel-sub">
                  Pilih nama kebun atau tekan Lihat detail untuk meninjau pohon, aktivitas, dan hasil panen.
                </p>
              </div>
            </div>

            {gardens.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 16 }}>
                <strong>Belum ada data untuk ditampilkan.</strong>
                <p>Kebun dalam cakupan akses Anda pada blok ini akan tampil di sini.</p>
              </div>
            ) : (
              <>
                <div
                  className="table-wrap territory-desktop-table"
                  tabIndex={0}
                  role="region"
                  aria-labelledby="block-gardens-heading"
                  style={{ marginTop: 16 }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Nama Kebun</th>
                        <th scope="col">Luas</th>
                        <th scope="col">Jumlah Pohon</th>
                        <th scope="col">Status</th>
                        <th scope="col">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gardens.map((garden) => (
                        <tr key={garden.id}>
                          <td>
                            <button
                              type="button"
                              className="table-primary-link"
                              onClick={() => onNavigate(ROUTES.gardenDetail(garden.id))}
                            >
                              {garden.name}
                            </button>
                            {garden.garden_code && (
                              <div className="text-sm text-secondary">
                                Nomor: {formatGardenNumber(garden.garden_code)}
                              </div>
                            )}
                          </td>
                          <td>
                            {formatAreaM2(garden.area_m2, garden.area_hectares, '—')}
                          </td>
                          <td>{formatNumberId(garden.trees_count ?? 0)} pohon</td>
                          <td>
                            <span
                              className={
                                garden.status === 'active'
                                  ? 'status-badge status-badge--success'
                                  : 'status-badge'
                              }
                            >
                              <span aria-hidden="true">
                                {garden.status === 'active' ? '✓' : '○'}
                              </span>
                              <span>{garden.status === 'active' ? 'Aktif' : garden.status}</span>
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              aria-label={`Lihat detail Kebun ${garden.name}`}
                              onClick={() => onNavigate(ROUTES.gardenDetail(garden.id))}
                            >
                              Lihat detail
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="territory-mobile-list" style={{ marginTop: 16 }}>
                  {gardens.map((garden) => (
                    <article key={garden.id} className="garden-mobile-card">
                      <div className="garden-mobile-head">
                        <div>
                          <h3 className="garden-mobile-title">{garden.name}</h3>
                          {garden.garden_code && (
                            <p className="text-sm text-secondary">
                              Nomor: {formatGardenNumber(garden.garden_code)}
                            </p>
                          )}
                        </div>
                        <span className="status-badge status-badge--info">
                          <span>{formatNumberId(garden.trees_count ?? 0)} pohon</span>
                        </span>
                      </div>
                      <p className="text-sm text-secondary">
                        {resolveAreaM2(garden.area_m2, garden.area_hectares) != null
                          ? `Luas ${formatAreaM2(garden.area_m2, garden.area_hectares)}`
                          : 'Luas belum diisi'}
                      </p>
                      <div className="garden-mobile-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => onNavigate(ROUTES.gardenDetail(garden.id))}
                        >
                          Lihat detail
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </>
      ) : null}

      <ModalDialog
        open={showEdit && Boolean(block)}
        titleId="block-detail-edit-title"
        onClose={() => setShowEdit(false)}
        busy={saving}
        wide
      >
        <h2 id="block-detail-edit-title">Edit Blok</h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSaveEdit} className="auth-form" noValidate>
          <fieldset className="form-section-fieldset">
            <legend className="form-section-legend">1. Wilayah Induk</legend>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="bd-village" className="field-label">
                  Desa
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <select
                id="bd-village"
                className="field-input"
                value={villageId}
                disabled={saving}
                onChange={(e) => setVillageId(e.target.value)}
              >
                {villages.length === 0 && block?.village && (
                  <option value={block.village_id}>{block.village.name}</option>
                )}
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
                  <label htmlFor="bd-name" className="field-label">
                    Nama Blok
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <input
                  id="bd-name"
                  type="text"
                  className="field-input"
                  value={name}
                  disabled={saving}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="bd-area" className="field-label">
                    Luas (Ha)
                  </label>
                  <span className="field-required">Opsional</span>
                </div>
                <input
                  id="bd-area"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  className="field-input"
                  value={areaHectares}
                  disabled={saving}
                  onChange={(e) => setAreaHectares(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="bd-desc" className="field-label">
                  Keterangan Tambahan
                </label>
                <span className="field-required">Opsional</span>
              </div>
              <input
                id="bd-desc"
                type="text"
                className="field-input"
                value={description}
                disabled={saving}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </fieldset>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowEdit(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmingApproval) && Boolean(block)}
        titleId="block-detail-approval-title"
        onClose={() => setConfirmingApproval(null)}
        busy={processingApproval}
      >
        <h2 id="block-detail-approval-title">
          {confirmingApproval === 'approve'
            ? 'Setujui Pengajuan Blok?'
            : 'Tolak Pengajuan Blok?'}
        </h2>
        <p className="text-body text-secondary">
          {confirmingApproval === 'approve' ? (
            block?.approval_status === 'pending_deletion' ? (
              <>
                Menyetujui pengajuan hapus untuk blok <strong>{block?.name}</strong>
                {block?.village?.name ? ` (Desa ${block.village.name})` : ''} akan memindahkan blok
                ke Pusat Data Terhapus sesuai aturan ketergantungan kebun.
              </>
            ) : (
              <>
                Blok <strong>{block?.name}</strong>
                {block?.village?.name ? ` pada Desa ${block.village.name}` : ''} akan diaktifkan
                sehingga dapat digunakan untuk pendaftaran kebun.
              </>
            )
          ) : (
            <>
              Pengajuan pada blok <strong>{block?.name}</strong>
              {block?.village?.name ? ` (Desa ${block.village.name})` : ''} akan ditolak.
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
            className={confirmingApproval === 'approve' ? 'btn btn-primary' : 'btn btn-danger'}
            disabled={processingApproval}
            onClick={() => void handleConfirmApproval()}
          >
            {processingApproval
              ? 'Memproses…'
              : confirmingApproval === 'approve'
                ? 'Setujui'
                : 'Tolak Pengajuan'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={showDelete && Boolean(block)}
        titleId="block-detail-delete-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="block-detail-delete-title">
          {canRequest ? 'Ajukan Penghapusan Blok?' : 'Pindahkan Blok ke Data Terhapus?'}
        </h2>
        <p className="text-body text-secondary">
          {canRequest ? (
            <>
              Permohonan penghapusan untuk blok <strong>{block?.name}</strong> akan dikirimkan ke
              Admin untuk ditinjau.
            </>
          ) : (
            <>
              Blok <strong>{block?.name}</strong>
              {block?.village?.name ? ` (Desa ${block.village.name})` : ''} akan dipindahkan ke Data
              Terhapus. Blok yang masih memiliki kebun aktif tidak dapat dihapus.
            </>
          )}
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
            {deleting ? 'Memproses…' : canRequest ? 'Ajukan Hapus' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
