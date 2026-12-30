import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ROUTES } from '../router';
import type {
  ActivityRecordItem,
  AgriculturalProductItem,
  DurianVarietyItem,
  GardenItem,
  GardenTreeItem,
  HarvestRecordItem,
  HarvestSaleRow,
  HarvestSeasonItem,
  HarvestSessionItem,
  HarvestSummaryPayload,
  WeatherForecastPayload,
  WeatherRecordItem,
} from '../types/api';
import {
  formatAreaM2,
  formatDateId,
  formatDecimalId,
  formatNumberId,
  resolveAreaM2,
} from '../utils/format';
import {
  computeCodePreviewFontCqw,
  DEFAULT_EDGE_MARGIN_MM,
  DEFAULT_PAPER_SIZE,
  ID1_LABEL_SPEC,
  openQrLabelPrintWindow,
  type PaperSizeKey,
} from '../utils/qrPrintSheet';
import { QrPaperSettings } from './QrPaperSettings';
import { AdminLayout, type AdminNavKey } from './AdminLayout';
import { CompleteGardenModal } from './CompleteGardenModal';
import { AlertTriangleIcon, CloudSunIcon, RefreshIcon } from './Icons';
import { ModalDialog } from './ModalDialog';
import { PetaniSummaryCards, saveLastOpenedGarden } from './PetaniSharedCards';
import { TreeStatusBadge } from './TreeStatusBadge';

export type PetaniGardenTab = 'overview' | 'info' | 'trees' | 'notes' | 'harvest';
type ActivityKind =
  | 'watering'
  | 'fertilization'
  | 'pruning'
  | 'spraying'
  | 'flowering'
  | 'fruit_development';
type LegacyActivityKind = 'fertilization' | 'spraying' | 'flowering' | 'fruit_development';
type WeatherState = 'loading' | 'available' | 'location_missing' | 'unavailable' | 'error';

const BMKG_WEATHER_ATTRIBUTION = 'Sumber: BMKG';
const WEATHER_REFRESH_COOLDOWN_MS = 10_000;

interface PetaniGardenDashboardProps {
  gardenId: string;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

interface GardenNoteEntry {
  key: string;
  kind: ActivityKind;
  kindLabel: string;
  targetType: 'tree' | 'garden';
  date: string | null;
  treeId: string | null;
  treeLabel: string;
  summary: string;
  recorderName: string;
}

const NOTE_KIND_LABELS: Record<ActivityKind, string> = {
  watering: 'Penyiraman',
  fertilization: 'Pemupukan',
  pruning: 'Pruning',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan buah',
};

const ALL_NOTE_KINDS: ActivityKind[] = [
  'watering',
  'fertilization',
  'pruning',
  'spraying',
  'flowering',
  'fruit_development',
];

function supportsGardenTarget(kind: ActivityKind): boolean {
  return kind === 'watering' || kind === 'fertilization' || kind === 'pruning';
}

function parseTabFromQuery(searchQuery?: string): PetaniGardenTab {
  const params = new URLSearchParams(searchQuery ?? '');
  const raw = params.get('tab');
  if (raw === 'info' || raw === 'trees' || raw === 'notes' || raw === 'harvest') {
    return raw;
  }
  return 'overview';
}

function tabToNavKey(tab: PetaniGardenTab): AdminNavKey {
  switch (tab) {
    case 'trees':
      return 'garden-trees';
    case 'notes':
      return 'garden-notes';
    case 'harvest':
      return 'garden-harvest';
    default:
      return 'garden-overview';
  }
}

function formatDateTimeId(iso: string | null | undefined): string {
  if (!iso) return 'Belum tersedia';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateId(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateId(iso)}, ${hh}.${mm}`;
}

function formatTreeAge(tree: GardenTreeItem): string {
  if (typeof tree.age_months === 'number' && Number.isFinite(tree.age_months)) {
    const years = Math.floor(tree.age_months / 12);
    const months = tree.age_months % 12;
    if (years > 0 && months > 0) return `${years} thn ${months} bln`;
    if (years > 0) return `${years} tahun`;
    return `${months} bulan`;
  }
  if (tree.planted_at) return `Tanam ${formatDateId(tree.planted_at)}`;
  if (typeof tree.planting_age_months === 'number') return `${tree.planting_age_months} bln`;
  return 'Belum tersedia';
}

function normalizeNote(
  kind: ActivityKind,
  item: ActivityRecordItem,
  sourcePrefix: 'care' | 'legacy' = 'legacy',
): GardenNoteEntry {
  const date = item.activity_date || item.flowering_date || item.observation_date || null;
  const productsText = (item.items ?? [])
    .map((it) =>
      [
        it.product_name,
        it.quantity != null ? `${formatDecimalId(it.quantity)}${it.unit ? ` ${it.unit}` : ''}` : null,
      ]
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean)
    .join(', ');

  let summary = '';
  if (kind === 'watering') {
    const amountText =
      item.amount != null ? `${formatDecimalId(item.amount)} ${item.unit || 'liter'}` : null;
    summary =
      [item.method || 'Penyiraman', amountText, item.notes].filter(Boolean).join(' • ') ||
      'Catatan penyiraman tersimpan';
  } else if (kind === 'pruning') {
    summary =
      [item.method || 'Pruning', item.notes].filter(Boolean).join(' • ') ||
      'Catatan pruning tersimpan';
  } else if (kind === 'fertilization' || kind === 'spraying') {
    summary =
      [item.method_label || item.spraying_method || item.method, productsText, item.dosage_notes || item.notes]
        .filter(Boolean)
        .join(' • ') || 'Catatan perawatan tersimpan';
  } else if (kind === 'flowering') {
    summary =
      [
        item.flowering_status_label || item.flowering_status,
        item.flower_count != null ? `${formatNumberId(item.flower_count)} bunga` : null,
        item.notes,
      ]
        .filter(Boolean)
        .join(' • ') || 'Pengamatan pembungaan tersimpan';
  } else {
    summary =
      [
        item.development_stage_label || item.development_stage,
        item.fruit_count != null ? `${formatNumberId(item.fruit_count)} buah` : null,
        item.notes,
      ]
        .filter(Boolean)
        .join(' • ') || 'Pengamatan perkembangan buah tersimpan';
  }

  const isGardenTarget = item.target_type === 'garden' || (!item.tree_id && sourcePrefix === 'care');

  return {
    key: `${sourcePrefix}-${kind}-${item.id}`,
    kind,
    kindLabel: NOTE_KIND_LABELS[kind],
    targetType: isGardenTarget ? 'garden' : 'tree',
    date,
    treeId: isGardenTarget ? null : item.tree_id ?? null,
    treeLabel: isGardenTarget
      ? 'Seluruh kebun'
      : item.tree?.tree_name || item.tree?.tree_code || 'Pohon',
    summary,
    recorderName: item.recorder?.name ?? 'Petani',
  };
}

/**
 * Garden-centric Dashboard Kebun for Petani per PRD_WEB_SIDEBAR_DASHBOARD_REDESIGN v0.2 (§6.2 & §6.3):
 * - Ringkasan & Cuaca (weather strictly for THIS garden)
 * - Info Kebun (m², patokan/deskripsi, no lat/lng)
 * - Pohon (strictly in this garden -> Detail Pohon with Pengukuran & QR)
 * - Catatan Kebun (unified 4-in-1: Pemupukan, Penyemprotan, Pembungaan, Perkembangan buah)
 * - Panen (Sesi & catatan panen + Laporan strictly for this garden)
 */
export function PetaniGardenDashboard({
  gardenId,
  searchQuery,
  onNavigate,
}: PetaniGardenDashboardProps) {
  const { user, permissions } = useAuth();
  const canManageGarden =
    permissions.includes('gardens.manage') || permissions.includes('territory.manage');
  const canManageTrees = permissions.includes('trees.manage');
  const canViewNotes = permissions.includes('activities.view');
  const canRecordNotes = permissions.includes('activities.record');
  const canViewHarvest = permissions.includes('harvest.view') || permissions.includes('reports.view');
  const canRecordHarvest =
    permissions.includes('harvest.record') || permissions.includes('harvest.manage');
  const canExportHarvest = permissions.includes('reports.export');
  const canViewSales = permissions.includes('sales.view');
  const canRecordSales = permissions.includes('sales.record');
  const canManageSales = permissions.includes('sales.manage');

  const [tab, setTab] = useState<PetaniGardenTab>(() => parseTabFromQuery(searchQuery));
  useEffect(() => {
    setTab(parseTabFromQuery(searchQuery));
  }, [searchQuery]);

  // Core garden detail state
  const [garden, setGarden] = useState<GardenItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAccessOrNotFound, setIsAccessOrNotFound] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Isolated weather state strictly for THIS garden (Google Weather API via backend)
  const [weatherState, setWeatherState] = useState<WeatherState>('loading');
  const [weather, setWeather] = useState<WeatherRecordItem | null>(null);
  const [forecast, setForecast] = useState<WeatherForecastPayload | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [weatherRefreshCooldown, setWeatherRefreshCooldown] = useState(false);

  // Edit / Lengkapi Info Kebun state
  const [showEdit, setShowEdit] = useState(false);
  const [editMode, setEditMode] = useState<'edit' | 'complete'>('edit');

  // Delete garden state
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Trees tab state (strictly this garden)
  const [treeSearch, setTreeSearch] = useState('');
  const [treeStatusFilter, setTreeStatusFilter] = useState('');
  const [treeMissingOnly, setTreeMissingOnly] = useState(false);
  const [varieties, setVarieties] = useState<DurianVarietyItem[]>([]);
  const [showAddTree, setShowAddTree] = useState(false);
  const [newTreeVarietyId, setNewTreeVarietyId] = useState('');
  const [savingTree, setSavingTree] = useState(false);
  const [treeFormError, setTreeFormError] = useState<string | null>(null);

  // Catatan Kebun (unified 6-type activity workspace strictly for this garden)
  const [notes, setNotes] = useState<GardenNoteEntry[]>([]);
  const [notesLoaded, setNotesLoaded] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [noteFilter, setNoteFilter] = useState<'all' | ActivityKind>('all');
  const [products, setProducts] = useState<AgriculturalProductItem[]>([]);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteKind, setNoteKind] = useState<ActivityKind>('watering');
  const [noteTargetType, setNoteTargetType] = useState<'tree' | 'garden'>('tree');
  const [noteTreeId, setNoteTreeId] = useState('');
  const [noteDate, setNoteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [noteWateringMethod, setNoteWateringMethod] = useState('manual');
  const [noteWateringAmount, setNoteWateringAmount] = useState('');
  const [notePruningMethod, setNotePruningMethod] = useState('sanitasi');
  const [noteFertMethod, setNoteFertMethod] = useState('tabur');
  const [noteSprayMethod, setNoteSprayMethod] = useState('kabut_daun');
  const [noteProductId, setNoteProductId] = useState('');
  const [noteProductQty, setNoteProductQty] = useState('');
  const [noteProductUnit, setNoteProductUnit] = useState('gram');
  const [noteDosageNotes, setNoteDosageNotes] = useState('');
  const [noteFloweringStatus, setNoteFloweringStatus] = useState('mulai');
  const [noteFlowerCount, setNoteFlowerCount] = useState('');
  const [noteDevStage, setNoteDevStage] = useState('pentil');
  const [noteFruitCount, setNoteFruitCount] = useState('');
  const [noteText, setNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteFormError, setNoteFormError] = useState<string | null>(null);
  const [noteFieldErrors, setNoteFieldErrors] = useState<Record<string, string>>({});
  const [lastSavedNoteKey, setLastSavedNoteKey] = useState<string | null>(null);

  // Panen (unified Sesi & catatan panen + Laporan + Penjualan strictly for this garden)
  const [harvestSubTab, setHarvestSubTab] = useState<'sessions' | 'reports' | 'sales'>('sessions');
  const [seasons, setSeasons] = useState<HarvestSeasonItem[]>([]);
  const [sessions, setSessions] = useState<HarvestSessionItem[]>([]);
  const [harvestRecords, setHarvestRecords] = useState<HarvestRecordItem[]>([]);
  const [harvestSummary, setHarvestSummary] = useState<HarvestSummaryPayload | null>(null);
  const [sales, setSales] = useState<HarvestSaleRow[]>([]);
  const [salesGrossIdr, setSalesGrossIdr] = useState<number | null>(null);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [showCreateSale, setShowCreateSale] = useState(false);
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saleBuyer, setSaleBuyer] = useState('');
  const [saleRef, setSaleRef] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [saleItems, setSaleItems] = useState<
    Array<{
      harvest_record_id: string;
      harvest_detail_id: string;
      unit: 'kg' | 'buah';
      quantity_sold: string;
      unit_price_idr: string;
    }>
  >([{ harvest_record_id: '', harvest_detail_id: '', unit: 'kg', quantity_sold: '', unit_price_idr: '' }]);
  const [savingSale, setSavingSale] = useState(false);
  const [saleFormError, setSaleFormError] = useState<string | null>(null);
  const [harvestFromDate, setHarvestFromDate] = useState('');
  const [harvestToDate, setHarvestToDate] = useState('');
  const [harvestGroupBy, setHarvestGroupBy] = useState<'session' | 'variety' | 'tree'>('session');
  const [loadingHarvest, setLoadingHarvest] = useState(false);
  const [harvestLoaded, setHarvestLoaded] = useState(false);
  const [harvestError, setHarvestError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Create session modal
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [sessionSeasonId, setSessionSeasonId] = useState('');
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionName, setSessionName] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [savingSession, setSavingSession] = useState(false);
  const [sessionFormError, setSessionFormError] = useState<string | null>(null);

  // Create harvest record modal
  const [showCreateRecord, setShowCreateRecord] = useState(false);
  const [showQrPrintModal, setShowQrPrintModal] = useState(false);
  const [printingQrSheet, setPrintingQrSheet] = useState(false);
  const [qrPrintError, setQrPrintError] = useState<string | null>(null);
  const [qrSampleSvg, setQrSampleSvg] = useState('');
  const [loadingQrSample, setLoadingQrSample] = useState(false);
  const [qrEnlargedPreview, setQrEnlargedPreview] = useState(false);
  const [qrPaperSize, setQrPaperSize] = useState<PaperSizeKey>(DEFAULT_PAPER_SIZE);
  const [qrEdgeMarginMm, setQrEdgeMarginMm] = useState<number>(DEFAULT_EDGE_MARGIN_MM);
  const [recSessionId, setRecSessionId] = useState('');
  const [recTreeId, setRecTreeId] = useState('');
  const [recFruitCount, setRecFruitCount] = useState('');
  const [recWeightKg, setRecWeightKg] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [savingRecord, setSavingRecord] = useState(false);
  const [recordFormError, setRecordFormError] = useState<string | null>(null);

  function switchTab(nextTab: PetaniGardenTab) {
    setTab(nextTab);
    const base = ROUTES.gardenDetail(gardenId);
    const target = nextTab === 'overview' ? base : `${base}?tab=${nextTab}`;
    onNavigate(target);
  }

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsAccessOrNotFound(false);
      try {
        const data = await apiClient.gardenDetail(gardenId, signal);
        if (!signal?.aborted) {
          setGarden(data);
          saveLastOpenedGarden(user?.id, data.id);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 401) return;
        if (!signal?.aborted) {
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setIsAccessOrNotFound(true);
            setError(
              err.status === 403
                ? 'Anda tidak memiliki akses ke kebun ini.'
                : 'Kebun tidak ditemukan atau telah dipindahkan ke Data Terhapus.',
            );
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat Dashboard Kebun.');
          }
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [gardenId, user?.id],
  );

  const loadWeather = useCallback(
    async (signal?: AbortSignal, forceRefresh = false) => {
      setWeatherState('loading');
      setWeatherError(null);
      setForecastError(null);
      if (forceRefresh) {
        setWeatherRefreshCooldown(true);
        window.setTimeout(() => setWeatherRefreshCooldown(false), WEATHER_REFRESH_COOLDOWN_MS);
      }

      const [currentSettled, forecastSettled] = await Promise.allSettled([
        apiClient.weatherLatest(gardenId, signal, { refresh: forceRefresh }),
        apiClient.weatherForecast(gardenId, 3, signal, { refresh: forceRefresh }),
      ]);

      if (signal?.aborted) return;

      const currentErr = currentSettled.status === 'rejected' ? currentSettled.reason : null;
      const forecastErr = forecastSettled.status === 'rejected' ? forecastSettled.reason : null;

      if (
        (currentErr instanceof DOMException && currentErr.name === 'AbortError') ||
        (forecastErr instanceof DOMException && forecastErr.name === 'AbortError')
      ) {
        return;
      }

      const currentData = currentSettled.status === 'fulfilled' ? currentSettled.value : null;
      const forecastData = forecastSettled.status === 'fulfilled' ? forecastSettled.value : null;

      const missingCodeErrors = new Set([
        'weather_bmkg_code_missing',
        'weather_bmkg_code_not_found',
        'weather_bmkg_code_mismatch',
        'weather_location_missing',
      ]);
      const isLocationMissing =
        (currentErr instanceof ApiError &&
          (missingCodeErrors.has(currentErr.errorCode ?? '') || currentErr.status === 422)) ||
        (forecastErr instanceof ApiError &&
          (missingCodeErrors.has(forecastErr.errorCode ?? '') || forecastErr.status === 422));

      if (isLocationMissing && !currentData && !forecastData) {
        const primaryMissingErr = currentErr instanceof ApiError ? currentErr : forecastErr;
        setWeather(null);
        setForecast(null);
        setWeatherError(primaryMissingErr instanceof ApiError ? primaryMissingErr.message : null);
        setWeatherState('location_missing');
        return;
      }

      if (currentData || (forecastData && forecastData.days?.length > 0)) {
        setWeather(currentData);
        setForecast(forecastData && forecastData.days?.length > 0 ? forecastData : null);
        if (currentErr && !currentData) {
          setWeatherError(
            currentErr instanceof ApiError
              ? currentErr.message
              : 'Prakiraan periode terdekat belum dapat dimuat.',
          );
        }
        if (forecastErr && !forecastData) {
          setForecastError(
            forecastErr instanceof ApiError
              ? forecastErr.message
              : 'Prakiraan 3 hari belum dapat dimuat.',
          );
        }
        setWeatherState('available');
        return;
      }

      setWeather(null);
      setForecast(null);

      const isUnavailable =
        (currentErr instanceof ApiError &&
          (currentErr.status === 404 || currentErr.errorCode === 'weather_unavailable')) ||
        (!currentErr && !currentData && (!forecastErr || (forecastErr instanceof ApiError && forecastErr.status === 404)));

      if (isUnavailable) {
        setWeatherState('unavailable');
        return;
      }

      const primaryErr = currentErr ?? forecastErr;
      setWeatherError(
        primaryErr instanceof ApiError
          ? primaryErr.message
          : 'Data cuaca kebun gagal dimuat. Fitur kebun lainnya tetap dapat digunakan.',
      );
      setWeatherState('error');
    },
    [gardenId],
  );

  const loadNotes = useCallback(
    async (signal?: AbortSignal) => {
      if (!canViewNotes) return;
      setLoadingNotes(true);
      setNotesError(null);
      try {
        const legacyKinds: LegacyActivityKind[] = [
          'fertilization',
          'spraying',
          'flowering',
          'fruit_development',
        ];
        const [careSettled, ...legacySettled] = await Promise.allSettled([
          apiClient.careActivities({ garden_id: gardenId, per_page: 30 }, signal),
          ...legacyKinds.map((k) =>
            apiClient.activities(k, { garden_id: gardenId, per_page: 20 }, signal),
          ),
        ]);
        if (signal?.aborted) return;

        const careOk = careSettled.status === 'fulfilled';
        const anyLegacyOk = legacySettled.some((r) => r.status === 'fulfilled');
        if (!careOk && !anyLegacyOk) {
          throw new Error('Catatan kebun belum dapat dimuat.');
        }

        const merged: GardenNoteEntry[] = [];
        if (careOk) {
          for (const item of careSettled.value?.items ?? []) {
            const rawType = item.activity_type;
            if (
              rawType === 'watering' ||
              rawType === 'fertilization' ||
              rawType === 'pruning'
            ) {
              merged.push(normalizeNote(rawType, item, 'care'));
            }
          }
        }
        legacyKinds.forEach((kind, idx) => {
          const res = legacySettled[idx];
          if (res.status === 'fulfilled') {
            for (const item of res.value?.items ?? []) {
              merged.push(normalizeNote(kind, item, 'legacy'));
            }
          }
        });
        merged.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
        setNotes(merged);
        setNotesLoaded(true);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setNotesError(
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Catatan kebun belum dapat dimuat.',
          );
        }
      } finally {
        if (!signal?.aborted) setLoadingNotes(false);
      }
    },
    [gardenId, canViewNotes],
  );

  const loadHarvest = useCallback(
    async (signal?: AbortSignal) => {
      if (!canViewHarvest) return;
      setLoadingHarvest(true);
      setHarvestError(null);
      try {
        const [seasonsRes, sessionsRes, recordsRes, summaryRes, salesRes] = await Promise.all([
          apiClient.harvestSeasons({ garden_id: gardenId, per_page: 50 }, signal).catch(() => null),
          apiClient.harvestSessions({ garden_id: gardenId, per_page: 30 }, signal).catch(() => null),
          apiClient
            .harvestRecords(
              {
                garden_id: gardenId,
                per_page: 25,
                from_date: harvestFromDate || undefined,
                to_date: harvestToDate || undefined,
              },
              signal,
            )
            .catch(() => null),
          apiClient
            .harvestSummary(
              {
                garden_id: gardenId,
                group_by: harvestGroupBy,
                from_date: harvestFromDate || undefined,
                to_date: harvestToDate || undefined,
              },
              signal,
            )
            .catch(() => null),
          canViewSales
            ? apiClient
                .harvestSales(
                  {
                    garden_id: gardenId,
                    per_page: 25,
                    from_date: harvestFromDate || undefined,
                    to_date: harvestToDate || undefined,
                  },
                  signal,
                )
                .catch((e) => {
                  if (!signal?.aborted) {
                    setSalesError(e instanceof ApiError ? e.message : 'Data penjualan belum dapat dimuat.');
                  }
                  return null;
                })
            : Promise.resolve(null),
        ]);
        if (!signal?.aborted) {
          setSeasons(seasonsRes?.items ?? []);
          setSessions(sessionsRes?.items ?? []);
          setHarvestRecords(recordsRes?.items ?? []);
          setHarvestSummary(summaryRes);
          if (salesRes) {
            setSales(salesRes.items ?? []);
            setSalesGrossIdr(salesRes.summary?.gross_revenue_idr ?? null);
            setSalesError(null);
          }
          setHarvestLoaded(true);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setHarvestError(
            err instanceof ApiError ? err.message : 'Data panen kebun belum dapat dimuat.',
          );
        }
      } finally {
        if (!signal?.aborted) setLoadingHarvest(false);
      }
    },
    [gardenId, canViewHarvest, canViewSales, harvestFromDate, harvestToDate, harvestGroupBy],
  );

  // Reset all garden-bound state when switching active garden
  useEffect(() => {
    setWeather(null);
    setForecast(null);
    setWeatherError(null);
    setForecastError(null);
    setNotes([]);
    setNotesLoaded(false);
    setNotesError(null);
    setSeasons([]);
    setSessions([]);
    setHarvestRecords([]);
    setHarvestSummary(null);
    setHarvestLoaded(false);
    setHarvestError(null);
    setSales([]);
    setSalesGrossIdr(null);
    setSalesError(null);
    setTreeSearch('');
    setTreeStatusFilter('');
    setTreeMissingOnly(false);
    setLastSavedNoteKey(null);
    setFeedback(null);

    const controller = new AbortController();
    void loadDetail(controller.signal);
    void loadWeather(controller.signal);
    return () => controller.abort();
  }, [gardenId, loadDetail, loadWeather]);

  // Lazy-load notes when entering notes or overview tab
  useEffect(() => {
    if (!canViewNotes || notesLoaded || (tab !== 'notes' && tab !== 'overview')) return;
    const controller = new AbortController();
    void loadNotes(controller.signal);
    return () => controller.abort();
  }, [tab, notesLoaded, canViewNotes, loadNotes]);

  // Lazy-load harvest when entering harvest or overview tab (or when report filters change)
  useEffect(() => {
    if (!canViewHarvest || (tab !== 'harvest' && tab !== 'overview')) return;
    if (tab === 'overview' && harvestLoaded) return;
    const controller = new AbortController();
    void loadHarvest(controller.signal);
    return () => controller.abort();
  }, [tab, harvestLoaded, canViewHarvest, loadHarvest]);

  // Load varieties only when Add Tree modal opens
  useEffect(() => {
    if (!showAddTree || varieties.length > 0) return;
    const controller = new AbortController();
    apiClient
      .treeVarietyOptions(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setVarieties(res?.items ?? []);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [showAddTree, varieties.length]);

  // Load products inside Add Note modal only (no master products page in Petani nav)
  useEffect(() => {
    if (!showAddNote || products.length > 0) return;
    const controller = new AbortController();
    apiClient
      .products({ is_active: true, per_page: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setProducts(res?.items ?? []);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [showAddNote, products.length]);

  const trees = garden?.trees ?? [];

  useEffect(() => {
    if (!showQrPrintModal) {
      setQrEnlargedPreview(false);
      return;
    }
    const sampleTree = trees.find(
      (t) => typeof t.print_label_code === 'string' && t.print_label_code.trim(),
    );
    if (!sampleTree) {
      setQrSampleSvg('');
      return;
    }
    const controller = new AbortController();
    setLoadingQrSample(true);
    apiClient
      .treeQrCode(sampleTree.id, {
        includeSvg: true,
        size: ID1_LABEL_SPEC.qrRenderSizePx,
        signal: controller.signal,
      })
      .then((res) => {
        if (!controller.signal.aborted) {
          setQrSampleSvg(res.svg ?? '');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setQrSampleSvg('');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingQrSample(false);
      });
    return () => controller.abort();
  }, [showQrPrintModal, trees]);
  const filteredTrees = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    return trees.filter((t) => {
      if (treeStatusFilter && t.status !== treeStatusFilter) return false;
      if (treeMissingOnly && (t.planted_at || t.planting_age_months != null)) return false;
      if (!q) return true;
      const hay = [t.tree_name, t.tree_code, t.tree_identity_number, t.variety?.name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [trees, treeSearch, treeStatusFilter, treeMissingOnly]);

  const gardenAttentionTrees = useMemo(
    () =>
      trees.filter(
        (t) =>
          (!t.planted_at && t.planting_age_months == null) ||
          t.status === 'sick' ||
          t.status === 'monitoring',
      ),
    [trees],
  );

  const visibleNotes = useMemo(
    () => (noteFilter === 'all' ? notes : notes.filter((n) => n.kind === noteFilter)),
    [notes, noteFilter],
  );

  const isIncompleteLocation = Boolean(garden && !garden.block_id);

  // Auto-open Lengkapi Data modal when navigated with ?complete=1
  useEffect(() => {
    if (!garden || !canManageGarden) return;
    const params = new URLSearchParams(searchQuery ?? '');
    if (params.get('complete') === '1') {
      setEditMode('complete');
      setShowEdit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garden?.id, searchQuery]);

  const needsCompletion =
    Boolean(garden) &&
    canManageGarden &&
    (isIncompleteLocation ||
      resolveAreaM2(garden?.area_m2, garden?.area_hectares) == null ||
      (!garden?.address && !garden?.description));

  const activeGardenContext = useMemo(
    () =>
      garden
        ? {
            id: garden.id,
            name: garden.name,
            gardenCode: garden.garden_code,
            locationLabel: isIncompleteLocation
              ? 'Lokasi belum lengkap'
              : [garden.block?.village?.name, garden.block?.name]
                  .filter(Boolean)
                  .join(' → '),
          }
        : undefined,
    [garden, isIncompleteLocation],
  );

  function openEditModal(mode: 'edit' | 'complete') {
    if (!garden) return;
    setEditMode(mode);
    setShowEdit(true);
  }

  async function handleDeleteGarden() {
    if (!garden) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteGarden(garden.id);
      setShowDelete(false);
      onNavigate(ROUTES.gardens);
    } catch (err) {
      setShowDelete(false);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Kebun tidak dapat dihapus. Pastikan tidak ada pohon yang masih terdaftar.',
      );
    } finally {
      setDeleting(false);
    }
  }

  async function handlePrintGardenQrSheet() {
    if (!garden) return;
    setPrintingQrSheet(true);
    setQrPrintError(null);
    try {
      const res = await apiClient.batchTreeQrCodes({
        mode: 'ensure',
        garden_id: garden.id,
        include_svg: true,
        size: ID1_LABEL_SPEC.qrRenderSizePx,
      });
      const outcome = openQrLabelPrintWindow(res.items, {
        paperSize: qrPaperSize,
        edgeMarginMm: qrEdgeMarginMm,
      });
      if (outcome.error) {
        setQrPrintError(outcome.error);
        return;
      }
      const totalSkipped = outcome.skippedInactiveOrMissingQr + outcome.skippedMissingCode;
      if (totalSkipped > 0) {
        setFeedback(
          `Lembar cetak dibuka untuk ${outcome.printedCount} label fisik (${totalSkipped} pohon dilewati karena QR nonaktif atau kode singkat belum tersedia).`,
        );
      }
      setShowQrPrintModal(false);
    } catch (err) {
      setQrPrintError(
        err instanceof ApiError ? err.message : 'Gagal menyiapkan lembar cetak QR kebun.',
      );
    } finally {
      setPrintingQrSheet(false);
    }
  }

  async function handleCreateTree(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;
    setSavingTree(true);
    setTreeFormError(null);
    try {
      const created = await apiClient.createTree({
        garden_id: garden.id,
        variety_id: newTreeVarietyId || null,
        status: 'active',
      });
      setShowAddTree(false);
      setNewTreeVarietyId('');
      setFeedback(
        `Pohon "${created.tree_identity_number || created.tree_code}" berhasil ditambahkan. Anda dapat melengkapi data penanaman di Detail Pohon.`,
      );
      void loadDetail();
    } catch (err) {
      setTreeFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan pohon.');
    } finally {
      setSavingTree(false);
    }
  }

  function openAddNoteModal(defaultKind: ActivityKind = 'watering') {
    const canUseGardenTarget = supportsGardenTarget(defaultKind);
    setNoteKind(defaultKind);
    setNoteTargetType(canUseGardenTarget && trees.length === 0 ? 'garden' : 'tree');
    setNoteTreeId(trees.length === 1 ? trees[0].id : '');
    setNoteDate(new Date().toISOString().slice(0, 10));
    setNoteWateringMethod('manual');
    setNoteWateringAmount('');
    setNotePruningMethod('sanitasi');
    setNoteFertMethod('tabur');
    setNoteSprayMethod('kabut_daun');
    setNoteProductId('');
    setNoteProductQty('');
    setNoteProductUnit(defaultKind === 'spraying' ? 'ml' : 'gram');
    setNoteDosageNotes('');
    setNoteFloweringStatus('mulai');
    setNoteFlowerCount('');
    setNoteDevStage('pentil');
    setNoteFruitCount('');
    setNoteText('');
    setNoteFormError(null);
    setNoteFieldErrors({});
    setShowAddNote(true);
  }

  async function handleSaveNote(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;

    const isCareKind = supportsGardenTarget(noteKind);
    const effectiveTarget: 'tree' | 'garden' = isCareKind ? noteTargetType : 'tree';
    const nextErrors: Record<string, string> = {};
    let firstInvalidId: string | null = null;
    const flagError = (fieldKey: string, controlId: string, msg: string) => {
      nextErrors[fieldKey] = msg;
      if (!firstInvalidId) firstInvalidId = controlId;
    };

    if (effectiveTarget === 'tree' && !noteTreeId) {
      flagError('tree', 'pgd-note-tree', `Pilih pohon pada ${garden.name} terlebih dahulu.`);
    }
    if (!noteDate) {
      flagError('date', 'pgd-note-date', 'Tanggal kegiatan wajib diisi.');
    }
    if (noteKind === 'watering' && noteWateringAmount.trim()) {
      const vol = Number(noteWateringAmount);
      if (!Number.isFinite(vol) || vol <= 0) {
        flagError('wateringAmount', 'pgd-note-water-amount', 'Volume air harus lebih dari 0 liter.');
      }
    }
    if (noteKind === 'fertilization' || noteKind === 'spraying') {
      if (!noteProductId) {
        flagError('product', 'pgd-note-product', 'Pilih produk pertanian yang digunakan.');
      }
      const qty = Number(noteProductQty);
      if (!noteProductQty.trim() || !Number.isFinite(qty) || qty <= 0) {
        flagError('qty', 'pgd-note-qty', 'Isi jumlah dosis lebih dari 0.');
      }
    }
    if (noteKind === 'flowering' && noteFlowerCount.trim()) {
      const n = Number(noteFlowerCount);
      if (!Number.isInteger(n) || n < 0) {
        flagError('flowerCount', 'pgd-note-fcount', 'Jumlah bunga harus bilangan bulat >= 0.');
      }
    }
    if (noteKind === 'fruit_development' && noteFruitCount.trim()) {
      const n = Number(noteFruitCount);
      if (!Number.isInteger(n) || n < 0) {
        flagError('fruitCount', 'pgd-note-frcount', 'Jumlah buah harus bilangan bulat >= 0.');
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setNoteFieldErrors(nextErrors);
      setNoteFormError('Periksa kembali isian yang ditandai di bawah.');
      if (firstInvalidId) {
        window.requestAnimationFrame(() => document.getElementById(firstInvalidId!)?.focus());
      }
      return;
    }

    setSavingNote(true);
    setNoteFormError(null);
    setNoteFieldErrors({});
    try {
      let createdKey: string | null = null;
      if (isCareKind) {
        const payload: Record<string, unknown> = {
          activity_type: noteKind,
          target_type: effectiveTarget,
          garden_id: garden.id,
          tree_id: effectiveTarget === 'tree' ? noteTreeId : undefined,
          activity_date: noteDate,
          notes: noteText.trim() || undefined,
        };
        if (noteKind === 'watering') {
          payload.method = noteWateringMethod;
          if (noteWateringAmount.trim()) {
            payload.amount = Number(noteWateringAmount);
            payload.unit = 'liter';
          }
        } else if (noteKind === 'pruning') {
          payload.method = notePruningMethod;
        } else {
          payload.method = noteFertMethod;
          payload.dosage_notes = noteDosageNotes.trim() || undefined;
          payload.items = [
            {
              product_id: noteProductId,
              quantity: Number(noteProductQty),
              unit: noteProductUnit.trim() || 'gram',
            },
          ];
        }
        const created = await apiClient.createCareActivity(payload);
        createdKey = created?.id ? `care-${noteKind}-${created.id}` : null;
      } else {
        const payload: Record<string, unknown> = {
          tree_id: noteTreeId,
          notes: noteText.trim() || undefined,
        };
        if (noteKind === 'spraying') {
          payload.activity_date = noteDate;
          payload.spraying_method = noteSprayMethod;
          payload.dosage_notes = noteDosageNotes.trim() || undefined;
          payload.items = [
            {
              product_id: noteProductId,
              quantity: Number(noteProductQty),
              unit: noteProductUnit.trim() || 'ml',
            },
          ];
        } else if (noteKind === 'flowering') {
          payload.flowering_date = noteDate;
          payload.flowering_status = noteFloweringStatus;
          if (noteFlowerCount.trim()) payload.flower_count = Number(noteFlowerCount);
        } else {
          payload.observation_date = noteDate;
          payload.development_stage = noteDevStage;
          if (noteFruitCount.trim()) payload.fruit_count = Number(noteFruitCount);
        }
        const created = await apiClient.createActivity(
          noteKind as Exclude<ActivityKind, 'watering' | 'pruning'>,
          payload,
        );
        createdKey = created?.id ? `legacy-${noteKind}-${created.id}` : null;
      }

      setShowAddNote(false);
      setLastSavedNoteKey(createdKey);
      setFeedback(
        `Catatan ${NOTE_KIND_LABELS[noteKind]} untuk ${garden.name} berhasil disimpan.`,
      );
      void loadNotes();
    } catch (err) {
      setNoteFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan catatan kebun.');
    } finally {
      setSavingNote(false);
    }
  }

  const activeGardenSeasons = useMemo(
    () => seasons.filter((s) => s.status === 'active'),
    [seasons],
  );

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;
    if (!sessionDate) {
      setSessionFormError('Tanggal panen wajib diisi.');
      return;
    }
    if (activeGardenSeasons.length > 1 && !sessionSeasonId) {
      setSessionFormError('Pilih musim panen aktif untuk kebun ini.');
      return;
    }

    setSavingSession(true);
    setSessionFormError(null);
    try {
      const created = await apiClient.createHarvestSession({
        season_id: activeGardenSeasons.length > 1 ? sessionSeasonId : undefined,
        garden_id: garden.id,
        harvest_date: sessionDate,
        session_name: sessionName.trim() || undefined,
        notes: sessionNotes.trim() || undefined,
      });
      setShowCreateSession(false);
      setSessionName('');
      setSessionNotes('');
      setFeedback(
        `Sesi panen tanggal ${formatDateId(sessionDate)} untuk ${garden.name} berhasil dibuat${
          created.season?.name ? ` (${created.season.name})` : ''
        }.`,
      );
      void loadHarvest();
    } catch (err) {
      setSessionFormError(err instanceof ApiError ? err.message : 'Gagal membuat sesi panen.');
    } finally {
      setSavingSession(false);
    }
  }

  async function handleCreateSale(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;
    const validItems = saleItems.filter(
      (it) => it.harvest_record_id && Number(it.quantity_sold) > 0 && Number(it.unit_price_idr) >= 0,
    );
    if (validItems.length === 0) {
      setSaleFormError('Tambahkan minimal satu baris hasil panen dengan kuantitas > 0 dan harga satuan >= 0.');
      return;
    }

    setSavingSale(true);
    setSaleFormError(null);
    try {
      await apiClient.createHarvestSale({
        garden_id: garden.id,
        sale_date: saleDate,
        status: 'confirmed',
        reference_no: saleRef.trim() || undefined,
        buyer_name: saleBuyer.trim() || undefined,
        notes: saleNotes.trim() || undefined,
        items: validItems.map((it) => ({
          harvest_record_id: it.harvest_record_id,
          harvest_detail_id: it.harvest_detail_id || undefined,
          unit: it.unit,
          quantity_sold: Number(it.quantity_sold),
          unit_price_idr: Number(it.unit_price_idr),
        })),
      });
      setShowCreateSale(false);
      setSaleBuyer('');
      setSaleRef('');
      setSaleNotes('');
      setSaleItems([
        { harvest_record_id: '', harvest_detail_id: '', unit: 'kg', quantity_sold: '', unit_price_idr: '' },
      ]);
      setFeedback(`Transaksi penjualan untuk ${garden.name} berhasil dicatat dan dikonfirmasi.`);
      void loadHarvest();
    } catch (err) {
      setSaleFormError(err instanceof ApiError ? err.message : 'Gagal mencatat transaksi penjualan.');
    } finally {
      setSavingSale(false);
    }
  }

  async function handleConfirmSale(saleId: string) {
    setSalesError(null);
    try {
      await apiClient.confirmHarvestSale(saleId);
      setFeedback('Transaksi penjualan berhasil dikonfirmasi dan masuk ke Revenue bruto.');
      void loadHarvest();
    } catch (err) {
      setSalesError(err instanceof ApiError ? err.message : 'Gagal mengonfirmasi transaksi penjualan.');
    }
  }

  async function handleVoidSale(saleId: string) {
    setSalesError(null);
    try {
      await apiClient.voidHarvestSale(saleId);
      setFeedback('Transaksi penjualan berhasil dibatalkan.');
      void loadHarvest();
    } catch (err) {
      setSalesError(err instanceof ApiError ? err.message : 'Gagal membatalkan transaksi penjualan.');
    }
  }

  async function handleCreateHarvestRecord(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;
    if (!recSessionId) {
      setRecordFormError('Pilih sesi panen terlebih dahulu.');
      return;
    }
    if (!recTreeId) {
      setRecordFormError('Pilih pohon pada kebun ini terlebih dahulu.');
      return;
    }
    if (!(Number(recFruitCount) > 0) || !(Number(recWeightKg) > 0)) {
      setRecordFormError('Jumlah buah dan total berat (kg) wajib lebih dari 0.');
      return;
    }
    setSavingRecord(true);
    setRecordFormError(null);
    try {
      await apiClient.createHarvestRecord({
        session_id: recSessionId,
        tree_id: recTreeId,
        fruit_count: Number(recFruitCount),
        total_weight_kg: Number(recWeightKg),
        notes: recNotes.trim() || undefined,
      });
      setShowCreateRecord(false);
      setRecFruitCount('');
      setRecWeightKg('');
      setRecNotes('');
      setFeedback('Catatan hasil panen berhasil disimpan.');
      void loadHarvest();
    } catch (err) {
      setRecordFormError(
        err instanceof ApiError ? err.message : 'Gagal menyimpan catatan hasil panen.',
      );
    } finally {
      setSavingRecord(false);
    }
  }

  async function handleExportCsv() {
    if (!garden || !canExportHarvest) return;
    setExportingCsv(true);
    try {
      const csv = await apiClient.exportHarvestCsv({
        garden_id: garden.id,
        from_date: harvestFromDate || undefined,
        to_date: harvestToDate || undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-panen-${garden.garden_code || garden.id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setHarvestError(err instanceof ApiError ? err.message : 'Gagal mengekspor laporan CSV.');
    } finally {
      setExportingCsv(false);
    }
  }

  const totalHarvestRecords =
    harvestSummary?.totals?.total_records ??
    harvestSummary?.total_records ??
    harvestRecords.length;
  const totalHarvestFruits =
    harvestSummary?.totals?.total_fruits ??
    harvestSummary?.total_fruits ??
    harvestRecords.reduce((acc, r) => acc + (Number(r.fruit_count) || 0), 0);
  const totalHarvestWeight =
    harvestSummary?.totals?.total_weight_kg ??
    harvestSummary?.total_weight_kg ??
    harvestRecords.reduce((acc, r) => acc + (Number(r.total_weight_kg) || 0), 0);

  const weatherCondition = weather?.weather_condition || weather?.condition || null;
  const weatherHumidity = weather?.humidity_percent ?? weather?.humidity_pct ?? null;
  const weatherForecastSlotAt = weather?.local_datetime || weather?.recorded_at || null;
  const weatherAnalysisAt = weather?.analysis_date || forecast?.analysis_date || null;
  const weatherFetchedAt = weather?.fetched_at || weather?.created_at || forecast?.fetched_at || null;
  const weatherVillageName =
    weather?.village?.name || forecast?.village?.name || garden?.block?.village?.name || null;
  const weatherLocationLabel =
    weather?.location_label || forecast?.location_label || 'Prakiraan BMKG tingkat Desa';
  const weatherAttribution =
    weather?.attribution || forecast?.attribution || BMKG_WEATHER_ATTRIBUTION;
  const isWeatherCached = Boolean(weather?.cached || forecast?.cached);

  const activeOwnersText = useMemo(() => {
    const names = (garden?.owners ?? [])
      .filter((o) => o.is_active !== false)
      .map((o) => o.owner?.name)
      .filter(Boolean);
    return names.length > 0 ? names.join(', ') : 'Belum tercatat';
  }, [garden]);

  return (
    <AdminLayout
      activePage={tabToNavKey(tab)}
      breadcrumbTitle={garden ? `Kebun Saya / ${garden.name}` : 'Dashboard Kebun'}
      activeGarden={activeGardenContext}
      onNavigate={onNavigate}
    >
      {feedback && (
        <div
          className="alert-box alert-box--info"
          role="status"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="alert-icon" aria-hidden="true">✓</span>
            <span>{feedback}</span>
          </div>
          {lastSavedNoteKey && tab !== 'notes' && canViewNotes && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => switchTab('notes')}
            >
              Lihat catatan baru
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          className="alert-box alert-box--error"
          role="alert"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <span>{error}</span>
          <div className="row-actions">
            {!isAccessOrNotFound && (
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadDetail()}
              >
                Coba lagi
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={() => onNavigate(ROUTES.gardens)}
            >
              Kembali ke Kebun Saya
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card" role="status" aria-live="polite" style={{ display: 'grid', gap: 10 }}>
          <span className="skeleton-line" style={{ maxWidth: 240 }} />
          <span className="skeleton-line" style={{ maxWidth: 380 }} />
          <p className="text-sm text-secondary">Memuat Dashboard Kebun…</p>
        </div>
      ) : garden ? (
        <>
          {/* 1. Identitas & Konteks Kebun Aktif (Persisten) */}
          <section className="card" aria-labelledby="petani-garden-title">
            <div className="page-header-row" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <h1 id="petani-garden-title" className="page-title" style={{ margin: 0 }}>
                    {garden.name}
                  </h1>
                  <span
                    className={
                      isIncompleteLocation
                        ? 'status-badge status-badge--warning'
                        : garden.status === 'active'
                          ? 'status-badge status-badge--success'
                          : 'status-badge'
                    }
                  >
                    <span>
                      {isIncompleteLocation
                        ? 'Lokasi belum lengkap'
                        : garden.status === 'active'
                          ? 'Aktif'
                          : garden.status}
                    </span>
                  </span>
                </div>

                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  {isIncompleteLocation ? (
                    <>
                      Lokasi belum lengkap · Luas:{' '}
                      <strong>
                        {formatAreaM2(garden.area_m2, garden.area_hectares, 'Belum tercatat')}
                      </strong>
                    </>
                  ) : (
                    <>
                      {garden.block?.village?.name ?? 'Desa belum tercatat'} /{' '}
                      {garden.block?.name ?? 'Blok belum tercatat'} · Luas:{' '}
                      <strong>
                        {formatAreaM2(garden.area_m2, garden.area_hectares, 'Belum tercatat')}
                      </strong>
                    </>
                  )}
                </p>
              </div>

              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => onNavigate(ROUTES.gardens)}
                >
                  Ganti kebun
                </button>
                {canManageTrees && (
                  <button
                    type="button"
                    className="btn btn-outline btn-compact"
                    onClick={() => {
                      setQrPrintError(null);
                      setShowQrPrintModal(true);
                    }}
                  >
                    Cetak label QR
                  </button>
                )}
                {canManageGarden && (
                  <button
                    type="button"
                    className={isIncompleteLocation ? 'btn btn-primary btn-compact' : 'btn btn-outline btn-compact'}
                    onClick={() => openEditModal(isIncompleteLocation ? 'complete' : 'edit')}
                  >
                    {isIncompleteLocation ? 'Lengkapi data' : 'Edit'}
                  </button>
                )}
              </div>
            </div>

            {/* Navigasi Tab Lokal Dashboard Kebun */}
            <div
              className="tab-strip"
              role="tablist"
              aria-label="Bagian Dashboard Kebun"
              style={{ marginTop: 18 }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'overview'}
                className={tab === 'overview' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => switchTab('overview')}
              >
                Ringkasan &amp; Cuaca
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'info'}
                className={tab === 'info' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => switchTab('info')}
              >
                Info Kebun
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'trees'}
                className={tab === 'trees' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => switchTab('trees')}
              >
                Pohon ({formatNumberId(garden.trees_count ?? trees.length)})
              </button>
              {canViewNotes && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'notes'}
                  className={tab === 'notes' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => switchTab('notes')}
                >
                  Catatan Kebun
                </button>
              )}
              {canViewHarvest && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'harvest'}
                  className={tab === 'harvest' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => switchTab('harvest')}
                >
                  Panen
                </button>
              )}
            </div>
          </section>

          {/* TAB 1: RINGKASAN & CUACA */}
          {tab === 'overview' && (
            <>
              {/* 1. Strip Ringkasan Kebun Aktif (tanpa menyembunyikan luas & pohon saat panen masih dimuat) */}
              <PetaniSummaryCards
                gardensValue="1 kebun aktif"
                gardensSubtext={garden.name}
                totalAreaM2={resolveAreaM2(garden.area_m2, garden.area_hectares)}
                treesCount={garden.trees_count ?? trees.length}
                harvestWeightKg={canViewHarvest ? totalHarvestWeight : null}
                harvestFruitCount={canViewHarvest ? totalHarvestFruits : null}
                revenueIdr={
                  canViewSales
                    ? harvestSummary?.totals && 'gross_revenue_idr' in harvestSummary.totals
                      ? (harvestSummary.totals.gross_revenue_idr ?? null)
                      : salesGrossIdr
                    : null
                }
                harvestLoading={loadingHarvest && !harvestLoaded && canViewHarvest}
                ariaLabel={`Ringkasan kebun ${garden.name}`}
              />

              {/* 2. Aksi cepat lapangan kebun aktif */}
              {(canRecordNotes || canManageTrees) && (
                <section
                  className="card"
                  aria-labelledby="garden-shortcuts-heading"
                  style={{ padding: '14px 18px' }}
                >
                  <div className="page-header-row" style={{ gap: 12, flexWrap: 'wrap' }}>
                    <div>
                      <h2 id="garden-shortcuts-heading" className="panel-heading" style={{ margin: 0 }}>
                        Aksi Cepat {garden.name}
                      </h2>
                      <p className="text-sm text-secondary" style={{ margin: '2px 0 0' }}>
                        Catat perawatan lapangan atau daftarkan pohon baru langsung di kebun ini.
                      </p>
                    </div>
                    <div className="row-actions" style={{ flexWrap: 'wrap' }}>
                      {canRecordNotes && (
                        <button
                          type="button"
                          className="btn btn-primary btn-compact"
                          onClick={() => openAddNoteModal('watering')}
                        >
                          Catat aktivitas
                        </button>
                      )}
                      {canManageTrees && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-compact"
                          onClick={() => {
                            setTreeFormError(null);
                            setShowAddTree(true);
                          }}
                        >
                          Tambah pohon
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* 3. Perlu diselesaikan di kebun ini — tampil sebelum histori sekunder */}
              {(needsCompletion || gardenAttentionTrees.length > 0) && (
                <section
                  className="card petani-reminder-section"
                  aria-labelledby="garden-actions-needed-heading"
                >
                  <div className="petani-reminder-heading-row">
                    <div className="petani-reminder-title-group">
                      <span className="petani-reminder-alert-icon" aria-hidden="true">
                        <AlertTriangleIcon size={16} />
                      </span>
                      <h2
                        id="garden-actions-needed-heading"
                        className="panel-heading"
                        style={{ margin: 0 }}
                      >
                        Perlu diselesaikan di {garden.name}
                      </h2>
                    </div>
                    <span className="status-badge status-badge--warning">
                      <AlertTriangleIcon size={13} />
                      <span>Perlu tindakan</span>
                    </span>
                    <span className="petani-reminder-count">
                      {formatNumberId((needsCompletion ? 1 : 0) + gardenAttentionTrees.length)} item
                    </span>
                  </div>
                  <div className="petani-list-stack" style={{ marginTop: 14 }}>
                    {needsCompletion && (
                      <div className="petani-reminder-row">
                        <div className="petani-activity-row-main">
                          <strong>{garden.name}</strong>
                          <span className="text-sm text-secondary">
                            {isIncompleteLocation
                              ? 'Lokasi kebun (Provinsi, Kabupaten/Kota, Kecamatan, Desa, Blok) dan luas m² belum dilengkapi.'
                              : 'Luas kebun (m²) atau patokan/deskripsi kebun belum dilengkapi.'}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-compact"
                          onClick={() => openEditModal('complete')}
                        >
                          Lengkapi data kebun
                        </button>
                      </div>
                    )}
                    {gardenAttentionTrees.slice(0, 4).map((t) => {
                      const missingPlanting = !t.planted_at && t.planting_age_months == null;
                      const label =
                        t.tree_name?.trim() ||
                        t.tree_identity_number ||
                        t.tree_code ||
                        'Pohon';
                      const reasons = [
                        ...(missingPlanting ? ['Data tanam belum lengkap'] : []),
                        ...(t.status === 'sick' ? ['Status sakit'] : []),
                        ...(t.status === 'monitoring' ? ['Sedang dipantau'] : []),
                      ].join(' · ');
                      return (
                        <div key={t.id} className="petani-reminder-row">
                          <div className="petani-activity-row-main">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <strong>{label}</strong>
                              {missingPlanting && (
                                <span className="status-badge status-badge--warning">
                                  <span aria-hidden="true">⚠</span>
                                  <span>Data tanam belum lengkap</span>
                                </span>
                              )}
                            </div>
                            <span className="text-sm text-secondary">
                              {garden.name} · {reasons}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            onClick={() =>
                              onNavigate(
                                missingPlanting
                                  ? `${ROUTES.treeDetail(t.id)}?complete=1`
                                  : ROUTES.treeDetail(t.id),
                              )
                            }
                          >
                            {missingPlanting ? 'Lengkapi data pohon' : 'Lihat detail'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {gardenAttentionTrees.length > 4 && (
                    <div style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="text-link-btn"
                        onClick={() => {
                          setTreeMissingOnly(true);
                          switchTab('trees');
                        }}
                      >
                        Lihat semua {formatNumberId(gardenAttentionTrees.length)} pohon yang perlu
                        perhatian
                      </button>
                    </div>
                  )}
                </section>
              )}

              {/* 4. Panel Prakiraan Cuaca khusus untuk kebun aktif (BMKG Open Data via backend) */}
              <section className="weather-banner" aria-labelledby="garden-weather-heading">
                <div className="weather-banner-head">
                  <div className="weather-banner-title-group">
                    <span className="weather-icon-badge" aria-hidden="true">
                      <CloudSunIcon size={18} />
                    </span>
                    <div>
                      <h2 id="garden-weather-heading" className="panel-heading" style={{ margin: 0 }}>
                        Cuaca Kebun
                      </h2>
                      <p className="text-sm text-secondary">
                        {garden.name}
                        {weatherVillageName ? ` · Desa ${weatherVillageName}` : ''}
                      </p>
                      {weatherState === 'available' && (weather || forecast) && (
                        <span
                          className="status-badge status-badge--info"
                          style={{ marginTop: 6, display: 'inline-flex' }}
                        >
                          <span>{weatherLocationLabel}</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    disabled={weatherState === 'loading' || weatherRefreshCooldown}
                    onClick={() => void loadWeather(undefined, true)}
                  >
                    <RefreshIcon size={14} />
                    <span>
                      {weatherState === 'loading'
                        ? 'Memuat…'
                        : weatherRefreshCooldown
                          ? 'Menunggu…'
                          : 'Perbarui cuaca'}
                    </span>
                  </button>
                </div>

                {weatherState === 'loading' && (
                  <p className="text-sm text-secondary" role="status">
                    Memuat prakiraan cuaca 3 hari BMKG untuk Desa kebun…
                  </p>
                )}

                {weatherState === 'location_missing' && (
                  <div className="empty-state" role="status" style={{ padding: '14px 16px' }}>
                    <strong>Kode wilayah BMKG belum tersedia</strong>
                    <p>
                      {weatherError ||
                        `Kode wilayah administratif tingkat IV (BMKG) untuk ${
                          weatherVillageName ? `Desa ${weatherVillageName}` : 'Desa kebun ini'
                        } belum tersedia atau belum cocok. Prakiraan cuaca tidak menebak nama Desa atau memakai koordinat perangkat.`}
                    </p>
                  </div>
                )}

                {weatherState === 'unavailable' && (
                  <div className="empty-state" role="status" style={{ padding: '14px 16px' }}>
                    <strong>Data prakiraan belum tersedia</strong>
                    <p>
                      Layanan BMKG belum mengembalikan data prakiraan untuk Desa kebun ini. Fitur
                      kebun lainnya tetap dapat digunakan.
                    </p>
                  </div>
                )}

                {weatherState === 'error' && (
                  <div className="alert-box alert-box--error" role="alert">
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                      <span>
                        {weatherError ||
                          'Data prakiraan cuaca BMKG gagal dimuat. Fitur kebun lainnya tetap dapat digunakan.'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        disabled={weatherRefreshCooldown}
                        onClick={() => void loadWeather(undefined, true)}
                      >
                        Coba lagi
                      </button>
                    </div>
                  </div>
                )}

                {weatherState === 'available' && (weather || forecast) && (
                  <>
                    {weather && (
                      <div className="weather-metrics-strip">
                        {weatherCondition && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Prakiraan Periode Terdekat</span>
                            <span className="meta-tile-value">{weatherCondition}</span>
                          </div>
                        )}
                        {weather.temperature_c != null && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Suhu Udara</span>
                            <span className="meta-tile-value">
                              {formatDecimalId(weather.temperature_c)} °C
                            </span>
                          </div>
                        )}
                        {weatherHumidity != null && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Kelembapan</span>
                            <span className="meta-tile-value">
                              {formatDecimalId(weatherHumidity)} %
                            </span>
                          </div>
                        )}
                        {weather.rainfall_mm != null && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Curah Hujan</span>
                            <span className="meta-tile-value">
                              {formatDecimalId(weather.rainfall_mm)} mm
                            </span>
                          </div>
                        )}
                        {weather.wind_speed != null && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Kecepatan Angin</span>
                            <span className="meta-tile-value">
                              {formatDecimalId(weather.wind_speed)}{' '}
                              {weather.wind_speed_unit || 'km/jam'}
                              {weather.wind_direction ? ` (${weather.wind_direction})` : ''}
                            </span>
                          </div>
                        )}
                        {weather.cloud_cover_percent != null && (
                          <div className="weather-metric-cell">
                            <span className="meta-tile-label">Tutupan Awan</span>
                            <span className="meta-tile-value">
                              {formatNumberId(weather.cloud_cover_percent)} %
                            </span>
                          </div>
                        )}
                        <div className="weather-metric-cell">
                          <span className="meta-tile-label">Waktu Prakiraan Lokal</span>
                          <span className="meta-tile-value">
                            {weather.local_datetime
                              ? weather.local_datetime.slice(0, 16)
                              : formatDateTimeId(weatherForecastSlotAt || weatherFetchedAt)}
                          </span>
                          {weatherAnalysisAt && (
                            <span className="meta-tile-sub">
                              Analisis BMKG: {formatDateTimeId(weatherAnalysisAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {weatherError && !weather && (
                      <p className="text-sm text-secondary" role="status">
                        {weatherError}
                      </p>
                    )}

                    {forecast && forecast.days.length > 0 && (
                      <div className="weather-forecast-section" aria-label="Prakiraan cuaca 3 hari BMKG">
                        <div className="weather-forecast-head">
                          <h3 className="text-sm" style={{ margin: 0, fontWeight: 600 }}>
                            Prakiraan {formatNumberId(forecast.days.length)} Hari
                          </h3>
                        </div>
                        <div className="weather-forecast-grid">
                          {forecast.days.slice(0, 3).map((day) => (
                            <div key={day.date} className="weather-forecast-day">
                              <span className="weather-forecast-date">{formatDateId(day.date)}</span>
                              {day.weather_condition && (
                                <span className="weather-forecast-cond">{day.weather_condition}</span>
                              )}
                              {(day.temperature_min_c != null || day.temperature_max_c != null) && (
                                <span className="weather-forecast-temp">
                                  {day.temperature_min_c != null
                                    ? `${formatDecimalId(day.temperature_min_c)} °C`
                                    : '—'}
                                  {' – '}
                                  {day.temperature_max_c != null
                                    ? `${formatDecimalId(day.temperature_max_c)} °C`
                                    : '—'}
                                </span>
                              )}
                              {(day.humidity_min_percent != null || day.humidity_max_percent != null) && (
                                <span className="weather-forecast-meta">
                                  Kelembapan:{' '}
                                  {day.humidity_min_percent != null
                                    ? `${formatNumberId(day.humidity_min_percent)}%`
                                    : '—'}
                                  {' – '}
                                  {day.humidity_max_percent != null
                                    ? `${formatNumberId(day.humidity_max_percent)}%`
                                    : '—'}
                                </span>
                              )}
                              {day.precipitation_sum_mm != null && (
                                <span className="weather-forecast-meta">
                                  Curah hujan: {formatDecimalId(day.precipitation_sum_mm)} mm
                                </span>
                              )}
                              {day.wind_speed_max != null && (
                                <span className="weather-forecast-meta">
                                  Angin maks: {formatDecimalId(day.wind_speed_max)} km/jam
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {forecastError && !forecast && (
                      <p className="text-sm text-secondary" role="status">
                        {forecastError}
                      </p>
                    )}

                    <div className="weather-attribution-bar">
                      <span className="weather-attribution-text">{weatherAttribution}</span>
                      {weatherFetchedAt && (
                        <span>
                          {isWeatherCached
                            ? `Data cache · Diambil ${formatDateTimeId(weatherFetchedAt)}`
                            : `Diambil ${formatDateTimeId(weatherFetchedAt)}`}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </section>

              {/* 5. Ringkasan Histori Terbaru (maks 3 item per bagian; hindari tabel panjang di Dashboard Kebun) */}
              {(canViewNotes || canViewHarvest) && (
                <div className="petani-recent-grid">
                  {canViewNotes && (
                    <section className="card" aria-labelledby="garden-recent-notes-heading">
                      <div className="page-header-row" style={{ gap: 8 }}>
                        <h2
                          id="garden-recent-notes-heading"
                          className="panel-heading"
                          style={{ margin: 0 }}
                        >
                          Aktivitas terbaru
                        </h2>
                        <button
                          type="button"
                          className="text-link-btn"
                          onClick={() => switchTab('notes')}
                        >
                          Lihat semua
                        </button>
                      </div>
                      {loadingNotes && !notesLoaded ? (
                        <p className="text-sm text-secondary" style={{ marginTop: 12 }} role="status">
                          Memuat aktivitas kebun…
                        </p>
                      ) : notes.length === 0 ? (
                        <p className="text-sm text-secondary" style={{ marginTop: 12 }}>
                          Belum ada aktivitas tercatat di {garden.name}.
                        </p>
                      ) : (
                        <div className="petani-list-stack" style={{ marginTop: 12 }}>
                          {notes.slice(0, 3).map((entry) => (
                            <button
                              key={entry.key}
                              type="button"
                              className="petani-activity-row-btn"
                              onClick={() => switchTab('notes')}
                            >
                              <div className="petani-activity-row-main">
                                <strong>{entry.kindLabel}</strong>
                                <span className="text-sm text-secondary">
                                  {entry.targetType === 'garden'
                                    ? `${garden.name} · Per kebun`
                                    : `${entry.treeLabel} · Per pohon`}
                                </span>
                              </div>
                              <span className="text-sm text-secondary tabular-nums">
                                {formatDateId(entry.date)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {canViewHarvest && (
                    <section className="card" aria-labelledby="garden-recent-harvest-heading">
                      <div className="page-header-row" style={{ gap: 8 }}>
                        <h2
                          id="garden-recent-harvest-heading"
                          className="panel-heading"
                          style={{ margin: 0 }}
                        >
                          Panen terbaru
                        </h2>
                        <button
                          type="button"
                          className="text-link-btn"
                          onClick={() => switchTab('harvest')}
                        >
                          Lihat semua
                        </button>
                      </div>
                      {loadingHarvest && !harvestLoaded ? (
                        <p className="text-sm text-secondary" style={{ marginTop: 12 }} role="status">
                          Memuat sesi panen…
                        </p>
                      ) : sessions.length === 0 ? (
                        <p className="text-sm text-secondary" style={{ marginTop: 12 }}>
                          Belum ada sesi panen tercatat di {garden.name}.
                        </p>
                      ) : (
                        <div className="petani-list-stack" style={{ marginTop: 12 }}>
                          {sessions.slice(0, 3).map((ses) => (
                            <button
                              key={ses.id}
                              type="button"
                              className="petani-activity-row-btn"
                              onClick={() => switchTab('harvest')}
                            >
                              <div className="petani-activity-row-main">
                                <strong>{ses.session_name || 'Sesi Panen'}</strong>
                                <span className="text-sm text-secondary">
                                  {ses.total_weight_kg != null
                                    ? `${formatDecimalId(ses.total_weight_kg)} kg (${formatNumberId(ses.total_fruits ?? 0)} buah)`
                                    : `${formatNumberId(ses.records_count ?? 0)} catatan`}
                                </span>
                              </div>
                              <span className="text-sm text-secondary tabular-nums">
                                {formatDateId(ses.harvest_date)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 2: INFO KEBUN */}
          {tab === 'info' && (
            <section className="card" aria-labelledby="garden-info-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="garden-info-heading" className="panel-heading" style={{ margin: 0 }}>
                    Info Kebun
                  </h2>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Identitas, luas (m²), patokan, dan deskripsi kebun aktif.
                  </p>
                </div>
                {canManageGarden && (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      onClick={() => openEditModal(needsCompletion ? 'complete' : 'edit')}
                    >
                      {needsCompletion ? 'Lengkapi data kebun' : 'Edit info kebun'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger-outline btn-compact"
                      onClick={() => setShowDelete(true)}
                    >
                      Hapus kebun
                    </button>
                  </div>
                )}
              </div>

              <div className="meta-grid" style={{ marginTop: 18 }}>
                <div className="meta-tile">
                  <span className="meta-tile-label">Nama Kebun</span>
                  <span className="meta-tile-value">{garden.name}</span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Desa &amp; Blok</span>
                  <span className="meta-tile-value">{garden.block?.name ?? 'Belum tercatat'}</span>
                  <span className="meta-tile-sub">
                    {garden.block?.village?.name ?? 'Desa belum tercatat'}
                  </span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Luas Kebun</span>
                  <span className="meta-tile-value">
                    {formatAreaM2(garden.area_m2, garden.area_hectares, 'Belum tercatat')}
                  </span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Pemilik Aktif</span>
                  <span className="meta-tile-value">{activeOwnersText}</span>
                </div>
                <div className="meta-tile">
                  <span className="meta-tile-label">Awalan Label Pohon</span>
                  <span className="meta-tile-value">
                    {garden.label_code ? (
                      <span className="inline-code">{garden.label_code}</span>
                    ) : (
                      'Otomatis'
                    )}
                  </span>
                  <span className="meta-tile-sub">
                    Contoh: <span className="inline-code">{(garden.label_code || 'A') + '001'}</span>
                  </span>
                </div>
              </div>

              <div className="card-raised" style={{ marginTop: 16, display: 'grid', gap: 8 }}>
                <p className="text-sm">
                  <strong>Patokan / Alamat:</strong>{' '}
                  <span className="text-secondary">{garden.address || 'Belum diisi'}</span>
                </p>
                <p className="text-sm">
                  <strong>Deskripsi kebun:</strong>{' '}
                  <span className="text-secondary">{garden.description || 'Belum diisi'}</span>
                </p>
              </div>
            </section>
          )}

          {/* TAB 3: POHON (Terikat ke Kebun Aktif -> Detail Pohon: Pengukuran & QR) */}
          {tab === 'trees' && (
            <section className="card" aria-labelledby="garden-trees-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="garden-trees-heading" className="panel-heading" style={{ margin: 0 }}>
                    Pohon di {garden.name}
                  </h2>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Buka Detail Pohon untuk mencatat pengukuran &amp; riwayat serta mengakses QR
                    Code pohon.
                  </p>
                </div>
                {canManageTrees && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setTreeFormError(null);
                      setShowAddTree(true);
                    }}
                  >
                    Tambah pohon
                  </button>
                )}
              </div>

              <div className="filter-panel" style={{ marginTop: 16 }}>
                <div className="field">
                  <label htmlFor="pgd-tree-search" className="field-label">
                    Cari pohon
                  </label>
                  <input
                    id="pgd-tree-search"
                    type="search"
                    className="field-input"
                    value={treeSearch}
                    onChange={(e) => setTreeSearch(e.target.value)}
                    placeholder="Kode pohon, nama, atau varietas…"
                  />
                </div>
                <div className="field">
                  <label htmlFor="pgd-tree-status" className="field-label">
                    Status
                  </label>
                  <select
                    id="pgd-tree-status"
                    className="field-input"
                    value={treeStatusFilter}
                    onChange={(e) => setTreeStatusFilter(e.target.value)}
                  >
                    <option value="">Semua status</option>
                    <option value="active">Aktif</option>
                    <option value="monitoring">Dipantau</option>
                    <option value="sick">Sakit</option>
                    <option value="unproductive">Tidak produktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
                <div className="field" style={{ alignSelf: 'end' }}>
                  <button
                    type="button"
                    className={
                      treeMissingOnly ? 'btn btn-primary btn-compact' : 'btn btn-secondary btn-compact'
                    }
                    aria-pressed={treeMissingOnly}
                    onClick={() => setTreeMissingOnly((prev) => !prev)}
                  >
                    Data tanam belum lengkap
                  </button>
                </div>
              </div>

              {filteredTrees.length === 0 ? (
                <div className="empty-state" style={{ marginTop: 18 }}>
                  <strong>
                    {trees.length === 0
                      ? `Belum ada pohon terdaftar di ${garden.name}`
                      : 'Tidak ada pohon yang cocok dengan filter'}
                  </strong>
                  <p>
                    {trees.length === 0
                      ? 'Tambahkan pohon pertama di kebun ini untuk mulai mencatat pengukuran, aktivitas, QR, dan panen.'
                      : 'Ubah kata kunci pencarian atau pilih semua status.'}
                  </p>
                </div>
              ) : (
                <div className="petani-tree-grid" style={{ marginTop: 18 }}>
                  {filteredTrees.map((t) => {
                    const displayCode = t.tree_identity_number || t.tree_code || 'Kode belum tersedia';
                    const ageLabel = formatTreeAge(t);
                    const hasAge = ageLabel !== 'Belum tersedia';
                    const missingPlantingData = !t.planted_at && t.planting_age_months == null;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className="petani-tree-card-btn"
                        onClick={() => onNavigate(ROUTES.treeDetail(t.id))}
                      >
                        <div className="petani-tree-card-head">
                          <span className="petani-tree-card-code">{displayCode}</span>
                          <TreeStatusBadge status={t.status} />
                        </div>
                        {t.tree_name && (
                          <span className="petani-tree-card-name">{t.tree_name}</span>
                        )}
                        {missingPlantingData && (
                          <span className="status-badge status-badge--warning petani-tree-missing-data-badge">
                            <span aria-hidden="true">⚠</span>
                            <span>Data tanam belum lengkap</span>
                          </span>
                        )}
                        <div className="petani-tree-card-meta">
                          <span>Kebun: <strong>{garden.name}</strong></span>
                          <span>Varietas: <strong>{t.variety?.name ?? 'Belum ditentukan'}</strong></span>
                          {hasAge && <span>Umur / Tanam: {ageLabel}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* TAB 4: CATATAN KEBUN (Unified 6-type Aktivitas/Perawatan untuk kebun aktif) */}
          {tab === 'notes' && canViewNotes && (
            <section className="card" aria-labelledby="garden-notes-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="garden-notes-heading" className="panel-heading" style={{ margin: 0 }}>
                    Catatan Kebun · {garden.name}
                  </h2>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Penyiraman, pemupukan, pruning, penyemprotan, pembungaan, dan perkembangan buah
                    khusus untuk kebun ini.
                  </p>
                </div>
                {canRecordNotes && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openAddNoteModal(noteFilter === 'all' ? 'watering' : noteFilter)}
                  >
                    Tambah catatan
                  </button>
                )}
              </div>

              <div className="row-actions" style={{ marginTop: 14, flexWrap: 'wrap' }}>
                {(
                  [
                    ['all', 'Semua'],
                    ['watering', 'Penyiraman'],
                    ['fertilization', 'Pemupukan'],
                    ['pruning', 'Pruning'],
                    ['spraying', 'Penyemprotan'],
                    ['flowering', 'Pembungaan'],
                    ['fruit_development', 'Perkembangan buah'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={noteFilter === key}
                    className={
                      noteFilter === key
                        ? 'btn btn-primary btn-compact'
                        : 'btn btn-secondary btn-compact'
                    }
                    onClick={() => setNoteFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {notesError && (
                <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <span>{notesError}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => void loadNotes()}
                    >
                      Coba lagi
                    </button>
                  </div>
                </div>
              )}

              {loadingNotes ? (
                <p className="text-sm text-secondary" role="status" style={{ marginTop: 16 }}>
                  Memuat catatan kebun…
                </p>
              ) : visibleNotes.length === 0 ? (
                <div className="empty-state" style={{ marginTop: 18 }}>
                  <strong>Belum ada catatan untuk kebun ini</strong>
                  <p>
                    Tekan Tambah catatan untuk mencatat penyiraman, pemupukan, pruning, penyemprotan,
                    pembungaan, atau perkembangan buah pada {garden.name}.
                  </p>
                </div>
              ) : (
                <>
                  <div className="territory-desktop-table">
                    <div
                      className="table-wrap"
                      tabIndex={0}
                      role="region"
                      aria-label={`Daftar catatan kebun ${garden.name}`}
                      style={{ marginTop: 18 }}
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Tanggal</th>
                            <th scope="col">Jenis</th>
                            <th scope="col">Sasaran</th>
                            <th scope="col">Ringkasan</th>
                            <th scope="col">Pencatat</th>
                          </tr>
                        </thead>
                        <tbody>
                          {visibleNotes.map((entry) => (
                            <tr
                              key={entry.key}
                              className={entry.key === lastSavedNoteKey ? 'row-just-created' : undefined}
                            >
                              <td className="tabular-nums">{formatDateId(entry.date)}</td>
                              <td>
                                <span className="status-badge">
                                  <span>{entry.kindLabel}</span>
                                </span>
                              </td>
                              <td>
                                {entry.targetType === 'garden' || !entry.treeId ? (
                                  <>
                                    <strong>{garden.name}</strong>
                                    <div className="text-sm text-secondary">Per kebun</div>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      className="table-primary-link"
                                      onClick={() => onNavigate(ROUTES.treeDetail(entry.treeId!))}
                                    >
                                      {entry.treeLabel}
                                    </button>
                                    <div className="text-sm text-secondary">
                                      {garden.name} · Per pohon
                                    </div>
                                  </>
                                )}
                              </td>
                              <td>{entry.summary}</td>
                              <td>{entry.recorderName}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div
                    className="territory-mobile-list"
                    style={{ marginTop: 18 }}
                    aria-label={`Daftar catatan kebun ${garden.name}`}
                  >
                    {visibleNotes.map((entry) => (
                      <article
                        key={entry.key}
                        className={
                          entry.key === lastSavedNoteKey
                            ? 'garden-mobile-card row-just-created'
                            : 'garden-mobile-card'
                        }
                      >
                        <div className="garden-mobile-head">
                          <div>
                            <h3 className="garden-mobile-title">{entry.kindLabel}</h3>
                            <p className="text-sm text-secondary" style={{ margin: 0 }}>
                              {formatDateId(entry.date)} ·{' '}
                              {entry.targetType === 'garden'
                                ? `${garden.name} (Per kebun)`
                                : `${entry.treeLabel} (Per pohon)`}
                            </p>
                          </div>
                          <span className="status-badge">
                            <span>{entry.targetType === 'garden' ? 'Per kebun' : 'Per pohon'}</span>
                          </span>
                        </div>
                        <p className="text-sm" style={{ margin: 0 }}>
                          {entry.summary}
                        </p>
                        <div className="text-sm text-secondary">
                          Pencatat: {entry.recorderName}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}

          {/* TAB 5: PANEN (Sesi & catatan panen + Laporan dalam konteks Kebun Aktif) */}
          {tab === 'harvest' && canViewHarvest && (
            <section className="card" aria-labelledby="garden-harvest-heading">
              <div className="page-header-row">
                <div>
                  <h2 id="garden-harvest-heading" className="panel-heading" style={{ margin: 0 }}>
                    Panen · {garden.name}
                  </h2>
                  <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                    Sesi panen, catatan hasil per pohon, dan laporan khusus untuk kebun ini.
                  </p>
                </div>
                <div className="row-actions">
                  {harvestSubTab === 'sessions' && canRecordHarvest && (
                    <>
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => {
                          setSessionSeasonId(activeGardenSeasons[0]?.id ?? '');
                          setSessionFormError(null);
                          setShowCreateSession(true);
                        }}
                      >
                        Buat sesi panen
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-compact"
                        disabled={sessions.length === 0 || trees.length === 0}
                        onClick={() => {
                          setRecSessionId(sessions[0]?.id ?? '');
                          setRecTreeId(trees[0]?.id ?? '');
                          setRecordFormError(null);
                          setShowCreateRecord(true);
                        }}
                      >
                        Catat hasil panen
                      </button>
                    </>
                  )}
                  {harvestSubTab === 'reports' && canExportHarvest && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      disabled={exportingCsv}
                      onClick={() => void handleExportCsv()}
                    >
                      {exportingCsv ? 'Mengekspor…' : 'Ekspor CSV'}
                    </button>
                  )}
                  {harvestSubTab === 'sales' && canRecordSales && (
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      disabled={harvestRecords.length === 0}
                      onClick={() => {
                        setSaleFormError(null);
                        setSaleItems([
                          {
                            harvest_record_id: harvestRecords[0]?.id ?? '',
                            harvest_detail_id: '',
                            unit: 'kg',
                            quantity_sold: '',
                            unit_price_idr: '',
                          },
                        ]);
                        setShowCreateSale(true);
                      }}
                    >
                      Catat penjualan
                    </button>
                  )}
                </div>
              </div>

              <div className="tab-strip" role="tablist" aria-label="Subbagian Panen" style={{ marginTop: 14 }}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={harvestSubTab === 'sessions'}
                  className={harvestSubTab === 'sessions' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setHarvestSubTab('sessions')}
                >
                  Sesi &amp; catatan panen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={harvestSubTab === 'reports'}
                  className={harvestSubTab === 'reports' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setHarvestSubTab('reports')}
                >
                  Laporan
                </button>
                {canViewSales && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={harvestSubTab === 'sales'}
                    className={harvestSubTab === 'sales' ? 'tab-btn is-active' : 'tab-btn'}
                    onClick={() => setHarvestSubTab('sales')}
                  >
                    Penjualan &amp; Revenue
                  </button>
                )}
              </div>

              {harvestError && (
                <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
                    <span>{harvestError}</span>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => void loadHarvest()}
                    >
                      Coba lagi
                    </button>
                  </div>
                </div>
              )}

              {loadingHarvest ? (
                <p className="text-sm text-secondary" role="status" style={{ marginTop: 16 }}>
                  Memuat data panen kebun…
                </p>
              ) : harvestSubTab === 'sessions' ? (
                <div style={{ display: 'grid', gap: 20, marginTop: 18 }}>
                  <div>
                    <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: 10 }}>
                      Sesi Panen ({formatNumberId(sessions.length)})
                    </h3>
                    {sessions.length === 0 ? (
                      <div className="empty-state">
                        <strong>Belum ada sesi panen di {garden.name}</strong>
                        <p>Buat sesi panen terlebih dahulu sebelum mencatat hasil panen per pohon.</p>
                      </div>
                    ) : (
                      <>
                        <div className="table-wrap petani-desktop-table">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Tanggal</th>
                                <th>Nama Sesi</th>
                                <th>Catatan</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sessions.map((s) => (
                                <tr key={s.id}>
                                  <td className="tabular-nums">{formatDateId(s.harvest_date)}</td>
                                  <td><strong>{s.session_name || 'Sesi Panen'}</strong></td>
                                  <td>{s.notes || 'Belum tercatat'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="petani-mobile-card-list" aria-label={`Daftar sesi panen ${garden.name}`}>
                          {sessions.map((s) => (
                            <article key={s.id} className="garden-mobile-card">
                              <div className="garden-mobile-head">
                                <h4 className="garden-mobile-title">{s.session_name || 'Sesi Panen'}</h4>
                                <span className="text-sm text-secondary tabular-nums">
                                  {formatDateId(s.harvest_date)}
                                </span>
                              </div>
                              <p className="text-sm text-secondary" style={{ margin: 0 }}>
                                {s.notes || 'Catatan belum tercatat'}
                              </p>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div>
                    <h3 className="panel-heading" style={{ fontSize: '1rem', marginBottom: 10 }}>
                      Catatan Hasil Panen ({formatNumberId(harvestRecords.length)})
                    </h3>
                    {harvestRecords.length === 0 ? (
                      <div className="empty-state">
                        <strong>Belum ada catatan hasil panen</strong>
                        <p>Catatan hasil panen per pohon pada kebun ini akan muncul di sini.</p>
                      </div>
                    ) : (
                      <>
                        <div className="table-wrap petani-desktop-table">
                          <table className="data-table">
                            <thead>
                              <tr>
                                <th>Tanggal</th>
                                <th>Pohon</th>
                                <th>Kebun</th>
                                <th>Jumlah Buah</th>
                                <th>Berat Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {harvestRecords.map((r) => (
                                <tr key={r.id}>
                                  <td className="tabular-nums">{formatDateId(r.session?.harvest_date)}</td>
                                  <td>
                                    <button
                                      type="button"
                                      className="table-primary-link"
                                      onClick={() => onNavigate(ROUTES.treeDetail(r.tree_id))}
                                    >
                                      {r.tree?.tree_name || r.tree?.tree_code || 'Pohon'}
                                    </button>
                                  </td>
                                  <td>{r.garden?.name || garden.name}</td>
                                  <td className="tabular-nums">{formatNumberId(r.fruit_count)} buah</td>
                                  <td className="tabular-nums"><strong>{formatDecimalId(r.total_weight_kg)} kg</strong></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="petani-mobile-card-list" aria-label={`Daftar hasil panen ${garden.name}`}>
                          {harvestRecords.map((r) => (
                            <article key={r.id} className="garden-mobile-card">
                              <div className="garden-mobile-head">
                                <button
                                  type="button"
                                  className="table-primary-link"
                                  onClick={() => onNavigate(ROUTES.treeDetail(r.tree_id))}
                                >
                                  {r.tree?.tree_name || r.tree?.tree_code || 'Pohon'}
                                </button>
                                <span className="text-sm text-secondary tabular-nums">
                                  {formatDateId(r.session?.harvest_date)}
                                </span>
                              </div>
                              <div className="garden-mobile-meta">
                                <div>
                                  <span>Jumlah Buah</span>
                                  <strong className="tabular-nums">{formatNumberId(r.fruit_count)} buah</strong>
                                </div>
                                <div>
                                  <span>Berat Total</span>
                                  <strong className="tabular-nums">{formatDecimalId(r.total_weight_kg)} kg</strong>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ) : harvestSubTab === 'sales' ? (
                <div style={{ display: 'grid', gap: 18, marginTop: 18 }}>
                  <div className="kpi-grid">
                    <article className="kpi-card">
                      <span className="kpi-label">Revenue bruto</span>
                      <span className="kpi-value">
                        {salesGrossIdr != null
                          ? `Rp${formatNumberId(Math.round(salesGrossIdr))}`
                          : 'Belum tersedia'}
                      </span>
                      <span className="kpi-sub">
                        Hanya dari transaksi penjualan terkonfirmasi pada {garden.name}.
                      </span>
                    </article>
                  </div>

                  {salesError && (
                    <div className="alert-box alert-box--error" role="alert">
                      <span>{salesError}</span>
                    </div>
                  )}

                  {sales.length === 0 ? (
                    <div className="empty-state">
                      <strong>Belum ada transaksi penjualan</strong>
                      <p>
                        Catat penjualan hasil panen yang sudah terjual untuk menampilkan Revenue
                        bruto aktual kebun ini.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="table-wrap petani-desktop-table" tabIndex={0} role="region" aria-label="Daftar transaksi penjualan kebun">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Tanggal</th>
                              <th>Pembeli / Referensi</th>
                              <th>Rincian Item</th>
                              <th>Revenue bruto</th>
                              <th>Status</th>
                              {(canRecordSales || canManageSales) && <th>Aksi</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {sales.map((sale) => (
                              <tr key={sale.id}>
                                <td className="tabular-nums">{formatDateId(sale.sale_date)}</td>
                                <td>
                                  <strong>{sale.buyer_name || 'Penjualan langsung'}</strong>
                                  {sale.reference_no && (
                                    <div className="text-sm text-secondary">{sale.reference_no}</div>
                                  )}
                                </td>
                                <td>
                                  {(sale.items ?? []).map((it) => (
                                    <div key={it.id} className="text-sm">
                                      {it.tree?.tree_name || it.tree?.tree_identity_number || it.tree?.tree_code || 'Pohon'}
                                      {it.harvest_detail?.fruit_grade ? ` (${it.harvest_detail.fruit_grade})` : ''}:{' '}
                                      <strong>
                                        {it.unit === 'buah'
                                          ? formatNumberId(Number(it.quantity_sold))
                                          : formatDecimalId(Number(it.quantity_sold))}{' '}
                                        {it.unit}
                                      </strong>{' '}
                                      × Rp{formatNumberId(Math.round(Number(it.unit_price_idr)))}
                                    </div>
                                  ))}
                                </td>
                                <td className="tabular-nums">
                                  <strong>Rp{formatNumberId(Math.round(Number(sale.total_gross_idr)))}</strong>
                                </td>
                                <td>
                                  <span
                                    className={
                                      sale.status === 'confirmed'
                                        ? 'status-badge status-badge--success'
                                        : sale.status === 'void'
                                          ? 'status-badge status-badge--error'
                                          : 'status-badge status-badge--warning'
                                    }
                                  >
                                    <span>
                                      {sale.status === 'confirmed'
                                        ? 'Terkonfirmasi'
                                        : sale.status === 'void'
                                          ? 'Dibatalkan'
                                          : 'Draft'}
                                    </span>
                                  </span>
                                </td>
                                {(canRecordSales || canManageSales) && (
                                  <td>
                                    <div className="table-actions">
                                      {canRecordSales && sale.status === 'draft' && (
                                        <button
                                          type="button"
                                          className="btn btn-primary btn-compact"
                                          onClick={() => void handleConfirmSale(sale.id)}
                                        >
                                          Konfirmasi
                                        </button>
                                      )}
                                      {canManageSales && sale.status !== 'void' && (
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-compact"
                                          onClick={() => void handleVoidSale(sale.id)}
                                        >
                                          Batalkan
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="petani-mobile-card-list" aria-label="Daftar transaksi penjualan kebun">
                        {sales.map((sale) => (
                          <article key={sale.id} className="garden-mobile-card">
                            <div className="garden-mobile-head">
                              <div>
                                <h4 className="garden-mobile-title">{sale.buyer_name || 'Penjualan langsung'}</h4>
                                <p className="text-sm text-secondary tabular-nums" style={{ margin: 0 }}>
                                  {formatDateId(sale.sale_date)}
                                  {sale.reference_no ? ` · ${sale.reference_no}` : ''}
                                </p>
                              </div>
                              <span
                                className={
                                  sale.status === 'confirmed'
                                    ? 'status-badge status-badge--success'
                                    : sale.status === 'void'
                                      ? 'status-badge status-badge--error'
                                      : 'status-badge status-badge--warning'
                                }
                              >
                                <span>
                                  {sale.status === 'confirmed'
                                    ? 'Terkonfirmasi'
                                    : sale.status === 'void'
                                      ? 'Dibatalkan'
                                      : 'Draft'}
                                </span>
                              </span>
                            </div>
                            <div className="garden-mobile-meta">
                              <div>
                                <span>Revenue bruto</span>
                                <strong className="tabular-nums">
                                  Rp{formatNumberId(Math.round(Number(sale.total_gross_idr)))}
                                </strong>
                              </div>
                              <div>
                                <span>Item</span>
                                <strong>{formatNumberId((sale.items ?? []).length)} baris</strong>
                              </div>
                            </div>
                            {((canRecordSales && sale.status === 'draft') ||
                              (canManageSales && sale.status !== 'void')) && (
                              <div className="row-actions" style={{ marginTop: 4 }}>
                                {canRecordSales && sale.status === 'draft' && (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-compact"
                                    onClick={() => void handleConfirmSale(sale.id)}
                                  >
                                    Konfirmasi
                                  </button>
                                )}
                                {canManageSales && (
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-compact"
                                    onClick={() => void handleVoidSale(sale.id)}
                                  >
                                    Batalkan
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div style={{ display: 'grid', gap: 18, marginTop: 18 }}>
                  <div className="filter-panel">
                    <div className="field">
                      <label htmlFor="pgd-h-from" className="field-label">
                        Dari tanggal
                      </label>
                      <input
                        id="pgd-h-from"
                        type="date"
                        className="field-input"
                        value={harvestFromDate}
                        onChange={(e) => setHarvestFromDate(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pgd-h-to" className="field-label">
                        Sampai tanggal
                      </label>
                      <input
                        id="pgd-h-to"
                        type="date"
                        className="field-input"
                        value={harvestToDate}
                        onChange={(e) => setHarvestToDate(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="pgd-h-group" className="field-label">
                        Kelompokkan
                      </label>
                      <select
                        id="pgd-h-group"
                        className="field-input"
                        value={harvestGroupBy}
                        onChange={(e) =>
                          setHarvestGroupBy(e.target.value as 'session' | 'variety' | 'tree')
                        }
                      >
                        <option value="session">Per Sesi Panen</option>
                        <option value="variety">Per Varietas</option>
                        <option value="tree">Per Pohon</option>
                      </select>
                    </div>
                  </div>

                  <div className="kpi-grid">
                    <article className="kpi-card">
                      <span className="kpi-label">Total Catatan</span>
                      <span className="kpi-value">{formatNumberId(totalHarvestRecords)}</span>
                    </article>
                    <article className="kpi-card">
                      <span className="kpi-label">Total Buah</span>
                      <span className="kpi-value">
                        {formatNumberId(totalHarvestFruits)}
                        <span className="kpi-unit">buah</span>
                      </span>
                    </article>
                    <article className="kpi-card">
                      <span className="kpi-label">Total Berat</span>
                      <span className="kpi-value">
                        {formatDecimalId(totalHarvestWeight)}
                        <span className="kpi-unit">kg</span>
                      </span>
                    </article>
                  </div>

                  {(harvestSummary?.breakdown ?? []).length === 0 ? (
                    <div className="empty-state">
                      <strong>Belum ada rincian laporan untuk periode ini</strong>
                      <p>Ubah rentang tanggal atau catat hasil panen terlebih dahulu.</p>
                    </div>
                  ) : (
                    <>
                      <div className="table-wrap petani-desktop-table">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Kelompok</th>
                              <th>Catatan</th>
                              <th>Buah</th>
                              <th>Berat Total</th>
                            </tr>
                          </thead>
                          <tbody>
                            {(harvestSummary?.breakdown ?? []).map((row, i) => (
                              <tr key={`${row.id ?? row.label ?? i}`}>
                                <td><strong>{row.label || 'Belum tercatat'}</strong></td>
                                <td className="tabular-nums">{formatNumberId(row.total_records ?? 0)}</td>
                                <td className="tabular-nums">{formatNumberId(row.total_fruits ?? 0)} buah</td>
                                <td className="tabular-nums"><strong>{formatDecimalId(row.total_weight_kg ?? 0)} kg</strong></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="petani-mobile-card-list" aria-label={`Rincian laporan panen ${garden.name}`}>
                        {(harvestSummary?.breakdown ?? []).map((row, i) => (
                          <article key={`${row.id ?? row.label ?? i}`} className="garden-mobile-card">
                            <div className="garden-mobile-head">
                              <h4 className="garden-mobile-title">{row.label || 'Belum tercatat'}</h4>
                              <span className="text-sm text-secondary tabular-nums">
                                {formatNumberId(row.total_records ?? 0)} catatan
                              </span>
                            </div>
                            <div className="garden-mobile-meta">
                              <div>
                                <span>Buah</span>
                                <strong className="tabular-nums">{formatNumberId(row.total_fruits ?? 0)} buah</strong>
                              </div>
                              <div>
                                <span>Berat Total</span>
                                <strong className="tabular-nums">{formatDecimalId(row.total_weight_kg ?? 0)} kg</strong>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>
          )}
        </>
      ) : null}

      {/* Modal Lengkapi Data / Edit Info Kebun terpadu */}
      <CompleteGardenModal
        open={showEdit && Boolean(garden)}
        garden={garden}
        mode={editMode}
        onClose={() => setShowEdit(false)}
        onSaved={(_updated, wasIncomplete) => {
          setFeedback(
            wasIncomplete
              ? 'Data lokasi dan luas kebun berhasil dilengkapi.'
              : 'Informasi kebun berhasil diperbarui.',
          );
          void loadDetail();
        }}
      />

      {/* Modal Hapus Kebun */}
      <ModalDialog
        open={showDelete && Boolean(garden)}
        titleId="pgd-delete-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="pgd-delete-title">Pindahkan Kebun ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Kebun <strong>{garden?.name}</strong> akan dipindahkan ke Data Terhapus.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={deleting}
            onClick={() => setShowDelete(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deleting}
            onClick={() => void handleDeleteGarden()}
          >
            {deleting ? 'Memindahkan…' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>

      {/* Modal Tambah Pohon (ringkas: hanya Kebun aktif + Varietas; kode otomatis) */}
      <ModalDialog
        open={showAddTree && Boolean(garden)}
        titleId="pgd-add-tree-title"
        onClose={() => setShowAddTree(false)}
        busy={savingTree}
      >
        <h2 id="pgd-add-tree-title">Tambah Pohon</h2>
        <p className="text-sm text-secondary">
          Kode pohon dibuat otomatis oleh sistem. Data penanaman dapat dilengkapi kemudian di Detail
          Pohon.
        </p>
        {treeFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{treeFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateTree} className="auth-form">
          <div className="field">
            <label htmlFor="pgd-tree-garden" className="field-label">
              Kebun
            </label>
            <input
              id="pgd-tree-garden"
              type="text"
              className="field-input"
              value={garden?.name ?? ''}
              readOnly
              disabled
            />
          </div>
          <div className="field">
            <label htmlFor="pgd-tree-variety" className="field-label">
              Varietas Durian
            </label>
            <select
              id="pgd-tree-variety"
              className="field-input"
              value={newTreeVarietyId}
              disabled={savingTree}
              onChange={(e) => setNewTreeVarietyId(e.target.value)}
            >
              <option value="">-- Pilih varietas --</option>
              {varieties.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.code ? ` (${v.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingTree}
              onClick={() => setShowAddTree(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingTree}>
              {savingTree ? 'Menyimpan…' : 'Simpan pohon'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Tambah Catatan Kebun — alur bertahap 3 langkah, kebun aktif otomatis */}
      <ModalDialog
        open={showAddNote && Boolean(garden)}
        titleId="pgd-add-note-title"
        onClose={() => setShowAddNote(false)}
        busy={savingNote}
        wide
      >
        <h2 id="pgd-add-note-title">Catat Aktivitas Kebun</h2>
        <p className="text-sm text-secondary">
          Kebun aktif terpilih otomatis: <strong>{garden?.name}</strong>
        </p>
        {noteFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{noteFormError}</span>
          </div>
        )}
        <form onSubmit={handleSaveNote} className="auth-form" noValidate>
          {/* Langkah 1: Pilih jenis aktivitas */}
          <div className="activity-step-block">
            <fieldset className="activity-target-fieldset">
              <legend className="activity-step-header">
                <span className="activity-step-badge" aria-hidden="true">1</span>
                <span>Pilih jenis aktivitas</span>
              </legend>
              <div className="activity-type-radio-grid">
                {ALL_NOTE_KINDS.map((kind) => (
                  <label key={kind} className="activity-type-radio-pill">
                    <input
                      type="radio"
                      name="pgd-note-kind"
                      value={kind}
                      checked={noteKind === kind}
                      disabled={savingNote}
                      onChange={() => {
                        setNoteKind(kind);
                        setNoteProductUnit(kind === 'spraying' ? 'ml' : 'gram');
                        if (!supportsGardenTarget(kind)) {
                          setNoteTargetType('tree');
                        } else if (trees.length === 0) {
                          setNoteTargetType('garden');
                        }
                        setNoteFormError(null);
                        setNoteFieldErrors({});
                      }}
                    />
                    <span>{NOTE_KIND_LABELS[kind]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          {/* Langkah 2: Sasaran & tanggal (kebun aktif terkunci) */}
          <div className="activity-step-block">
            <div className="activity-step-header">
              <span className="activity-step-badge" aria-hidden="true">2</span>
              <span>Sasaran &amp; tanggal ({garden?.name})</span>
            </div>

            {supportsGardenTarget(noteKind) ? (
              <fieldset className="activity-target-fieldset">
                <legend className="field-label">Aktivitas dicatat untuk</legend>
                <div className="activity-target-options">
                  <label
                    className={
                      noteTargetType === 'tree'
                        ? 'activity-target-option is-active'
                        : 'activity-target-option'
                    }
                  >
                    <input
                      type="radio"
                      name="pgd-note-target"
                      value="tree"
                      checked={noteTargetType === 'tree'}
                      disabled={savingNote}
                      onChange={() => {
                        setNoteTargetType('tree');
                        setNoteTreeId(trees.length === 1 ? trees[0].id : '');
                        setNoteFieldErrors((prev) => ({ ...prev, tree: '' }));
                      }}
                    />
                    <span>
                      <strong>Per pohon</strong>
                      <small>Pilih satu pohon di {garden?.name}.</small>
                    </span>
                  </label>
                  <label
                    className={
                      noteTargetType === 'garden'
                        ? 'activity-target-option is-active'
                        : 'activity-target-option'
                    }
                  >
                    <input
                      type="radio"
                      name="pgd-note-target"
                      value="garden"
                      checked={noteTargetType === 'garden'}
                      disabled={savingNote}
                      onChange={() => {
                        setNoteTargetType('garden');
                        setNoteTreeId('');
                        setNoteFieldErrors((prev) => ({ ...prev, tree: '' }));
                      }}
                    />
                    <span>
                      <strong>Per kebun</strong>
                      <small>Satu catatan berlaku untuk seluruh {garden?.name}.</small>
                    </span>
                  </label>
                </div>
              </fieldset>
            ) : (
              <p className="text-sm text-secondary" style={{ margin: 0 }}>
                {NOTE_KIND_LABELS[noteKind]} dicatat <strong>per pohon</strong> pada {garden?.name}.
              </p>
            )}

            <div className="form-grid-2">
              {(!supportsGardenTarget(noteKind) || noteTargetType === 'tree') && (
                <div className="field">
                  <label htmlFor="pgd-note-tree" className="field-label">
                    Pohon di {garden?.name} <span aria-hidden="true">*</span>
                  </label>
                  <select
                    id="pgd-note-tree"
                    className="field-input"
                    value={noteTreeId}
                    disabled={savingNote || trees.length === 0}
                    aria-invalid={Boolean(noteFieldErrors.tree)}
                    aria-describedby={noteFieldErrors.tree ? 'pgd-note-tree-err' : undefined}
                    onChange={(e) => {
                      setNoteTreeId(e.target.value);
                      if (noteFieldErrors.tree) setNoteFieldErrors((p) => ({ ...p, tree: '' }));
                    }}
                  >
                    <option value="">
                      {trees.length === 0 ? 'Belum ada pohon di kebun ini' : 'Pilih pohon…'}
                    </option>
                    {trees.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tree_name || t.tree_identity_number || t.tree_code}
                      </option>
                    ))}
                  </select>
                  {noteFieldErrors.tree && (
                    <span id="pgd-note-tree-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{noteFieldErrors.tree}</span>
                    </span>
                  )}
                </div>
              )}

              <div className="field">
                <label htmlFor="pgd-note-date" className="field-label">
                  Tanggal Kegiatan <span aria-hidden="true">*</span>
                </label>
                <input
                  id="pgd-note-date"
                  type="date"
                  className="field-input"
                  value={noteDate}
                  disabled={savingNote}
                  aria-invalid={Boolean(noteFieldErrors.date)}
                  aria-describedby={noteFieldErrors.date ? 'pgd-note-date-err' : undefined}
                  onChange={(e) => {
                    setNoteDate(e.target.value);
                    if (noteFieldErrors.date) setNoteFieldErrors((p) => ({ ...p, date: '' }));
                  }}
                />
                {noteFieldErrors.date && (
                  <span id="pgd-note-date-err" className="field-error">
                    <span aria-hidden="true">!</span>
                    <span>{noteFieldErrors.date}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Langkah 3: Rincian sesuai jenis aktivitas */}
          <div className="activity-step-block">
            <div className="activity-step-header">
              <span className="activity-step-badge" aria-hidden="true">3</span>
              <span>Rincian {NOTE_KIND_LABELS[noteKind]}</span>
            </div>

            {noteKind === 'watering' && (
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="pgd-note-water-method" className="field-label">
                    Metode Penyiraman
                  </label>
                  <select
                    id="pgd-note-water-method"
                    className="field-input"
                    value={noteWateringMethod}
                    disabled={savingNote}
                    onChange={(e) => setNoteWateringMethod(e.target.value)}
                  >
                    <option value="manual">Manual</option>
                    <option value="drip">Irigasi tetes</option>
                    <option value="sprinkler">Sprinkler</option>
                    <option value="other">Lainnya</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pgd-note-water-amount" className="field-label">
                    Volume Air (Opsional, liter)
                  </label>
                  <input
                    id="pgd-note-water-amount"
                    type="number"
                    min="0.001"
                    step="any"
                    className="field-input"
                    value={noteWateringAmount}
                    disabled={savingNote}
                    aria-invalid={Boolean(noteFieldErrors.wateringAmount)}
                    aria-describedby={
                      noteFieldErrors.wateringAmount ? 'pgd-note-water-err' : undefined
                    }
                    onChange={(e) => {
                      setNoteWateringAmount(e.target.value);
                      if (noteFieldErrors.wateringAmount) {
                        setNoteFieldErrors((p) => ({ ...p, wateringAmount: '' }));
                      }
                    }}
                    placeholder="Contoh: 20"
                  />
                  {noteFieldErrors.wateringAmount && (
                    <span id="pgd-note-water-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{noteFieldErrors.wateringAmount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {noteKind === 'pruning' && (
              <div className="field">
                <label htmlFor="pgd-note-pruning-method" className="field-label">
                  Jenis Pruning
                </label>
                <select
                  id="pgd-note-pruning-method"
                  className="field-input"
                  value={notePruningMethod}
                  disabled={savingNote}
                  onChange={(e) => setNotePruningMethod(e.target.value)}
                >
                  <option value="sanitasi">Pemangkasan sanitasi</option>
                  <option value="bentuk">Pemangkasan bentuk</option>
                  <option value="produksi">Pemangkasan produksi</option>
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>
            )}

            {(noteKind === 'fertilization' || noteKind === 'spraying') && (
              <>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="pgd-note-method" className="field-label">
                      {noteKind === 'fertilization' ? 'Metode Pemupukan' : 'Metode Penyemprotan'}
                    </label>
                    {noteKind === 'fertilization' ? (
                      <select
                        id="pgd-note-method"
                        className="field-input"
                        value={noteFertMethod}
                        disabled={savingNote}
                        onChange={(e) => setNoteFertMethod(e.target.value)}
                      >
                        <option value="tabur">Tabur</option>
                        <option value="kocor">Kocor</option>
                        <option value="semprot_daun">Semprot Daun</option>
                        <option value="lainnya">Lainnya</option>
                      </select>
                    ) : (
                      <select
                        id="pgd-note-method"
                        className="field-input"
                        value={noteSprayMethod}
                        disabled={savingNote}
                        onChange={(e) => setNoteSprayMethod(e.target.value)}
                      >
                        <option value="kabut_daun">Kabut Daun</option>
                        <option value="batang">Semprot Batang</option>
                        <option value="tanah">Semprot Tanah</option>
                      </select>
                    )}
                  </div>

                  <div className="field">
                    <label htmlFor="pgd-note-product" className="field-label">
                      Produk Pertanian <span aria-hidden="true">*</span>
                    </label>
                    <select
                      id="pgd-note-product"
                      className="field-input"
                      value={noteProductId}
                      disabled={savingNote}
                      aria-invalid={Boolean(noteFieldErrors.product)}
                      aria-describedby={noteFieldErrors.product ? 'pgd-note-product-err' : undefined}
                      onChange={(e) => {
                        const pid = e.target.value;
                        setNoteProductId(pid);
                        const prod = products.find((p) => p.id === pid);
                        if (prod?.unit) setNoteProductUnit(prod.unit);
                        if (noteFieldErrors.product) {
                          setNoteFieldErrors((p) => ({ ...p, product: '' }));
                        }
                      }}
                    >
                      <option value="">Pilih produk…</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.brand ? ` (${p.brand})` : ''}
                        </option>
                      ))}
                    </select>
                    {noteFieldErrors.product && (
                      <span id="pgd-note-product-err" className="field-error">
                        <span aria-hidden="true">!</span>
                        <span>{noteFieldErrors.product}</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="pgd-note-qty" className="field-label">
                      Jumlah Dosis <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="pgd-note-qty"
                      type="number"
                      min="0.01"
                      step="any"
                      className="field-input"
                      value={noteProductQty}
                      disabled={savingNote}
                      aria-invalid={Boolean(noteFieldErrors.qty)}
                      aria-describedby={noteFieldErrors.qty ? 'pgd-note-qty-err' : undefined}
                      onChange={(e) => {
                        setNoteProductQty(e.target.value);
                        if (noteFieldErrors.qty) setNoteFieldErrors((p) => ({ ...p, qty: '' }));
                      }}
                      placeholder="Contoh: 250"
                    />
                    {noteFieldErrors.qty && (
                      <span id="pgd-note-qty-err" className="field-error">
                        <span aria-hidden="true">!</span>
                        <span>{noteFieldErrors.qty}</span>
                      </span>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="pgd-note-unit" className="field-label">
                      Satuan
                    </label>
                    <input
                      id="pgd-note-unit"
                      type="text"
                      className="field-input"
                      value={noteProductUnit}
                      disabled={savingNote}
                      onChange={(e) => setNoteProductUnit(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="pgd-note-dosage" className="field-label">
                    Catatan Dosis (Opsional)
                  </label>
                  <input
                    id="pgd-note-dosage"
                    type="text"
                    className="field-input"
                    value={noteDosageNotes}
                    disabled={savingNote}
                    onChange={(e) => setNoteDosageNotes(e.target.value)}
                  />
                </div>
              </>
            )}

            {noteKind === 'flowering' && (
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="pgd-note-fstatus" className="field-label">
                    Status Pembungaan
                  </label>
                  <select
                    id="pgd-note-fstatus"
                    className="field-input"
                    value={noteFloweringStatus}
                    disabled={savingNote}
                    onChange={(e) => setNoteFloweringStatus(e.target.value)}
                  >
                    <option value="mulai">Mulai Berbunga</option>
                    <option value="berbunga">Berbunga Penuh</option>
                    <option value="selesai">Selesai Berbunga</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pgd-note-fcount" className="field-label">
                    Perkiraan Jumlah Bunga (Opsional)
                  </label>
                  <input
                    id="pgd-note-fcount"
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    value={noteFlowerCount}
                    disabled={savingNote}
                    aria-invalid={Boolean(noteFieldErrors.flowerCount)}
                    aria-describedby={
                      noteFieldErrors.flowerCount ? 'pgd-note-fcount-err' : undefined
                    }
                    onChange={(e) => {
                      setNoteFlowerCount(e.target.value);
                      if (noteFieldErrors.flowerCount) {
                        setNoteFieldErrors((p) => ({ ...p, flowerCount: '' }));
                      }
                    }}
                  />
                  {noteFieldErrors.flowerCount && (
                    <span id="pgd-note-fcount-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{noteFieldErrors.flowerCount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {noteKind === 'fruit_development' && (
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="pgd-note-dstage" className="field-label">
                    Tahap Perkembangan Buah
                  </label>
                  <select
                    id="pgd-note-dstage"
                    className="field-input"
                    value={noteDevStage}
                    disabled={savingNote}
                    onChange={(e) => setNoteDevStage(e.target.value)}
                  >
                    <option value="pentil">Pembentukan Bakal Buah / Pentil</option>
                    <option value="pembesaran">Pembesaran Buah</option>
                    <option value="pematangan">Pematangan</option>
                    <option value="siap_panen">Siap Panen</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="pgd-note-frcount" className="field-label">
                    Perkiraan Jumlah Buah (Opsional)
                  </label>
                  <input
                    id="pgd-note-frcount"
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    value={noteFruitCount}
                    disabled={savingNote}
                    aria-invalid={Boolean(noteFieldErrors.fruitCount)}
                    aria-describedby={
                      noteFieldErrors.fruitCount ? 'pgd-note-frcount-err' : undefined
                    }
                    onChange={(e) => {
                      setNoteFruitCount(e.target.value);
                      if (noteFieldErrors.fruitCount) {
                        setNoteFieldErrors((p) => ({ ...p, fruitCount: '' }));
                      }
                    }}
                  />
                  {noteFieldErrors.fruitCount && (
                    <span id="pgd-note-frcount-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{noteFieldErrors.fruitCount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="pgd-note-text" className="field-label">
                Catatan Tambahan (Opsional)
              </label>
              <input
                id="pgd-note-text"
                type="text"
                className="field-input"
                value={noteText}
                disabled={savingNote}
                onChange={(e) => setNoteText(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingNote}
              onClick={() => setShowAddNote(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingNote}>
              {savingNote ? 'Menyimpan…' : 'Simpan catatan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Buat Sesi Panen (terikat ke kebun aktif) */}
      <ModalDialog
        open={showCreateSession && Boolean(garden)}
        titleId="pgd-session-title"
        onClose={() => setShowCreateSession(false)}
        busy={savingSession}
      >
        <h2 id="pgd-session-title">Buat Sesi Panen · {garden?.name}</h2>
        {sessionFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{sessionFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSession} className="auth-form">
          {activeGardenSeasons.length > 1 && (
            <div className="field">
              <label htmlFor="pgd-sess-season" className="field-label">
                Musim Panen Aktif
              </label>
              <select
                id="pgd-sess-season"
                className="field-input"
                value={sessionSeasonId}
                disabled={savingSession}
                onChange={(e) => setSessionSeasonId(e.target.value)}
              >
                <option value="">Pilih musim aktif…</option>
                {activeGardenSeasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatDateId(s.start_date)}
                    {s.end_date ? ` – ${formatDateId(s.end_date)}` : ''})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label htmlFor="pgd-sess-date" className="field-label">
              Tanggal Panen
            </label>
            <input
              id="pgd-sess-date"
              type="date"
              className="field-input"
              value={sessionDate}
              disabled={savingSession}
              onChange={(e) => setSessionDate(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="pgd-sess-name" className="field-label">
              Nama Sesi (Opsional)
            </label>
            <input
              id="pgd-sess-name"
              type="text"
              className="field-input"
              value={sessionName}
              disabled={savingSession}
              onChange={(e) => setSessionName(e.target.value)}
              placeholder="Contoh: Panen Pagi"
            />
          </div>

          <div className="field">
            <label htmlFor="pgd-sess-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="pgd-sess-notes"
              type="text"
              className="field-input"
              value={sessionNotes}
              disabled={savingSession}
              onChange={(e) => setSessionNotes(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingSession}
              onClick={() => setShowCreateSession(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingSession}>
              {savingSession ? 'Menyimpan…' : 'Buat sesi'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Catat Hasil Panen (terikat ke sesi & pohon di kebun aktif) */}
      <ModalDialog
        open={showCreateRecord && Boolean(garden)}
        titleId="pgd-record-title"
        onClose={() => setShowCreateRecord(false)}
        busy={savingRecord}
      >
        <h2 id="pgd-record-title">Catat Hasil Panen · {garden?.name}</h2>
        {recordFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{recordFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateHarvestRecord} className="auth-form">
          <div className="field">
            <label htmlFor="pgd-rec-session" className="field-label">
              Sesi Panen
            </label>
            <select
              id="pgd-rec-session"
              className="field-input"
              value={recSessionId}
              disabled={savingRecord}
              onChange={(e) => setRecSessionId(e.target.value)}
            >
              <option value="">-- Pilih sesi --</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatDateId(s.harvest_date)} · {s.session_name || 'Sesi Panen'}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="pgd-rec-tree" className="field-label">
              Pohon (di {garden?.name})
            </label>
            <select
              id="pgd-rec-tree"
              className="field-input"
              value={recTreeId}
              disabled={savingRecord}
              onChange={(e) => setRecTreeId(e.target.value)}
            >
              <option value="">-- Pilih pohon --</option>
              {trees.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tree_name || t.tree_code}
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pgd-rec-fruits" className="field-label">
                Jumlah Buah
              </label>
              <input
                id="pgd-rec-fruits"
                type="number"
                min="1"
                className="field-input"
                value={recFruitCount}
                disabled={savingRecord}
                onChange={(e) => setRecFruitCount(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pgd-rec-weight" className="field-label">
                Total Berat (kg)
              </label>
              <input
                id="pgd-rec-weight"
                type="number"
                min="0.01"
                step="any"
                className="field-input"
                value={recWeightKg}
                disabled={savingRecord}
                onChange={(e) => setRecWeightKg(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="pgd-rec-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="pgd-rec-notes"
              type="text"
              className="field-input"
              value={recNotes}
              disabled={savingRecord}
              onChange={(e) => setRecNotes(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingRecord}
              onClick={() => setShowCreateRecord(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingRecord}>
              {savingRecord ? 'Menyimpan…' : 'Simpan hasil panen'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Catat Penjualan Hasil Panen */}
      <ModalDialog
        open={showCreateSale && Boolean(garden)}
        titleId="pgd-sale-title"
        onClose={() => setShowCreateSale(false)}
        busy={savingSale}
        wide
      >
        <h2 id="pgd-sale-title">Catat Penjualan · {garden?.name}</h2>
        <p className="text-sm text-secondary">
          Penjualan terkonfirmasi masuk ke perhitungan Revenue bruto. Kuantitas kg dan buah
          dihitung terpisah tanpa konversi.
        </p>
        {saleFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{saleFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSale} className="auth-form">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pgd-sale-date" className="field-label">
                Tanggal Penjualan
              </label>
              <input
                id="pgd-sale-date"
                type="date"
                required
                className="field-input"
                value={saleDate}
                disabled={savingSale}
                onChange={(e) => setSaleDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pgd-sale-buyer" className="field-label">
                Pembeli (Opsional)
              </label>
              <input
                id="pgd-sale-buyer"
                type="text"
                className="field-input"
                value={saleBuyer}
                disabled={savingSale}
                onChange={(e) => setSaleBuyer(e.target.value)}
                placeholder="Contoh: Pengepul Pasar"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="pgd-sale-ref" className="field-label">
                Nomor Referensi (Opsional)
              </label>
              <input
                id="pgd-sale-ref"
                type="text"
                className="field-input"
                value={saleRef}
                disabled={savingSale}
                onChange={(e) => setSaleRef(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pgd-sale-notes" className="field-label">
                Catatan (Opsional)
              </label>
              <input
                id="pgd-sale-notes"
                type="text"
                className="field-input"
                value={saleNotes}
                disabled={savingSale}
                onChange={(e) => setSaleNotes(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gap: 10 }}>
            {saleItems.map((row, idx) => {
              const selectedRec = harvestRecords.find((r) => r.id === row.harvest_record_id);
              const details = selectedRec?.details ?? [];
              const recSelectId = `pgd-sale-item-rec-${idx}`;
              const gradeSelectId = `pgd-sale-item-grade-${idx}`;
              const unitSelectId = `pgd-sale-item-unit-${idx}`;
              const qtyInputId = `pgd-sale-item-qty-${idx}`;
              const priceInputId = `pgd-sale-item-price-${idx}`;
              return (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gap: 8,
                    padding: 12,
                    border: '1px solid var(--divider)',
                    borderRadius: 'var(--radius-sm)',
                  }}
                >
                  <div className="form-grid-2">
                    <div className="field">
                      <label htmlFor={recSelectId} className="field-label">
                        Hasil Panen Pohon
                      </label>
                      <select
                        id={recSelectId}
                        className="field-input"
                        value={row.harvest_record_id}
                        disabled={savingSale}
                        onChange={(e) => {
                          const next = [...saleItems];
                          next[idx] = {
                            ...next[idx],
                            harvest_record_id: e.target.value,
                            harvest_detail_id: '',
                          };
                          setSaleItems(next);
                        }}
                      >
                        <option value="">Pilih catatan panen…</option>
                        {harvestRecords.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.tree?.tree_name || r.tree?.tree_code || 'Pohon'} ·{' '}
                            {formatDecimalId(r.total_weight_kg)} kg / {formatNumberId(r.fruit_count)} buah
                          </option>
                        ))}
                      </select>
                    </div>
                    {details.length > 0 && (
                      <div className="field">
                        <label htmlFor={gradeSelectId} className="field-label">
                          Grade (Opsional)
                        </label>
                        <select
                          id={gradeSelectId}
                          className="field-input"
                          value={row.harvest_detail_id}
                          disabled={savingSale}
                          onChange={(e) => {
                            const next = [...saleItems];
                            next[idx] = { ...next[idx], harvest_detail_id: e.target.value };
                            setSaleItems(next);
                          }}
                        >
                          <option value="">Semua grade catatan ini</option>
                          {details.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.fruit_grade} ({formatDecimalId(d.weight_kg)} kg / {formatNumberId(d.fruit_count)} buah)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="form-grid-3">
                    <div className="field">
                      <label htmlFor={unitSelectId} className="field-label">
                        Satuan
                      </label>
                      <select
                        id={unitSelectId}
                        className="field-input"
                        value={row.unit}
                        disabled={savingSale}
                        onChange={(e) => {
                          const next = [...saleItems];
                          next[idx] = { ...next[idx], unit: e.target.value as 'kg' | 'buah' };
                          setSaleItems(next);
                        }}
                      >
                        <option value="kg">kg</option>
                        <option value="buah">buah</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor={qtyInputId} className="field-label">
                        Kuantitas Terjual
                      </label>
                      <input
                        id={qtyInputId}
                        type="number"
                        min={row.unit === 'buah' ? '1' : '0.001'}
                        step={row.unit === 'buah' ? '1' : 'any'}
                        className="field-input"
                        value={row.quantity_sold}
                        disabled={savingSale}
                        onChange={(e) => {
                          const next = [...saleItems];
                          next[idx] = { ...next[idx], quantity_sold: e.target.value };
                          setSaleItems(next);
                        }}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={priceInputId} className="field-label">
                        Harga Satuan (Rp)
                      </label>
                      <input
                        id={priceInputId}
                        type="number"
                        min="0"
                        step="1"
                        className="field-input"
                        value={row.unit_price_idr}
                        disabled={savingSale}
                        onChange={(e) => {
                          const next = [...saleItems];
                          next[idx] = { ...next[idx], unit_price_idr: e.target.value };
                          setSaleItems(next);
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={savingSale}
                onClick={() =>
                  setSaleItems((prev) => [
                    ...prev,
                    {
                      harvest_record_id: harvestRecords[0]?.id ?? '',
                      harvest_detail_id: '',
                      unit: 'kg',
                      quantity_sold: '',
                      unit_price_idr: '',
                    },
                  ])
                }
              >
                + Tambah baris item
              </button>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingSale}
              onClick={() => setShowCreateSale(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingSale}>
              {savingSale ? 'Menyimpan…' : 'Simpan & Konfirmasi'}
            </button>
          </div>
        </form>
      </ModalDialog>
      <ModalDialog
        open={showQrPrintModal}
        titleId="pgd-qr-print-title"
        onClose={() => setShowQrPrintModal(false)}
        busy={printingQrSheet}
      >
        <h2 id="pgd-qr-print-title">Cetak Label QR · {garden?.name ?? 'Kebun'}</h2>
        {trees.length === 0 ? (
          <>
            <div className="empty-state" style={{ marginTop: 12 }}>
              <strong>Belum ada pohon di kebun ini</strong>
              <p>
                Tambahkan pohon terlebih dahulu pada tab Pohon untuk membuat dan mencetak label QR
                kebun ini.
              </p>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowQrPrintModal(false)}
              >
                Tutup
              </button>
              {canManageTrees && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setShowQrPrintModal(false);
                    switchTab('trees');
                    setShowAddTree(true);
                  }}
                >
                  Tambah pohon
                </button>
              )}
            </div>
          </>
        ) : (
          (() => {
            const printableCount = Math.min(trees.length, 200);
            const firstLabelCode =
              trees.find((t) => typeof t.print_label_code === 'string' && t.print_label_code.trim())
                ?.print_label_code?.trim() ?? null;
            const missingCodeCount = trees.filter(
              (t) => !t.print_label_code || !t.print_label_code.trim(),
            ).length;

            return (
              <>
                <p className="text-body text-secondary" style={{ marginTop: 6 }}>
                  Lembar cetak akan memuat{' '}
                  <strong>{formatNumberId(printableCount)} label QR</strong> untuk pohon dalam kebun{' '}
                  <strong>{garden?.name}</strong>. Setiap label fisik hanya mencetak{' '}
                  <strong>QR code di kiri</strong> dan <strong>kode singkat pohon di kanan</strong>
                  {firstLabelCode ? (
                    <>
                      {' '}
                      (contoh: <span className="inline-code">{firstLabelCode}</span>)
                    </>
                  ) : null}{' '}
                  tanpa nama varietas, umur pohon, atau metadata lain.
                </p>
                {firstLabelCode && (
                  <div className="qr-preview-frame" style={{ marginTop: 12 }}>
                    <div className="qr-preview-head">
                      <span className="text-sm text-secondary" style={{ fontWeight: 600 }}>
                        Pratinjau Label Fisik
                      </span>
                      {qrSampleSvg ? (
                        <button
                          type="button"
                          className="btn btn-outline btn-compact"
                          onClick={() => setQrEnlargedPreview((prev) => !prev)}
                        >
                          {qrEnlargedPreview ? 'Ukuran normal' : 'Perbesar pratinjau'}
                        </button>
                      ) : null}
                    </div>
                    {loadingQrSample && !qrSampleSvg ? (
                      <p className="text-sm text-secondary" role="status" style={{ margin: 0 }}>
                        Menyiapkan pratinjau label…
                      </p>
                    ) : qrSampleSvg ? (
                      <div className="qr-physical-label-scroll">
                        <div
                          className={`qr-physical-label-preview${qrEnlargedPreview ? ' is-enlarged' : ''}`}
                          aria-label="Pratinjau isi label fisik pohon"
                        >
                          <img
                            src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(qrSampleSvg)}`}
                            alt={`Contoh QR label ${firstLabelCode}`}
                            className="qr-preview-img"
                            width={168}
                            height={168}
                          />
                          <p
                            className="qr-physical-label-code"
                            style={{ fontSize: `${computeCodePreviewFontCqw(firstLabelCode)}cqw` }}
                          >
                            {firstLabelCode}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-secondary" style={{ margin: 0 }}>
                        Pratinjau akan muncul saat lembar cetak dibuka.
                      </p>
                    )}
                  </div>
                )}
                {missingCodeCount > 0 && (
                  <div className="alert-box alert-box--warning" role="status" style={{ marginTop: 10 }}>
                    <span>
                      {formatNumberId(missingCodeCount)} pohon belum memiliki kode label singkat dan
                      akan dilewati saat mencetak.
                    </span>
                  </div>
                )}
                {trees.length > 200 && (
                  <p className="text-sm text-secondary" style={{ marginTop: 6 }}>
                    Maksimal 200 label per lembar cetak.
                  </p>
                )}
                <div style={{ marginTop: 12 }}>
                  <QrPaperSettings
                    paperSize={qrPaperSize}
                    onPaperSizeChange={setQrPaperSize}
                    edgeMarginMm={qrEdgeMarginMm}
                    onEdgeMarginChange={setQrEdgeMarginMm}
                    totalLabels={printableCount}
                    idPrefix="pgd-qr"
                  />
                </div>
                {garden?.label_code ? (
                  <p className="text-sm text-secondary" style={{ marginTop: 8, marginBottom: 0 }}>
                    Awalan kebun: <span className="inline-code">{garden.label_code}</span>
                  </p>
                ) : null}
                {qrPrintError && (
                  <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 12 }}>
                    <span>{qrPrintError}</span>
                  </div>
                )}
                <div className="modal-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={printingQrSheet}
                    onClick={() => setShowQrPrintModal(false)}
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={printingQrSheet}
                    onClick={() => void handlePrintGardenQrSheet()}
                  >
                    {printingQrSheet
                      ? 'Menyiapkan lembar…'
                      : qrPrintError
                        ? 'Coba lagi'
                        : 'Buka Lembar Cetak'}
                  </button>
                </div>
              </>
            );
          })()
        )}
      </ModalDialog>
    </AdminLayout>
  );
}
