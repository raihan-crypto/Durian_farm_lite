import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import type { GardenItem } from '../types/api';
import { ModalDialog } from './ModalDialog';

interface AddGardenWizardModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (garden: GardenItem) => void;
}

/**
 * Lightweight initial garden creation modal per FARMER_GARDEN_CREATION_FLOW_SPEC & PRD_KEBUN_DAN_WILAYAH §4.2:
 * - Initial form asks ONLY: Nama Kebun.
 * - Immediately creates the garden in Petani's scope (no Draft status, no Desa/Blok creation).
 * - Closes immediately on success so Petani remains on dashboard/list with a concise notification.
 */
export function AddGardenWizardModal({
  open,
  onClose,
  onCreated,
}: AddGardenWizardModalProps) {
  const nameRef = useRef<HTMLInputElement>(null);

  const [gardenName, setGardenName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setGardenName('');
    setError(null);
    setTimeout(() => nameRef.current?.focus(), 0);
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = gardenName.trim();

    if (!trimmedName) {
      setError('Nama kebun wajib diisi.');
      nameRef.current?.focus();
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const garden = await apiClient.createGarden({ name: trimmedName });
      onCreated(garden);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal membuat kebun.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog open={open} titleId="agw-title" onClose={onClose} busy={saving}>
      <h2 id="agw-title">Daftarkan kebun</h2>
      <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
        Masukkan nama kebun untuk mencatat kebun Anda. Lokasi administratif, blok, dan luas dapat
        dilengkapi setelahnya melalui <strong>Lengkapi data</strong>.
      </p>

      {error && (
        <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 12 }}>
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" style={{ marginTop: 14 }} noValidate>
        <div className="field">
          <label htmlFor="agw-garden-name" className="field-label">
            Nama Kebun <span aria-hidden="true">*</span>
          </label>
          <input
            ref={nameRef}
            id="agw-garden-name"
            type="text"
            className="field-input"
            value={gardenName}
            disabled={saving}
            placeholder="Contoh: Kebun Bawor Utara"
            onChange={(e) => setGardenName(e.target.value)}
            required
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
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Buat kebun'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
