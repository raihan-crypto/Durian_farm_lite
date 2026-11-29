import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import type {
  GardenItem,
  RegistrationBlockOption,
  RegistrationVillageOption,
} from '../types/api';
import { formatGardenNumber } from '../utils/format';
import { ModalDialog } from './ModalDialog';

interface AddGardenWizardModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (garden: GardenItem) => void;
  onViewGarden: (gardenId: string) => void;
  initialVillageId?: string;
  initialBlockId?: string;
}

/**
 * Simplified initial garden creation modal per PRD_KEBUN_DAN_WILAYAH (FR-GW-03..FR-GW-05, FR-GW-14):
 * - Initial form asks ONLY: Desa, Blok (01–30), Nama kebun, and Nomor kebun (optional, 3 digits; auto from 100).
 * - Does NOT ask for longitude, latitude, luas, or patokan/deskripsi on creation.
 * - Luas (m²) and patokan/deskripsi are completed afterwards on Garden Detail.
 * - Success screen displays a concise message and ONE button: "Lihat kebun".
 */
export function AddGardenWizardModal({
  open,
  onClose,
  onCreated,
  onViewGarden,
  initialVillageId = '',
  initialBlockId = '',
}: AddGardenWizardModalProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);

  const [villages, setVillages] = useState<RegistrationVillageOption[]>([]);
  const [blocks, setBlocks] = useState<RegistrationBlockOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  const [villageId, setVillageId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const [gardenName, setGardenName] = useState('');
  const [gardenNumber, setGardenNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{
    id: string;
    name: string;
    gardenCode: string;
    villageName: string;
    blockName: string;
  } | null>(null);

  const loadTerritoryOptions = useCallback(async () => {
    setLoadingOptions(true);
    setOptionsError(null);
    try {
      const res = await apiClient.registrationOptions();
      const vList = res?.villages ?? [];
      const bList = res?.blocks ?? [];
      setVillages(vList);
      setBlocks(bList);

      const defaultVillage =
        initialVillageId && vList.some((v) => v.id === initialVillageId)
          ? initialVillageId
          : vList.length === 1
            ? vList[0].id
            : '';
      setVillageId(defaultVillage);

      const matchingBlocks = defaultVillage
        ? bList.filter((b) => b.village_id === defaultVillage)
        : [];
      const defaultBlock =
        initialBlockId && matchingBlocks.some((b) => b.id === initialBlockId)
          ? initialBlockId
          : matchingBlocks.length === 1
            ? matchingBlocks[0].id
            : '';
      setBlockId(defaultBlock);
    } catch {
      setOptionsError('Daftar wilayah belum dapat dimuat. Coba lagi.');
    } finally {
      setLoadingOptions(false);
    }
  }, [initialVillageId, initialBlockId]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setGardenName('');
    setGardenNumber('');
    setResetNotice(null);
    setError(null);
    setCreated(null);
    void loadTerritoryOptions();
  }, [open, loadTerritoryOptions]);

  const blocksForVillage = useMemo(
    () => (villageId ? blocks.filter((b) => b.village_id === villageId) : []),
    [blocks, villageId],
  );

  const selectedVillageName = useMemo(
    () => villages.find((v) => v.id === villageId)?.name ?? '-',
    [villages, villageId],
  );

  const selectedBlockName = useMemo(
    () => blocks.find((b) => b.id === blockId)?.name ?? '-',
    [blocks, blockId],
  );

  const trimmedNumber = gardenNumber.trim();
  const formattedNumberPreview = useMemo(() => {
    if (!trimmedNumber) return null;
    if (!/^\d{1,3}$/.test(trimmedNumber)) return null;
    const parsed = Number.parseInt(trimmedNumber, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return null;
    return formatGardenNumber(parsed);
  }, [trimmedNumber]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!villageId) {
      setError('Pilih desa terlebih dahulu.');
      return;
    }
    if (!blockId) {
      setError('Pilih blok pada desa tersebut terlebih dahulu.');
      return;
    }
    if (!gardenName.trim()) {
      setError('Nama kebun wajib diisi.');
      nameRef.current?.focus();
      return;
    }

    let normalizedCode: string | null = null;
    if (trimmedNumber) {
      if (!/^\d{1,3}$/.test(trimmedNumber) || Number.parseInt(trimmedNumber, 10) < 1) {
        setError('Nomor kebun harus berupa angka 1 sampai 999 (contoh: 27 akan disimpan sebagai 027).');
        numberRef.current?.focus();
        return;
      }
      normalizedCode = formatGardenNumber(trimmedNumber);
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await apiClient.createGarden({
        block_id: blockId,
        name: gardenName.trim(),
        garden_code: normalizedCode,
      });
      setCreated({
        id: saved.id,
        name: saved.name,
        gardenCode: formatGardenNumber(saved.garden_code),
        villageName: selectedVillageName,
        blockName: selectedBlockName,
      });
      onCreated(saved);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? `Kebun belum tersimpan. ${err.message}`
          : 'Kebun belum tersimpan karena kendala koneksi. Isian Anda tetap aman; tekan Coba lagi.',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      titleId="add-garden-wizard-title"
      onClose={onClose}
      busy={saving}
      wide
    >
      {created ? (
        <>
          <span className="status-badge status-badge--success" style={{ justifySelf: 'start' }}>
            <span aria-hidden="true">✓</span>
            <span>Kebun terdaftar</span>
          </span>
          <h2 id="add-garden-wizard-title">Kebun berhasil ditambahkan</h2>
          <div className="card-raised" style={{ display: 'grid', gap: 6 }}>
            <p className="text-body">
              <strong>{created.name}</strong>
            </p>
            <p className="text-sm text-secondary">
              Nomor kebun: <strong>{created.gardenCode}</strong>
            </p>
            <p className="text-sm text-secondary">
              Lokasi: {created.villageName} → {created.blockName}
            </p>
          </div>
          <p className="text-sm text-secondary">
            Anda dapat melengkapi luas kebun (m²) serta patokan atau deskripsi pada halaman detail
            kebun.
          </p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onClose();
                onViewGarden(created.id);
              }}
            >
              Lihat kebun
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <h2 id="add-garden-wizard-title">Daftarkan kebun</h2>
            <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
              Pilih desa dan blok, lalu isi nama serta nomor kebun. Luas (m²) dan patokan dapat
              dilengkapi setelah kebun berhasil dibuat.
            </p>
          </div>

          {optionsError && (
            <div
              className="alert-box alert-box--error"
              role="alert"
              style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="alert-icon" aria-hidden="true">!</span>
                <span>{optionsError}</span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={loadingOptions}
                onClick={() => void loadTerritoryOptions()}
              >
                Coba lagi
              </button>
            </div>
          )}

          {resetNotice && (
            <div className="alert-box alert-box--info" role="status">
              <span className="alert-icon" aria-hidden="true">i</span>
              <span>{resetNotice}</span>
            </div>
          )}

          {error && (
            <div className="alert-box alert-box--error" role="alert">
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="auth-form" noValidate>
            <div className="form-grid-2">
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="agw-village" className="field-label">
                    Desa
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <select
                  id="agw-village"
                  className="field-input"
                  value={villageId}
                  disabled={loadingOptions || Boolean(optionsError) || saving}
                  onChange={(e) => {
                    const nextVillage = e.target.value;
                    const hadBlock = Boolean(blockId);
                    setVillageId(nextVillage);
                    const nextBlocks = blocks.filter((b) => b.village_id === nextVillage);
                    const nextBlock = nextBlocks.length === 1 ? nextBlocks[0].id : '';
                    setBlockId(nextBlock);
                    setError(null);
                    if (hadBlock && nextBlock !== blockId) {
                      setResetNotice('Pilihan blok direset mengikuti perubahan desa.');
                    } else {
                      setResetNotice(null);
                    }
                  }}
                >
                  <option value="">
                    {loadingOptions ? 'Memuat daftar desa…' : '-- Pilih desa --'}
                  </option>
                  {villages.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                      {v.district ? ` — Kec. ${v.district}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="agw-block" className="field-label">
                    Blok
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <select
                  id="agw-block"
                  className="field-input"
                  value={blockId}
                  disabled={!villageId || loadingOptions || Boolean(optionsError) || saving}
                  onChange={(e) => {
                    setBlockId(e.target.value);
                    setResetNotice(null);
                    setError(null);
                  }}
                >
                  <option value="">
                    {!villageId
                      ? 'Pilih desa terlebih dahulu'
                      : blocksForVillage.length === 0
                        ? 'Belum ada blok tersedia di desa ini'
                        : '-- Pilih blok --'}
                  </option>
                  {blocksForVillage.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.block_code ? ` (${b.block_code})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="agw-name" className="field-label">
                    Nama kebun
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <input
                  ref={nameRef}
                  id="agw-name"
                  type="text"
                  className="field-input"
                  value={gardenName}
                  disabled={saving}
                  onChange={(e) => {
                    setGardenName(e.target.value);
                    setError(null);
                  }}
                  placeholder="Contoh: Kebun Bawor Sejahtera"
                />
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="agw-number" className="field-label">
                    Nomor kebun
                  </label>
                  <span className="field-required">Opsional</span>
                </div>
                <input
                  ref={numberRef}
                  id="agw-number"
                  type="text"
                  inputMode="numeric"
                  maxLength={3}
                  className="field-input"
                  value={gardenNumber}
                  disabled={saving}
                  onChange={(e) => {
                    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 3);
                    setGardenNumber(digitsOnly);
                    setError(null);
                  }}
                  placeholder="Contoh: 27 (atau kosongkan)"
                />
                <span className="text-sm text-secondary">
                  {formattedNumberPreview
                    ? `Disimpan sebagai nomor tiga digit: ${formattedNumberPreview} (unik dalam blok).`
                    : 'Kosongkan untuk nomor otomatis mulai dari 100 (unik dalam blok).'}
                </span>
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
                Batal
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving || loadingOptions || Boolean(optionsError)}
              >
                {saving ? 'Menyimpan…' : error ? 'Coba lagi' : 'Simpan kebun'}
              </button>
            </div>
          </form>
        </>
      )}
    </ModalDialog>
  );
}
