import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { TerritoryLocationCard } from '../components/TerritoryLocationCard';
import { VillageCatalogModal } from '../components/VillageCatalogModal';
import { ROUTES } from '../router';
import type { VillageItem } from '../types/api';
import { formatDecimalId, formatNumberId } from '../utils/format';

interface VillageDetailPageProps {
  villageId: string;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function renderBlockApprovalBadge(status: string) {
  if (status === 'pending_addition') {
    return (
      <span className="status-badge status-badge--warning">
        <span aria-hidden="true">●</span>
        <span>Menunggu Persetujuan</span>
      </span>
    );
  }
  if (status === 'pending_deletion') {
    return (
      <span className="status-badge status-badge--error">
        <span aria-hidden="true">!</span>
        <span>Pengajuan Hapus</span>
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

export function VillageDetailPage({
  villageId,
  searchQuery = '',
  onNavigate,
}: VillageDetailPageProps) {
  const { roles, permissions } = useAuth();
  const canManage = roles.includes('super_admin') || permissions.includes('territory.manage');

  const rawReturn = new URLSearchParams(searchQuery).get('return');
  const cleanReturn = rawReturn ? new URLSearchParams(rawReturn).toString() : '';
  const backToVillagesPath = cleanReturn ? `${ROUTES.villages}?${cleanReturn}` : ROUTES.villages;

  const [village, setVillage] = useState<VillageItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAccessOrNotFound, setIsAccessOrNotFound] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsAccessOrNotFound(false);
      try {
        const data = await apiClient.villageDetail(villageId, signal);
        if (!signal?.aborted) {
          setVillage(data);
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
                ? 'Anda tidak memiliki akses untuk melihat desa ini.'
                : 'Data desa tidak ditemukan atau telah dipindahkan ke Data Terhapus.',
            );
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat detail desa.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [villageId],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  async function handleDelete() {
    if (!village) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteVillage(village.id);
      setShowDelete(false);
      onNavigate(backToVillagesPath);
    } catch (err) {
      setShowDelete(false);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memindahkan desa ke Data Terhapus.',
      );
    } finally {
      setDeleting(false);
    }
  }

  const blocks = village?.blocks ?? [];
  const administrativeText = village
    ? [
        `Desa ${village.name}`,
        village.district ? `Kec. ${village.district}` : null,
        village.regency,
        village.province,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

  return (
    <AdminLayout
      activePage="villages"
      breadcrumbTitle={village ? `Desa / ${village.name}` : 'Detail Desa'}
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
          <p className="text-body text-secondary">Memuat informasi desa…</p>
        </div>
      ) : village ? (
        <>
          {/* 1. Breadcrumb, Identitas, Wilayah Administratif, Ringkasan 3 Angka, & Peta Jujur */}
          <section className="card" aria-labelledby="village-detail-title">
            <nav className="breadcrumb-trail" aria-label="Jejak wilayah">
              <button
                type="button"
                className="breadcrumb-link"
                onClick={() => onNavigate(backToVillagesPath)}
              >
                Desa
              </button>
              <span aria-hidden="true">/</span>
              <span>{village.name}</span>
            </nav>

            <div className="page-header-row">
              <div>
                <h1 id="village-detail-title" className="page-title">
                  {village.name}
                </h1>
                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  Kode desa: <strong>{village.village_code || 'Belum ditetapkan'}</strong>
                </p>
              </div>

              {canManage && (
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Edit Desa ${village.name}`}
                    onClick={() => setShowEdit(true)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    aria-label={`Hapus Desa ${village.name}`}
                    onClick={() => setShowDelete(true)}
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>

            {/* 2. Kecamatan, Kabupaten/Kota, Provinsi */}
            <div className="meta-grid" style={{ marginTop: 18 }}>
              <div className="meta-tile">
                <span className="meta-tile-label">Kecamatan</span>
                <span className="meta-tile-value">{village.district || 'Belum tersedia'}</span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Kabupaten / Kota</span>
                <span className="meta-tile-value">{village.regency || 'Belum tersedia'}</span>
              </div>
              <div className="meta-tile">
                <span className="meta-tile-label">Provinsi</span>
                <span className="meta-tile-value">{village.province || 'Belum tersedia'}</span>
              </div>
            </div>

            {/* 3. Ringkasan 3 angka dalam cakupan akses pengguna: Blok, Kebun, Pohon */}
            <div className="summary-ledger-strip" aria-label="Ringkasan cakupan desa">
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Blok</span>
                <span className="summary-ledger-value">
                  {formatNumberId(village.blocks_count ?? blocks.length)}
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Kebun</span>
                <span className="summary-ledger-value">
                  {formatNumberId(village.gardens_count ?? 0)}
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Pohon</span>
                <span className="summary-ledger-value">
                  {formatNumberId(village.trees_count ?? 0)}
                </span>
              </div>
            </div>

            {/* 4. Lokasi / Peta Jujur */}
            <TerritoryLocationCard
              heading="Lokasi Wilayah Desa"
              administrativeText={administrativeText}
              latitude={village.latitude}
              longitude={village.longitude}
            />
          </section>

          {/* 5. Daftar Blok dalam Desa */}
          <section className="card" aria-labelledby="village-blocks-heading">
            <div className="page-header-row">
              <div>
                <h2 id="village-blocks-heading" className="panel-heading">
                  Daftar Blok di Desa {village.name}
                </h2>
                <p className="panel-sub">
                  Pilih nama blok atau tekan Lihat detail untuk meninjau kebun di dalam blok.
                </p>
              </div>
            </div>

            {blocks.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 16 }}>
                <strong>Belum ada data untuk ditampilkan.</strong>
                <p>Blok dalam cakupan akses Anda pada desa ini akan tampil di sini.</p>
              </div>
            ) : (
              <>
                <div
                  className="table-wrap territory-desktop-table"
                  tabIndex={0}
                  role="region"
                  aria-labelledby="village-blocks-heading"
                  style={{ marginTop: 16 }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Nama Blok</th>
                        <th scope="col">Luas (Ha)</th>
                        <th scope="col">Kebun &amp; Pohon</th>
                        <th scope="col">Status</th>
                        <th scope="col">Aksi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {blocks.map((block) => (
                        <tr key={block.id}>
                          <td>
                            <button
                              type="button"
                              className="table-primary-link"
                              onClick={() => onNavigate(ROUTES.blockDetail(block.id))}
                            >
                              {block.name}
                            </button>
                            {block.block_code && (
                              <div className="text-sm text-secondary">
                                Kode: {block.block_code}
                              </div>
                            )}
                          </td>
                          <td>
                            {block.area_hectares != null
                              ? `${formatDecimalId(block.area_hectares)} Ha`
                              : '—'}
                          </td>
                          <td>
                            {formatNumberId(block.gardens_count ?? 0)} kebun •{' '}
                            {formatNumberId(block.trees_count ?? 0)} pohon
                          </td>
                          <td>{renderBlockApprovalBadge(block.approval_status)}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-compact"
                              onClick={() => onNavigate(ROUTES.blockDetail(block.id))}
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
                  {blocks.map((block) => (
                    <article key={block.id} className="garden-mobile-card">
                      <div className="garden-mobile-head">
                        <div>
                          <h3 className="garden-mobile-title">{block.name}</h3>
                          {block.block_code && (
                            <p className="text-sm text-secondary">Kode: {block.block_code}</p>
                          )}
                        </div>
                        {renderBlockApprovalBadge(block.approval_status)}
                      </div>
                      <p className="text-sm text-secondary">
                        {block.area_hectares != null
                          ? `Luas ${formatDecimalId(block.area_hectares)} Ha • `
                          : ''}
                        {formatNumberId(block.gardens_count ?? 0)} kebun •{' '}
                        {formatNumberId(block.trees_count ?? 0)} pohon
                      </p>
                      <div className="garden-mobile-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => onNavigate(ROUTES.blockDetail(block.id))}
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

      <VillageCatalogModal
        open={showEdit}
        editing={village}
        onClose={() => setShowEdit(false)}
        onSaved={(_saved, msg) => {
          setFeedback(msg);
          void loadDetail();
        }}
      />

      <ModalDialog
        open={showDelete && Boolean(village)}
        titleId="village-detail-delete-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="village-detail-delete-title">Pindahkan Desa ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Desa <strong>{village?.name}</strong> akan dipindahkan ke Data Terhapus. Data dapat
          dipulihkan oleh Super Admin sesuai kebijakan sistem.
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
