import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type {
  ActivityRecordItem,
  AgriculturalProductItem,
  GardenItem,
  TreeItem,
} from '../types/api';
import { formatDateId, formatDecimalId, formatNumberId } from '../utils/format';

export type ActivityModuleMode = 'fertilization' | 'spraying' | 'flowering_fruit';
type ActivityKind = 'watering' | 'fertilization' | 'pruning' | 'spraying' | 'flowering' | 'fruit_development';

interface ActivitiesPageProps {
  fixedMode?: ActivityModuleMode;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function resolveModuleMode(
  fixedMode?: ActivityModuleMode,
  searchQuery?: string,
): ActivityModuleMode | 'watering' | 'pruning' {
  if (fixedMode) return fixedMode;
  const params = new URLSearchParams(searchQuery ?? '');
  const t = params.get('type');
  if (t === 'watering') return 'watering';
  if (t === 'pruning') return 'pruning';
  if (t === 'spraying') return 'spraying';
  if (t === 'flowering_fruit' || t === 'flowering' || t === 'fruit_development') {
    return 'flowering_fruit';
  }
  return 'fertilization';
}

function resolvePetaniKind(searchQuery?: string): ActivityKind {
  const params = new URLSearchParams(searchQuery ?? '');
  const t = params.get('type');
  if (
    t === 'watering' ||
    t === 'fertilization' ||
    t === 'pruning' ||
    t === 'spraying' ||
    t === 'flowering' ||
    t === 'fruit_development'
  ) {
    return t;
  }
  if (t === 'flowering_fruit') return 'flowering';
  return 'watering';
}

function supportsCareTarget(kind: ActivityKind): boolean {
  return kind === 'watering' || kind === 'fertilization' || kind === 'pruning';
}

function resolveFloweringSubkind(
  searchQuery?: string,
): 'flowering' | 'fruit_development' {
  const params = new URLSearchParams(searchQuery ?? '');
  const stage = params.get('stage') || params.get('type');
  return stage === 'fruit_development' ? 'fruit_development' : 'flowering';
}

const KIND_LABELS: Record<ActivityKind, string> = {
  watering: 'Penyiraman',
  fertilization: 'Pemupukan',
  pruning: 'Pruning',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan Buah',
};

const PETANI_ACTIVITY_TABS: Array<{ kind: ActivityKind; label: string }> = [
  { kind: 'watering', label: 'Penyiraman' },
  { kind: 'fertilization', label: 'Pemupukan' },
  { kind: 'pruning', label: 'Pruning' },
  { kind: 'spraying', label: 'Penyemprotan' },
  { kind: 'flowering', label: 'Pembungaan' },
  { kind: 'fruit_development', label: 'Perkembangan Buah' },
];

const ADMIN_ACTIVITY_TABS: Array<{ kind: ActivityKind; label: string; path: string }> = [
  { kind: 'fertilization', label: 'Pemupukan', path: `${ROUTES.activities}?type=fertilization` },
  { kind: 'watering', label: 'Penyiraman', path: `${ROUTES.activities}?type=watering` },
  { kind: 'pruning', label: 'Pemangkasan', path: `${ROUTES.activities}?type=pruning` },
  { kind: 'spraying', label: 'Penyemprotan', path: `${ROUTES.activities}?type=spraying` },
  { kind: 'flowering', label: 'Pembungaan', path: `${ROUTES.activities}?type=flowering` },
  {
    kind: 'fruit_development',
    label: 'Perkembangan Buah',
    path: `${ROUTES.activities}?type=fruit_development`,
  },
];

function defaultDateInputValue(): string {
  // Align default date with server UTC `before_or_equal:now` validation across timezones (e.g. WIB 00:00-06:59).
  return new Date().toISOString().slice(0, 10);
}

export function ActivitiesPage({
  fixedMode,
  searchQuery,
  onNavigate,
}: ActivitiesPageProps) {
  const { roles, permissions } = useAuth();
  const canRecord = roles.includes('super_admin') || permissions.includes('activities.record');
  const isPetaniCareDashboard = roles.includes('petani') && !fixedMode;

  const moduleMode = resolveModuleMode(fixedMode, searchQuery);
  const [selectedPetaniKind, setSelectedPetaniKind] = useState<ActivityKind>(() =>
    resolvePetaniKind(searchQuery),
  );
  const [floweringSubkind, setFloweringSubkind] = useState<'flowering' | 'fruit_development'>(() =>
    resolveFloweringSubkind(searchQuery),
  );

  useEffect(() => {
    if (isPetaniCareDashboard) {
      setSelectedPetaniKind(resolvePetaniKind(searchQuery));
      const params = new URLSearchParams(searchQuery ?? '');
      const gardenParam = params.get('garden_id');
      if (gardenParam) setFilterGardenId(gardenParam);
    } else if (moduleMode === 'flowering_fruit') {
      setFloweringSubkind(resolveFloweringSubkind(searchQuery));
    }
  }, [isPetaniCareDashboard, moduleMode, searchQuery]);

  const activeKind: ActivityKind = isPetaniCareDashboard
    ? selectedPetaniKind
    : moduleMode === 'watering'
      ? 'watering'
      : moduleMode === 'pruning'
        ? 'pruning'
        : moduleMode === 'fertilization'
          ? 'fertilization'
          : moduleMode === 'spraying'
            ? 'spraying'
            : floweringSubkind;

  const usesCareApi = isPetaniCareDashboard
    ? supportsCareTarget(activeKind)
    : activeKind === 'watering' || activeKind === 'pruning';

  const [items, setItems] = useState<ActivityRecordItem[]>([]);
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [trees, setTrees] = useState<TreeItem[]>([]);
  const [products, setProducts] = useState<AgriculturalProductItem[]>([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [filterGardenId, setFilterGardenId] = useState(
    () => new URLSearchParams(searchQuery ?? '').get('garden_id') ?? '',
  );
  const [filterTargetType, setFilterTargetType] = useState('');
  const [activitySearch, setActivitySearch] = useState('');
  const [appliedActivitySearch, setAppliedActivitySearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showAdminFilters, setShowAdminFilters] = useState(false);
  const [showPetaniFilters, setShowPetaniFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);

  // Append-only form aligned with exact API request contracts
  const [showForm, setShowForm] = useState(false);
  const [formKind, setFormKind] = useState<ActivityKind>(() =>
    isPetaniCareDashboard ? resolvePetaniKind(searchQuery) : 'fertilization',
  );
  const [targetType, setTargetType] = useState<'tree' | 'garden'>('tree');
  const [formGardenId, setFormGardenId] = useState('');
  const [treeId, setTreeId] = useState('');
  const [date, setDate] = useState(defaultDateInputValue);
  const [isNarrowViewport, setIsNarrowViewport] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 760px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 760px)');
    const onChange = (ev: MediaQueryListEvent) => setIsNarrowViewport(ev.matches);
    setIsNarrowViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const [fertMethod, setFertMethod] = useState('tabur');
  const [sprayMethod, setSprayMethod] = useState('kabut_daun');
  const [wateringMethod, setWateringMethod] = useState('manual');
  const [wateringAmount, setWateringAmount] = useState('');
  const [pruningMethod, setPruningMethod] = useState('sanitasi');
  const [dosageNotes, setDosageNotes] = useState('');
  const [floweringStatus, setFloweringStatus] = useState('mulai');
  const [flowerCount, setFlowerCount] = useState('');
  const [devStage, setDevStage] = useState('pentil');
  const [fruitCount, setFruitCount] = useState('');
  const [notes, setNotes] = useState('');
  const [productRows, setProductRows] = useState<
    Array<{ product_id: string; quantity: string; unit: string }>
  >([{ product_id: '', quantity: '', unit: 'gram' }]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = setTimeout(() => setAppliedActivitySearch(activitySearch.trim()), 250);
    return () => clearTimeout(timer);
  }, [activitySearch]);

  useEffect(() => {
    setPage(1);
  }, [activeKind, filterGardenId, filterTargetType, fromDate, toDate, appliedActivitySearch]);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      apiClient.gardens({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.trees({ per_page: 100 }, controller.signal).catch(() => null),
      apiClient.products({ is_active: 'true', per_page: 100 }, controller.signal).catch(() => null),
    ]).then(([gRes, tRes, pRes]) => {
      if (!controller.signal.aborted) {
        setGardens(gRes?.items ?? []);
        setTrees(tRes?.items ?? []);
        setProducts(pRes?.items ?? []);
      }
    });
    return () => controller.abort();
  }, []);

  const loadRecords = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        if (fromDate && toDate && fromDate > toDate) {
          setError('Tanggal awal tidak boleh melewati tanggal akhir.');
          setItems([]);
          return;
        }
        const params = usesCareApi
          ? {
              garden_id: filterGardenId || undefined,
              target_type: filterTargetType || undefined,
              search: appliedActivitySearch || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
              activity_type: activeKind,
              page,
              per_page: 25,
            }
          : {
              garden_id: filterGardenId || undefined,
              from_date: fromDate || undefined,
              to_date: toDate || undefined,
              page,
              per_page: 25,
            };
        const res = usesCareApi
          ? await apiClient.careActivities(params, signal)
          : await apiClient.activities(activeKind as Exclude<ActivityKind, 'watering' | 'pruning'>, params, signal);
        if (!signal?.aborted) {
          setItems(res?.items ?? []);
          if (res?.pagination) setPagination({
            current_page: res.pagination.current_page,
            last_page: res.pagination.last_page,
            total: res.pagination.total,
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat riwayat aktivitas.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeKind, appliedActivitySearch, filterGardenId, filterTargetType, fromDate, toDate, usesCareApi, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadRecords(controller.signal);
    return () => controller.abort();
  }, [loadRecords]);

  const effectiveFormKind: ActivityKind = isPetaniCareDashboard ? formKind : activeKind;
  const formUsesCareApi = isPetaniCareDashboard
    ? supportsCareTarget(effectiveFormKind)
    : effectiveFormKind === 'watering' || effectiveFormKind === 'pruning';

  const selectableTrees = formGardenId
    ? trees.filter((t) => t.garden_id === formGardenId)
    : trees;

  function clearFieldError(key: string) {
    setFieldErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  }

  function handlePetaniTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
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

  function focusNewlyCreatedRow() {
    if (!lastCreatedId) return;
    const el = document.querySelector<HTMLElement>(`[data-record-id="${lastCreatedId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus?.();
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    let firstInvalidId: string | null = null;
    const flagError = (key: string, controlId: string, msg: string) => {
      nextErrors[key] = msg;
      if (!firstInvalidId) firstInvalidId = controlId;
    };

    const effectiveTarget: 'tree' | 'garden' = formUsesCareApi ? targetType : 'tree';

    if (isPetaniCareDashboard && !formGardenId) {
      flagError('garden', 'ac-garden', 'Pilih kebun terlebih dahulu.');
    } else if (formUsesCareApi && effectiveTarget === 'garden' && !formGardenId) {
      flagError('garden', 'ac-garden', 'Pilih kebun terlebih dahulu.');
    }

    if (effectiveTarget === 'tree' && !treeId) {
      flagError('tree', 'ac-tree', 'Pilih pohon target terlebih dahulu.');
    }

    if (!date) {
      flagError('date', 'ac-date', 'Tanggal kegiatan wajib diisi.');
    }

    if (effectiveFormKind === 'watering' && wateringAmount.trim()) {
      const vol = Number(wateringAmount);
      if (!Number.isFinite(vol) || vol <= 0) {
        flagError('wateringAmount', 'ac-water-amount', 'Volume air harus lebih dari 0 liter.');
      }
    }

    if (effectiveFormKind === 'fertilization' || effectiveFormKind === 'spraying') {
      const validItems = productRows.filter((r) => r.product_id && Number(r.quantity) > 0);
      if (validItems.length === 0) {
        flagError(
          'products',
          'ac-prod-0',
          'Pilih minimal satu produk aktif dan isi jumlah dosis lebih dari 0.',
        );
      }
    }

    if (effectiveFormKind === 'flowering' && flowerCount.trim()) {
      const n = Number(flowerCount);
      if (!Number.isInteger(n) || n < 0) {
        flagError('flowerCount', 'ac-fcount', 'Jumlah bunga harus bilangan bulat >= 0.');
      }
    }

    if (effectiveFormKind === 'fruit_development' && fruitCount.trim()) {
      const n = Number(fruitCount);
      if (!Number.isInteger(n) || n < 0) {
        flagError('fruitCount', 'ac-frcount', 'Jumlah buah harus bilangan bulat >= 0.');
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError(
        Object.values(nextErrors)[0] || 'Periksa kembali isian yang ditandai di bawah.',
      );
      if (firstInvalidId) {
        window.requestAnimationFrame(() => document.getElementById(firstInvalidId!)?.focus());
      }
      return;
    }

    setSaving(true);
    setFormError(null);
    setFieldErrors({});
    try {
      let createdRecordId: string | null = null;
      if (formUsesCareApi) {
        const payload: Record<string, unknown> = {
          activity_type: effectiveFormKind,
          target_type: effectiveTarget,
          garden_id:
            effectiveTarget === 'tree'
              ? formGardenId || trees.find((tree) => tree.id === treeId)?.garden_id
              : formGardenId,
          tree_id: effectiveTarget === 'tree' ? treeId : undefined,
          activity_date: date,
          notes: notes.trim() || undefined,
        };
        if (effectiveFormKind === 'watering') {
          payload.method = wateringMethod;
          payload.amount = wateringAmount.trim() ? Number(wateringAmount) : undefined;
          payload.unit = wateringAmount.trim() ? 'liter' : undefined;
        } else if (effectiveFormKind === 'pruning') {
          payload.method = pruningMethod;
        } else {
          payload.method = fertMethod;
          payload.dosage_notes = dosageNotes.trim() || undefined;
          payload.items = productRows
            .filter((row) => row.product_id && Number(row.quantity) > 0)
            .map((row) => ({
              product_id: row.product_id,
              quantity: Number(row.quantity),
              unit: row.unit.trim() || 'gram',
            }));
        }
        const created = await apiClient.createCareActivity(payload);
        createdRecordId = created?.id ?? null;
      } else {
        const payload: Record<string, unknown> = {
          tree_id: treeId,
          notes: notes.trim() || undefined,
        };

        if (effectiveFormKind === 'fertilization') {
          payload.activity_date = date;
          payload.method = fertMethod;
          payload.dosage_notes = dosageNotes.trim() || undefined;
          payload.items = productRows
            .filter((r) => r.product_id && Number(r.quantity) > 0)
            .map((r) => ({
              product_id: r.product_id,
              quantity: Number(r.quantity),
              unit: r.unit.trim() || 'gram',
            }));
        } else if (effectiveFormKind === 'spraying') {
          payload.activity_date = date;
          payload.spraying_method = sprayMethod.trim() || undefined;
          payload.dosage_notes = dosageNotes.trim() || undefined;
          payload.items = productRows
            .filter((r) => r.product_id && Number(r.quantity) > 0)
            .map((r) => ({
              product_id: r.product_id,
              quantity: Number(r.quantity),
              unit: r.unit.trim() || 'ml',
            }));
        } else if (effectiveFormKind === 'flowering') {
          payload.flowering_date = date;
          payload.flowering_status = floweringStatus;
          if (flowerCount.trim()) {
            payload.flower_count = Number(flowerCount);
          }
        } else {
          payload.observation_date = date;
          payload.development_stage = devStage;
          if (fruitCount.trim()) {
            payload.fruit_count = Number(fruitCount);
          }
        }

        const created = await apiClient.createActivity(
          effectiveFormKind as Exclude<ActivityKind, 'watering' | 'pruning'>,
          payload,
        );
        createdRecordId = created?.id ?? null;
      }

      setShowForm(false);
      setNotes('');
      setDosageNotes('');
      setWateringAmount('');
      setFlowerCount('');
      setFruitCount('');
      setLastCreatedId(createdRecordId);
      setFeedback(
        `Catatan ${KIND_LABELS[effectiveFormKind].toLowerCase()} baru berhasil disimpan ke riwayat.`,
      );
      if (isPetaniCareDashboard && selectedPetaniKind !== effectiveFormKind) {
        setSelectedPetaniKind(effectiveFormKind);
        onNavigate(`${ROUTES.activities}?type=${effectiveFormKind}`);
      } else {
        void loadRecords();
      }
    } catch (err) {
      if (err instanceof ApiError && err.validationErrors) {
        const mapped: Record<string, string> = {};
        if (err.validationErrors.garden_id?.[0]) mapped.garden = err.validationErrors.garden_id[0];
        if (err.validationErrors.tree_id?.[0]) mapped.tree = err.validationErrors.tree_id[0];
        if (
          err.validationErrors.activity_date?.[0] ||
          err.validationErrors.flowering_date?.[0] ||
          err.validationErrors.observation_date?.[0]
        ) {
          mapped.date =
            err.validationErrors.activity_date?.[0] ||
            err.validationErrors.flowering_date?.[0] ||
            err.validationErrors.observation_date?.[0] ||
            '';
        }
        if (err.validationErrors.items?.[0]) mapped.products = err.validationErrors.items[0];
        if (err.validationErrors.amount?.[0]) mapped.wateringAmount = err.validationErrors.amount[0];
        setFieldErrors(mapped);
      }
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan catatan aktivitas.');
    } finally {
      setSaving(false);
    }
  }

  const activeNavKey = 'activities';

  const pageTitle = isPetaniCareDashboard ? 'Aktivitas/Perawatan' : 'Aktivitas';

  const pageSubtitle = isPetaniCareDashboard
    ? 'Kelola penyiraman, pemupukan, pruning, penyemprotan, pembungaan, dan perkembangan buah dalam satu tempat.'
    : 'Pencatatan dan riwayat aktivitas kebun serta pohon durian dalam satu ruang kerja.';

  const createButtonLabel = isPetaniCareDashboard ? 'Tambah aktivitas' : `Tambah ${KIND_LABELS[activeKind]}`;

  const petaniActiveFilterCount =
    (filterGardenId ? 1 : 0) +
    (usesCareApi && filterTargetType ? 1 : 0) +
    (fromDate ? 1 : 0) +
    (toDate ? 1 : 0) +
    (usesCareApi && activitySearch.trim() ? 1 : 0);

  return (
    <AdminLayout
      activePage={activeNavKey}
      breadcrumbTitle={pageTitle}
      onNavigate={onNavigate}
    >
      <section className="card">
        {!isPetaniCareDashboard && (
          <nav
            className="tab-strip tab-strip--scroll"
            aria-label="Jenis aktivitas"
            style={{ marginBottom: 14 }}
          >
            {ADMIN_ACTIVITY_TABS.map((t) => {
              const isCurrent = activeKind === t.kind;
              return (
                <a
                  key={t.kind}
                  href={t.path}
                  className={isCurrent ? 'tab-btn is-active' : 'tab-btn'}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    setPage(1);
                    onNavigate(t.path);
                  }}
                >
                  {t.label}
                </a>
              );
            })}
          </nav>
        )}

        {isPetaniCareDashboard && (
          <div
            className="tab-strip tab-strip--scroll"
            role="tablist"
            aria-label="Jenis aktivitas perawatan"
            style={{ marginTop: 0, marginBottom: 14 }}
            onKeyDown={handlePetaniTabKeyDown}
          >
            {PETANI_ACTIVITY_TABS.map((tabItem) => {
              const isSelected = selectedPetaniKind === tabItem.kind;
              return (
                <button
                  key={tabItem.kind}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={isSelected ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => {
                    setSelectedPetaniKind(tabItem.kind);
                    setPage(1);
                    onNavigate(
                      filterGardenId
                        ? `${ROUTES.activities}?type=${tabItem.kind}&garden_id=${encodeURIComponent(filterGardenId)}`
                        : `${ROUTES.activities}?type=${tabItem.kind}`,
                    );
                  }}
                >
                  {tabItem.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="page-header-row">
          <div>
            <h1 className="page-title">{pageTitle}</h1>
            <p className="text-body text-secondary">{pageSubtitle}</p>
          </div>
          <div className="page-header-actions">
            {isPetaniCareDashboard && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showPetaniFilters}
                aria-controls="petani-activity-filter-panel"
                onClick={() => setShowPetaniFilters((prev) => !prev)}
              >
                Filter riwayat{petaniActiveFilterCount > 0 ? ` (${petaniActiveFilterCount})` : ''}
              </button>
            )}
            {canRecord && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFormError(null);
                  setFieldErrors({});
                  setFormKind(activeKind);
                  setTargetType('tree');
                  const initialGarden = filterGardenId || (gardens.length === 1 ? gardens[0].id : '');
                  setFormGardenId(initialGarden);
                  const initialTrees = initialGarden
                    ? trees.filter((tree) => tree.garden_id === initialGarden)
                    : trees;
                  setTreeId(initialTrees.length === 1 ? initialTrees[0].id : '');
                  setProductRows([
                    {
                      product_id: '',
                      quantity: '',
                      unit: activeKind === 'spraying' ? 'ml' : 'gram',
                    },
                  ]);
                  setShowForm(true);
                }}
              >
                {createButtonLabel}
              </button>
            )}
          </div>
        </div>

        {!isPetaniCareDashboard && (
          <search
            className="page-header-actions"
            style={{ justifyContent: 'flex-start', marginTop: 14 }}
          >
            {usesCareApi && (
              <input
                type="search"
                aria-label="Cari kebun atau pohon pada riwayat aktivitas"
                className="field-input search-input"
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
                placeholder="Cari nama kebun atau pohon…"
              />
            )}
            <button
              type="button"
              className="btn btn-secondary"
              aria-expanded={showAdminFilters}
              aria-controls="admin-activity-filter-panel"
              onClick={() => setShowAdminFilters((prev) => !prev)}
            >
              Filter
              {(filterGardenId ? 1 : 0) +
                (usesCareApi && filterTargetType ? 1 : 0) +
                (fromDate ? 1 : 0) +
                (toDate ? 1 : 0) >
              0
                ? ` (${
                    (filterGardenId ? 1 : 0) +
                    (usesCareApi && filterTargetType ? 1 : 0) +
                    (fromDate ? 1 : 0) +
                    (toDate ? 1 : 0)
                  })`
                : ''}
            </button>
          </search>
        )}

        {!isPetaniCareDashboard && showAdminFilters && (
          <div
            id="admin-activity-filter-panel"
            className="filter-panel"
            role="region"
            aria-label="Filter aktivitas"
            style={{ marginTop: 12 }}
          >
            <div className="field">
              <label htmlFor="act-filter-garden" className="field-label">
                Kebun
              </label>
              <select
                id="act-filter-garden"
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
            {usesCareApi && (
              <div className="field">
                <label htmlFor="act-filter-target" className="field-label">
                  Dicatat Untuk
                </label>
                <select
                  id="act-filter-target"
                  className="field-input"
                  value={filterTargetType}
                  onChange={(e) => setFilterTargetType(e.target.value)}
                >
                  <option value="">Pohon dan Kebun</option>
                  <option value="tree">Per Pohon</option>
                  <option value="garden">Per Kebun</option>
                </select>
              </div>
            )}
            <div className="field">
              <label htmlFor="act-filter-from" className="field-label">
                Dari Tanggal
              </label>
              <input
                id="act-filter-from"
                type="date"
                className="field-input"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="act-filter-to" className="field-label">
                Sampai Tanggal
              </label>
              <input
                id="act-filter-to"
                type="date"
                className="field-input"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', flexDirection: 'row', gap: 8 }}
            >
              <button
                type="button"
                className="btn btn-outline btn-compact"
                disabled={
                  !filterGardenId &&
                  !(usesCareApi && filterTargetType) &&
                  !fromDate &&
                  !toDate
                }
                onClick={() => {
                  setFilterGardenId('');
                  setFilterTargetType('');
                  setFromDate('');
                  setToDate('');
                }}
              >
                Reset filter
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => setShowAdminFilters(false)}
              >
                Tutup
              </button>
            </div>
          </div>
        )}

        {!isPetaniCareDashboard &&
          (filterGardenId || (usesCareApi && filterTargetType) || fromDate || toDate) && (
            <div className="active-chips-row" aria-label="Filter aktif">
              {filterGardenId && (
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
              )}
              {usesCareApi && filterTargetType && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => setFilterTargetType('')}
                >
                  <span>
                    Sasaran: {filterTargetType === 'garden' ? 'Per Kebun' : 'Per Pohon'}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {fromDate && (
                <button type="button" className="filter-chip" onClick={() => setFromDate('')}>
                  <span>Dari: {formatDateId(fromDate)}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {toDate && (
                <button type="button" className="filter-chip" onClick={() => setToDate('')}>
                  <span>Sampai: {formatDateId(toDate)}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          )}

        {isPetaniCareDashboard && showPetaniFilters && (
          <section
            id="petani-activity-filter-panel"
            className="activity-filter-panel"
            aria-label="Filter riwayat aktivitas"
          >
            <div className="activity-filter-heading">
              <div>
                <strong>Filter riwayat</strong>
                <span className="text-sm text-secondary">
                  Persempit catatan berdasarkan kebun{usesCareApi ? ', sasaran,' : ''} atau rentang
                  tanggal.
                </span>
              </div>
              {petaniActiveFilterCount > 0 && (
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => {
                    setFilterGardenId('');
                    setFilterTargetType('');
                    setFromDate('');
                    setToDate('');
                    setActivitySearch('');
                    setAppliedActivitySearch('');
                  }}
                >
                  Reset filter
                </button>
              )}
            </div>
            <div className="activity-filter-grid">
              <label className="field">
                <span className="field-label">Kebun</span>
                <select
                  className="field-input"
                  value={filterGardenId}
                  onChange={(e) => setFilterGardenId(e.target.value)}
                >
                  <option value="">Semua kebun</option>
                  {gardens.map((garden) => (
                    <option key={garden.id} value={garden.id}>
                      {garden.name}
                    </option>
                  ))}
                </select>
              </label>
              {usesCareApi && (
                <label className="field">
                  <span className="field-label">Dicatat untuk</span>
                  <select
                    className="field-input"
                    value={filterTargetType}
                    onChange={(e) => setFilterTargetType(e.target.value)}
                  >
                    <option value="">Pohon dan kebun</option>
                    <option value="tree">Per pohon</option>
                    <option value="garden">Per kebun</option>
                  </select>
                </label>
              )}
              <label className="field">
                <span className="field-label">Dari tanggal</span>
                <input
                  type="date"
                  className="field-input"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </label>
              <label className="field">
                <span className="field-label">Sampai tanggal</span>
                <input
                  type="date"
                  className="field-input"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </label>
              {usesCareApi && (
                <label className="field activity-filter-search">
                  <span className="field-label">Cari kebun atau pohon</span>
                  <input
                    type="search"
                    className="field-input"
                    value={activitySearch}
                    onChange={(e) => setActivitySearch(e.target.value)}
                    placeholder="Nama kebun atau nama pohon"
                  />
                </label>
              )}
            </div>
          </section>
        )}

        {isPetaniCareDashboard && petaniActiveFilterCount > 0 && (
          <div className="active-chips-row" aria-label="Filter riwayat aktif">
            {filterGardenId && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterGardenId('')}
              >
                <span>
                  Kebun: {gardens.find((g) => g.id === filterGardenId)?.name ?? 'Terpilih'}
                </span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {usesCareApi && filterTargetType && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => setFilterTargetType('')}
              >
                <span>Sasaran: {filterTargetType === 'garden' ? 'Per kebun' : 'Per pohon'}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {fromDate && (
              <button type="button" className="filter-chip" onClick={() => setFromDate('')}>
                <span>Dari: {formatDateId(fromDate)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {toDate && (
              <button type="button" className="filter-chip" onClick={() => setToDate('')}>
                <span>Sampai: {formatDateId(toDate)}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {usesCareApi && activitySearch.trim() && (
              <button
                type="button"
                className="filter-chip"
                onClick={() => {
                  setActivitySearch('');
                  setAppliedActivitySearch('');
                }}
              >
                <span>Cari: {activitySearch.trim()}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setFilterGardenId('');
                setFilterTargetType('');
                setFromDate('');
                setToDate('');
                setActivitySearch('');
                setAppliedActivitySearch('');
              }}
            >
              Reset filter
            </button>
          </div>
        )}

        {/* Only Pembungaan & Perkembangan Buah exposes internal 2-section switcher for Petani */}
        {isPetaniCareDashboard && moduleMode === 'flowering_fruit' && (
          <div
            className="tab-strip"
            role="tablist"
            aria-label="Bagian pembungaan dan perkembangan buah"
          >
            <button
              type="button"
              role="tab"
              aria-selected={floweringSubkind === 'flowering'}
              className={floweringSubkind === 'flowering' ? 'tab-btn is-active' : 'tab-btn'}
              onClick={() => {
                setFloweringSubkind('flowering');
                onNavigate(`${ROUTES.activityFloweringFruit}?stage=flowering`);
              }}
            >
              Pembungaan
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={floweringSubkind === 'fruit_development'}
              className={
                floweringSubkind === 'fruit_development' ? 'tab-btn is-active' : 'tab-btn'
              }
              onClick={() => {
                setFloweringSubkind('fruit_development');
                onNavigate(`${ROUTES.activityFloweringFruit}?stage=fruit_development`);
              }}
            >
              Perkembangan Buah
            </button>
          </div>
        )}

        {feedback && (
          <div
            className="alert-box alert-box--info"
            role="status"
            style={{
              marginTop: 16,
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="alert-icon" aria-hidden="true">✓</span>
              <span>{feedback}</span>
            </div>
            {lastCreatedId && (
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={focusNewlyCreatedRow}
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
            style={{
              marginTop: 16,
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span className="alert-icon" aria-hidden="true">!</span>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadRecords()}
            >
              Coba lagi
            </button>
          </div>
        )}

        <div className="activity-history-heading">
          <div>
            <h2 className="panel-heading">Riwayat {KIND_LABELS[activeKind]}</h2>
            <span className="text-sm text-secondary">{formatNumberId(pagination.total)} catatan</span>
          </div>
        </div>

        {loading ? (
          <p className="text-body text-secondary" style={{ marginTop: 20 }}>
            Memuat riwayat {KIND_LABELS[activeKind].toLowerCase()}…
          </p>
        ) : items.length === 0 ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Belum ada catatan {KIND_LABELS[activeKind].toLowerCase()}</strong>
            <p>
              {filterGardenId || filterTargetType || fromDate || toDate || appliedActivitySearch
                ? 'Coba ubah atau bersihkan filter untuk melihat catatan lainnya.'
                : 'Catatan baru yang ditambahkan akan muncul secara kronologis di sini.'}
            </p>
          </div>
        ) : isPetaniCareDashboard && isNarrowViewport ? (
          <div
            className="territory-mobile-list"
            style={{ display: 'grid', marginTop: 18 }}
            aria-label={`Daftar riwayat ${KIND_LABELS[activeKind].toLowerCase()}`}
          >
            {items.map((rec) => {
              const recDate = rec.activity_date || rec.flowering_date || rec.observation_date;
              const gardenName =
                rec.garden?.name || rec.tree?.garden_name || rec.tree?.garden?.name;
              const targetHeading =
                rec.target_type === 'garden'
                  ? gardenName || 'Kebun'
                  : rec.tree?.tree_name || rec.tree?.tree_code || 'Pohon';
              const targetSub =
                rec.target_type === 'garden'
                  ? 'Per kebun'
                  : gardenName
                    ? `${gardenName} · Per pohon`
                    : 'Per pohon';
              return (
                <article
                  key={rec.id}
                  data-record-id={rec.id}
                  className={
                    rec.id === lastCreatedId
                      ? 'garden-mobile-card row-just-created'
                      : 'garden-mobile-card'
                  }
                >
                  <div className="garden-mobile-head">
                    <div>
                      <h3 className="garden-mobile-title">{targetHeading}</h3>
                      <p className="text-sm text-secondary" style={{ margin: 0 }}>
                        {recDate ? formatDateId(recDate) : '-'} · {targetSub}
                      </p>
                    </div>
                    <span className="status-badge">
                      <span>{KIND_LABELS[activeKind]}</span>
                    </span>
                  </div>
                  <p className="text-sm" style={{ margin: 0 }}>
                    {rec.method_label ||
                      rec.spraying_method ||
                      rec.method ||
                      rec.flowering_status_label ||
                      rec.development_stage_label ||
                      KIND_LABELS[activeKind]}
                    {rec.notes ? ` · ${rec.notes}` : ''}
                  </p>
                  <div className="text-sm text-secondary">
                    Petugas: {rec.recorder?.name ?? 'Belum tercatat'}
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div
            className="table-wrap"
            tabIndex={0}
            role="region"
            aria-label={`Tabel riwayat ${KIND_LABELS[activeKind].toLowerCase()}`}
            style={{ marginTop: 20 }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Tanggal</th>
                  <th scope="col">{usesCareApi ? 'Sasaran Perawatan' : 'Pohon & Kebun'}</th>
                  <th scope="col">Rincian Kegiatan</th>
                  <th scope="col">Petugas</th>
                  <th scope="col">Catatan</th>
                </tr>
              </thead>
              <tbody>
                {items.map((rec) => {
                  const recDate =
                    rec.activity_date || rec.flowering_date || rec.observation_date;
                  const gardenName =
                    rec.garden?.name || rec.tree?.garden_name || rec.tree?.garden?.name;
                  let detailText = '-';
                  if (activeKind === 'watering') {
                    detailText = `${rec.method || 'Penyiraman'}${rec.amount != null ? ` • ${formatDecimalId(rec.amount)} ${rec.unit || 'liter'}` : ''}`;
                  } else if (activeKind === 'pruning') {
                    detailText = rec.method || 'Pruning';
                  } else if (activeKind === 'fertilization') {
                    const itemsText = (rec.items ?? [])
                      .map(
                        (i) =>
                          `${i.product_name || 'Produk'} (${formatDecimalId(i.quantity ?? 0)} ${
                            i.unit || ''
                          })`,
                      )
                      .join(', ');
                    detailText = `${rec.method_label || rec.method || 'Pemupukan'}${
                      itemsText ? ` • ${itemsText}` : ''
                    }`;
                  } else if (activeKind === 'spraying') {
                    const itemsText = (rec.items ?? [])
                      .map(
                        (i) =>
                          `${i.product_name || 'Produk'} (${formatDecimalId(i.quantity ?? 0)} ${
                            i.unit || ''
                          })`,
                      )
                      .join(', ');
                    detailText = `${rec.spraying_method || 'Penyemprotan'}${
                      itemsText ? ` • ${itemsText}` : ''
                    }`;
                  } else if (activeKind === 'flowering') {
                    detailText = `${rec.flowering_status_label || rec.flowering_status || '-'}${
                      rec.flower_count != null ? ` (${rec.flower_count} bunga)` : ''
                    }`;
                  } else {
                    detailText = `${
                      rec.development_stage_label || rec.development_stage || '-'
                    }${rec.fruit_count != null ? ` (${rec.fruit_count} buah)` : ''}`;
                  }

                  return (
                    <tr
                      key={rec.id}
                      data-record-id={rec.id}
                      tabIndex={rec.id === lastCreatedId ? -1 : undefined}
                      className={rec.id === lastCreatedId ? 'row-just-created' : undefined}
                    >
                      <td className="tabular-nums">{recDate ? formatDateId(recDate) : '-'}</td>
                      <td>
                        {rec.target_type === 'garden' ? (
                          <>
                            {rec.garden_id ? (
                              <button
                                type="button"
                                className="table-primary-link"
                                onClick={() => onNavigate(ROUTES.gardenDetail(rec.garden_id!))}
                              >
                                {gardenName || 'Kebun'}
                              </button>
                            ) : (
                              <strong>{gardenName || 'Kebun'}</strong>
                            )}
                            <div className="text-sm text-secondary">Per kebun</div>
                          </>
                        ) : (
                          <>
                            {rec.tree_id ? (
                              <button
                                type="button"
                                className="table-primary-link"
                                onClick={() => onNavigate(ROUTES.treeDetail(rec.tree_id!))}
                              >
                                {rec.tree?.tree_name || rec.tree?.tree_code || '-'}
                              </button>
                            ) : (
                              <strong>{rec.tree?.tree_name || rec.tree?.tree_code || '-'}</strong>
                            )}
                            <div className="text-sm text-secondary">
                              {gardenName ? `${gardenName} · Per pohon` : 'Per pohon'}
                            </div>
                          </>
                        )}
                      </td>
                      <td>{detailText}</td>
                      <td>{rec.recorder?.name ?? 'Belum tercatat'}</td>
                      <td>{rec.notes || rec.dosage_notes || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {!loading && pagination.last_page > 1 && (
          <div className="pagination-bar">
            <span className="text-sm text-secondary">Halaman {pagination.current_page} dari {pagination.last_page}</span>
            <div className="row-actions">
              <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Sebelumnya</button>
              <button type="button" className="btn btn-secondary" disabled={page >= pagination.last_page} onClick={() => setPage((current) => Math.min(pagination.last_page, current + 1))}>Berikutnya</button>
            </div>
          </div>
        )}
      </section>

      <ModalDialog
        open={showForm}
        titleId="act-title"
        onClose={() => setShowForm(false)}
        busy={saving}
        wide
      >
        <h2 id="act-title">{createButtonLabel}</h2>
        <p className="text-sm text-secondary">
          Catatan disimpan sebagai histori baru pada jenis {KIND_LABELS[effectiveFormKind]} dan
          tidak menimpa riwayat lama.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="auth-form" noValidate>
          {isPetaniCareDashboard && (
            <div className="activity-step-block">
              <fieldset className="activity-target-fieldset">
                <legend className="activity-step-header">
                  <span className="activity-step-badge" aria-hidden="true">1</span>
                  <span>Pilih jenis aktivitas</span>
                </legend>
                <div className="activity-type-radio-grid">
                  {PETANI_ACTIVITY_TABS.map((opt) => (
                    <label key={opt.kind} className="activity-type-radio-pill">
                      <input
                        type="radio"
                        name="petani-activity-kind"
                        value={opt.kind}
                        checked={formKind === opt.kind}
                        disabled={saving}
                        onChange={() => {
                          setFormKind(opt.kind);
                          if (!supportsCareTarget(opt.kind)) {
                            setTargetType('tree');
                          }
                          setProductRows((prev) =>
                            prev.map((row) => ({
                              ...row,
                              unit: opt.kind === 'spraying' ? 'ml' : 'gram',
                            })),
                          );
                          setFormError(null);
                          setFieldErrors({});
                        }}
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {isPetaniCareDashboard ? (
            <div className="activity-step-block">
              <div className="activity-step-header">
                <span className="activity-step-badge" aria-hidden="true">2</span>
                <span>Pilih sasaran &amp; kebun</span>
              </div>

              {formUsesCareApi ? (
                <fieldset className="activity-target-fieldset">
                  <legend className="field-label">Aktivitas dicatat untuk</legend>
                  <div className="activity-target-options">
                    <label
                      className={
                        targetType === 'tree'
                          ? 'activity-target-option is-active'
                          : 'activity-target-option'
                      }
                    >
                      <input
                        type="radio"
                        name="activity-target-type"
                        value="tree"
                        checked={targetType === 'tree'}
                        onChange={() => {
                          setTargetType('tree');
                          const matchingTrees = formGardenId
                            ? trees.filter((tree) => tree.garden_id === formGardenId)
                            : [];
                          setTreeId(matchingTrees.length === 1 ? matchingTrees[0].id : '');
                          clearFieldError('tree');
                        }}
                      />
                      <span>
                        <strong>Per pohon</strong>
                        <small>Pilih kebun lalu satu pohon di dalamnya.</small>
                      </span>
                    </label>
                    <label
                      className={
                        targetType === 'garden'
                          ? 'activity-target-option is-active'
                          : 'activity-target-option'
                      }
                    >
                      <input
                        type="radio"
                        name="activity-target-type"
                        value="garden"
                        checked={targetType === 'garden'}
                        onChange={() => {
                          setTargetType('garden');
                          setTreeId('');
                          clearFieldError('tree');
                        }}
                      />
                      <span>
                        <strong>Per kebun</strong>
                        <small>Satu catatan berlaku untuk kebun yang dipilih.</small>
                      </span>
                    </label>
                  </div>
                </fieldset>
              ) : (
                <p className="text-sm text-secondary" style={{ margin: 0 }}>
                  {KIND_LABELS[effectiveFormKind]} dicatat <strong>per pohon</strong>. Pilih kebun
                  terlebih dahulu agar daftar pohon sesuai kebun asal.
                </p>
              )}

              <div className="form-grid-2">
                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="ac-garden" className="field-label">
                      Kebun
                    </label>
                    <span className="field-required">Wajib</span>
                  </div>
                  <select
                    id="ac-garden"
                    className="field-input"
                    value={formGardenId}
                    aria-invalid={Boolean(fieldErrors.garden)}
                    aria-describedby={fieldErrors.garden ? 'ac-garden-err' : undefined}
                    onChange={(e) => {
                      const nextGarden = e.target.value;
                      setFormGardenId(nextGarden);
                      const matching = nextGarden
                        ? trees.filter((t) => t.garden_id === nextGarden)
                        : [];
                      setTreeId(matching.length === 1 ? matching[0].id : '');
                      clearFieldError('garden');
                      clearFieldError('tree');
                    }}
                  >
                    <option value="">Pilih kebun</option>
                    {gardens.map((garden) => (
                      <option key={garden.id} value={garden.id}>
                        {garden.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.garden && (
                    <span id="ac-garden-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{fieldErrors.garden}</span>
                    </span>
                  )}
                </div>

                {(!formUsesCareApi || targetType === 'tree') && (
                  <div className="field">
                    <div className="field-label-row">
                      <label htmlFor="ac-tree" className="field-label">
                        Pohon
                      </label>
                      <span className="field-required">Wajib</span>
                    </div>
                    <select
                      id="ac-tree"
                      className="field-input"
                      value={treeId}
                      disabled={!formGardenId}
                      aria-invalid={Boolean(fieldErrors.tree)}
                      aria-describedby={fieldErrors.tree ? 'ac-tree-err' : undefined}
                      onChange={(e) => {
                        setTreeId(e.target.value);
                        clearFieldError('tree');
                      }}
                    >
                      <option value="">
                        {formGardenId
                          ? selectableTrees.length === 0
                            ? 'Belum ada pohon di kebun ini'
                            : 'Pilih pohon'
                          : 'Pilih kebun dahulu'}
                      </option>
                      {selectableTrees.map((tree) => (
                        <option key={tree.id} value={tree.id}>
                          {tree.tree_name || tree.tree_identity_number || tree.tree_code}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.tree && (
                      <span id="ac-tree-err" className="field-error">
                        <span aria-hidden="true">!</span>
                        <span>{fieldErrors.tree}</span>
                      </span>
                    )}
                  </div>
                )}

                <div className="field">
                  <div className="field-label-row">
                    <label htmlFor="ac-date" className="field-label">
                      Tanggal kegiatan
                    </label>
                    <span className="field-required">Wajib</span>
                  </div>
                  <input
                    id="ac-date"
                    type="date"
                    className="field-input"
                    value={date}
                    aria-invalid={Boolean(fieldErrors.date)}
                    aria-describedby={fieldErrors.date ? 'ac-date-err' : undefined}
                    onChange={(e) => {
                      setDate(e.target.value);
                      clearFieldError('date');
                    }}
                  />
                  {fieldErrors.date && (
                    <span id="ac-date-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{fieldErrors.date}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : formUsesCareApi ? (
            <>
              <fieldset className="activity-target-fieldset">
                <legend className="field-label">Aktivitas dicatat untuk</legend>
                <div className="activity-target-options">
                  <label className={targetType === 'tree' ? 'activity-target-option is-active' : 'activity-target-option'}>
                    <input type="radio" name="activity-target-type" value="tree" checked={targetType === 'tree'} onChange={() => {
                      setTargetType('tree');
                      const matchingTrees = formGardenId ? trees.filter((tree) => tree.garden_id === formGardenId) : [];
                      setTreeId(matchingTrees.length === 1 ? matchingTrees[0].id : '');
                    }} />
                    <span><strong>Per pohon</strong><small>Pilih satu pohon di dalam kebun.</small></span>
                  </label>
                  <label className={targetType === 'garden' ? 'activity-target-option is-active' : 'activity-target-option'}>
                    <input type="radio" name="activity-target-type" value="garden" checked={targetType === 'garden'} onChange={() => { setTargetType('garden'); setTreeId(''); }} />
                    <span><strong>Per kebun</strong><small>Catatan berlaku untuk kebun yang dipilih.</small></span>
                  </label>
                </div>
              </fieldset>
              <div className="form-grid-2">
                <label className="field">
                  <span className="field-label-row"><span className="field-label">Kebun</span><span className="field-required">Wajib</span></span>
                  <select id="ac-garden" className="field-input" value={formGardenId} required onChange={(e) => { setFormGardenId(e.target.value); setTreeId(''); }}>
                    <option value="">Pilih kebun</option>
                    {gardens.map((garden) => <option key={garden.id} value={garden.id}>{garden.name}</option>)}
                  </select>
                </label>
                {targetType === 'tree' && (
                  <label className="field">
                    <span className="field-label-row"><span className="field-label">Pohon</span><span className="field-required">Wajib</span></span>
                    <select id="ac-tree" className="field-input" value={treeId} required disabled={!formGardenId} onChange={(e) => setTreeId(e.target.value)}>
                      <option value="">{formGardenId ? 'Pilih pohon' : 'Pilih kebun dahulu'}</option>
                      {selectableTrees.map((tree) => <option key={tree.id} value={tree.id}>{tree.tree_name || tree.tree_identity_number || tree.tree_code}</option>)}
                    </select>
                  </label>
                )}
                <label className="field">
                  <span className="field-label-row"><span className="field-label">Tanggal kegiatan</span><span className="field-required">Wajib</span></span>
                  <input id="ac-date" type="date" className="field-input" value={date} required onChange={(e) => setDate(e.target.value)} />
                </label>
              </div>
            </>
          ) : (
            <div className="form-grid-2">
              <div className="field">
                <div className="field-label-row"><label htmlFor="ac-tree" className="field-label">Pohon Target</label><span className="field-required">Wajib</span></div>
                <select id="ac-tree" className="field-input" value={treeId} onChange={(e) => setTreeId(e.target.value)}>
                  <option value="">-- Pilih pohon --</option>
                  {selectableTrees.map((tree) => <option key={tree.id} value={tree.id}>{tree.tree_name || tree.tree_code} {tree.garden?.name ? `— ${tree.garden.name}` : ''}</option>)}
                </select>
              </div>
              <div className="field">
                <div className="field-label-row"><label htmlFor="ac-date" className="field-label">Tanggal Kegiatan</label><span className="field-required">Wajib</span></div>
                <input id="ac-date" type="date" className="field-input" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
            </div>
          )}

          <div className={isPetaniCareDashboard ? 'activity-step-block' : undefined} style={!isPetaniCareDashboard ? { display: 'grid', gap: 14 } : undefined}>
            {isPetaniCareDashboard && (
              <div className="activity-step-header">
                <span className="activity-step-badge" aria-hidden="true">3</span>
                <span>Rincian {KIND_LABELS[effectiveFormKind]}</span>
              </div>
            )}

            {effectiveFormKind === 'watering' && (
              <div className="form-grid-2">
                <label className="field">
                  <span className="field-label">Metode penyiraman</span>
                  <select className="field-input" value={wateringMethod} onChange={(e) => setWateringMethod(e.target.value)}>
                    <option value="manual">Manual</option><option value="drip">Irigasi tetes</option><option value="sprinkler">Sprinkler</option><option value="other">Lainnya</option>
                  </select>
                </label>
                <div className="field">
                  <label htmlFor="ac-water-amount" className="field-label">Volume air (opsional)</label>
                  <span className="activity-amount-input">
                    <input
                      id="ac-water-amount"
                      type="number"
                      min="0.001"
                      step="0.001"
                      className="field-input"
                      value={wateringAmount}
                      aria-invalid={Boolean(fieldErrors.wateringAmount)}
                      aria-describedby={fieldErrors.wateringAmount ? 'ac-water-err' : undefined}
                      onChange={(e) => {
                        setWateringAmount(e.target.value);
                        clearFieldError('wateringAmount');
                      }}
                      placeholder="Contoh: 20"
                    />
                    <span>liter</span>
                  </span>
                  {fieldErrors.wateringAmount && (
                    <span id="ac-water-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{fieldErrors.wateringAmount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {effectiveFormKind === 'pruning' && (
              <label className="field">
                <span className="field-label">Jenis pruning</span>
                <select className="field-input" value={pruningMethod} onChange={(e) => setPruningMethod(e.target.value)}>
                  <option value="sanitasi">Pemangkasan sanitasi</option><option value="bentuk">Pemangkasan bentuk</option><option value="produksi">Pemangkasan produksi</option><option value="lainnya">Lainnya</option>
                </select>
              </label>
            )}

            {effectiveFormKind === 'fertilization' && (
              <div className="field">
                <label htmlFor="ac-method" className="field-label">
                  Metode Pemupukan
                </label>
                <select
                  id="ac-method"
                  className="field-input"
                  value={fertMethod}
                  onChange={(e) => setFertMethod(e.target.value)}
                >
                  <option value="tabur">Tabur</option>
                  <option value="kocor">Kocor</option>
                  <option value="semprot_daun">Semprot Daun</option>
                  <option value="lainnya">Lainnya</option>
                </select>
              </div>
            )}

            {effectiveFormKind === 'spraying' && (
              <div className="field">
                <label htmlFor="ac-smethod" className="field-label">
                  Metode Penyemprotan
                </label>
                <input
                  id="ac-smethod"
                  type="text"
                  className="field-input"
                  value={sprayMethod}
                  onChange={(e) => setSprayMethod(e.target.value)}
                  placeholder="Contoh: Kabut daun / batang"
                />
              </div>
            )}

            {(effectiveFormKind === 'fertilization' || effectiveFormKind === 'spraying') && (
              <div className="field">
                <div className="field-label-row">
                  <span className="field-label">Produk &amp; Dosis</span>
                  <button
                    type="button"
                    className="text-link-btn"
                    onClick={() =>
                      setProductRows((prev) => [
                        ...prev,
                        {
                          product_id: '',
                          quantity: '',
                          unit: effectiveFormKind === 'spraying' ? 'ml' : 'gram',
                        },
                      ])
                    }
                  >
                    + Tambah produk
                  </button>
                </div>
                {productRows.map((row, idx) => (
                  <div key={idx} className="product-row-3">
                    <select
                      id={idx === 0 ? 'ac-prod-0' : undefined}
                      aria-label={`Produk baris ${idx + 1}`}
                      className="field-input"
                      value={row.product_id}
                      aria-invalid={idx === 0 && Boolean(fieldErrors.products)}
                      aria-describedby={idx === 0 && fieldErrors.products ? 'ac-prod-err' : undefined}
                      onChange={(e) => {
                        const selectedProd = products.find((p) => p.id === e.target.value);
                        setProductRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? {
                                  ...r,
                                  product_id: e.target.value,
                                  unit: selectedProd?.unit || r.unit,
                                }
                              : r,
                          ),
                        );
                        clearFieldError('products');
                      }}
                    >
                      <option value="">-- Pilih produk --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <input
                      aria-label={`Jumlah dosis baris ${idx + 1}`}
                      type="number"
                      step="0.01"
                      min="0.01"
                      className="field-input"
                      placeholder="Jumlah"
                      value={row.quantity}
                      aria-invalid={idx === 0 && Boolean(fieldErrors.products)}
                      onChange={(e) => {
                        setProductRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, quantity: e.target.value } : r,
                          ),
                        );
                        clearFieldError('products');
                      }}
                    />
                    <input
                      aria-label={`Satuan dosis baris ${idx + 1}`}
                      type="text"
                      className="field-input"
                      placeholder="Satuan"
                      value={row.unit}
                      onChange={(e) =>
                        setProductRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r)),
                        )
                      }
                    />
                  </div>
                ))}
                {fieldErrors.products && (
                  <span id="ac-prod-err" className="field-error">
                    <span aria-hidden="true">!</span>
                    <span>{fieldErrors.products}</span>
                  </span>
                )}
              </div>
            )}

            {effectiveFormKind === 'flowering' && (
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="ac-fstatus" className="field-label">
                    Status Pembungaan
                  </label>
                  <select
                    id="ac-fstatus"
                    className="field-input"
                    value={floweringStatus}
                    onChange={(e) => setFloweringStatus(e.target.value)}
                  >
                    <option value="mulai">Mulai Berbunga</option>
                    <option value="berbunga">Berbunga Penuh</option>
                    <option value="selesai">Selesai Berbunga</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ac-fcount" className="field-label">
                    Jumlah Bunga (Opsional)
                  </label>
                  <input
                    id="ac-fcount"
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    value={flowerCount}
                    aria-invalid={Boolean(fieldErrors.flowerCount)}
                    aria-describedby={fieldErrors.flowerCount ? 'ac-fcount-err' : undefined}
                    onChange={(e) => {
                      setFlowerCount(e.target.value);
                      clearFieldError('flowerCount');
                    }}
                    placeholder="Contoh: 45"
                  />
                  {fieldErrors.flowerCount && (
                    <span id="ac-fcount-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{fieldErrors.flowerCount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            {effectiveFormKind === 'fruit_development' && (
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="ac-fstage" className="field-label">
                    Tahap Perkembangan Buah
                  </label>
                  <select
                    id="ac-fstage"
                    className="field-input"
                    value={devStage}
                    onChange={(e) => setDevStage(e.target.value)}
                  >
                    <option value="pentil">Pembentukan Bakal Buah / Pentil</option>
                    <option value="pembesaran">Pembesaran Buah</option>
                    <option value="pematangan">Pematangan</option>
                    <option value="siap_panen">Siap Panen</option>
                    <option value="lainnya">Lainnya</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="ac-frcount" className="field-label">
                    Jumlah Buah (Opsional)
                  </label>
                  <input
                    id="ac-frcount"
                    type="number"
                    min="0"
                    step="1"
                    className="field-input"
                    value={fruitCount}
                    aria-invalid={Boolean(fieldErrors.fruitCount)}
                    aria-describedby={fieldErrors.fruitCount ? 'ac-frcount-err' : undefined}
                    onChange={(e) => {
                      setFruitCount(e.target.value);
                      clearFieldError('fruitCount');
                    }}
                    placeholder="Contoh: 18"
                  />
                  {fieldErrors.fruitCount && (
                    <span id="ac-frcount-err" className="field-error">
                      <span aria-hidden="true">!</span>
                      <span>{fieldErrors.fruitCount}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="field">
              <label htmlFor="ac-notes" className="field-label">
                Catatan Lapangan (Opsional)
              </label>
              <input
                id="ac-notes"
                type="text"
                className="field-input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Menyimpan…' : 'Simpan catatan'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
