import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import type {
  GardenItem,
  RegistrationBlockOption,
  TerritoryCompletionProvince,
} from '../types/api';
import { resolveAreaM2 } from '../utils/format';
import { ModalDialog } from './ModalDialog';

interface CompleteGardenModalProps {
  open: boolean;
  garden: GardenItem | null;
  mode: 'complete' | 'edit';
  onClose: () => void;
  onSaved: (updated: GardenItem, wasDraft: boolean) => void;
}

/**
 * Single unified "Lengkapi data" / "Edit Info Kebun" modal per PRD_KEBUN_DAN_WILAYAH §4.2:
 * - Collects Nama Kebun, Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok (01–30), Luas (m²),
 *   and optional Patokan / Deskripsi.
 * - Never auto-links draft_village_name by name alone; requires explicit hierarchy confirmation.
 * - Lazily & idempotently resolves 30 blocks for the selected canonical Desa.
 */
export function CompleteGardenModal({
  open,
  garden,
  mode,
  onClose,
  onSaved,
}: CompleteGardenModalProps) {
  const nameRef = useRef<HTMLInputElement>(null);

  const [provinces, setProvinces] = useState<TerritoryCompletionProvince[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [province, setProvince] = useState('');
  const [regency, setRegency] = useState('');
  const [district, setDistrict] = useState('');
  const [villageName, setVillageName] = useState('');
  const [villageId, setVillageId] = useState<string | null>(null);
  const [blockId, setBlockId] = useState('');
  const [blocks, setBlocks] = useState<RegistrationBlockOption[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [areaM2, setAreaM2] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIncompleteLocation = Boolean(garden && !garden.block_id);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await apiClient.territoryCompletionOptions();
      setProvinces(res.provinces ?? []);
    } catch {
      setCatalogError('Daftar wilayah belum dapat dimuat. Coba lagi.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadBlocksForVillage = useCallback(
    async (params: {
      village_id?: string | null;
      province?: string;
      regency?: string;
      district?: string;
      village_name?: string;
    }) => {
      setBlocksLoading(true);
      setError(null);
      try {
        const res = await apiClient.resolveVillageBlocks(params);
        setVillageId(res.village.id);
        setBlocks(res.blocks ?? []);
        return res.blocks ?? [];
      } catch (err) {
        setBlocks([]);
        setError(
          err instanceof ApiError
            ? err.message
            : 'Daftar blok desa belum dapat dimuat.',
        );
        return [];
      } finally {
        setBlocksLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!open || !garden) return;

    setName(garden.name ?? '');
    const resolvedArea = resolveAreaM2(garden.area_m2, garden.area_hectares);
    setAreaM2(resolvedArea != null ? String(resolvedArea) : '');
    setAddress(garden.address ?? '');
    setDescription(garden.description ?? '');
    setResetNotice(null);
    setError(null);

    const existingVillage = garden.block?.village;
    if (existingVillage) {
      setProvince(existingVillage.province ?? '');
      setRegency(existingVillage.regency ?? '');
      setDistrict(existingVillage.district ?? '');
      setVillageName(existingVillage.name ?? '');
      setVillageId(existingVillage.id);
      setBlockId(garden.block_id ?? '');
      void loadBlocksForVillage({ village_id: existingVillage.id });
    } else {
      setProvince('');
      setRegency('');
      setDistrict('');
      setVillageName('');
      setVillageId(null);
      setBlockId('');
      setBlocks([]);
    }

    void loadCatalog();
  }, [open, garden, loadCatalog, loadBlocksForVillage]);

  const regencies = useMemo(
    () => provinces.find((p) => p.name === province)?.regencies ?? [],
    [provinces, province],
  );

  const districts = useMemo(
    () => regencies.find((r) => r.name === regency)?.districts ?? [],
    [regencies, regency],
  );

  const villages = useMemo(
    () => districts.find((d) => d.name === district)?.villages ?? [],
    [districts, district],
  );

  const matchingDraftHint: string | null = null;

  async function handleSelectVillage(nextVillageName: string) {
    setVillageName(nextVillageName);
    setBlockId('');
    setBlocks([]);
    setVillageId(null);
    if (!nextVillageName) return;

    const matched = villages.find((v) => v.name === nextVillageName);
    const loadedBlocks = await loadBlocksForVillage(
      matched?.id
        ? { village_id: matched.id }
        : {
            province,
            regency,
            district,
            village_name: nextVillageName,
          },
    );
    if (loadedBlocks.length > 0) {
      setBlockId(loadedBlocks[0].id);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama kebun wajib diisi.');
      nameRef.current?.focus();
      return;
    }
    if (!province || !regency || !district || !villageName) {
      setError('Provinsi, Kabupaten/Kota, Kecamatan, dan Desa wajib dipilih.');
      return;
    }
    if (!blockId) {
      setError('Blok wajib dipilih.');
      return;
    }

    const parsedArea = areaM2.trim() === '' ? null : Number(areaM2);
    if (parsedArea === null || Number.isNaN(parsedArea) || parsedArea <= 0) {
      setError('Luas kebun (m²) wajib diisi dan harus lebih dari 0.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await apiClient.updateGarden(garden.id, {
        name: trimmedName,
        province,
        regency,
        district,
        village_id: villageId,
        village_name: villageName,
        block_id: blockId,
        area_m2: parsedArea,
        address: address.trim(),
        description: description.trim(),
      });
      onSaved(updated, isIncompleteLocation);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan data kebun.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open && Boolean(garden)}
      titleId="cgm-title"
      onClose={onClose}
      busy={saving}
      wide
    >
      <h2 id="cgm-title">
        {isIncompleteLocation || mode === 'complete' ? 'Lengkapi Data Kebun' : 'Edit Info Kebun'}
      </h2>
      <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
        {isIncompleteLocation
          ? 'Lengkapi Provinsi, Kabupaten/Kota, Kecamatan, Desa kanonik, Blok, dan luas kebun (m²).'
          : 'Perbarui identitas, lokasi administratif, luas (m²), dan patokan kebun.'}
      </p>

      {catalogError && (
        <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 12 }}>
          <span>{catalogError}</span>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={() => void loadCatalog()}
          >
            Coba lagi
          </button>
        </div>
      )}

      {error && (
        <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 12 }}>
          <span>{error}</span>
        </div>
      )}

      {resetNotice && (
        <div className="alert-box alert-box--info" role="status" style={{ marginTop: 12 }}>
          <span>{resetNotice}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" style={{ marginTop: 14 }} noValidate>
        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="cgm-name" className="field-label">
              Nama Kebun <span aria-hidden="true">*</span>
            </label>
            <input
              ref={nameRef}
              id="cgm-name"
              type="text"
              className="field-input"
              value={name}
              disabled={saving}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="cgm-area" className="field-label">
              Luas Kebun (m²) <span aria-hidden="true">*</span>
            </label>
            <input
              id="cgm-area"
              type="number"
              min="1"
              step="0.01"
              className="field-input"
              value={areaM2}
              disabled={saving}
              placeholder="Contoh: 2500"
              onChange={(e) => setAreaM2(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="cgm-province" className="field-label">
              Provinsi <span aria-hidden="true">*</span>
            </label>
            <select
              id="cgm-province"
              className="field-input"
              value={province}
              disabled={saving || catalogLoading}
              onChange={(e) => {
                setProvince(e.target.value);
                setRegency('');
                setDistrict('');
                setVillageName('');
                setVillageId(null);
                setBlockId('');
                setBlocks([]);
                setResetNotice('Kabupaten/Kota, Kecamatan, Desa, dan Blok perlu dipilih ulang.');
              }}
            >
              <option value="">{catalogLoading ? 'Memuat provinsi…' : '-- Pilih provinsi --'}</option>
              {provinces.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="cgm-regency" className="field-label">
              Kabupaten/Kota <span aria-hidden="true">*</span>
            </label>
            <select
              id="cgm-regency"
              className="field-input"
              value={regency}
              disabled={!province || saving}
              onChange={(e) => {
                setRegency(e.target.value);
                setDistrict('');
                setVillageName('');
                setVillageId(null);
                setBlockId('');
                setBlocks([]);
                setResetNotice('Kecamatan, Desa, dan Blok perlu dipilih ulang.');
              }}
            >
              <option value="">-- Pilih kabupaten/kota --</option>
              {regencies.map((r) => (
                <option key={r.name} value={r.name}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="cgm-district" className="field-label">
              Kecamatan <span aria-hidden="true">*</span>
            </label>
            <select
              id="cgm-district"
              className="field-input"
              value={district}
              disabled={!regency || saving}
              onChange={(e) => {
                setDistrict(e.target.value);
                setVillageName('');
                setVillageId(null);
                setBlockId('');
                setBlocks([]);
                setResetNotice('Desa dan Blok perlu dipilih ulang.');
              }}
            >
              <option value="">-- Pilih kecamatan --</option>
              {districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="cgm-village" className="field-label">
              Desa <span aria-hidden="true">*</span>
            </label>
            <select
              id="cgm-village"
              className="field-input"
              value={villageName}
              disabled={!district || saving}
              onChange={(e) => void handleSelectVillage(e.target.value)}
            >
              <option value="">-- Pilih desa --</option>
              {villages.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.village_code ? `${v.name} (${v.village_code})` : v.name}
                </option>
              ))}
            </select>
            {matchingDraftHint && !villageName && (
              <span className="field-hint">
                Desa sementara Anda cocok dengan <strong>{matchingDraftHint}</strong> di kecamatan ini.
              </span>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="cgm-block" className="field-label">
            Blok <span aria-hidden="true">*</span>
          </label>
          <select
            id="cgm-block"
            className="field-input"
            value={blockId}
            disabled={!villageName || blocksLoading || saving}
            onChange={(e) => setBlockId(e.target.value)}
          >
            <option value="">
              {blocksLoading ? 'Menyiapkan daftar blok…' : '-- Pilih blok --'}
            </option>
            {blocks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="cgm-address" className="field-label">
            Patokan / Lokasi (opsional)
          </label>
          <input
            id="cgm-address"
            type="text"
            className="field-input"
            value={address}
            disabled={saving}
            placeholder="Contoh: Sebelah barat balai desa"
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="cgm-description" className="field-label">
            Deskripsi Kebun (opsional)
          </label>
          <textarea
            id="cgm-description"
            className="field-input"
            rows={2}
            value={description}
            disabled={saving}
            placeholder="Catatan singkat kondisi lahan atau batas kebun"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Batal
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving || blocksLoading}>
            {saving
              ? 'Menyimpan…'
              : isIncompleteLocation
                ? 'Simpan Data Kebun'
                : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
