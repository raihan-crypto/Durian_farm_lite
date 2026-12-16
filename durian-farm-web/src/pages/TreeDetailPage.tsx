import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { AlertTriangleIcon, CheckCircleIcon } from '../components/Icons';
import { ModalDialog } from '../components/ModalDialog';
import { QrCodeModal } from '../components/QrCodeModal';
import { TREE_STATUS_OPTIONS, TreeStatusBadge } from '../components/TreeStatusBadge';
import { ROUTES } from '../router';
import type {
  DurianVarietyItem,
  GardenItem,
  TreeHistoryPayload,
  TreeItem,
  TreeMeasurementItem,
  TreeQrCodeItem,
} from '../types/api';
import { formatDateId, formatDecimalId } from '../utils/format';

interface TreeDetailPageProps {
  treeId: string;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

const TIMELINE_LABELS: Record<string, string> = {
  measurement: 'Pengukuran',
  watering: 'Penyiraman',
  fertilization: 'Pemupukan',
  pruning: 'Pruning',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan Buah',
  harvest: 'Panen',
};

export function TreeDetailPage({ treeId, searchQuery, onNavigate }: TreeDetailPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('trees.manage');
  const canMeasure =
    isSuperAdmin ||
    permissions.includes('trees.measure') ||
    permissions.includes('trees.manage');

  const rawReturn = new URLSearchParams(searchQuery ?? '').get('return');
  const cleanReturn = rawReturn ? new URLSearchParams(rawReturn).toString() : '';
  const backToTreesPath = cleanReturn ? `${ROUTES.trees}?${cleanReturn}` : ROUTES.trees;

  const [tree, setTree] = useState<TreeItem | null>(null);
  const [measurements, setMeasurements] = useState<TreeMeasurementItem[]>([]);
  const [historyData, setHistoryData] = useState<TreeHistoryPayload | null>(null);
  const [qrCode, setQrCode] = useState<TreeQrCodeItem | null>(null);
  const [detailTab, setDetailTab] = useState<'measurements' | 'timeline' | 'photos'>('measurements');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // QR studio modal
  const [showQrModal, setShowQrModal] = useState(false);

  // Append-only measurement form
  const [showMeasure, setShowMeasure] = useState(false);
  const [measuredAt, setMeasuredAt] = useState(() => new Date().toISOString().slice(0, 10));
  const [heightM, setHeightM] = useState('');
  const [diameterCm, setDiameterCm] = useState('');
  const [canopyM, setCanopyM] = useState('');
  const [notes, setNotes] = useState('');
  const [savingMeasure, setSavingMeasure] = useState(false);
  const [measureError, setMeasureError] = useState<string | null>(null);

  // Edit tree modal (with Kode Pohon recalculation notice)
  const [showEdit, setShowEdit] = useState(false);
  const [editModalMode, setEditModalMode] = useState<'edit' | 'complete'>('edit');
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [varieties, setVarieties] = useState<DurianVarietyItem[]>([]);
  const [editGardenId, setEditGardenId] = useState('');
  const [editVarietyId, setEditVarietyId] = useState('');
  const [editTreeName, setEditTreeName] = useState('');
  const [editPlantedAt, setEditPlantedAt] = useState('');
  const [editPlantingAgeMonths, setEditPlantingAgeMonths] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Delete tree & photo confirmation modal states
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<string | null>(null);
  const [deletingPhoto, setDeletingPhoto] = useState(false);

  // Photo upload state
  const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const [detail, measRes, qrRes, histRes] = await Promise.all([
          apiClient.treeDetail(treeId, signal),
          apiClient.treeMeasurements(treeId, signal).catch(() => null),
          apiClient.treeQrCode(treeId, signal).catch(() => null),
          apiClient.treeHistory(treeId, signal).catch(() => null),
        ]);
        if (!signal?.aborted) {
          if (!detail || !detail.id) {
            setTree(null);
            setError('Data pohon tidak ditemukan atau tidak valid.');
            return;
          }
          setTree(detail);
          setMeasurements(measRes?.items ?? []);
          setQrCode(qrRes ?? detail.qr_code ?? null);
          setHistoryData(histRes);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setTree(null);
          setError(err instanceof ApiError ? err.message : 'Gagal memuat detail pohon.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [treeId],
  );

  useEffect(() => {
    setShowQrModal(false);
    setTree(null);
    setMeasurements([]);
    setHistoryData(null);
    setQrCode(null);
    const controller = new AbortController();
    void loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  useEffect(() => {
    if (!showEdit || (gardens.length > 0 && varieties.length > 0)) return;
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.treeVarietyOptions(controller.signal).catch(() => null),
    ]).then(([gRes, vRes]) => {
      if (!controller.signal.aborted) {
        setGardens(gRes?.items ?? []);
        setVarieties(vRes?.items ?? []);
      }
    });
    return () => controller.abort();
  }, [showEdit, gardens.length, varieties.length]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  function openEditModal(mode: 'edit' | 'complete' = 'edit') {
    if (!tree) return;
    setEditModalMode(mode);
    setEditGardenId(tree.garden_id);
    setEditVarietyId(tree.variety_id ?? '');
    setEditTreeName(tree.tree_name ?? '');
    setEditPlantedAt(tree.planted_at ?? '');
    setEditPlantingAgeMonths(
      tree.planting_age_months != null ? String(tree.planting_age_months) : '',
    );
    setEditStatus(tree.status);
    setEditNotes(tree.notes ?? '');
    setEditError(null);
    setShowEdit(true);
  }

  useEffect(() => {
    if (!tree || isSuperAdmin || !canManage) return;
    const params = new URLSearchParams(searchQuery ?? '');
    if (params.get('complete') === '1') {
      openEditModal('complete');
      window.requestAnimationFrame(() => document.getElementById('et-planted')?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tree?.id, searchQuery]);

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!tree) return;
    const parsedAgeMonths = editPlantingAgeMonths.trim()
      ? Number(editPlantingAgeMonths)
      : null;
    if (
      parsedAgeMonths !== null &&
      (!Number.isInteger(parsedAgeMonths) || parsedAgeMonths < 0 || parsedAgeMonths > 2400)
    ) {
      setEditError('Umur tanam harus berupa bilangan bulat antara 0 hingga 2400 bulan.');
      window.requestAnimationFrame(() => document.getElementById('et-age-months')?.focus());
      return;
    }
    setSavingEdit(true);
    setEditError(null);
    try {
      const updated = await apiClient.updateTree(tree.id, {
        garden_id: editGardenId,
        variety_id: editVarietyId || null,
        tree_name: editTreeName.trim() || undefined,
        planted_at: editPlantedAt || null,
        planting_age_months: parsedAgeMonths,
        status: editStatus,
        notes: editNotes.trim() || undefined,
      });
      setTree(updated);
      setShowEdit(false);
      setFeedback(
        editModalMode === 'complete'
          ? 'Data tanam pohon berhasil dilengkapi.'
          : 'Data pohon berhasil diperbarui.',
      );
      void loadAll();
    } catch (err) {
      setEditError(err instanceof ApiError ? err.message : 'Gagal memperbarui pohon.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteTree() {
    if (!tree) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteTree(tree.id);
      setShowDelete(false);
      onNavigate(backToTreesPath);
    } catch (err) {
      setShowDelete(false);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Pohon yang memiliki histori tidak dapat dihapus. Ubah status pohon sebagai gantinya.',
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handleSaveMeasurement(e: FormEvent) {
    e.preventDefault();
    if (!heightM.trim() && !diameterCm.trim() && !canopyM.trim()) {
      setMeasureError('Isi minimal satu ukuran (tinggi, diameter, atau lebar tajuk).');
      return;
    }
    setSavingMeasure(true);
    setMeasureError(null);
    try {
      await apiClient.createTreeMeasurement({
        tree_id: treeId,
        measured_at: measuredAt,
        height_m: heightM.trim() ? Number(heightM) : null,
        diameter_cm: diameterCm.trim() ? Number(diameterCm) : null,
        canopy_width_m: canopyM.trim() ? Number(canopyM) : null,
        notes: notes.trim() || undefined,
      });
      setShowMeasure(false);
      setHeightM('');
      setDiameterCm('');
      setCanopyM('');
      setNotes('');
      setFeedback('Pengukuran baru tersimpan sebagai histori tanpa menimpa data lama.');
      void loadAll();
    } catch (err) {
      setMeasureError(err instanceof ApiError ? err.message : 'Gagal menyimpan pengukuran.');
    } finally {
      setSavingMeasure(false);
    }
  }

  function handlePhotoFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setPhotoError(null);
    if (!file) {
      setSelectedPhoto(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('Ukuran foto maksimal 5 MB (JPEG, PNG, atau WebP).');
      return;
    }
    setSelectedPhoto(file);
    const preview = URL.createObjectURL(file);
    setPhotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return preview;
    });
  }

  async function handleUploadPhoto(e: FormEvent) {
    e.preventDefault();
    if (!selectedPhoto) {
      setPhotoError('Pilih file foto terlebih dahulu.');
      return;
    }
    setUploadingPhoto(true);
    setPhotoError(null);
    try {
      await apiClient.uploadTreePhoto(treeId, selectedPhoto, photoCaption);
      setSelectedPhoto(null);
      setPhotoCaption('');
      setPhotoPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setFeedback('Foto dokumentasi pohon berhasil diunggah.');
      void loadAll();
    } catch (err) {
      setPhotoError(
        err instanceof ApiError
          ? err.message
          : 'Gagal mengunggah foto. File pilihan Anda tetap dipertahankan untuk dicoba lagi.',
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleConfirmDeletePhoto() {
    if (!confirmDeletePhotoId) return;
    setDeletingPhoto(true);
    setError(null);
    try {
      await apiClient.deleteTreePhoto(treeId, confirmDeletePhotoId);
      setConfirmDeletePhotoId(null);
      setFeedback('Foto pohon berhasil dihapus.');
      void loadAll();
    } catch (err) {
      setConfirmDeletePhotoId(null);
      setError(err instanceof ApiError ? err.message : 'Gagal menghapus foto pohon.');
    } finally {
      setDeletingPhoto(false);
    }
  }

  const timelineItems = historyData?.timeline ?? [];
  const willAffectCode =
    tree !== null &&
    (editGardenId !== tree.garden_id || (editVarietyId || null) !== (tree.variety_id || null));

  const printLabelCode = (qrCode?.print_label_code || tree?.print_label_code || '').trim() || null;
  const primaryTreeCode = tree ? tree.tree_identity_number || tree.tree_code || null : null;
  const hasSeparateLocalCode = Boolean(
    tree && tree.tree_identity_number && tree.tree_code && tree.tree_identity_number !== tree.tree_code,
  );
  const treeDisplayTitle = tree
    ? tree.tree_name ||
      printLabelCode ||
      primaryTreeCode ||
      (tree.variety?.name ? `Pohon ${tree.variety.name}` : 'Pohon Durian')
    : 'Detail Pohon';

  const activeGardenForShell =
    !isSuperAdmin && tree?.garden
      ? {
          id: tree.garden_id,
          name: tree.garden.name,
          gardenCode: tree.garden.garden_code,
          locationLabel: [tree.garden.block?.village?.name, tree.garden.block?.name]
            .filter(Boolean)
            .join(' → '),
        }
      : undefined;

  return (
    <AdminLayout
      activePage={isSuperAdmin ? 'trees' : 'garden-trees'}
      breadcrumbTitle={
        tree
          ? isSuperAdmin
            ? `Pohon Durian / ${treeDisplayTitle}`
            : `${tree.garden?.name ?? 'Kebun'} / Pohon / ${treeDisplayTitle}`
          : 'Detail Pohon'
      }
      activeGarden={activeGardenForShell}
      onNavigate={onNavigate}
    >
      {feedback && (
        <div className="alert-box alert-box--info" role="status">
          <CheckCircleIcon size={16} />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div
          className="alert-box alert-box--error"
          role="alert"
          style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={() => void loadAll()}
          >
            Coba lagi
          </button>
        </div>
      )}

      {loading ? (
        <div className="card" role="status" aria-live="polite">
          <p className="text-body text-secondary">Memuat informasi pohon…</p>
        </div>
      ) : tree ? (
        <>
          <section className="card">
            <nav className="breadcrumb-trail" aria-label="Jejak pohon">
              {isSuperAdmin ? (
                <>
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onNavigate(backToTreesPath)}
                  >
                    Pohon Durian
                  </button>
                  {tree.garden && (
                    <>
                      <span aria-hidden="true">/</span>
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={() => onNavigate(ROUTES.gardenDetail(tree.garden_id))}
                      >
                        {tree.garden.name}
                      </button>
                    </>
                  )}
                  <span aria-hidden="true">/</span>
                  <span>{treeDisplayTitle}</span>
                </>
              ) : (
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() =>
                    onNavigate(
                      tree.garden
                        ? `${ROUTES.gardenDetail(tree.garden_id)}?tab=trees`
                        : ROUTES.trees,
                    )
                  }
                >
                  {tree.garden ? `Kembali ke Pohon ${tree.garden.name}` : 'Kembali ke daftar pohon'}
                </button>
              )}
            </nav>

            <div className="page-header-row">
              <div>
                <TreeStatusBadge status={tree.status} />
                <h1 className="page-title" style={{ marginTop: 8 }}>
                  {treeDisplayTitle}
                </h1>
                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  {printLabelCode ? (
                    <>
                      Label Fisik: <strong className="inline-code">{printLabelCode}</strong> •{' '}
                    </>
                  ) : null}
                  Kode Pohon:{' '}
                  <strong className="inline-code">{primaryTreeCode ?? 'Belum tersedia'}</strong>
                  {hasSeparateLocalCode ? ` • Kode lokal: ${tree.tree_code}` : ''}
                </p>
                {!isSuperAdmin && tree.garden && (
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Kebun asal: <strong>{tree.garden.name}</strong>
                    {tree.garden.block?.name ? ` (${tree.garden.block.name})` : ''}
                  </p>
                )}
              </div>
              <div className="page-header-actions">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowQrModal(true)}
                >
                  Lihat &amp; Unduh QR
                </button>
                {canMeasure && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setMeasureError(null);
                      setShowMeasure(true);
                    }}
                  >
                    Tambah Pengukuran
                  </button>
                )}
                {canManage && (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() =>
                        openEditModal(
                          !isSuperAdmin && !tree.planted_at && tree.planting_age_months == null
                            ? 'complete'
                            : 'edit',
                        )
                      }
                    >
                      {!isSuperAdmin && (!tree.planted_at && tree.planting_age_months == null)
                        ? 'Lengkapi data pohon'
                        : 'Edit'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline"
                      onClick={() => setShowDelete(true)}
                    >
                      Hapus
                    </button>
                  </>
                )}
              </div>
            </div>

            {!tree.planted_at && tree.planting_age_months == null && (
              <div
                className="alert-box alert-box--warning"
                role="status"
                style={{
                  marginTop: 16,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <AlertTriangleIcon size={16} />
                  <div>
                    <strong>Data tanam belum lengkap</strong>
                    <div className="text-sm text-secondary">
                      Tanggal tanam atau umur tanam pohon ini belum dicatat.
                    </div>
                  </div>
                </div>
                {canManage && (
                  <button
                    type="button"
                    className="btn btn-primary btn-compact"
                    onClick={() => openEditModal('complete')}
                  >
                    Lengkapi data pohon
                  </button>
                )}
              </div>
            )}

            <div className="meta-grid" style={{ marginTop: 20 }}>
              <div className="meta-tile">
                <span className="meta-tile-label">Konteks Wilayah &amp; Kebun</span>
                {tree.garden ? (
                  <button
                    type="button"
                    className="table-primary-link"
                    style={{ textAlign: 'left', justifySelf: 'start' }}
                    onClick={() => onNavigate(ROUTES.gardenDetail(tree.garden_id))}
                  >
                    {tree.garden.name}
                  </button>
                ) : (
                  <span className="meta-tile-value">Belum tersedia</span>
                )}
                <span className="meta-tile-sub">
                  {tree.garden?.block?.village?.name ?? '-'} → {tree.garden?.block?.name ?? '-'}
                </span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Varietas Durian</span>
                <span className="meta-tile-value">{tree.variety?.name ?? 'Belum tercatat'}</span>
                {tree.variety?.code && (
                  <span className="meta-tile-sub">Kode varietas: {tree.variety.code}</span>
                )}
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Tanggal / Umur Tanam</span>
                <span className="meta-tile-value">
                  {tree.planted_at
                    ? formatDateId(tree.planted_at)
                    : tree.planting_age_months != null
                      ? `${tree.planting_age_months} bulan`
                      : 'Belum tercatat'}
                </span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">QR Code Publik</span>
                <span className="meta-tile-value">
                  {qrCode ? (qrCode.is_active ? 'Aktif' : 'Nonaktif') : 'Siap dibuat'}
                </span>
                <button
                  type="button"
                  className="kpi-link"
                  onClick={() => setShowQrModal(true)}
                >
                  Pratinjau &amp; unduh QR
                </button>
              </div>
            </div>
          </section>

          {/* Tabs: Pengukuran, Histori Gabungan, Foto Dokumentasi */}
          <section className="card">
            <div
              className="tab-strip tab-strip--scroll"
              role="tablist"
              aria-label="Detail dan histori pohon"
              style={{ marginTop: 0 }}
              onKeyDown={(e) => {
                if (
                  e.key !== 'ArrowRight' &&
                  e.key !== 'ArrowLeft' &&
                  e.key !== 'Home' &&
                  e.key !== 'End'
                ) {
                  return;
                }
                const tabs = Array.from(
                  e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
                );
                const idx = tabs.indexOf(document.activeElement as HTMLButtonElement);
                if (idx === -1) return;
                e.preventDefault();
                const next =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? tabs.length - 1
                      : e.key === 'ArrowRight'
                        ? (idx + 1) % tabs.length
                        : (idx - 1 + tabs.length) % tabs.length;
                tabs[next]?.focus();
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'measurements'}
                className={detailTab === 'measurements' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => setDetailTab('measurements')}
              >
                Riwayat Pengukuran ({measurements.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'timeline'}
                className={detailTab === 'timeline' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => setDetailTab('timeline')}
              >
                Histori Aktivitas &amp; Panen ({timelineItems.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailTab === 'photos'}
                className={detailTab === 'photos' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => setDetailTab('photos')}
              >
                Foto Pohon ({tree.photos?.length ?? 0})
              </button>
            </div>

            {detailTab === 'measurements' ? (
              <div style={{ marginTop: 16 }}>
                <p className="panel-sub">
                  Setiap pengukuran disimpan sebagai histori baru dan tidak pernah menimpa nilai
                  sebelumnya.
                </p>
                {measurements.length === 0 ? (
                  <div className="empty-state">
                    <strong>Belum ada catatan pengukuran</strong>
                    <p>Tekan Tambah Pengukuran untuk mencatat tinggi, diameter, atau lebar tajuk.</p>
                  </div>
                ) : (
                  <>
                    <div
                      className="table-wrap petani-desktop-table"
                      tabIndex={0}
                      role="region"
                      aria-label="Tabel riwayat pengukuran pohon"
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Tanggal</th>
                            <th scope="col">Tinggi (m)</th>
                            <th scope="col">Diameter (cm)</th>
                            <th scope="col">Tajuk (m)</th>
                            <th scope="col">Pencatat</th>
                            <th scope="col">Catatan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {measurements.map((m) => (
                            <tr key={m.id}>
                              <td className="tabular-nums">{formatDateId(m.measured_at)}</td>
                              <td className="tabular-nums">
                                {m.height_m != null ? formatDecimalId(m.height_m) : 'Belum tercatat'}
                              </td>
                              <td className="tabular-nums">
                                {m.diameter_cm != null
                                  ? formatDecimalId(m.diameter_cm)
                                  : 'Belum tercatat'}
                              </td>
                              <td className="tabular-nums">
                                {m.canopy_width_m != null
                                  ? formatDecimalId(m.canopy_width_m)
                                  : 'Belum tercatat'}
                              </td>
                              <td>{m.recorder?.name ?? 'Belum tercatat'}</td>
                              <td>{m.notes || 'Belum tercatat'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div
                      className="petani-mobile-card-list"
                      aria-label="Daftar riwayat pengukuran pohon"
                    >
                      {measurements.map((m) => (
                        <article key={m.id} className="garden-mobile-card">
                          <div className="garden-mobile-head">
                            <h3 className="garden-mobile-title tabular-nums">
                              {formatDateId(m.measured_at)}
                            </h3>
                            <span className="text-sm text-secondary">
                              {m.recorder?.name ?? 'Pencatat belum tercatat'}
                            </span>
                          </div>
                          <div className="garden-mobile-meta">
                            <div>
                              <span>Tinggi</span>
                              <strong className="tabular-nums">
                                {m.height_m != null ? `${formatDecimalId(m.height_m)} m` : 'Belum tercatat'}
                              </strong>
                            </div>
                            <div>
                              <span>Diameter</span>
                              <strong className="tabular-nums">
                                {m.diameter_cm != null
                                  ? `${formatDecimalId(m.diameter_cm)} cm`
                                  : 'Belum tercatat'}
                              </strong>
                            </div>
                            <div>
                              <span>Tajuk</span>
                              <strong className="tabular-nums">
                                {m.canopy_width_m != null
                                  ? `${formatDecimalId(m.canopy_width_m)} m`
                                  : 'Belum tercatat'}
                              </strong>
                            </div>
                          </div>
                          {m.notes && (
                            <p className="text-sm text-secondary" style={{ margin: 0 }}>
                              Catatan: {m.notes}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : detailTab === 'timeline' ? (
              <div style={{ marginTop: 16 }}>
                <p className="panel-sub">
                  Urutan kronologis gabungan pengukuran, pemupukan, penyemprotan, pembungaan,
                  perkembangan buah, dan panen.
                </p>
                {timelineItems.length === 0 ? (
                  <div className="empty-state">
                    <strong>Belum ada riwayat aktivitas tercatat</strong>
                    <p>Seluruh catatan lapangan dan panen pohon ini akan muncul berurutan di sini.</p>
                  </div>
                ) : (
                  <>
                    <div
                      className="table-wrap petani-desktop-table"
                      tabIndex={0}
                      role="region"
                      aria-label="Tabel histori aktivitas dan panen pohon"
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Tanggal</th>
                            <th scope="col">Jenis</th>
                            <th scope="col">Ringkasan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {timelineItems.map((ev) => (
                            <tr key={`${ev.type}-${ev.id}`}>
                              <td className="tabular-nums">
                                {ev.occurred_at ? formatDateId(ev.occurred_at) : 'Belum tercatat'}
                              </td>
                              <td>
                                <span className="status-badge status-badge--info">
                                  <span>{TIMELINE_LABELS[ev.type] || ev.type}</span>
                                </span>
                              </td>
                              <td>{ev.summary || 'Belum tercatat'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div
                      className="petani-mobile-card-list"
                      aria-label="Daftar histori aktivitas dan panen pohon"
                    >
                      {timelineItems.map((ev) => (
                        <article key={`${ev.type}-${ev.id}`} className="garden-mobile-card">
                          <div className="garden-mobile-head">
                            <span className="status-badge status-badge--info">
                              <span>{TIMELINE_LABELS[ev.type] || ev.type}</span>
                            </span>
                            <span className="text-sm text-secondary tabular-nums">
                              {ev.occurred_at ? formatDateId(ev.occurred_at) : 'Belum tercatat'}
                            </span>
                          </div>
                          <p className="text-sm" style={{ margin: 0 }}>
                            {ev.summary || 'Ringkasan belum tercatat'}
                          </p>
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div style={{ marginTop: 16, display: 'grid', gap: 16 }}>
                {canMeasure && (
                  <form
                    onSubmit={handleUploadPhoto}
                    className="card-raised"
                    style={{ display: 'grid', gap: 12 }}
                  >
                    <strong>Unggah Foto Dokumentasi Pohon</strong>
                    {photoError && (
                      <div className="alert-box alert-box--error" role="alert">
                        <span className="alert-icon" aria-hidden="true">!</span>
                        <span>{photoError}</span>
                      </div>
                    )}
                    <div className="form-grid-2">
                      <div className="field">
                        <label htmlFor="tp-file" className="field-label">
                          Pilih Foto (JPEG/PNG/WebP, maks. 5 MB)
                        </label>
                        <input
                          id="tp-file"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="field-input"
                          onChange={handlePhotoFileChange}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="tp-caption" className="field-label">
                          Keterangan Foto (Opsional)
                        </label>
                        <input
                          id="tp-caption"
                          type="text"
                          className="field-input"
                          value={photoCaption}
                          onChange={(e) => setPhotoCaption(e.target.value)}
                          placeholder="Contoh: Kondisi tajuk pascapemupukan"
                        />
                      </div>
                    </div>
                    {photoPreview && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <img
                          src={photoPreview}
                          alt="Pratinjau foto pohon"
                          style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 8 }}
                        />
                        <span className="text-sm text-secondary">
                          Siap diunggah ke penyimpanan server
                        </span>
                      </div>
                    )}
                    <div className="row-actions">
                      <button
                        type="submit"
                        className="btn btn-primary btn-compact"
                        disabled={uploadingPhoto}
                      >
                        {uploadingPhoto ? 'Mengunggah…' : 'Unggah foto'}
                      </button>
                    </div>
                  </form>
                )}

                {!tree.photos || tree.photos.length === 0 ? (
                  <div className="empty-state">
                    <strong>Belum ada foto pohon</strong>
                    <p>Foto dokumentasi pohon yang diunggah akan tampil di galeri ini.</p>
                  </div>
                ) : (
                  <div className="photo-grid">
                    {tree.photos.map((p) => (
                      <figure key={p.id} className="photo-figure">
                        {p.url && (
                          <img
                            src={p.thumbnail_url || p.url}
                            alt={p.caption || 'Foto pohon'}
                            loading="lazy"
                          />
                        )}
                        <figcaption
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <span>{p.caption || 'Dokumentasi pohon'}</span>
                          {canManage && (
                            <button
                              type="button"
                              className="text-link-btn"
                              aria-label={`Hapus foto ${p.caption || 'dokumentasi pohon'}`}
                              onClick={() => setConfirmDeletePhotoId(p.id)}
                            >
                              Hapus
                            </button>
                          )}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          <QrCodeModal
            open={showQrModal}
            tree={tree}
            initialQrCode={qrCode}
            canManage={canManage}
            onClose={() => setShowQrModal(false)}
            onNavigate={onNavigate}
            onUpdated={(updated) => setQrCode(updated)}
          />

          <ModalDialog
            open={Boolean(confirmDeletePhotoId)}
            titleId="tree-photo-delete-title"
            onClose={() => setConfirmDeletePhotoId(null)}
            busy={deletingPhoto}
          >
            <h2 id="tree-photo-delete-title">Hapus Foto Dokumentasi Pohon?</h2>
            <p className="text-body text-secondary">
              Foto terpilih pada pohon <strong>{tree.tree_name || tree.tree_code}</strong> akan
              dihapus dari galeri dokumentasi pohon.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                autoFocus
                disabled={deletingPhoto}
                onClick={() => setConfirmDeletePhotoId(null)}
              >
                Batal
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={deletingPhoto}
                onClick={() => void handleConfirmDeletePhoto()}
              >
                {deletingPhoto ? 'Menghapus…' : 'Hapus Foto'}
              </button>
            </div>
          </ModalDialog>
        </>
      ) : (
        <section className="card">
          <div className="empty-state">
            <strong>Detail pohon tidak dapat ditampilkan</strong>
            <p>
              {error ||
                'Data pohon tidak ditemukan atau Anda tidak memiliki akses ke kebun pohon ini.'}
            </p>
            <div className="row-actions" style={{ marginTop: 12, justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-primary btn-compact"
                onClick={() => void loadAll()}
              >
                Coba lagi
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => onNavigate(isSuperAdmin ? backToTreesPath : ROUTES.gardens)}
              >
                {isSuperAdmin ? 'Kembali ke Pohon Durian' : 'Kembali ke Kebun Saya'}
              </button>
            </div>
          </div>
        </section>
      )}

      <ModalDialog
        open={showMeasure}
        titleId="meas-title"
        onClose={() => setShowMeasure(false)}
        busy={savingMeasure}
        wide
      >
        <h2 id="meas-title">Tambah Pengukuran Pohon</h2>
        <p className="text-sm text-secondary">
          Konteks: <strong>{tree?.tree_name || tree?.tree_code}</strong> (
          {tree?.garden?.name ?? 'Kebun'})
        </p>
        {measureError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{measureError}</span>
          </div>
        )}
        <form onSubmit={handleSaveMeasurement} className="auth-form">
          <div className="field">
            <label htmlFor="m-date" className="field-label">
              Tanggal Pengukuran
            </label>
            <input
              id="m-date"
              type="date"
              className="field-input"
              value={measuredAt}
              onChange={(e) => setMeasuredAt(e.target.value)}
            />
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="m-height" className="field-label">
                Tinggi Pohon (m)
              </label>
              <input
                id="m-height"
                type="number"
                step="0.01"
                min="0"
                className="field-input"
                value={heightM}
                onChange={(e) => setHeightM(e.target.value)}
                placeholder="Contoh: 4.5"
              />
            </div>
            <div className="field">
              <label htmlFor="m-diam" className="field-label">
                Diameter Batang (cm)
              </label>
              <input
                id="m-diam"
                type="number"
                step="0.1"
                min="0"
                className="field-input"
                value={diameterCm}
                onChange={(e) => setDiameterCm(e.target.value)}
                placeholder="Contoh: 18.5"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="m-canopy" className="field-label">
              Lebar Tajuk (m)
            </label>
            <input
              id="m-canopy"
              type="number"
              step="0.01"
              min="0"
              className="field-input"
              value={canopyM}
              onChange={(e) => setCanopyM(e.target.value)}
              placeholder="Contoh: 3.2"
            />
          </div>
          <div className="field">
            <label htmlFor="m-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="m-notes"
              type="text"
              className="field-input"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingMeasure}
              onClick={() => setShowMeasure(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingMeasure}>
              {savingMeasure ? 'Menyimpan…' : 'Simpan pengukuran'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showEdit && Boolean(tree)}
        titleId="edit-tree-title"
        onClose={() => setShowEdit(false)}
        busy={savingEdit}
        wide
      >
        <h2 id="edit-tree-title">
          {editModalMode === 'complete' ? 'Lengkapi Data Pohon' : 'Edit Pohon'}
        </h2>
        {editError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{editError}</span>
          </div>
        )}
        {willAffectCode && (
          <div className="alert-box alert-box--info" role="status">
            <span className="alert-icon" aria-hidden="true">i</span>
            <span>
              Perubahan kebun atau varietas akan memperbarui Kode Pohon secara otomatis dan tercatat
              di audit log.
            </span>
          </div>
        )}
        <form onSubmit={handleSaveEdit} className="auth-form">
          <div className="field">
            <label htmlFor="et-garden" className="field-label">
              Kebun
            </label>
            <select
              id="et-garden"
              className="field-input"
              value={editGardenId}
              onChange={(e) => setEditGardenId(e.target.value)}
            >
              {gardens.length === 0 && tree?.garden && (
                <option value={tree.garden_id}>{tree.garden.name}</option>
              )}
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="et-variety" className="field-label">
                Varietas
              </label>
              <select
                id="et-variety"
                className="field-input"
                value={editVarietyId}
                onChange={(e) => setEditVarietyId(e.target.value)}
              >
                <option value="">-- Belum dipilih --</option>
                {varieties.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.code ? ` (${v.code})` : ''}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="et-status" className="field-label">
                Status Kondisi
              </label>
              <select
                id="et-status"
                className="field-input"
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
              >
                {TREE_STATUS_OPTIONS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="et-name" className="field-label">
                Nama / Label Pohon
              </label>
              <input
                id="et-name"
                type="text"
                className="field-input"
                value={editTreeName}
                onChange={(e) => setEditTreeName(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="et-planted" className="field-label">
                Tanggal Tanam
              </label>
              <input
                id="et-planted"
                type="date"
                className="field-input"
                value={editPlantedAt}
                onChange={(e) => setEditPlantedAt(e.target.value)}
              />
            </div>
          </div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="et-age-months" className="field-label">
                Umur Tanam Saat Ini (bulan, opsional)
              </label>
              <input
                id="et-age-months"
                type="number"
                min="0"
                max="2400"
                step="1"
                className="field-input"
                value={editPlantingAgeMonths}
                onChange={(e) => setEditPlantingAgeMonths(e.target.value)}
                placeholder="Contoh: 18"
              />
            </div>
            <div className="field">
              <label htmlFor="et-notes" className="field-label">
                Catatan (Opsional)
              </label>
              <input
                id="et-notes"
                type="text"
                className="field-input"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
              />
            </div>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingEdit}
              onClick={() => setShowEdit(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingEdit}>
              {savingEdit ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showDelete && Boolean(tree)}
        titleId="del-tree-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="del-tree-title">Pindahkan Pohon ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          {measurements.length > 0 || timelineItems.length > 0
            ? 'Pohon ini sudah memiliki riwayat pengukuran, aktivitas, atau panen sehingga penghapusan akan ditolak server demi menjaga histori. Gunakan tombol Edit untuk mengubah status kondisi pohon (mis. Mati / Dikeluarkan).'
            : `Pohon "${tree?.tree_name || tree?.tree_code}" akan dipindahkan ke Data Terhapus. Data dapat dipulihkan oleh Super Admin sesuai kebijakan sistem.`}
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
          {measurements.length > 0 || timelineItems.length > 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowDelete(false);
                openEditModal();
              }}
            >
              Ubah Status Pohon
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger"
              disabled={deleting}
              onClick={() => void handleDeleteTree()}
            >
              {deleting ? 'Memindahkan…' : 'Hapus'}
            </button>
          )}
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
