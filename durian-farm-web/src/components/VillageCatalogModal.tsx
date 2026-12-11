import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import type { VillageItem } from '../types/api';
import { ModalDialog } from './ModalDialog';
import {
  TerritoryHierarchyFields,
  type TerritorySelection,
} from './TerritoryHierarchyFields';

interface VillageCatalogModalProps {
  open: boolean;
  editing: VillageItem | null;
  onClose: () => void;
  onSaved: (saved: VillageItem, feedbackMessage: string) => void;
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
 * Hierarchical Administrative Village Input Modal for Super Admin:
 * - Uses shared TerritoryHierarchyFields backed by `/api/v1/territory/catalog`
 *   (consistent with Petani's CompleteGardenModal, not hardcoded Banyumas).
 */
export function VillageCatalogModal({
  open,
  editing,
  onClose,
  onSaved,
}: VillageCatalogModalProps) {
  const [territory, setTerritory] = useState<TerritorySelection>(EMPTY_SELECTION);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTerritory(EMPTY_SELECTION);
    setResetNotice(null);
    setFormError(null);
  }, [open, editing]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!territory.provinceName) {
      setFormError('Pilih provinsi terlebih dahulu.');
      return;
    }
    if (!territory.regencyName) {
      setFormError('Pilih kabupaten/kota terlebih dahulu.');
      return;
    }
    if (!territory.districtName) {
      setFormError('Pilih kecamatan terlebih dahulu.');
      return;
    }
    if (!territory.villageName) {
      setFormError('Pilih desa dari katalog wilayah terlebih dahulu.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const payload = {
        province: territory.provinceName,
        regency: territory.regencyName,
        district: territory.districtName,
        name: territory.villageName,
        reference_code: territory.villageCode || undefined,
      };
      const saved = editing
        ? await apiClient.updateVillage(editing.id, payload)
        : await apiClient.createVillage(payload);

      onSaved(
        saved,
        editing
          ? `Desa "${saved.name}" berhasil diperbarui.`
          : `Desa "${saved.name}" berhasil ditambahkan.`,
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan data desa.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      titleId="village-catalog-modal-title"
      onClose={onClose}
      busy={saving}
      wide
    >
      <div>
        <h2 id="village-catalog-modal-title">
          {editing ? 'Edit Desa' : 'Tambah Desa dari Katalog Wilayah'}
        </h2>
        <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
          Pilih wilayah administratif secara berurutan dari Provinsi hingga Desa. Kode desa
          ditetapkan otomatis oleh sistem.
        </p>
      </div>

      {resetNotice && (
        <div className="alert-box alert-box--info" role="status">
          <span className="alert-icon" aria-hidden="true">
            i
          </span>
          <span>{resetNotice}</span>
        </div>
      )}

      {formError && (
        <div className="alert-box alert-box--error" role="alert">
          <span className="alert-icon" aria-hidden="true">
            !
          </span>
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <TerritoryHierarchyFields
          idPrefix="vc"
          open={open}
          disabled={saving}
          initialNames={
            editing
              ? {
                  province: editing.province,
                  regency: editing.regency,
                  district: editing.district,
                  village: editing.name,
                }
              : undefined
          }
          value={territory}
          onChange={setTerritory}
          onResetNotice={setResetNotice}
        />

        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Batal
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving || !territory.villageName}
          >
            {saving ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Simpan Desa'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
