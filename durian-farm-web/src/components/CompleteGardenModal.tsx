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
  const areaRef = useRef<HTMLInputElement>(null);
  const blockRef = useRef<HTMLSelectElement>(null);

  const [territory, setTerritory] = useState<TerritorySelection>(EMPTY_SELECTION);
  const [blocks, setBlocks] = useState<RegistrationBlockOption[]>([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [labelCode, setLabelCode] = useState('');
  const [confirmPrefixChange, setConfirmPrefixChange] = useState(false);
  const [villageId, setVillageId] = useState<string | null>(null);
  const [blockId, setBlockId] = useState('');
  const [areaM2, setAreaM2] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const isIncompleteLocation = Boolean(garden && !garden.block_id);
  const originalPrefix = (garden?.label_code ?? '').trim().toUpperCase();
  const normalizedPrefix = labelCode.trim().toUpperCase();
  const hasTreesInGarden = (garden?.trees_count ?? garden?.trees?.length ?? 0) > 0;
  const isPrefixChangedWithTrees = Boolean(
    originalPrefix &&
      normalizedPrefix &&
      normalizedPrefix !== originalPrefix &&
      hasTreesInGarden,
  );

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
    setLabelCode((garden.label_code ?? '').trim().toUpperCase());
    setConfirmPrefixChange(false);
    const resolvedArea = resolveAreaM2(garden.area_m2, garden.area_hectares);
    setAreaM2(resolvedArea != null ? String(resolvedArea) : '');
    setAddress(garden.address ?? '');
    setDescription(garden.description ?? '');
    setResetNotice(null);
    setError(null);
    setFieldErrors({});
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
    const nextErrors: Record<string, string> = {};
    if (!trimmedName) {
      nextErrors.name = 'Nama kebun wajib diisi.';
    }
    if (
      !territory.provinceName ||
      !territory.regencyName ||
      !territory.districtName ||
      !territory.villageName
    ) {
      nextErrors.territory = 'Provinsi, Kabupaten/Kota, Kecamatan, dan Desa wajib dipilih.';
    }
    if (!blockId) {
      nextErrors.block_id = 'Blok wajib dipilih.';
    }

    const parsedArea = areaM2.trim() === '' ? null : Number(areaM2);
    if (parsedArea === null || Number.isNaN(parsedArea) || parsedArea <= 0) {
      nextErrors.area_m2 = 'Luas kebun (m²) wajib diisi dan harus lebih dari 0.';
    }
    if (normalizedPrefix && !/^[A-Z]{1,3}$/.test(normalizedPrefix)) {
      nextErrors.label_code = 'Awalan label kebun harus berupa 1 sampai 3 huruf (contoh: V, VV, atau VVV).';
    } else if (originalPrefix && !normalizedPrefix) {
      nextErrors.label_code = 'Awalan label kebun wajib diisi (1 sampai 3 huruf).';
    }
    if (isPrefixChangedWithTrees && !confirmPrefixChange) {
      nextErrors.confirm_prefix =
        'Konfirmasi terlebih dahulu bahwa label lama tetap menampilkan awalan sebelumnya dan perlu dicetak ulang.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError(Object.values(nextErrors)[0]);
      if (nextErrors.name) {
        nameRef.current?.focus();
      } else if (nextErrors.area_m2) {
        areaRef.current?.focus();
      } else if (nextErrors.block_id) {
        blockRef.current?.focus();
      }
      return;
    }

    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const updated = await apiClient.updateGarden(garden.id, {
        name: trimmedName,
        label_code: normalizedPrefix || undefined,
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
              aria-invalid={Boolean(fieldErrors.name) || undefined}
              aria-describedby={fieldErrors.name ? 'cgm-name-err' : undefined}
              onChange={(e) => {
                setName(e.target.value);
                setFieldErrors((prev) => ({ ...prev, name: '' }));
              }}
              required
            />
            {fieldErrors.name && (
              <span id="cgm-name-err" className="field-error">
                {fieldErrors.name}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="cgm-area" className="field-label">
              Luas Kebun (m²) <span aria-hidden="true">*</span>
            </label>
            <input
              ref={areaRef}
              id="cgm-area"
              type="number"
              min="1"
              step="0.01"
              className="field-input"
              value={areaM2}
              disabled={saving}
              aria-invalid={Boolean(fieldErrors.area_m2) || undefined}
              aria-describedby={fieldErrors.area_m2 ? 'cgm-area-err' : undefined}
              placeholder="Contoh: 2500"
              onChange={(e) => {
                setAreaM2(e.target.value);
                setFieldErrors((prev) => ({ ...prev, area_m2: '' }));
              }}
              required
            />
            {fieldErrors.area_m2 && (
              <span id="cgm-area-err" className="field-error">
                {fieldErrors.area_m2}
              </span>
            )}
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
          onChange={(next) => {
            setTerritory(next);
            setFieldErrors((prev) => ({ ...prev, territory: '' }));
          }}
          onVillageSelected={(selected) => void handleVillageSelected(selected)}
          onResetNotice={setResetNotice}
        />
        {fieldErrors.territory && (
          <span id="cgm-territory-err" className="field-error">
            {fieldErrors.territory}
          </span>
        )}

        <div className="field">
          <label htmlFor="cgm-block" className="field-label">
            Blok <span aria-hidden="true">*</span>
          </label>
          <select
            ref={blockRef}
            id="cgm-block"
            className="field-input"
            value={blockId}
            disabled={!territory.villageCode || blocksLoading || saving}
            aria-invalid={Boolean(fieldErrors.block_id) || undefined}
            aria-describedby={fieldErrors.block_id ? 'cgm-block-err' : undefined}
            onChange={(e) => {
              setBlockId(e.target.value);
              setFieldErrors((prev) => ({ ...prev, block_id: '' }));
            }}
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
          {fieldErrors.block_id && (
            <span id="cgm-block-err" className="field-error">
              {fieldErrors.block_id}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="cgm-label-code" className="field-label">
            Awalan Label Pohon (opsional)
          </label>
          <input
            id="cgm-label-code"
            type="text"
            maxLength={3}
            className="field-input"
            value={labelCode}
            disabled={saving}
            aria-invalid={Boolean(fieldErrors.label_code) || undefined}
            aria-describedby={fieldErrors.label_code ? 'cgm-label-code-err' : 'cgm-label-code-help'}
            placeholder="Contoh: V, VV, atau P"
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
              setLabelCode(cleaned);
              setConfirmPrefixChange(false);
              setFieldErrors((prev) => ({ ...prev, label_code: '', confirm_prefix: '' }));
            }}
          />
          <span id="cgm-label-code-help" className="text-sm text-secondary">
            Format label fisik:{' '}
            <span className="inline-code">{(normalizedPrefix || 'P') + '01'}</span> (nomor urut
            01–99). Boleh sama dengan kebun lain.
          </span>
          {fieldErrors.label_code && (
            <span id="cgm-label-code-err" className="field-error">
              {fieldErrors.label_code}
            </span>
          )}
        </div>

        {isPrefixChangedWithTrees && (
          <div className="alert-box alert-box--warning" role="alert" style={{ display: 'grid', gap: 8 }}>
            <div>
              <strong>Konfirmasi Perubahan Awalan Label ({originalPrefix} → {normalizedPrefix})</strong>
              <p className="text-sm" style={{ marginTop: 4 }}>
                Mengubah awalan hanya memperbarui teks kode label (ID pohon, riwayat, dan QR tetap
                sama). Label fisik lama yang sudah dicetak akan tetap menampilkan awalan{' '}
                <strong>{originalPrefix}</strong>; disarankan mencetak ulang label QR kebun ini.
              </p>
            </div>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={confirmPrefixChange}
                disabled={saving}
                onChange={(e) => {
                  setConfirmPrefixChange(e.target.checked);
                  setFieldErrors((prev) => ({ ...prev, confirm_prefix: '' }));
                }}
              />
              <span>Saya mengerti label lama tetap memakai awalan {originalPrefix} dan perlu dicetak ulang</span>
            </label>
          </div>
        )}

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
