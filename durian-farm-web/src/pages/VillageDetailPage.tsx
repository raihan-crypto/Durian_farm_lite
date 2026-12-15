import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import {
  parseCoordinatePair,
  TerritoryLocationCard,
} from '../components/TerritoryLocationCard';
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
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('territory.manage');
  const canManageCoordinates = isSuperAdmin && canManage;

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

  // Lokasi perwakilan Desa (Super Admin only)
  const [showCoordModal, setShowCoordModal] = useState(false);
  const [coordLat, setCoordLat] = useState('');
  const [coordLng, setCoordLng] = useState('');
  const [coordSource, setCoordSource] = useState('');
  const [coordSaving, setCoordSaving] = useState(false);
  const [coordError, setCoordError] = useState<string | null>(null);
  const [coordFieldErrors, setCoordFieldErrors] = useState<{
    latitude?: string;
    longitude?: string;
    coordinate_source?: string;
  }>({});
  const [showDeleteCoords, setShowDeleteCoords] = useState(false);
  const [deletingCoords, setDeletingCoords] = useState(false);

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

  function openCoordModal() {
    if (!village) return;
    setCoordLat(village.latitude != null ? String(village.latitude) : '');
    setCoordLng(village.longitude != null ? String(village.longitude) : '');
    setCoordSource(village.coordinate_source ?? '');
    setCoordError(null);
    setCoordFieldErrors({});
    setShowCoordModal(true);
  }

  async function handleSaveCoordinates(e: FormEvent) {
    e.preventDefault();
    if (!village) return;

    const latRaw = coordLat.trim();
    const lngRaw = coordLng.trim();
    const sourceRaw = coordSource.trim();
    const nextFieldErrors: {
      latitude?: string;
      longitude?: string;
      coordinate_source?: string;
    } = {};

    if (!latRaw && !lngRaw) {
      nextFieldErrors.latitude = 'Latitude wajib diisi bersama longitude.';
      nextFieldErrors.longitude = 'Longitude wajib diisi bersama latitude.';
    } else if (!latRaw) {
      nextFieldErrors.latitude = 'Latitude harus diisi bersama longitude.';
    } else if (!lngRaw) {
      nextFieldErrors.longitude = 'Longitude harus diisi bersama latitude.';
    }

    const latNum = Number(latRaw);
    const lngNum = Number(lngRaw);

    if (latRaw && (!Number.isFinite(latNum) || latNum < -90 || latNum > 90)) {
      nextFieldErrors.latitude = 'Latitude harus berupa angka valid antara -90 sampai 90.';
    }
    if (lngRaw && (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180)) {
      nextFieldErrors.longitude = 'Longitude harus berupa angka valid antara -180 sampai 180.';
    }
    if (sourceRaw.length > 100) {
      nextFieldErrors.coordinate_source = 'Sumber / metode penetapan maksimal 100 karakter.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setCoordFieldErrors(nextFieldErrors);
      setCoordError('Periksa kembali pasangan koordinat perwakilan Desa.');
      return;
    }

    setCoordSaving(true);
    setCoordError(null);
    setCoordFieldErrors({});
    try {
      const updated = await apiClient.updateVillageCoordinates(village.id, {
        latitude: latNum,
        longitude: lngNum,
        coordinate_source: sourceRaw || null,
      });
      setVillage((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              blocks: updated.blocks ?? prev.blocks,
            }
          : updated,
      );
      setShowCoordModal(false);
      setFeedback('Koordinat perwakilan Desa untuk peta/lokasi berhasil disimpan.');
    } catch (err) {
      if (err instanceof ApiError) {
        setCoordError(err.message);
        if (err.validationErrors) {
          setCoordFieldErrors({
            latitude: err.validationErrors.latitude?.[0],
            longitude: err.validationErrors.longitude?.[0],
            coordinate_source: err.validationErrors.coordinate_source?.[0],
          });
        }
      } else {
        setCoordError('Gagal menyimpan koordinat perwakilan Desa.');
      }
    } finally {
      setCoordSaving(false);
    }
  }

  async function handleDeleteCoordinates() {
    if (!village) return;
    setDeletingCoords(true);
    setError(null);
    try {
      const updated = await apiClient.deleteVillageCoordinates(village.id);
      setVillage((prev) =>
        prev
          ? {
              ...prev,
              ...updated,
              blocks: updated.blocks ?? prev.blocks,
            }
          : updated,
      );
      setShowDeleteCoords(false);
      setFeedback(
        'Koordinat perwakilan Desa untuk peta telah dihapus. Prakiraan cuaca BMKG tetap menggunakan kode wilayah Desa tingkat IV.',
      );
    } catch (err) {
      setShowDeleteCoords(false);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal menghapus koordinat perwakilan Desa.',
      );
    } finally {
      setDeletingCoords(false);
    }
  }

  const blocks = village?.blocks ?? [];
  const parsedVillageCoords = parseCoordinatePair(village?.latitude, village?.longitude);
  const hasCoordinates = Boolean(village?.has_weather_coordinates) || parsedVillageCoords !== null;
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

            {/* 4. Lokasi perwakilan Desa (peta/lokasi; terpisah dari kode wilayah BMKG) */}
            <div className="location-panel" aria-labelledby="village-weather-location-heading">
              <div className="page-header-row">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <h2 id="village-weather-location-heading" className="panel-heading" style={{ margin: 0 }}>
                      Lokasi perwakilan Desa
                    </h2>
                    <span
                      className={
                        hasCoordinates
                          ? 'status-badge status-badge--success'
                          : 'status-badge'
                      }
                    >
                      <span aria-hidden="true">{hasCoordinates ? '✓' : '○'}</span>
                      <span>{hasCoordinates ? 'Sudah diatur' : 'Belum diatur'}</span>
                    </span>
                  </div>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    <strong>Titik perwakilan Desa</strong> untuk tampilan peta/lokasi (opsional).
                    Prakiraan cuaca BMKG memakai kode wilayah tingkat IV:{' '}
                    <strong>{village.reference_code || 'Belum tersedia'}</strong>.
                  </p>
                </div>

                {canManageCoordinates && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={openCoordModal}
                    >
                      {hasCoordinates ? 'Ubah koordinat' : 'Atur koordinat'}
                    </button>
                    {hasCoordinates && (
                      <button
                        type="button"
                        className="btn btn-danger-outline btn-compact"
                        onClick={() => setShowDeleteCoords(true)}
                      >
                        Hapus koordinat
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isSuperAdmin && parsedVillageCoords ? (
                <>
                  <div className="meta-grid" style={{ marginTop: 14 }}>
                    <div className="meta-tile">
                      <span className="meta-tile-label">Latitude</span>
                      <span
                        className="meta-tile-value"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {parsedVillageCoords.lat.toFixed(6)}
                      </span>
                    </div>
                    <div className="meta-tile">
                      <span className="meta-tile-label">Longitude</span>
                      <span
                        className="meta-tile-value"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                      >
                        {parsedVillageCoords.lng.toFixed(6)}
                      </span>
                    </div>
                    <div className="meta-tile">
                      <span className="meta-tile-label">Sumber / Metode Penetapan</span>
                      <span className="meta-tile-value">
                        {village.coordinate_source || 'Belum dicatat'}
                      </span>
                    </div>
                  </div>

                  <TerritoryLocationCard
                    heading="Pratinjau Titik Perwakilan Desa"
                    administrativeText={administrativeText}
                    latitude={parsedVillageCoords.lat}
                    longitude={parsedVillageCoords.lng}
                  />
                </>
              ) : hasCoordinates ? (
                <div className="card-raised" role="status" style={{ marginTop: 14 }}>
                  <p className="text-sm text-secondary">
                    Koordinat perwakilan Desa sudah diatur untuk tampilan peta lokasi Desa ini.
                  </p>
                </div>
              ) : (
                <div className="card-raised" role="status" style={{ marginTop: 14 }}>
                  <p className="text-sm text-secondary">
                    Koordinat perwakilan Desa untuk peta belum diatur (opsional). Prakiraan cuaca
                    BMKG tetap menggunakan kode wilayah tingkat IV Desa.
                  </p>
                </div>
              )}
            </div>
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
        open={showCoordModal && Boolean(village)}
        titleId="village-coordinates-modal-title"
        onClose={() => setShowCoordModal(false)}
        busy={coordSaving}
      >
        <h2 id="village-coordinates-modal-title">
          {hasCoordinates ? 'Ubah Koordinat Perwakilan Desa' : 'Atur Koordinat Perwakilan Desa'}
        </h2>
        <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
          Masukkan titik koordinat perwakilan untuk peta Desa <strong>{village?.name}</strong>.
          Koordinat bersifat opsional dan tidak memengaruhi prakiraan cuaca BMKG.
        </p>

        {coordError && (
          <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 12 }}>
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{coordError}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSaveCoordinates(e)} noValidate style={{ marginTop: 14 }}>
          <div className="form-grid" style={{ display: 'grid', gap: 12 }}>
            <div className="field-group">
              <label htmlFor="village-coord-lat" className="field-label">
                Latitude <span aria-hidden="true">*</span>
              </label>
              <input
                id="village-coord-lat"
                name="latitude"
                type="text"
                inputMode="decimal"
                className="field-input"
                placeholder="Contoh: -6.917464"
                value={coordLat}
                onChange={(e) => setCoordLat(e.target.value)}
                disabled={coordSaving}
                aria-invalid={Boolean(coordFieldErrors.latitude)}
              />
              <span className="field-help">Rentang geografis valid: -90 sampai 90.</span>
              {coordFieldErrors.latitude && (
                <span className="field-error" role="alert">
                  {coordFieldErrors.latitude}
                </span>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="village-coord-lng" className="field-label">
                Longitude <span aria-hidden="true">*</span>
              </label>
              <input
                id="village-coord-lng"
                name="longitude"
                type="text"
                inputMode="decimal"
                className="field-input"
                placeholder="Contoh: 107.619123"
                value={coordLng}
                onChange={(e) => setCoordLng(e.target.value)}
                disabled={coordSaving}
                aria-invalid={Boolean(coordFieldErrors.longitude)}
              />
              <span className="field-help">Rentang geografis valid: -180 sampai 180.</span>
              {coordFieldErrors.longitude && (
                <span className="field-error" role="alert">
                  {coordFieldErrors.longitude}
                </span>
              )}
            </div>

            <div className="field-group">
              <label htmlFor="village-coord-source" className="field-label">
                Sumber / Metode Penetapan (opsional)
              </label>
              <input
                id="village-coord-source"
                name="coordinate_source"
                type="text"
                className="field-input"
                placeholder="Contoh: Titik tengah kantor Desa / survei lapangan"
                maxLength={100}
                value={coordSource}
                onChange={(e) => setCoordSource(e.target.value)}
                disabled={coordSaving}
                aria-invalid={Boolean(coordFieldErrors.coordinate_source)}
              />
              {coordFieldErrors.coordinate_source && (
                <span className="field-error" role="alert">
                  {coordFieldErrors.coordinate_source}
                </span>
              )}
            </div>
          </div>

          <div className="modal-actions" style={{ marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={coordSaving}
              onClick={() => setShowCoordModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={coordSaving}>
              {coordSaving ? 'Menyimpan…' : 'Simpan koordinat'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showDeleteCoords && Boolean(village)}
        titleId="village-delete-coords-title"
        onClose={() => setShowDeleteCoords(false)}
        busy={deletingCoords}
      >
        <h2 id="village-delete-coords-title">Hapus Koordinat Perwakilan Desa?</h2>
        <p className="text-body text-secondary">
          Koordinat perwakilan untuk peta Desa <strong>{village?.name}</strong> akan dihapus.
          Tampilan peta Desa tidak akan menampilkan penanda titik sampai koordinat diatur kembali;
          prakiraan cuaca BMKG tetap menggunakan kode wilayah Desa tingkat IV.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deletingCoords}
            onClick={() => setShowDeleteCoords(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deletingCoords}
            onClick={() => void handleDeleteCoordinates()}
          >
            {deletingCoords ? 'Menghapus…' : 'Hapus koordinat'}
          </button>
        </div>
      </ModalDialog>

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
