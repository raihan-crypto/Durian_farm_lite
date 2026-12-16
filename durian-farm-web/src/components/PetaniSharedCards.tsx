import { useState } from 'react';
import type { GardenItem } from '../types/api';
import { formatAreaM2, formatDecimalId, formatNumberId } from '../utils/format';
import { AlertTriangleIcon, CheckCircleIcon, DotCircleIcon } from './Icons';

export type HarvestDisplayUnit = 'kg' | 'butir';

export interface PetaniSummaryCardsProps {
  /** Label value for the first card, e.g. "3 kebun" (Dashboard Petani) or "1 kebun aktif" (Dashboard Kebun). */
  gardensValue: string;
  gardensLabel?: string;
  gardensSubtext?: string;
  totalAreaM2: number | null;
  treesCount: number | null;
  harvestWeightKg: number | null;
  harvestFruitCount: number | null;
  /** Revenue in Rupiah when backend provides a real data source; null/undefined renders "Belum tersedia". */
  revenueIdr?: number | null;
  loading?: boolean;
  harvestLoading?: boolean;
  ariaLabel?: string;
}

function formatRupiah(amount: number): string {
  return `Rp${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(amount)}`;
}

/**
 * Shared 5-metric summary card strip used on both Dashboard Petani (account scope)
 * and Dashboard Kebun (active garden scope) per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN §6.1–§6.2
 * and WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC §3.1 & §4.1.
 *
 * - Panen toggles between kg and butir as two separate recorded values (never converted).
 * - Revenue renders "Belum tersedia" when no backend source exists (never Rp0 or estimate).
 */
export function PetaniSummaryCards({
  gardensValue,
  gardensLabel = 'Jumlah kebun',
  gardensSubtext,
  totalAreaM2,
  treesCount,
  harvestWeightKg,
  harvestFruitCount,
  revenueIdr = null,
  loading = false,
  harvestLoading = false,
  ariaLabel = 'Ringkasan utama',
}: PetaniSummaryCardsProps) {
  const [harvestUnit, setHarvestUnit] = useState<HarvestDisplayUnit>('kg');

  const isHarvestLoading = loading || harvestLoading;

  const areaText =
    totalAreaM2 != null && Number.isFinite(totalAreaM2) && totalAreaM2 > 0
      ? formatAreaM2(totalAreaM2)
      : 'Belum tercatat';

  const harvestText =
    harvestUnit === 'kg'
      ? harvestWeightKg != null && Number.isFinite(harvestWeightKg)
        ? `${formatDecimalId(harvestWeightKg)} kg`
        : 'Belum tersedia'
      : harvestFruitCount != null && Number.isFinite(harvestFruitCount)
        ? `${formatNumberId(harvestFruitCount)} butir`
        : 'Belum tersedia';

  const revenueText =
    revenueIdr != null && Number.isFinite(revenueIdr) ? formatRupiah(revenueIdr) : 'Belum tersedia';

  return (
    <section className="petani-summary-grid petani-summary-grid--ledger" aria-label={ariaLabel}>
      <article className="petani-summary-card">
        <span className="petani-summary-label">{gardensLabel}</span>
        {loading ? (
          <span className="skeleton-line" style={{ width: '60%', marginTop: 8 }} />
        ) : (
          <strong className="petani-summary-value">{gardensValue}</strong>
        )}
        {gardensSubtext && <span className="petani-summary-sub">{gardensSubtext}</span>}
      </article>

      <article className="petani-summary-card">
        <span className="petani-summary-label">Luas total area kebun</span>
        {loading ? (
          <span className="skeleton-line" style={{ width: '70%', marginTop: 8 }} />
        ) : (
          <strong className="petani-summary-value">{areaText}</strong>
        )}
      </article>

      <article className="petani-summary-card">
        <span className="petani-summary-label">Jumlah pohon</span>
        {loading ? (
          <span className="skeleton-line" style={{ width: '50%', marginTop: 8 }} />
        ) : (
          <strong className="petani-summary-value">
            {treesCount == null ? 'Belum tersedia' : `${formatNumberId(treesCount)} pohon`}
          </strong>
        )}
      </article>

      <article className="petani-summary-card">
        <div className="petani-summary-head-row">
          <span className="petani-summary-label">Panen</span>
          <div className="petani-unit-toggle" role="group" aria-label="Pilih satuan panen">
            <button
              type="button"
              className={
                harvestUnit === 'kg' ? 'petani-unit-btn is-active' : 'petani-unit-btn'
              }
              aria-pressed={harvestUnit === 'kg'}
              onClick={() => setHarvestUnit('kg')}
            >
              kg
            </button>
            <button
              type="button"
              className={
                harvestUnit === 'butir' ? 'petani-unit-btn is-active' : 'petani-unit-btn'
              }
              aria-pressed={harvestUnit === 'butir'}
              onClick={() => setHarvestUnit('butir')}
            >
              butir
            </button>
          </div>
        </div>
        {isHarvestLoading ? (
          <span className="skeleton-line" style={{ width: '65%', marginTop: 8 }} />
        ) : (
          <strong className="petani-summary-value">{harvestText}</strong>
        )}
      </article>

      <article className="petani-summary-card">
        <span className="petani-summary-label">Revenue bruto</span>
        {isHarvestLoading ? (
          <span className="skeleton-line" style={{ width: '65%', marginTop: 8 }} />
        ) : (
          <strong
            className={
              revenueIdr != null
                ? 'petani-summary-value'
                : 'petani-summary-value petani-summary-value--muted'
            }
          >
            {revenueText}
          </strong>
        )}
      </article>
    </section>
  );
}

export interface PetaniGardenCardProps {
  garden: GardenItem;
  onOpen: (gardenId: string) => void;
}

/**
 * Single reusable garden card for Dashboard Petani and Kebun page (Petani role)
 * per PRD_KEBUN_DAN_WILAYAH (FR-GW-25) & WEB_SIDEBAR_DASHBOARD_DESIGN_SPEC §3.2:
 * - Preserves useful garden identity details except garden number, area and tree population.
 * - Entire card is a single accessible button target; no separate "Buka kebun" or Edit/Hapus buttons.
 */
export function PetaniGardenCard({ garden, onOpen }: PetaniGardenCardProps) {
  const isLocationIncomplete = !garden.block_id;
  const locationLabel = isLocationIncomplete
    ? 'Lokasi belum lengkap'
    : `${garden.block?.village?.name ?? 'Desa belum tercatat'} · ${garden.block?.name ?? 'Blok belum tercatat'}`;
  const detailText = garden.address?.trim() || garden.description?.trim();
  const statusLabel = isLocationIncomplete
    ? 'Lokasi belum lengkap · Lengkapi data'
    : garden.status === 'active'
      ? 'Aktif'
      : garden.status;

  return (
    <button
      type="button"
      className="petani-garden-card-btn"
      onClick={() => onOpen(garden.id)}
    >
      <span className="petani-garden-card-title">{garden.name}</span>
      <span className="petani-garden-card-location">{locationLabel}</span>
      {detailText && <span className="petani-garden-card-detail">{detailText}</span>}
      <span
        className={
          isLocationIncomplete
            ? 'status-badge status-badge--warning petani-garden-status'
            : garden.status === 'active'
              ? 'status-badge status-badge--success petani-garden-status'
              : 'status-badge petani-garden-status'
        }
      >
        {isLocationIncomplete ? (
          <AlertTriangleIcon size={13} />
        ) : garden.status === 'active' ? (
          <CheckCircleIcon size={13} />
        ) : (
          <DotCircleIcon size={13} />
        )}
        <span>{statusLabel}</span>
      </span>
    </button>
  );
}

const LAST_GARDEN_STORAGE_PREFIX = 'durian_petani_last_garden_v1:';

export function saveLastOpenedGarden(userId: string | undefined, gardenId: string): void {
  if (!userId || !gardenId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LAST_GARDEN_STORAGE_PREFIX}${userId}`, gardenId);
  } catch {
    // Ignore storage quota/privacy errors gracefully
  }
}

export function readLastOpenedGarden(userId: string | undefined): string | null {
  if (!userId || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${LAST_GARDEN_STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}
