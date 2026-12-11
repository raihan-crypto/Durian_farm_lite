import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import type {
  GardenItem,
  RegistrationBlockOption,
  TerritoryCatalogItem,
} from '../types/api';
import { resolveAreaM2 } from '../utils/format';
import { ModalDialog } from './ModalDialog';
import {
  TerritoryHierarchyFields,
  type TerritorySelection,
} from './TerritoryHierarchyFields';

interface CompleteGardenModalProps {
  open: boolean;
  garden: GardenItem | null;
  mode: 'complete' | 'edit';
  onClose: () => void;
  onSaved: (updated: GardenItem, wasIncomplete: boolean) => void;
}

const EMPTY_SELECTION: TerritorySelection = {
  provinceCode: '',
  provinceName: '',
  regencyCode: '',
  regencyName: '',
  districtCode: '',
  districtName: '',
  villageCode: '',
  villageName: '',
};

/**
 * Single unified "Lengkapi data" / "Edit Info Kebun" modal:
 * - Uses shared TerritoryHierarchyFields backed by `/api/v1/territory/catalog`.
 * - Resolves selected Desa and lazily/idempotently prepares 30 initial blocks (Blok 01–30).
 */
export function CompleteGardenModal({
  open,
  garden,
  mode,
  onClose,
  onSaved,
}: CompleteGardenModalProps) {
  const nameRef = useRef<HTMLInputElement>(null);

  const [territory, setTerritory] = useState<TerritorySelection>(EMPTY_SELECTION);
  const [blocks, setBlocks] = useState<RegistrationBlockOption[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [villageId, setVillageId] = useState<string | null>(null);
  const [blockId, setBlockId] = useState('');
  const [areaM2, setAreaM2] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isIncompleteLocation = Boolean(garden && !garden.block_id);

  const loadBlocksForVillage = useCallback(
    async (params: {
      village_id?: string | null;
      reference_code?: string | null;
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
          err instanceof ApiError ? err.message : 'Daftar blok desa belum dapat dimuat.',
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
    setTerritory(EMPTY_SELECTION);

    const existingVillage = garden.block?.village;
    if (existingVillage) {
      setVillageId(existingVillage.id);
      setBlockId(garden.block_id ?? '');
      void loadBlocksForVillage({ village_id: existingVillage.id });
    } else {
      setVillageId(null);
      setBlockId('');
      setBlocks([]);
    }
  }, [open, garden, loadBlocksForVillage]);

  async function handleVillageSelected(selected: TerritoryCatalogItem | null) {
    setBlockId('');
    setBlocks([]);
    setVillageId(null);
    if (!selected) return;

    const loadedBlocks = await loadBlocksForVillage({
      reference_code: selected.code,
      province: territory.provinceName,
      regency: territory.regencyName,
      district: territory.districtName,
      village_name: selected.name,
    });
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
    if (
      !territory.provinceName ||
      !territory.regencyName ||
      !territory.districtName ||
      !territory.villageName
    ) {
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
        province: territory.provinceName,
        regency: territory.regencyName,
        district: territory.districtName,
        village_id: villageId,
        village_name: territory.villageName,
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

        <TerritoryHierarchyFields
          idPrefix="cgm"
          open={open}
          disabled={saving}
          initialNames={
            garden?.block?.village
              ? {
                  province: garden.block.village.province,
                  regency: garden.block.village.regency,
                  district: garden.block.village.district,
                  village: garden.block.village.name,
                }
              : undefined
          }
          value={territory}
          onChange={setTerritory}
          onVillageSelected={(selected) => void handleVillageSelected(selected)}
          onResetNotice={setResetNotice}
        />

        <div className="field">
          <label htmlFor="cgm-block" className="field-label">
            Blok <span aria-hidden="true">*</span>
          </label>
          <select
            id="cgm-block"
            className="field-input"
            value={blockId}
            disabled={!territory.villageCode || blocksLoading || saving}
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
