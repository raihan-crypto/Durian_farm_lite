import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { CheckCircleIcon, CloseXIcon, DotCircleIcon } from '../components/Icons';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type {
  GardenItem,
  HarvestRecordItem,
  HarvestSaleRow,
  HarvestSeasonItem,
  HarvestSessionItem,
  HarvestSummaryPayload,
  PaginationMeta,
  TreeItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

export type HarvestModuleView = 'seasons' | 'sessions';
type SessionInternalSection = 'sessions' | 'sales' | 'reports';
type SaleStatusFilter = '' | 'confirmed' | 'draft' | 'void';

interface SaleDraftRow {
  harvest_record_id: string;
  harvest_detail_id: string;
  unit: 'kg' | 'buah';
  quantity_sold: string;
  unit_price_idr: string;
}

const EMPTY_SALE_ITEM: SaleDraftRow = {
  harvest_record_id: '',
  harvest_detail_id: '',
  unit: 'kg',
  quantity_sold: '',
  unit_price_idr: '',
};

interface HarvestPageProps {
  fixedView?: HarvestModuleView;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function resolveHarvestModuleView(
  fixedView?: HarvestModuleView,
  searchQuery?: string,
): HarvestModuleView {
  if (fixedView) return fixedView;
  const params = new URLSearchParams(searchQuery ?? '');
  if (params.get('tab') === 'seasons') return 'seasons';
  return 'sessions';
}

function resolveSessionSection(
  searchQuery?: string,
  canViewSales?: boolean,
): SessionInternalSection {
  const params = new URLSearchParams(searchQuery ?? '');
  const s = params.get('section') || params.get('tab');
  if (s === 'reports') return 'reports';
  if (s === 'sales' && canViewSales) return 'sales';
  return 'sessions';
}

function getSaleStatusMeta(status: HarvestSaleRow['status']): {
  label: string;
  kind: 'confirmed' | 'void' | 'draft';
  badgeClass: string;
} {
  if (status === 'confirmed') {
    return {
      label: 'Terkonfirmasi',
      kind: 'confirmed',
      badgeClass: 'status-badge status-badge--success',
    };
  }
  if (status === 'void') {
    return {
      label: 'Dibatalkan',
      kind: 'void',
      badgeClass: 'status-badge status-badge--error',
    };
  }
  return {
    label: 'Draft',
    kind: 'draft',
    badgeClass: 'status-badge status-badge--warning',
  };
}

function SaleStatusIcon({ kind }: { kind: 'confirmed' | 'void' | 'draft' }) {
  if (kind === 'confirmed') return <CheckCircleIcon size={13} />;
  if (kind === 'void') return <CloseXIcon size={13} />;
  return <DotCircleIcon size={13} />;
}

function formatSaleStatusFilterLabel(status: SaleStatusFilter): string {
  if (status === 'confirmed') return 'Terkonfirmasi';
  if (status === 'draft') return 'Draft';
  if (status === 'void') return 'Dibatalkan';
  return 'Semua Status';
}

function formatApiValidationError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return fallback;
  if (err.validationErrors) {
    const firstMsg = Object.values(err.validationErrors).flat().find(Boolean);
    if (firstMsg && firstMsg !== err.message) {
      return `${err.message} ${firstMsg}`;
    }
  }
  return err.message || fallback;
}

const GROUP_BY_OPTIONS = [
  { value: 'garden', label: 'Per Kebun' },
  { value: 'block', label: 'Per Blok' },
  { value: 'village', label: 'Per Desa' },
  { value: 'variety', label: 'Per Varietas' },
  { value: 'season', label: 'Per Musim Panen' },
  { value: 'session', label: 'Per Sesi Panen' },
  { value: 'tree', label: 'Per Pohon' },
];

export function HarvestPage({ fixedView, searchQuery, onNavigate }: HarvestPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const canManage = isSuperAdmin || permissions.includes('harvest.manage');
  const canRecord =
    isSuperAdmin ||
    permissions.includes('harvest.record') ||
    permissions.includes('harvest.manage');
  const canViewReports =
    isSuperAdmin || permissions.includes('reports.view') || permissions.includes('harvest.view');
  const canExport = isSuperAdmin || permissions.includes('reports.export');
  const canViewSales = isSuperAdmin || permissions.includes('sales.view');
  const canRecordSales = isSuperAdmin || permissions.includes('sales.record');
  const canManageSales = isSuperAdmin || permissions.includes('sales.manage');

  const moduleView = resolveHarvestModuleView(fixedView, searchQuery);
  const [section, setSection] = useState<SessionInternalSection>(() =>
    resolveSessionSection(searchQuery, canViewSales),
  );
  const [selectedSessionFilterId, setSelectedSessionFilterId] = useState('');

  useEffect(() => {
    if (moduleView === 'sessions') {
      setSection(resolveSessionSection(searchQuery, canViewSales));
    }
  }, [moduleView, searchQuery, canViewSales]);

  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [trees, setTrees] = useState<TreeItem[]>([]);
  const [seasons, setSeasons] = useState<HarvestSeasonItem[]>([]);
  const [sessions, setSessions] = useState<HarvestSessionItem[]>([]);
  const [records, setRecords] = useState<HarvestRecordItem[]>([]);
  const [summary, setSummary] = useState<HarvestSummaryPayload | null>(null);

  // Cross-garden Sales & Revenue state (server-authoritative list + summary)
  const [sales, setSales] = useState<HarvestSaleRow[]>([]);
  const [salesSummary, setSalesSummary] = useState<{
    confirmed_count: number;
    gross_revenue_idr: number | null;
  }>({ confirmed_count: 0, gross_revenue_idr: null });
  const [salesPagination, setSalesPagination] = useState<PaginationMeta | null>(null);
  const [salesPage, setSalesPage] = useState(1);
  const [filterSaleStatus, setFilterSaleStatus] = useState<SaleStatusFilter>('');

  // Shared scope filters preserved across Sesi & Hasil Panen <-> Penjualan & Revenue <-> Laporan & Ekspor
  const [groupBy, setGroupBy] = useState('garden');
  const [filterGardenId, setFilterGardenId] = useState('');
  const [filterSeasonId, setFilterSeasonId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [seasonSearch, setSeasonSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modals: Season, Session, Record, Sale, Confirm/Void Sale
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [seasonGardenId, setSeasonGardenId] = useState('');
  const [seasonName, setSeasonName] = useState('');
  const [seasonStart, setSeasonStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [seasonEnd, setSeasonEnd] = useState('');
  const [seasonStatus, setSeasonStatus] = useState('active');

  const [showSessionModal, setShowSessionModal] = useState(false);
  const [sessionGardenId, setSessionGardenId] = useState('');
  const [sessionSeasonId, setSessionSeasonId] = useState('');
  const [sessionHistoricalMode, setSessionHistoricalMode] = useState(false);
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sessionName, setSessionName] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recSessionId, setRecSessionId] = useState('');
  const [recTreeId, setRecTreeId] = useState('');
  const [recFruitCount, setRecFruitCount] = useState('');
  const [recWeightKg, setRecWeightKg] = useState('');
  const [recNotes, setRecNotes] = useState('');
  const [useGradeDetails, setUseGradeDetails] = useState(false);
  const [gradeRows, setGradeRows] = useState<
    Array<{ fruit_grade: string; fruit_count: string; weight_kg: string }>
  >([{ fruit_grade: 'Grade A', fruit_count: '', weight_kg: '' }]);

  const [showSaleModal, setShowSaleModal] = useState(false);
  const [saleGardenId, setSaleGardenId] = useState('');
  const [saleDate, setSaleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saleStatus, setSaleStatus] = useState<'confirmed' | 'draft'>('confirmed');
  const [saleBuyer, setSaleBuyer] = useState('');
  const [saleRef, setSaleRef] = useState('');
  const [saleNotes, setSaleNotes] = useState('');
  const [saleItems, setSaleItems] = useState<SaleDraftRow[]>([{ ...EMPTY_SALE_ITEM }]);
  const [saleGardenRecords, setSaleGardenRecords] = useState<HarvestRecordItem[]>([]);
  const [loadingSaleRecords, setLoadingSaleRecords] = useState(false);
  const [saleRecordsError, setSaleRecordsError] = useState<string | null>(null);
  const [saleFormError, setSaleFormError] = useState<string | null>(null);
  const [savingSale, setSavingSale] = useState(false);

  const [confirmingSale, setConfirmingSale] = useState<HarvestSaleRow | null>(null);
  const [voidingSale, setVoidingSale] = useState<HarvestSaleRow | null>(null);
  const [saleActionBusy, setSaleActionBusy] = useState(false);
  const [saleActionError, setSaleActionError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!showSaleModal || !saleGardenId) {
      setSaleGardenRecords([]);
      setSaleRecordsError(null);
      setLoadingSaleRecords(false);
      return;
    }
    const controller = new AbortController();
    setLoadingSaleRecords(true);
    setSaleRecordsError(null);
    apiClient
      .harvestRecords({ garden_id: saleGardenId, per_page: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setSaleGardenRecords(res?.items ?? []);
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setSaleGardenRecords([]);
          setSaleRecordsError(
            err instanceof ApiError
              ? err.message
              : 'Gagal memuat catatan hasil panen untuk kebun terpilih.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingSaleRecords(false);
        }
      });
    return () => controller.abort();
  }, [showSaleModal, saleGardenId]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.trees({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.harvestSeasons({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.harvestSessions({ per_page: 100 }, controller.signal).catch(() => null),
    ]).then(([gRes, tRes, seaRes, sesRes]) => {
      if (!controller.signal.aborted) {
        setGardens(gRes?.items ?? []);
        setTrees(tRes?.items ?? []);
        setSeasons(seaRes?.items ?? []);
        setSessions(sesRes?.items ?? []);
      }
    });
    return () => controller.abort();
  }, []);

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        if (moduleView === 'seasons') {
          const res = await apiClient.harvestSeasons(
            {
              garden_id: filterGardenId || undefined,
              search: seasonSearch.trim() || undefined,
              per_page: 30,
            },
            signal,
          );
          if (!signal?.aborted) setSeasons(res?.items ?? []);
        } else if (section === 'sessions') {
          const [sesRes, recRes] = await Promise.all([
            apiClient.harvestSessions(
              {
                garden_id: filterGardenId || undefined,
                season_id: filterSeasonId || undefined,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                per_page: 30,
              },
              signal,
            ),
            apiClient.harvestRecords(
              {
                garden_id: filterGardenId || undefined,
                session_id: selectedSessionFilterId || undefined,
                from_date: fromDate || undefined,
                to_date: toDate || undefined,
                per_page: 50,
              },
              signal,
            ),
          ]);
          if (!signal?.aborted) {
            setSessions(sesRes?.items ?? []);
            setRecords(recRes?.items ?? []);
          }
        } else if (section === 'sales') {
          const res = await apiClient.harvestSales(
            {
              garden_id: filterGardenId || undefined,
              status: filterSaleStatus || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
              page: salesPage,
              per_page: 20,
            },
            signal,
          );
          if (!signal?.aborted) {
            setSales(res?.items ?? []);
            setSalesSummary({
              confirmed_count: res?.summary?.confirmed_count ?? 0,
              gross_revenue_idr:
                typeof res?.summary?.gross_revenue_idr === 'number'
                  ? res.summary.gross_revenue_idr
                  : null,
            });
            setSalesPagination(res?.pagination ?? null);
          }
        } else {
          const res = await apiClient.harvestSummary(
            {
              group_by: groupBy,
              garden_id: filterGardenId || undefined,
              season_id: filterSeasonId || undefined,
              session_id: selectedSessionFilterId || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
            },
            signal,
          );
          if (!signal?.aborted) setSummary(res ?? null);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(
            formatApiValidationError(
              err,
              section === 'sales'
                ? 'Gagal memuat data transaksi penjualan.'
                : 'Gagal memuat data panen.',
            ),
          );
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [
      moduleView,
      section,
      groupBy,
      filterGardenId,
      filterSeasonId,
      selectedSessionFilterId,
      fromDate,
      toDate,
      seasonSearch,
      filterSaleStatus,
      salesPage,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const selectedSessionObj = useMemo(
    () => sessions.find((s) => s.id === recSessionId) ?? null,
    [sessions, recSessionId],
  );

  const contextualTrees = useMemo(() => {
    if (!selectedSessionObj) return trees;
    return trees.filter((t) => t.garden_id === selectedSessionObj.garden_id);
  }, [trees, selectedSessionObj]);

  const filteredSeasonOptions = useMemo(
    () => (filterGardenId ? seasons.filter((s) => s.garden_id === filterGardenId) : seasons),
    [seasons, filterGardenId],
  );

  async function handleCreateSeason(e: FormEvent) {
    e.preventDefault();
    if (!seasonGardenId || !seasonName.trim() || !seasonStart) {
      setFormError('Kebun, nama musim, dan tanggal mulai wajib diisi.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.createHarvestSeason({
        garden_id: seasonGardenId,
        name: seasonName.trim(),
        start_date: seasonStart,
        end_date: seasonEnd || null,
        status: seasonStatus,
      });
      setShowSeasonModal(false);
      setSeasonName('');
      setFeedback('Musim panen baru berhasil disimpan.');
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat musim panen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSession(e: FormEvent) {
    e.preventDefault();
    if (!sessionGardenId || !sessionDate) {
      setFormError('Pilih kebun dan tanggal panen terlebih dahulu.');
      return;
    }
    const activeForGarden = seasons.filter(
      (s) => s.garden_id === sessionGardenId && s.status === 'active',
    );
    const needsExplicitSeason = activeForGarden.length > 1 || sessionHistoricalMode;
    if (needsExplicitSeason && !sessionSeasonId) {
      setFormError('Pilih musim panen untuk kebun ini.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const created = await apiClient.createHarvestSession({
        season_id: needsExplicitSeason ? sessionSeasonId : undefined,
        garden_id: sessionGardenId,
        harvest_date: sessionDate,
        session_name: sessionName.trim() || undefined,
        notes: sessionNotes.trim() || undefined,
      });
      setShowSessionModal(false);
      setSessionName('');
      setSessionNotes('');
      setSessionHistoricalMode(false);
      const gardenName = created.garden?.name ?? gardens.find((g) => g.id === sessionGardenId)?.name ?? 'kebun';
      setFeedback(
        `Sesi panen tanggal ${formatDateId(sessionDate)} untuk ${gardenName} berhasil dibuat${
          created.season?.name ? ` (${created.season.name})` : ''
        }.`,
      );
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal membuat sesi panen.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRecord(e: FormEvent) {
    e.preventDefault();
    if (!recSessionId || !recTreeId) {
      setFormError('Pilih sesi panen dan pohon yang dipanen.');
      return;
    }

    const totalFruitsNum = Number(recFruitCount);
    const totalWeightNum = Number(recWeightKg);

    const parsedGrades = useGradeDetails
      ? gradeRows
          .filter((g) => g.fruit_count !== '' || g.weight_kg !== '')
          .map((g) => ({
            fruit_grade: g.fruit_grade.trim() || 'Umum',
            fruit_count: Number(g.fruit_count) || 0,
            weight_kg: Number(g.weight_kg) || 0,
          }))
      : [];

    if (!useGradeDetails && (!recFruitCount || !recWeightKg)) {
      setFormError('Isi jumlah buah dan berat total panen.');
      return;
    }

    if (useGradeDetails && parsedGrades.length > 0 && recFruitCount && recWeightKg) {
      const sumFruits = parsedGrades.reduce((s, g) => s + g.fruit_count, 0);
      const sumWeight = parsedGrades.reduce((s, g) => s + g.weight_kg, 0);
      if (sumFruits !== totalFruitsNum || Math.abs(sumWeight - totalWeightNum) > 0.05) {
        setFormError(
          `Total rincian grade (${sumFruits} buah, ${formatDecimalId(
            sumWeight,
          )} kg) harus cocok dengan jumlah total (${totalFruitsNum} buah, ${formatDecimalId(
            totalWeightNum,
          )} kg).`,
        );
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      await apiClient.createHarvestRecord({
        session_id: recSessionId,
        tree_id: recTreeId,
        fruit_count: recFruitCount ? totalFruitsNum : undefined,
        total_weight_kg: recWeightKg ? totalWeightNum : undefined,
        notes: recNotes.trim() || undefined,
        details: parsedGrades.length > 0 ? parsedGrades : undefined,
      });
      setShowRecordModal(false);
      setRecFruitCount('');
      setRecWeightKg('');
      setRecNotes('');
      setFeedback('Catatan hasil panen per pohon berhasil disimpan.');
      void loadData();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan hasil panen.');
    } finally {
      setSaving(false);
    }
  }

  function openCreateSaleModal() {
    setSaleFormError(null);
    // Do not assume a garden when multiple gardens exist unless a garden filter is already active.
    const initialGardenId = filterGardenId || (gardens.length === 1 ? gardens[0].id : '');
    setSaleGardenId(initialGardenId);
    setSaleDate(new Date().toISOString().slice(0, 10));
    setSaleStatus('confirmed');
    setSaleBuyer('');
    setSaleRef('');
    setSaleNotes('');
    setSaleItems([{ ...EMPTY_SALE_ITEM }]);
    setShowSaleModal(true);
  }

  async function handleCreateSale(e: FormEvent) {
    e.preventDefault();
    if (!saleGardenId) {
      setSaleFormError('Pilih kebun terlebih dahulu.');
      return;
    }
    if (!saleDate) {
      setSaleFormError('Tanggal penjualan wajib diisi.');
      return;
    }

    const filledRows = saleItems.filter(
      (it) =>
        it.harvest_record_id ||
        it.quantity_sold !== '' ||
        it.unit_price_idr !== '' ||
        it.harvest_detail_id,
    );
    if (filledRows.length === 0) {
      setSaleFormError(
        'Tambahkan minimal satu baris hasil panen dengan kuantitas > 0 dan harga satuan >= 0.',
      );
      return;
    }

    for (let i = 0; i < filledRows.length; i += 1) {
      const it = filledRows[i];
      const qty = Number(it.quantity_sold);
      const price = it.unit_price_idr === '' ? Number.NaN : Number(it.unit_price_idr);
      if (!it.harvest_record_id) {
        setSaleFormError(`Baris item #${i + 1}: pilih catatan hasil panen terlebih dahulu.`);
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        setSaleFormError(`Baris item #${i + 1}: kuantitas terjual wajib lebih dari 0.`);
        return;
      }
      if (it.unit === 'buah' && !Number.isInteger(qty)) {
        setSaleFormError(
          `Baris item #${i + 1}: kuantitas dalam satuan buah harus berupa bilangan bulat.`,
        );
        return;
      }
      if (!Number.isFinite(price) || price < 0) {
        setSaleFormError(`Baris item #${i + 1}: harga satuan Rupiah wajib diisi (>= 0).`);
        return;
      }
    }

    setSavingSale(true);
    setSaleFormError(null);
    try {
      await apiClient.createHarvestSale({
        garden_id: saleGardenId,
        sale_date: saleDate,
        status: saleStatus,
        reference_no: saleRef.trim() || undefined,
        buyer_name: saleBuyer.trim() || undefined,
        notes: saleNotes.trim() || undefined,
        items: filledRows.map((it) => ({
          harvest_record_id: it.harvest_record_id,
          harvest_detail_id: it.harvest_detail_id || undefined,
          unit: it.unit,
          quantity_sold: Number(it.quantity_sold),
          unit_price_idr: Number(it.unit_price_idr),
        })),
      });
      const gardenName =
        gardens.find((g) => g.id === saleGardenId)?.name || 'kebun terpilih';
      setShowSaleModal(false);
      setSaleBuyer('');
      setSaleRef('');
      setSaleNotes('');
      setSaleItems([{ ...EMPTY_SALE_ITEM }]);
      setFeedback(
        saleStatus === 'confirmed'
          ? `Transaksi penjualan untuk ${gardenName} berhasil dicatat dan dikonfirmasi.`
          : `Transaksi penjualan untuk ${gardenName} berhasil disimpan sebagai draft.`,
      );
      if (salesPage !== 1) {
        setSalesPage(1);
      } else {
        void loadData();
      }
    } catch (err) {
      setSaleFormError(
        formatApiValidationError(err, 'Gagal mencatat transaksi penjualan.'),
      );
    } finally {
      setSavingSale(false);
    }
  }

  async function handleConfirmSaleSubmit() {
    if (!confirmingSale) return;
    setSaleActionBusy(true);
    setSaleActionError(null);
    try {
      await apiClient.confirmHarvestSale(confirmingSale.id);
      setConfirmingSale(null);
      setFeedback(
        'Transaksi penjualan berhasil dikonfirmasi dan diperhitungkan dalam Revenue bruto.',
      );
      void loadData();
    } catch (err) {
      setSaleActionError(
        formatApiValidationError(err, 'Gagal mengonfirmasi transaksi penjualan.'),
      );
    } finally {
      setSaleActionBusy(false);
    }
  }

  async function handleVoidSaleSubmit() {
    if (!voidingSale) return;
    setSaleActionBusy(true);
    setSaleActionError(null);
    try {
      await apiClient.voidHarvestSale(voidingSale.id);
      setVoidingSale(null);
      setFeedback(
        'Transaksi penjualan berhasil dibatalkan dan dikeluarkan dari Revenue bruto.',
      );
      void loadData();
    } catch (err) {
      setSaleActionError(
        formatApiValidationError(err, 'Gagal membatalkan transaksi penjualan.'),
      );
    } finally {
      setSaleActionBusy(false);
    }
  }

  const saleDraftEstimatedGrossIdr = useMemo(
    () =>
      saleItems.reduce((sum, row) => {
        const qty = Number(row.quantity_sold);
        const price = Number(row.unit_price_idr);
        if (Number.isFinite(qty) && qty > 0 && Number.isFinite(price) && price >= 0) {
          return sum + qty * price;
        }
        return sum;
      }, 0),
    [saleItems],
  );

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    try {
      const csv = await apiClient.exportHarvestCsv({
        garden_id: filterGardenId || undefined,
        season_id: filterSeasonId || undefined,
        session_id: selectedSessionFilterId || undefined,
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `laporan-panen-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback('File laporan CSV berhasil disiapkan dan diunduh.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal mengekspor laporan CSV.');
    } finally {
      setExporting(false);
    }
  }

  const reportTotals = summary?.totals ?? {
    total_records: summary?.total_records ?? 0,
    total_fruits: summary?.total_fruits ?? 0,
    total_weight_kg: summary?.total_weight_kg ?? 0,
    total_trees_harvested: 0,
    average_weight_per_fruit_kg: 0,
  };

  const showSeasonsTab = isSuperAdmin || moduleView === 'seasons';

  function handleTabListKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') {
      return;
    }
    const tabs = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    if (tabs.length === 0) return;
    const currentIdx = tabs.indexOf(document.activeElement as HTMLButtonElement);
    if (currentIdx === -1) return;
    e.preventDefault();
    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? tabs.length - 1
          : e.key === 'ArrowRight'
            ? (currentIdx + 1) % tabs.length
            : (currentIdx - 1 + tabs.length) % tabs.length;
    tabs[nextIdx]?.focus();
  }

  function renderHarvestTabStrip() {
    return (
      <div
        className="tab-strip tab-strip--scroll"
        role="tablist"
        aria-label="Bagian Panen"
        style={{ marginTop: 0, marginBottom: 14 }}
        onKeyDown={handleTabListKeyDown}
      >
        <button
          type="button"
          role="tab"
          aria-selected={moduleView === 'sessions' && section === 'sessions'}
          className={
            moduleView === 'sessions' && section === 'sessions' ? 'tab-btn is-active' : 'tab-btn'
          }
          onClick={() => {
            setSection('sessions');
            onNavigate(ROUTES.harvestSessions);
          }}
        >
          Sesi &amp; Hasil Panen
        </button>
        {canViewSales && (
          <button
            type="button"
            role="tab"
            aria-selected={moduleView === 'sessions' && section === 'sales'}
            className={
              moduleView === 'sessions' && section === 'sales' ? 'tab-btn is-active' : 'tab-btn'
            }
            onClick={() => {
              setSection('sales');
              onNavigate(`${ROUTES.harvestSessions}?section=sales`);
            }}
          >
            Penjualan &amp; Revenue
          </button>
        )}
        {canViewReports && (
          <button
            type="button"
            role="tab"
            aria-selected={moduleView === 'sessions' && section === 'reports'}
            className={
              moduleView === 'sessions' && section === 'reports' ? 'tab-btn is-active' : 'tab-btn'
            }
            onClick={() => {
              setSection('reports');
              onNavigate(`${ROUTES.harvestSessions}?section=reports`);
            }}
          >
            Laporan &amp; Ekspor
          </button>
        )}
        {showSeasonsTab && (
          <button
            type="button"
            role="tab"
            aria-selected={moduleView === 'seasons'}
            className={moduleView === 'seasons' ? 'tab-btn is-active' : 'tab-btn'}
            onClick={() => onNavigate(ROUTES.harvestSeasons)}
          >
            Musim Panen
          </button>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: MUSIM PANEN
  // =========================================================================
  if (moduleView === 'seasons') {
    return (
      <AdminLayout
        activePage="harvest-seasons"
        breadcrumbTitle="Musim Panen"
        onNavigate={onNavigate}
      >
        <section className="card">
          {renderHarvestTabStrip()}
          <div className="page-header-row">
            <div>
              <h1 className="page-title">Musim Panen</h1>
              <p className="text-body text-secondary">
                Kelola periode musim panen yang direncanakan, aktif, dan selesai untuk setiap kebun.
              </p>
            </div>
            {canManage && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFormError(null);
                  setSeasonGardenId(
                    filterGardenId || (gardens.length === 1 ? gardens[0].id : ''),
                  );
                  setShowSeasonModal(true);
                }}
              >
                Buat Musim Panen
              </button>
            )}
          </div>

          <search
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            <input
              type="search"
              aria-label="Cari musim panen"
              className="field-input search-input"
              value={seasonSearch}
              onChange={(e) => setSeasonSearch(e.target.value)}
              placeholder="Cari nama musim…"
            />
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              aria-controls="harvest-season-filter-panel"
              onClick={() => setShowFilters((prev) => !prev)}
            >
              Filter{filterGardenId ? ' (1)' : ''}
            </button>
          </search>

          {showFilters && (
            <div
              id="harvest-season-filter-panel"
              className="filter-panel"
              role="region"
              aria-label="Filter musim panen"
              style={{ marginTop: 12 }}
            >
              <div className="field">
                <label htmlFor="hsn-garden-filter" className="field-label">
                  Kebun
                </label>
                <select
                  id="hsn-garden-filter"
                  className="field-input"
                  value={filterGardenId}
                  onChange={(e) => setFilterGardenId(e.target.value)}
                >
                  <option value="">Semua Kebun</option>
                  {gardens.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div
                className="field"
                style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
              >
                <button
                  type="button"
                  className="btn btn-outline btn-compact"
                  disabled={!filterGardenId}
                  onClick={() => setFilterGardenId('')}
                >
                  Reset filter
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={() => setShowFilters(false)}
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {filterGardenId && (
            <div className="active-chips-row">
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterGardenId('')}
              >
                <span>
                  Kebun: {gardens.find((g) => g.id === filterGardenId)?.name ?? filterGardenId}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            </div>
          )}

          {feedback && (
            <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
              <span className="alert-icon" aria-hidden="true">✓</span>
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="alert-box alert-box--error" role="alert" style={{ marginTop: 16 }}>
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <p className="text-body text-secondary" style={{ marginTop: 20 }}>
              Memuat daftar musim panen…
            </p>
          ) : seasons.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada data musim panen untuk ditampilkan.</strong>
              <p>Buat musim panen baru pada kebun yang dikelola sesuai periode musim berjalan.</p>
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Daftar musim panen"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Nama Musim</th>
                    <th scope="col">Kebun</th>
                    <th scope="col">Periode</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <strong>{s.name}</strong>
                      </td>
                      <td>{s.garden?.name ?? '—'}</td>
                      <td>
                        {s.start_date ? formatDateId(s.start_date) : '—'} —{' '}
                        {s.end_date ? formatDateId(s.end_date) : 'Berjalan'}
                      </td>
                      <td>
                        <span
                          className={
                            s.status === 'active'
                              ? 'status-badge status-badge--success'
                              : s.status === 'planned'
                                ? 'status-badge status-badge--info'
                                : 'status-badge'
                          }
                        >
                          <span aria-hidden="true">
                            {s.status === 'active' ? '✓' : s.status === 'planned' ? '●' : '○'}
                          </span>
                          <span>
                            {s.status === 'active'
                              ? 'Aktif'
                              : s.status === 'planned'
                                ? 'Direncanakan'
                                : 'Selesai'}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <ModalDialog
          open={showSeasonModal}
          titleId="sea-title"
          onClose={() => setShowSeasonModal(false)}
          busy={saving}
          wide
        >
          <h2 id="sea-title">Buat Musim Panen</h2>
          {formError && (
            <div className="alert-box alert-box--error" role="alert">
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{formError}</span>
            </div>
          )}
          <form onSubmit={handleCreateSeason} className="auth-form">
            <div className="field">
              <label htmlFor="hs-garden" className="field-label">
                Kebun
              </label>
              <select
                id="hs-garden"
                className="field-input"
                value={seasonGardenId}
                onChange={(e) => setSeasonGardenId(e.target.value)}
              >
                <option value="">-- Pilih kebun --</option>
                {gardens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="hs-name" className="field-label">
                Nama Musim Panen
              </label>
              <input
                id="hs-name"
                type="text"
                className="field-input"
                value={seasonName}
                onChange={(e) => setSeasonName(e.target.value)}
                placeholder="Contoh: Musim Panen Raya 2026"
              />
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label htmlFor="hs-start" className="field-label">
                  Tanggal Mulai
                </label>
                <input
                  id="hs-start"
                  type="date"
                  className="field-input"
                  value={seasonStart}
                  onChange={(e) => setSeasonStart(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="hs-end" className="field-label">
                  Tanggal Selesai (Opsional)
                </label>
                <input
                  id="hs-end"
                  type="date"
                  className="field-input"
                  value={seasonEnd}
                  onChange={(e) => setSeasonEnd(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="hs-status" className="field-label">
                Status Musim
              </label>
              <select
                id="hs-status"
                className="field-input"
                value={seasonStatus}
                onChange={(e) => setSeasonStatus(e.target.value)}
              >
                <option value="planned">Direncanakan</option>
                <option value="active">Aktif</option>
                <option value="completed">Selesai</option>
              </select>
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={saving}
                onClick={() => setShowSeasonModal(false)}
              >
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Menyimpan…' : 'Simpan musim'}
              </button>
            </div>
          </form>
        </ModalDialog>
      </AdminLayout>
    );
  }

  // =========================================================================
  // VIEW 2: SESI & HASIL PANEN / PENJUALAN & REVENUE / LAPORAN & EKSPOR
  // Single consolidated tab strip across the entire Panen workspace
  // =========================================================================
  const activeSectionTitle =
    section === 'sales'
      ? 'Penjualan & Revenue'
      : section === 'reports'
        ? 'Laporan & Ekspor'
        : 'Sesi & Hasil Panen';
  const activeSectionSubtitle =
    section === 'sales'
      ? 'Pantau transaksi penjualan hasil panen dan Revenue bruto aktual lintas kebun dalam cakupan akses Anda.'
      : section === 'reports'
        ? 'Tinjau ringkasan produktivitas panen terkelompok serta unduh ekspor CSV sesuai filter cakupan.'
        : 'Kelola sesi panen dan catatan hasil panen per pohon pada cakupan kebun Anda.';
  const activeNavKey =
    section === 'sales'
      ? 'harvest-sales'
      : section === 'reports'
        ? 'harvest-reports'
        : 'harvest-sessions';
  const activeFilterCount =
    section === 'sales'
      ? (filterGardenId ? 1 : 0) +
        (fromDate ? 1 : 0) +
        (toDate ? 1 : 0) +
        (filterSaleStatus ? 1 : 0)
      : (filterGardenId ? 1 : 0) +
        (filterSeasonId ? 1 : 0) +
        (fromDate ? 1 : 0) +
        (toDate ? 1 : 0);
  const hasAnyActiveFilter =
    section === 'sales'
      ? Boolean(filterGardenId || fromDate || toDate || filterSaleStatus)
      : Boolean(filterGardenId || filterSeasonId || selectedSessionFilterId || fromDate || toDate);
  const selectedGardenName = filterGardenId
    ? gardens.find((g) => g.id === filterGardenId)?.name || 'Kebun terpilih'
    : '';
  const showSaleActionsCol = canRecordSales || canManageSales;

  return (
    <AdminLayout
      activePage={activeNavKey}
      breadcrumbTitle={activeSectionTitle}
      onNavigate={onNavigate}
    >
      <section className="card">
        {renderHarvestTabStrip()}

        <div className="page-header-row">
          <div>
            <h1 className="page-title">{activeSectionTitle}</h1>
            <p className="text-body text-secondary">{activeSectionSubtitle}</p>
          </div>

          {/* Contextual section actions: Buat Sesi/Catat Hasil ONLY in Sesi; Catat penjualan ONLY in Penjualan; Ekspor ONLY in Laporan */}
          <div className="page-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showFilters}
              onClick={() => setShowFilters((prev) => !prev)}
            >
              Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </button>
            {section === 'sessions' && canRecord && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setFormError(null);
                    setSessionGardenId(
                      filterGardenId || (gardens.length === 1 ? gardens[0].id : sessionGardenId),
                    );
                    setSessionSeasonId('');
                    setSessionHistoricalMode(false);
                    setShowSessionModal(true);
                  }}
                >
                  Buat Sesi
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFormError(null);
                    setRecSessionId(
                      selectedSessionFilterId ||
                        (sessions.length === 1 ? sessions[0].id : recSessionId),
                    );
                    setShowRecordModal(true);
                  }}
                >
                  Catat Hasil Panen
                </button>
              </>
            )}

            {section === 'sales' && canRecordSales && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={openCreateSaleModal}
              >
                Catat penjualan
              </button>
            )}

            {section === 'reports' && canExport && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={exporting}
                onClick={() => void handleExportCsv()}
              >
                {exporting ? 'Menyiapkan CSV…' : 'Ekspor CSV'}
              </button>
            )}
          </div>
        </div>

        {/* Shared filters retained across Sesi & Hasil Panen <-> Penjualan & Revenue <-> Laporan & Ekspor */}
        {showFilters && (
          <div
            className="filter-panel"
            aria-label={
              section === 'sales'
                ? 'Filter transaksi penjualan dan revenue'
                : 'Filter cakupan sesi dan laporan panen'
            }
          >
            <div className="field">
              <label htmlFor="hsf-garden" className="field-label">
                Kebun
              </label>
              <select
                id="hsf-garden"
                className="field-input"
                value={filterGardenId}
                onChange={(e) => {
                  setFilterGardenId(e.target.value);
                  setFilterSeasonId('');
                  setSelectedSessionFilterId('');
                  setSalesPage(1);
                }}
              >
                <option value="">Semua Kebun</option>
                {gardens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {section === 'sales' ? (
              <div className="field">
                <label htmlFor="hsf-sale-status" className="field-label">
                  Status Transaksi
                </label>
                <select
                  id="hsf-sale-status"
                  className="field-input"
                  value={filterSaleStatus}
                  onChange={(e) => {
                    setFilterSaleStatus(e.target.value as SaleStatusFilter);
                    setSalesPage(1);
                  }}
                >
                  <option value="">Semua Status</option>
                  <option value="confirmed">Terkonfirmasi</option>
                  <option value="draft">Draft</option>
                  <option value="void">Dibatalkan</option>
                </select>
              </div>
            ) : (
              <div className="field">
                <label htmlFor="hsf-season" className="field-label">
                  Musim Panen
                </label>
                <select
                  id="hsf-season"
                  className="field-input"
                  value={filterSeasonId}
                  onChange={(e) => {
                    setFilterSeasonId(e.target.value);
                    setSelectedSessionFilterId('');
                  }}
                >
                  <option value="">Semua Musim</option>
                  {filteredSeasonOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label htmlFor="hsf-from" className="field-label">
                {section === 'sales' ? 'Dari Tanggal Penjualan' : 'Dari Tanggal'}
              </label>
              <input
                id="hsf-from"
                type="date"
                className="field-input"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setSalesPage(1);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="hsf-to" className="field-label">
                {section === 'sales' ? 'Sampai Tanggal Penjualan' : 'Sampai Tanggal'}
              </label>
              <input
                id="hsf-to"
                type="date"
                className="field-input"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setSalesPage(1);
                }}
              />
            </div>

            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
            >
              <button
                type="button"
                className="btn btn-outline btn-compact"
                disabled={!hasAnyActiveFilter}
                onClick={() => {
                  setFilterGardenId('');
                  setFilterSeasonId('');
                  setSelectedSessionFilterId('');
                  setFilterSaleStatus('');
                  setFromDate('');
                  setToDate('');
                  setSalesPage(1);
                }}
              >
                Reset filter
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => setShowFilters(false)}
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {hasAnyActiveFilter && (
          <div className="active-chips-row" aria-label="Filter aktif">
            {filterGardenId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setFilterGardenId('');
                  setFilterSeasonId('');
                  setSelectedSessionFilterId('');
                  setSalesPage(1);
                }}
              >
                <span>Kebun: {selectedGardenName}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {section === 'sales' && filterSaleStatus && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setFilterSaleStatus('');
                  setSalesPage(1);
                }}
              >
                <span>Status: {formatSaleStatusFilterLabel(filterSaleStatus)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {section !== 'sales' && filterSeasonId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setFilterSeasonId('');
                  setSelectedSessionFilterId('');
                }}
              >
                <span>
                  Musim: {seasons.find((s) => s.id === filterSeasonId)?.name || 'Terpilih'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {fromDate && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setFromDate('');
                  setSalesPage(1);
                }}
              >
                <span>Dari: {formatDateId(fromDate)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {toDate && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setToDate('');
                  setSalesPage(1);
                }}
              >
                <span>Sampai: {formatDateId(toDate)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setFilterGardenId('');
                setFilterSeasonId('');
                setSelectedSessionFilterId('');
                setFilterSaleStatus('');
                setFromDate('');
                setToDate('');
                setSalesPage(1);
              }}
            >
              {section === 'sales' ? 'Hapus semua filter' : 'Reset filter panen'}
            </button>
          </div>
        )}

        {feedback && (
          <div className="alert-box alert-box--info" role="status" style={{ marginTop: 16 }}>
            <span className="alert-icon" aria-hidden="true">✓</span>
            <span>{feedback}</span>
          </div>
        )}
        {error && (
          <div
            className="alert-box alert-box--error"
            role="alert"
            style={{
              marginTop: 16,
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadData()}
            >
              Coba lagi
            </button>
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }} role="status">
            {section === 'sales'
              ? 'Memuat data penjualan & Revenue…'
              : section === 'reports'
                ? 'Memuat laporan panen…'
                : 'Memuat data sesi panen…'}
          </p>
        ) : section === 'sessions' ? (
          <div style={{ marginTop: 20, display: 'grid', gap: 28 }}>
            <div>
              <h2 className="panel-heading">Daftar Sesi Panen</h2>
              <p className="panel-sub">
                Pilih salah satu sesi untuk menyaring rincian Data Hasil Panen di bawahnya.
              </p>
              {sessions.length === 0 ? (
                <div className="empty-state">
                  <strong>Belum ada sesi panen pada filter ini</strong>
                  <p>Tekan Buat Sesi untuk membuat sesi panen pada musim yang aktif.</p>
                </div>
              ) : (
                <>
                  <div
                    className={isSuperAdmin ? 'table-wrap' : 'table-wrap petani-desktop-table'}
                    tabIndex={0}
                    role="region"
                    aria-label="Daftar sesi panen"
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Tanggal Sesi</th>
                          <th scope="col">Nama Sesi</th>
                          <th scope="col">Kebun &amp; Musim</th>
                          <th scope="col">Ringkasan Hasil</th>
                          <th scope="col">Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sessions.map((s) => {
                          const isSelected = selectedSessionFilterId === s.id;
                          return (
                            <tr key={s.id}>
                              <td className="tabular-nums">{formatDateId(s.harvest_date)}</td>
                              <td>
                                <strong>{s.session_name || 'Sesi Panen'}</strong>
                              </td>
                              <td>
                                <div>{s.garden?.name ?? 'Belum tercatat'}</div>
                                <div className="text-sm text-secondary">{s.season?.name ?? 'Belum tercatat'}</div>
                              </td>
                              <td className="tabular-nums">
                                {s.total_weight_kg != null
                                  ? `${formatDecimalId(s.total_weight_kg)} kg (${formatNumberId(
                                      s.total_fruits ?? 0,
                                    )} buah)`
                                  : `${formatNumberId(s.records_count ?? 0)} catatan`}
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className={
                                    isSelected
                                      ? 'btn btn-primary btn-compact'
                                      : 'btn btn-secondary btn-compact'
                                  }
                                  onClick={() =>
                                    setSelectedSessionFilterId(isSelected ? '' : s.id)
                                  }
                                >
                                  {isSelected ? 'Menampilkan hasil' : 'Lihat hasil sesi'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {!isSuperAdmin && (
                    <div className="petani-mobile-card-list" aria-label="Daftar sesi panen">
                      {sessions.map((s) => {
                        const isSelected = selectedSessionFilterId === s.id;
                        return (
                          <article key={s.id} className="garden-mobile-card">
                            <div className="garden-mobile-head">
                              <div>
                                <h3 className="garden-mobile-title">{s.session_name || 'Sesi Panen'}</h3>
                                <p className="text-sm text-secondary" style={{ margin: 0 }}>
                                  {formatDateId(s.harvest_date)} · {s.garden?.name ?? 'Kebun'}
                                </p>
                              </div>
                            </div>
                            <div className="garden-mobile-meta">
                              <div>
                                <span>Musim</span>
                                <strong>{s.season?.name ?? 'Belum tercatat'}</strong>
                              </div>
                              <div>
                                <span>Ringkasan</span>
                                <strong className="tabular-nums">
                                  {s.total_weight_kg != null
                                    ? `${formatDecimalId(s.total_weight_kg)} kg (${formatNumberId(
                                        s.total_fruits ?? 0,
                                      )} buah)`
                                    : `${formatNumberId(s.records_count ?? 0)} catatan`}
                                </strong>
                              </div>
                            </div>
                            <button
                              type="button"
                              className={
                                isSelected
                                  ? 'btn btn-primary btn-compact'
                                  : 'btn btn-secondary btn-compact'
                              }
                              onClick={() => setSelectedSessionFilterId(isSelected ? '' : s.id)}
                            >
                              {isSelected ? 'Menampilkan hasil' : 'Lihat hasil sesi'}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>

            <div style={{ paddingTop: 20, borderTop: '1px solid var(--divider)' }}>
              <div className="page-header-row" style={{ marginBottom: 12 }}>
                <div>
                  <h2 className="panel-heading">Data Hasil Panen</h2>
                  <p className="panel-sub" style={{ marginBottom: 0 }}>
                    {selectedSessionFilterId
                      ? `Menampilkan hasil panen pada sesi terpilih (${formatNumberId(
                          records.length,
                        )} pohon).`
                      : `Menampilkan catatan hasil panen per pohon sesuai filter (${formatNumberId(
                          records.length,
                        )} catatan).`}
                  </p>
                </div>
                {selectedSessionFilterId && (
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() => setSelectedSessionFilterId('')}
                  >
                    Tampilkan semua sesi
                  </button>
                )}
              </div>

              {records.length === 0 ? (
                <div className="empty-state">
                  <strong>Belum ada catatan hasil panen</strong>
                  <p>
                    Tekan Catat Hasil Panen untuk menyimpan jumlah buah dan berat panen per pohon
                    pada sesi yang sesuai.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    className={isSuperAdmin ? 'table-wrap' : 'table-wrap petani-desktop-table'}
                    tabIndex={0}
                    role="region"
                    aria-label="Data hasil panen per pohon"
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Tanggal</th>
                          <th scope="col">Pohon</th>
                          <th scope="col">Kebun</th>
                          <th scope="col">Jumlah Buah</th>
                          <th scope="col">Total Berat (kg)</th>
                          <th scope="col">Rata-rata</th>
                          <th scope="col">Catatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {records.map((r) => (
                          <tr key={r.id}>
                            <td className="tabular-nums">
                              {r.session?.harvest_date ? formatDateId(r.session.harvest_date) : 'Belum tercatat'}
                            </td>
                            <td>
                              <strong>{r.tree?.tree_name || r.tree?.tree_code || 'Belum tercatat'}</strong>
                              {r.tree?.variety_name && (
                                <div className="text-sm text-secondary">{r.tree.variety_name}</div>
                              )}
                            </td>
                            <td>{r.garden?.name ?? 'Belum tercatat'}</td>
                            <td className="tabular-nums">{formatNumberId(r.fruit_count)} buah</td>
                            <td className="tabular-nums">
                              <strong>{formatDecimalId(r.total_weight_kg)} kg</strong>
                            </td>
                            <td className="tabular-nums">
                              {r.average_weight_per_fruit_kg
                                ? `${formatDecimalId(r.average_weight_per_fruit_kg)} kg/buah`
                                : 'Belum tercatat'}
                            </td>
                            <td>{r.notes || 'Belum tercatat'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {!isSuperAdmin && (
                    <div className="petani-mobile-card-list" aria-label="Data hasil panen per pohon">
                      {records.map((r) => (
                        <article key={r.id} className="garden-mobile-card">
                          <div className="garden-mobile-head">
                            <div>
                              <h3 className="garden-mobile-title">
                                {r.tree?.tree_name || r.tree?.tree_code || 'Pohon'}
                              </h3>
                              <p className="text-sm text-secondary" style={{ margin: 0 }}>
                                {r.session?.harvest_date ? formatDateId(r.session.harvest_date) : 'Belum tercatat'} ·{' '}
                                {r.garden?.name ?? 'Kebun'}
                              </p>
                            </div>
                          </div>
                          <div className="garden-mobile-meta">
                            <div>
                              <span>Jumlah Buah</span>
                              <strong className="tabular-nums">{formatNumberId(r.fruit_count)} buah</strong>
                            </div>
                            <div>
                              <span>Total Berat</span>
                              <strong className="tabular-nums">{formatDecimalId(r.total_weight_kg)} kg</strong>
                            </div>
                          </div>
                          {r.notes && (
                            <p className="text-sm text-secondary" style={{ margin: 0 }}>
                              {r.notes}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : section === 'sales' ? (
          <div style={{ marginTop: 20, display: 'grid', gap: 18 }}>
            <div>
              <div
                className="summary-ledger-strip"
                aria-label="Ringkasan penjualan dan revenue bruto"
              >
                <div className="summary-ledger-cell">
                  <span className="summary-ledger-label">Transaksi Terkonfirmasi</span>
                  <span className="summary-ledger-value tabular-nums">
                    {formatNumberId(salesSummary.confirmed_count)} transaksi
                  </span>
                </div>
                <div className="summary-ledger-cell">
                  <span className="summary-ledger-label">Revenue Bruto</span>
                  <span
                    className={
                      salesSummary.gross_revenue_idr != null
                        ? 'summary-ledger-value tabular-nums'
                        : 'summary-ledger-value text-secondary'
                    }
                  >
                    {salesSummary.gross_revenue_idr != null
                      ? `Rp${formatNumberId(Math.round(salesSummary.gross_revenue_idr))}`
                      : 'Belum tersedia'}
                  </span>
                </div>
              </div>
              <p className="text-sm text-secondary" style={{ marginTop: 8, marginBottom: 0 }}>
                Cakupan aktif:{' '}
                <strong>
                  {filterGardenId ? selectedGardenName : 'Semua kebun dalam cakupan akses'}
                </strong>
                {fromDate || toDate
                  ? ` • Periode ${fromDate ? formatDateId(fromDate) : 'awal'} s/d ${toDate ? formatDateId(toDate) : 'kini'}`
                  : ''}
                {filterSaleStatus
                  ? ` • Status ${formatSaleStatusFilterLabel(filterSaleStatus)}`
                  : ''}{' '}
                • Hanya transaksi <strong>Terkonfirmasi</strong> yang dihitung ke Revenue bruto
                (Draft dan Dibatalkan tidak dihitung).
              </p>
            </div>

            {error && sales.length === 0 ? (
              <div className="empty-state">
                <strong>Data penjualan gagal dimuat</strong>
                <p>Periksa koneksi atau filter tanggal Anda, lalu coba muat ulang.</p>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  style={{ marginTop: 10 }}
                  onClick={() => void loadData()}
                >
                  Coba lagi
                </button>
              </div>
            ) : sales.length === 0 ? (
              <div className="empty-state">
                <strong>
                  {hasAnyActiveFilter
                    ? 'Tidak ada transaksi penjualan pada filter ini'
                    : 'Belum ada transaksi penjualan'}
                </strong>
                <p>
                  {hasAnyActiveFilter
                    ? 'Ubah atau hapus filter aktif untuk meninjau transaksi penjualan lainnya.'
                    : 'Catat penjualan hasil panen untuk mulai merekam Revenue bruto aktual lintas kebun.'}
                </p>
                {hasAnyActiveFilter ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    style={{ marginTop: 10 }}
                    onClick={() => {
                      setFilterGardenId('');
                      setFilterSaleStatus('');
                      setFromDate('');
                      setToDate('');
                      setSalesPage(1);
                    }}
                  >
                    Hapus semua filter
                  </button>
                ) : (
                  canRecordSales && (
                    <button
                      type="button"
                      className="btn btn-primary btn-compact"
                      style={{ marginTop: 10 }}
                      onClick={openCreateSaleModal}
                    >
                      Catat penjualan
                    </button>
                  )
                )}
              </div>
            ) : (
              <>
                <div className="territory-desktop-table">
                  <div
                    className="table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-label="Daftar transaksi penjualan lintas kebun"
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Tanggal</th>
                          <th scope="col">Kebun</th>
                          <th scope="col">Pembeli / Referensi</th>
                          <th scope="col">Rincian Item</th>
                          <th scope="col">Total Penjualan</th>
                          <th scope="col">Status</th>
                          {showSaleActionsCol && <th scope="col">Aksi</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {sales.map((sale) => {
                          const statusMeta = getSaleStatusMeta(sale.status);
                          const canConfirmThis = canRecordSales && sale.status === 'draft';
                          const canVoidThis = canManageSales && sale.status !== 'void';
                          return (
                            <tr key={sale.id}>
                              <td>{formatDateId(sale.sale_date)}</td>
                              <td>
                                <strong>{sale.garden?.name ?? '—'}</strong>
                              </td>
                              <td>
                                <strong>{sale.buyer_name || 'Penjualan langsung'}</strong>
                                {sale.reference_no && (
                                  <div className="text-sm text-secondary">{sale.reference_no}</div>
                                )}
                                {sale.notes && (
                                  <div className="text-sm text-secondary">{sale.notes}</div>
                                )}
                              </td>
                              <td>
                                {(sale.items ?? []).length === 0 ? (
                                  <span className="text-secondary">—</span>
                                ) : (
                                  (sale.items ?? []).map((it) => (
                                    <div key={it.id} className="text-sm">
                                      {it.tree?.tree_name ||
                                        it.tree?.tree_identity_number ||
                                        it.tree?.tree_code ||
                                        'Pohon'}
                                      {it.harvest_detail?.fruit_grade
                                        ? ` (${it.harvest_detail.fruit_grade})`
                                        : ''}
                                      :{' '}
                                      <strong className="tabular-nums">
                                        {it.unit === 'buah'
                                          ? formatNumberId(Number(it.quantity_sold))
                                          : formatDecimalId(Number(it.quantity_sold))}{' '}
                                        {it.unit}
                                      </strong>{' '}
                                      ×{' '}
                                      <span className="tabular-nums">
                                        Rp{formatNumberId(Math.round(Number(it.unit_price_idr)))}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </td>
                              <td>
                                <strong className="tabular-nums">
                                  Rp{formatNumberId(Math.round(Number(sale.total_gross_idr)))}
                                </strong>
                              </td>
                                <td>
                                  <span className={statusMeta.badgeClass}>
                                    <SaleStatusIcon kind={statusMeta.kind} />
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </td>
                              {showSaleActionsCol && (
                                <td>
                                  <div className="table-actions">
                                    {canConfirmThis && (
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-compact"
                                        onClick={() => {
                                          setSaleActionError(null);
                                          setConfirmingSale(sale);
                                        }}
                                      >
                                        Konfirmasi
                                      </button>
                                    )}
                                    {canVoidThis && (
                                      <button
                                        type="button"
                                        className="btn btn-secondary btn-compact"
                                        onClick={() => {
                                          setSaleActionError(null);
                                          setVoidingSale(sale);
                                        }}
                                      >
                                        Batalkan
                                      </button>
                                    )}
                                    {!canConfirmThis && !canVoidThis && (
                                      <span className="text-sm text-secondary">—</span>
                                    )}
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div
                  className="territory-mobile-list"
                  aria-label="Daftar transaksi penjualan lintas kebun"
                >
                  {sales.map((sale) => {
                    const statusMeta = getSaleStatusMeta(sale.status);
                    const canConfirmThis = canRecordSales && sale.status === 'draft';
                    const canVoidThis = canManageSales && sale.status !== 'void';
                    return (
                      <article key={sale.id} className="garden-mobile-card">
                        <div className="garden-mobile-head">
                          <div>
                            <h3 className="garden-mobile-title">
                              {sale.garden?.name ?? 'Kebun tidak diketahui'}
                            </h3>
                            <p className="text-sm text-secondary" style={{ margin: 0 }}>
                              {formatDateId(sale.sale_date)} •{' '}
                              {sale.buyer_name || 'Penjualan langsung'}
                              {sale.reference_no ? ` (${sale.reference_no})` : ''}
                            </p>
                          </div>
                          <span className={statusMeta.badgeClass}>
                            <SaleStatusIcon kind={statusMeta.kind} />
                            <span>{statusMeta.label}</span>
                          </span>
                        </div>

                        <div style={{ display: 'grid', gap: 4 }}>
                          {(sale.items ?? []).map((it) => (
                            <div key={it.id} className="text-sm">
                              {it.tree?.tree_name ||
                                it.tree?.tree_identity_number ||
                                it.tree?.tree_code ||
                                'Pohon'}
                              {it.harvest_detail?.fruit_grade
                                ? ` (${it.harvest_detail.fruit_grade})`
                                : ''}
                              :{' '}
                              <strong className="tabular-nums">
                                {it.unit === 'buah'
                                  ? formatNumberId(Number(it.quantity_sold))
                                  : formatDecimalId(Number(it.quantity_sold))}{' '}
                                {it.unit}
                              </strong>{' '}
                              ×{' '}
                              <span className="tabular-nums">
                                Rp{formatNumberId(Math.round(Number(it.unit_price_idr)))}
                              </span>
                            </div>
                          ))}
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingTop: 8,
                            borderTop: '1px solid var(--divider)',
                          }}
                        >
                          <span className="text-sm text-secondary">Total penjualan</span>
                          <strong className="tabular-nums">
                            Rp{formatNumberId(Math.round(Number(sale.total_gross_idr)))}
                          </strong>
                        </div>

                        {(canConfirmThis || canVoidThis) && (
                          <div className="garden-mobile-actions">
                            {canConfirmThis && (
                              <button
                                type="button"
                                className="btn btn-primary btn-compact"
                                onClick={() => {
                                  setSaleActionError(null);
                                  setConfirmingSale(sale);
                                }}
                              >
                                Konfirmasi
                              </button>
                            )}
                            {canVoidThis && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-compact"
                                onClick={() => {
                                  setSaleActionError(null);
                                  setVoidingSale(sale);
                                }}
                              >
                                Batalkan
                              </button>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {salesPagination && salesPagination.last_page > 1 && (
                  <div className="pagination-bar" aria-label="Navigasi halaman penjualan">
                    <span className="text-sm text-secondary">
                      Halaman {formatNumberId(salesPagination.current_page)} dari{' '}
                      {formatNumberId(salesPagination.last_page)} (
                      {formatNumberId(salesPagination.total)} transaksi)
                    </span>
                    <div className="table-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        disabled={salesPagination.current_page <= 1}
                        onClick={() => setSalesPage((p) => Math.max(1, p - 1))}
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        disabled={salesPagination.current_page >= salesPagination.last_page}
                        onClick={() =>
                          setSalesPage((p) =>
                            Math.min(salesPagination.last_page, p + 1),
                          )
                        }
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <div style={{ marginTop: 20, display: 'grid', gap: 18 }}>
            <div className="page-header-row">
              <div>
                <h2 className="panel-heading">Laporan Produktivitas &amp; Ekspor</h2>
                <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                  Cakupan aktif:{' '}
                  <strong>
                    {filterGardenId
                      ? gardens.find((g) => g.id === filterGardenId)?.name || 'Kebun dipilih'
                      : 'Semua kebun dalam cakupan akses'}
                  </strong>
                  {fromDate || toDate
                    ? ` • Periode ${fromDate || 'awal'} s/d ${toDate || 'kini'}`
                    : ' • Seluruh periode tercatat'}{' '}
                  • Satuan berat: <strong>kilogram (kg)</strong>
                </p>
              </div>
              <div className="field" style={{ minWidth: 210 }}>
                <label htmlFor="hr-group" className="field-label">
                  Kelompokkan Menurut
                </label>
                <select
                  id="hr-group"
                  className="field-input"
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value)}
                >
                  {GROUP_BY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="summary-ledger-strip" aria-label="Ringkasan total laporan panen">
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Catatan Panen</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_records ?? 0)}
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Pohon Terpanen</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_trees_harvested ?? 0)} pohon
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Total Buah</span>
                <span className="summary-ledger-value">
                  {formatNumberId(reportTotals.total_fruits ?? 0)} buah
                </span>
              </div>
              <div className="summary-ledger-cell">
                <span className="summary-ledger-label">Total Berat</span>
                <span className="summary-ledger-value">
                  {formatDecimalId(reportTotals.total_weight_kg ?? 0)} kg
                </span>
              </div>
            </div>

            {(summary?.grade_breakdown ?? []).length > 0 && (
              <div className="variety-pills" aria-label="Rincian grade laporan panen">
                {(summary?.grade_breakdown ?? []).map((g) => (
                  <span key={g.fruit_grade} className="status-badge status-badge--success">
                    <span>
                      {g.fruit_grade}: {formatNumberId(g.total_fruits)} buah (
                      {formatDecimalId(g.total_weight_kg)} kg)
                    </span>
                  </span>
                ))}
              </div>
            )}

            {summary?.breakdown && summary.breakdown.length > 0 ? (
              <>
                <div
                  className={isSuperAdmin ? 'table-wrap' : 'table-wrap petani-desktop-table'}
                  tabIndex={0}
                  role="region"
                  aria-label="Tabel rincian produktivitas panen"
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">
                          {GROUP_BY_OPTIONS.find((g) => g.value === groupBy)?.label || 'Kelompok'}
                        </th>
                        <th scope="col">Pohon</th>
                        <th scope="col">Jumlah Buah</th>
                        <th scope="col">Total Berat (kg)</th>
                        <th scope="col">Rata-rata / Buah</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.breakdown.map((row, idx) => (
                        <tr key={row.id || idx}>
                          <td>
                            <strong>{row.label}</strong>
                          </td>
                          <td className="tabular-nums">{formatNumberId(row.total_trees)}</td>
                          <td className="tabular-nums">{formatNumberId(row.total_fruits)} buah</td>
                          <td className="tabular-nums">
                            <strong>{formatDecimalId(row.total_weight_kg)} kg</strong>
                          </td>
                          <td className="tabular-nums">{formatDecimalId(row.average_weight_per_fruit_kg)} kg</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {!isSuperAdmin && (
                  <div className="petani-mobile-card-list" aria-label="Rincian produktivitas panen">
                    {summary.breakdown.map((row, idx) => (
                      <article key={row.id || idx} className="garden-mobile-card">
                        <div className="garden-mobile-head">
                          <h3 className="garden-mobile-title">{row.label}</h3>
                          <span className="text-sm text-secondary tabular-nums">
                            {formatNumberId(row.total_trees)} pohon
                          </span>
                        </div>
                        <div className="garden-mobile-meta">
                          <div>
                            <span>Jumlah Buah</span>
                            <strong className="tabular-nums">{formatNumberId(row.total_fruits)} buah</strong>
                          </div>
                          <div>
                            <span>Total Berat</span>
                            <strong className="tabular-nums">{formatDecimalId(row.total_weight_kg)} kg</strong>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state">
                <strong>Belum ada data laporan pada filter ini</strong>
                <p>Sesuaikan filter tanggal/kebun atau catat hasil panen pada bagian Sesi &amp; Hasil Panen.</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal Buat Sesi Panen */}
      <ModalDialog
        open={showSessionModal}
        titleId="ses-title"
        onClose={() => setShowSessionModal(false)}
        busy={saving}
        wide
      >
        <h2 id="ses-title">Buat Sesi Panen</h2>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSession} className="auth-form">
          <div className="field">
            <label htmlFor="hse-garden" className="field-label">
              Kebun
            </label>
            <select
              id="hse-garden"
              className="field-input"
              required
              value={sessionGardenId}
              disabled={saving}
              onChange={(e) => {
                setSessionGardenId(e.target.value);
                setSessionSeasonId('');
                setSessionHistoricalMode(false);
              }}
            >
              <option value="">-- Pilih kebun --</option>
              {gardens.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>

          {(() => {
            if (!sessionGardenId) return null;
            const activeForGarden = seasons.filter(
              (s) => s.garden_id === sessionGardenId && s.status === 'active',
            );
            const inactiveForGarden = seasons.filter(
              (s) => s.garden_id === sessionGardenId && s.status !== 'active',
            );
            const selectable = sessionHistoricalMode ? inactiveForGarden : activeForGarden;
            const mustSelectSeason = activeForGarden.length > 1 || sessionHistoricalMode;

            return (
              <>
                {mustSelectSeason && (
                  <div className="field">
                    <label htmlFor="hse-season" className="field-label">
                      {sessionHistoricalMode ? 'Musim Panen Historis' : 'Musim Panen Aktif'}
                    </label>
                    <select
                      id="hse-season"
                      className="field-input"
                      value={sessionSeasonId}
                      disabled={saving}
                      onChange={(e) => setSessionSeasonId(e.target.value)}
                    >
                      <option value="">-- Pilih musim panen --</option>
                      {selectable.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({formatDateId(s.start_date)}
                          {s.end_date ? ` – ${formatDateId(s.end_date)}` : ''})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {canManage && inactiveForGarden.length > 0 && (
                  <label className="field" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={sessionHistoricalMode}
                      disabled={saving}
                      onChange={(e) => {
                        setSessionHistoricalMode(e.target.checked);
                        setSessionSeasonId('');
                      }}
                    />
                    <span className="text-sm text-secondary">
                      Catat historis pada musim nonaktif (Direncanakan/Selesai)
                    </span>
                  </label>
                )}
              </>
            );
          })()}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hse-date" className="field-label">
                Tanggal Panen
              </label>
              <input
                id="hse-date"
                type="date"
                required
                className="field-input"
                value={sessionDate}
                disabled={saving}
                onChange={(e) => setSessionDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="hse-name" className="field-label">
                Nama Sesi (Opsional)
              </label>
              <input
                id="hse-name"
                type="text"
                className="field-input"
                value={sessionName}
                disabled={saving}
                onChange={(e) => setSessionName(e.target.value)}
                placeholder="Contoh: Petik Pagi Tahap 1"
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="hse-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="hse-notes"
              type="text"
              className="field-input"
              value={sessionNotes}
              disabled={saving}
              onChange={(e) => setSessionNotes(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowSessionModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !sessionGardenId}>
              {saving ? 'Menyimpan…' : 'Simpan sesi'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Catat Hasil Panen */}
      <ModalDialog
        open={showRecordModal}
        titleId="rec-title"
        onClose={() => setShowRecordModal(false)}
        busy={saving}
        wide
      >
        <h2 id="rec-title">Catat Hasil Panen Pohon</h2>
        <p className="text-sm text-secondary">
          Pilih sesi panen terlebih dahulu agar daftar pohon dibatasi ke kebun sesi tersebut.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleCreateRecord} className="auth-form">
          <div className="field">
            <label htmlFor="hrc-session" className="field-label">
              Sesi Panen
            </label>
            <select
              id="hrc-session"
              className="field-input"
              value={recSessionId}
              onChange={(e) => {
                setRecSessionId(e.target.value);
                setRecTreeId('');
              }}
            >
              <option value="">-- Pilih sesi panen --</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatDateId(s.harvest_date)} — {s.session_name || 'Sesi'} (
                  {s.garden?.name ?? 'Kebun'})
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="hrc-tree" className="field-label">
              Pohon Durian
            </label>
            <select
              id="hrc-tree"
              className="field-input"
              value={recTreeId}
              onChange={(e) => setRecTreeId(e.target.value)}
            >
              <option value="">-- Pilih pohon --</option>
              {contextualTrees.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tree_name || t.tree_code} ({t.variety?.name ?? 'Varietas belum diisi'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hrc-fruits" className="field-label">
                Jumlah Buah Total
              </label>
              <input
                id="hrc-fruits"
                type="number"
                min="0"
                step="1"
                className="field-input"
                value={recFruitCount}
                onChange={(e) => setRecFruitCount(e.target.value)}
                placeholder="Contoh: 12"
              />
            </div>
            <div className="field">
              <label htmlFor="hrc-weight" className="field-label">
                Berat Total (kg)
              </label>
              <input
                id="hrc-weight"
                type="number"
                min="0"
                step="0.01"
                className="field-input"
                value={recWeightKg}
                onChange={(e) => setRecWeightKg(e.target.value)}
                placeholder="Contoh: 28.5"
              />
            </div>
          </div>

          <label className="checkbox-item">
            <input
              type="checkbox"
              checked={useGradeDetails}
              onChange={(e) => setUseGradeDetails(e.target.checked)}
            />
            <span>Tambahkan rincian kualitas / grade buah (opsional)</span>
          </label>

          {useGradeDetails && (
            <div className="card-raised" style={{ display: 'grid', gap: 8 }}>
              <div className="field-label-row">
                <span className="field-label">Rincian Grade</span>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() =>
                    setGradeRows((prev) => [
                      ...prev,
                      {
                        fruit_grade: `Grade ${String.fromCharCode(65 + prev.length)}`,
                        fruit_count: '',
                        weight_kg: '',
                      },
                    ])
                  }
                >
                  + Tambah grade
                </button>
              </div>
              {gradeRows.map((g, idx) => (
                <div key={idx} className="product-row-3">
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Grade"
                    value={g.fruit_grade}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, fruit_grade: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    placeholder="Buah"
                    value={g.fruit_count}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, fruit_count: e.target.value } : row,
                        ),
                      )
                    }
                  />
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="field-input"
                    placeholder="Berat (kg)"
                    value={g.weight_kg}
                    onChange={(e) =>
                      setGradeRows((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, weight_kg: e.target.value } : row,
                        ),
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <div className="field">
            <label htmlFor="hrc-notes" className="field-label">
              Catatan (Opsional)
            </label>
            <input
              id="hrc-notes"
              type="text"
              className="field-input"
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowRecordModal(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan panen'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Catat Penjualan Lintas Kebun */}
      <ModalDialog
        open={showSaleModal}
        titleId="hsl-create-title"
        onClose={() => setShowSaleModal(false)}
        busy={savingSale}
        wide
      >
        <h2 id="hsl-create-title" className="panel-heading">
          Catat Penjualan Hasil Panen
        </h2>
        <p className="panel-sub">
          Pilih kebun terlebih dahulu, lalu pilih catatan hasil panen yang tersedia pada kebun
          tersebut. Hanya transaksi berstatus Terkonfirmasi yang masuk ke Revenue bruto.
        </p>
        {saleFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{saleFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateSale} className="auth-form">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hsl-garden" className="field-label">
                Kebun
              </label>
              <select
                id="hsl-garden"
                className="field-input"
                required
                value={saleGardenId}
                disabled={savingSale}
                onChange={(e) => {
                  setSaleGardenId(e.target.value);
                  setSaleItems([{ ...EMPTY_SALE_ITEM }]);
                  setSaleFormError(null);
                }}
              >
                <option value="">Pilih kebun…</option>
                {gardens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="hsl-date" className="field-label">
                Tanggal Penjualan
              </label>
              <input
                id="hsl-date"
                type="date"
                required
                className="field-input"
                value={saleDate}
                disabled={savingSale}
                onChange={(e) => setSaleDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hsl-status" className="field-label">
                Status Transaksi
              </label>
              <select
                id="hsl-status"
                className="field-input"
                value={saleStatus}
                disabled={savingSale}
                onChange={(e) => setSaleStatus(e.target.value as 'confirmed' | 'draft')}
              >
                <option value="confirmed">Terkonfirmasi (masuk ke Revenue bruto)</option>
                <option value="draft">Draft (belum masuk ke Revenue bruto)</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="hsl-buyer" className="field-label">
                Pembeli (Opsional)
              </label>
              <input
                id="hsl-buyer"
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
              <label htmlFor="hsl-ref" className="field-label">
                Nomor Referensi (Opsional)
              </label>
              <input
                id="hsl-ref"
                type="text"
                className="field-input"
                value={saleRef}
                disabled={savingSale}
                onChange={(e) => setSaleRef(e.target.value)}
                placeholder="Contoh: INV-2026-001"
              />
            </div>

            <div className="field">
              <label htmlFor="hsl-notes" className="field-label">
                Catatan (Opsional)
              </label>
              <input
                id="hsl-notes"
                type="text"
                className="field-input"
                value={saleNotes}
                disabled={savingSale}
                onChange={(e) => setSaleNotes(e.target.value)}
              />
            </div>
          </div>

          {saleGardenId && loadingSaleRecords && (
            <p className="text-sm text-secondary" role="status" style={{ margin: 0 }}>
              Memuat daftar hasil panen untuk kebun terpilih…
            </p>
          )}
          {saleGardenId && saleRecordsError && (
            <div className="alert-box alert-box--error" role="alert">
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{saleRecordsError}</span>
            </div>
          )}
          {saleGardenId && !loadingSaleRecords && !saleRecordsError && saleGardenRecords.length === 0 && (
            <div className="alert-box alert-box--info" role="status">
              <span>
                Belum ada catatan hasil panen pada kebun ini. Catat hasil panen terlebih dahulu
                sebelum membuat transaksi penjualan.
              </span>
            </div>
          )}

          <div style={{ display: 'grid', gap: 10 }}>
            {saleItems.map((row, idx) => {
              const selectedRec = saleGardenRecords.find((r) => r.id === row.harvest_record_id);
              const details = selectedRec?.details ?? [];
              const recSelectId = `hsl-rec-${idx}`;
              const gradeSelectId = `hsl-grade-${idx}`;
              const unitSelectId = `hsl-unit-${idx}`;
              const qtyInputId = `hsl-qty-${idx}`;
              const priceInputId = `hsl-price-${idx}`;

              return (
                <div
                  key={idx}
                  className="card-raised"
                  style={{ display: 'grid', gap: 10 }}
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
                        disabled={
                          savingSale ||
                          !saleGardenId ||
                          loadingSaleRecords ||
                          saleGardenRecords.length === 0
                        }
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
                        <option value="">
                          {!saleGardenId
                            ? 'Pilih kebun terlebih dahulu…'
                            : loadingSaleRecords
                              ? 'Memuat catatan panen…'
                              : 'Pilih catatan panen…'}
                        </option>
                        {saleGardenRecords.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.tree?.tree_name || r.tree?.tree_code || 'Pohon'}
                            {r.session?.harvest_date ? ` (${formatDateId(r.session.harvest_date)})` : ''} ·{' '}
                            {formatDecimalId(r.total_weight_kg)} kg /{' '}
                            {formatNumberId(r.fruit_count)} buah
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
                              {d.fruit_grade} ({formatDecimalId(d.weight_kg)} kg /{' '}
                              {formatNumberId(d.fruit_count)} buah)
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
                        placeholder={row.unit === 'buah' ? 'Contoh: 5' : 'Contoh: 12.5'}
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
                        placeholder="Contoh: 120000"
                      />
                    </div>
                  </div>

                  {saleItems.length > 1 && (
                    <div>
                      <button
                        type="button"
                        className="text-link-btn"
                        disabled={savingSale}
                        onClick={() =>
                          setSaleItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                      >
                        Hapus baris item
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={savingSale || !saleGardenId}
                onClick={() => setSaleItems((prev) => [...prev, { ...EMPTY_SALE_ITEM }])}
              >
                + Tambah baris item
              </button>
              <span className="text-sm text-secondary">
                Pratinjau total input:{' '}
                <strong className="tabular-nums">
                  Rp{formatNumberId(Math.round(saleDraftEstimatedGrossIdr))}
                </strong>
              </span>
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingSale}
              onClick={() => setShowSaleModal(false)}
            >
              Batal
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={savingSale || !saleGardenId || saleGardenRecords.length === 0}
            >
              {savingSale
                ? 'Menyimpan…'
                : saleStatus === 'confirmed'
                  ? 'Simpan & Konfirmasi'
                  : 'Simpan sebagai Draft'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Konfirmasi Transaksi Draft */}
      <ModalDialog
        open={confirmingSale !== null}
        titleId="hsl-confirm-title"
        onClose={() => setConfirmingSale(null)}
        busy={saleActionBusy}
      >
        <h2 id="hsl-confirm-title" className="panel-heading">
          Konfirmasi Transaksi Penjualan
        </h2>
        <p className="text-body text-secondary">
          Transaksi pada <strong>{confirmingSale?.garden?.name ?? 'kebun ini'}</strong> tanggal{' '}
          <strong>
            {confirmingSale ? formatDateId(confirmingSale.sale_date) : '—'}
          </strong>{' '}
          senilai{' '}
          <strong className="tabular-nums">
            {confirmingSale
              ? `Rp${formatNumberId(Math.round(Number(confirmingSale.total_gross_idr)))}`
              : '—'}
          </strong>{' '}
          akan dikonfirmasi dan dihitung ke Revenue bruto. Server akan memvalidasi sisa kuantitas
          hasil panen sebelum menyimpan.
        </p>
        {saleActionError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{saleActionError}</span>
          </div>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saleActionBusy}
            onClick={() => setConfirmingSale(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saleActionBusy}
            onClick={() => void handleConfirmSaleSubmit()}
          >
            {saleActionBusy ? 'Mengonfirmasi…' : 'Konfirmasi transaksi'}
          </button>
        </div>
      </ModalDialog>

      {/* Modal Batalkan Transaksi Penjualan */}
      <ModalDialog
        open={voidingSale !== null}
        titleId="hsl-void-title"
        onClose={() => setVoidingSale(null)}
        busy={saleActionBusy}
      >
        <h2 id="hsl-void-title" className="panel-heading">
          Batalkan Transaksi Penjualan?
        </h2>
        <p className="text-body text-secondary">
          Transaksi pada <strong>{voidingSale?.garden?.name ?? 'kebun ini'}</strong> tanggal{' '}
          <strong>{voidingSale ? formatDateId(voidingSale.sale_date) : '—'}</strong> senilai{' '}
          <strong className="tabular-nums">
            {voidingSale
              ? `Rp${formatNumberId(Math.round(Number(voidingSale.total_gross_idr)))}`
              : '—'}
          </strong>{' '}
          akan ditandai sebagai <strong>Dibatalkan (void)</strong> dan tidak lagi dihitung dalam
          Revenue bruto.
        </p>
        {saleActionError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{saleActionError}</span>
          </div>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={saleActionBusy}
            onClick={() => setVoidingSale(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={saleActionBusy}
            onClick={() => void handleVoidSaleSubmit()}
          >
            {saleActionBusy ? 'Membatalkan…' : 'Ya, batalkan transaksi'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
