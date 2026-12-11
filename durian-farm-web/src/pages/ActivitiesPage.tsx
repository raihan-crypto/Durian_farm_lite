import { useCallback, useEffect, useState, type FormEvent } from 'react';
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
  pruning: 'Pemangkasan',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan Buah',
};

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

function localDateInputValue(): string {
  const current = new Date();
  const year = current.getFullYear();
  const month = String(current.getMonth() + 1).padStart(2, '0');
  const day = String(current.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
  const [selectedPetaniKind, setSelectedPetaniKind] = useState<'watering' | 'fertilization' | 'pruning'>('watering');
  const [floweringSubkind, setFloweringSubkind] = useState<'flowering' | 'fruit_development'>(() =>
    resolveFloweringSubkind(searchQuery),
  );

  useEffect(() => {
    if (moduleMode === 'flowering_fruit') {
      setFloweringSubkind(resolveFloweringSubkind(searchQuery));
    }
  }, [moduleMode, searchQuery]);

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

  const usesCareApi = isPetaniCareDashboard || activeKind === 'watering' || activeKind === 'pruning';

  const [items, setItems] = useState<ActivityRecordItem[]>([]);
  const [gardens, setGardens] = useState<GardenItem[]>([]);
  const [trees, setTrees] = useState<TreeItem[]>([]);
  const [products, setProducts] = useState<AgriculturalProductItem[]>([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);

  const [filterGardenId, setFilterGardenId] = useState('');
  const [filterTargetType, setFilterTargetType] = useState('');
  const [activitySearch, setActivitySearch] = useState('');
  const [appliedActivitySearch, setAppliedActivitySearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showAdminFilters, setShowAdminFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Append-only form aligned with exact API request contracts
  const [showForm, setShowForm] = useState(false);
  const [targetType, setTargetType] = useState<'tree' | 'garden'>('tree');
  const [formGardenId, setFormGardenId] = useState('');
  const [treeId, setTreeId] = useState('');
  const [date, setDate] = useState(localDateInputValue);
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
        const params = {
          garden_id: filterGardenId || undefined,
          target_type: filterTargetType || undefined,
          search: appliedActivitySearch || undefined,
          from_date: fromDate || undefined,
          to_date: toDate || undefined,
          activity_type: activeKind,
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

  const selectableTrees = formGardenId
    ? trees.filter((t) => t.garden_id === formGardenId)
    : trees;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (usesCareApi && targetType === 'garden' && !formGardenId) {
      setFormError('Pilih kebun terlebih dahulu.');
      return;
    }
    if ((!usesCareApi || targetType === 'tree') && !treeId) {
      setFormError('Pilih pohon target terlebih dahulu.');
      return;
    }

    if (activeKind === 'fertilization' || activeKind === 'spraying') {
      const validItems = productRows.filter((r) => r.product_id && Number(r.quantity) > 0);
      if (validItems.length === 0) {
        setFormError('Pilih minimal satu produk aktif dan isi jumlah dosis lebih dari 0.');
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    try {
      if (usesCareApi) {
        const payload: Record<string, unknown> = {
          activity_type: activeKind,
          target_type: targetType,
          garden_id: targetType === 'tree' ? trees.find((tree) => tree.id === treeId)?.garden_id : formGardenId,
          tree_id: targetType === 'tree' ? treeId : undefined,
          activity_date: date,
          notes: notes.trim() || undefined,
        };
        if (activeKind === 'watering') {
          payload.method = wateringMethod;
          payload.amount = wateringAmount.trim() ? Number(wateringAmount) : undefined;
          payload.unit = wateringAmount.trim() ? 'liter' : undefined;
        } else if (activeKind === 'pruning') {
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
        await apiClient.createCareActivity(payload);
        setShowForm(false);
        setNotes('');
        setDosageNotes('');
        setWateringAmount('');
        setFeedback(`Catatan ${KIND_LABELS[activeKind].toLowerCase()} berhasil disimpan.`);
        void loadRecords();
        return;
      }
      const payload: Record<string, unknown> = {
        tree_id: treeId,
        notes: notes.trim() || undefined,
      };

      if (activeKind === 'fertilization') {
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
      } else if (activeKind === 'spraying') {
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
      } else if (activeKind === 'flowering') {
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

      await apiClient.createActivity(
        activeKind as Exclude<ActivityKind, 'watering' | 'pruning'>,
        payload,
      );
      setShowForm(false);
      setNotes('');
      setDosageNotes('');
      setFlowerCount('');
      setFruitCount('');
      setFeedback(
        `Catatan ${KIND_LABELS[activeKind].toLowerCase()} baru tersimpan di histori tanpa menimpa data sebelumnya.`,
      );
      void loadRecords();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan catatan aktivitas.');
    } finally {
      setSaving(false);
    }
  }

  const activeNavKey = 'activities';

  const pageTitle = isPetaniCareDashboard ? 'Aktivitas/Perawatan' : 'Aktivitas';

  const pageSubtitle = isPetaniCareDashboard
    ? 'Catat penyiraman, pemupukan, dan pruning pada pohon atau seluruh kebun.'
    : 'Pencatatan dan riwayat aktivitas kebun serta pohon durian dalam satu ruang kerja.';

  const createButtonLabel = isPetaniCareDashboard ? 'Tambah aktivitas' : `Tambah ${KIND_LABELS[activeKind]}`;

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
        <div className="page-header-row">
          <div>
            <h1 className="page-title">{pageTitle}</h1>
            <p className="text-body text-secondary">{pageSubtitle}</p>
          </div>
          <div className="page-header-actions">
            {!isPetaniCareDashboard && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showAdminFilters}
                onClick={() => setShowAdminFilters((prev) => !prev)}
              >
                Filter
                {(filterGardenId ? 1 : 0) + (fromDate ? 1 : 0) + (toDate ? 1 : 0) > 0
                  ? ` (${(filterGardenId ? 1 : 0) + (fromDate ? 1 : 0) + (toDate ? 1 : 0)})`
                  : ''}
              </button>
            )}
            {canRecord && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setFormError(null);
                  setTargetType('tree');
                  const initialGarden = filterGardenId || (gardens.length === 1 ? gardens[0].id : '');
                  setFormGardenId(initialGarden);
                  const initialTrees = initialGarden ? trees.filter((tree) => tree.garden_id === initialGarden) : trees;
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

        {!isPetaniCareDashboard && showAdminFilters && (
          <div className="filter-panel" aria-label="Filter aktivitas">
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
            <div className="field" style={{ alignSelf: 'end' }}>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!filterGardenId && !fromDate && !toDate}
                onClick={() => {
                  setFilterGardenId('');
                  setFromDate('');
                  setToDate('');
                }}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {!isPetaniCareDashboard && (filterGardenId || fromDate || toDate) && (
          <div className="active-chips-row">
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
            {fromDate && (
              <button type="button" className="filter-chip" onClick={() => setFromDate('')}>
                <span>Dari: {fromDate}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            {toDate && (
              <button type="button" className="filter-chip" onClick={() => setToDate('')}>
                <span>Sampai: {toDate}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
          </div>
        )}

        {isPetaniCareDashboard && (
          <>
            <div className="activity-kind-tabs" role="group" aria-label="Jenis aktivitas perawatan">
              {(['watering', 'fertilization', 'pruning'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={selectedPetaniKind === kind}
                  className={selectedPetaniKind === kind ? 'activity-kind-tab is-active' : 'activity-kind-tab'}
                  onClick={() => setSelectedPetaniKind(kind)}
                >
                  {KIND_LABELS[kind]}
                </button>
              ))}
            </div>
            <section className="activity-filter-panel" aria-label="Filter riwayat aktivitas">
              <div className="activity-filter-heading">
                <div>
                  <strong>Filter riwayat</strong>
                  <span className="text-sm text-secondary">Persempit catatan berdasarkan kebun, sasaran, atau tanggal.</span>
                </div>
                {(filterGardenId || filterTargetType || fromDate || toDate || activitySearch) && (
                  <button type="button" className="text-link-btn" onClick={() => {
                    setFilterGardenId('');
                    setFilterTargetType('');
                    setFromDate('');
                    setToDate('');
                    setActivitySearch('');
                  }}>Bersihkan filter</button>
                )}
              </div>
              <div className="activity-filter-grid">
                <label className="field">
                  <span className="field-label">Kebun</span>
                  <select className="field-input" value={filterGardenId} onChange={(e) => setFilterGardenId(e.target.value)}>
                    <option value="">Semua kebun</option>
                    {gardens.map((garden) => <option key={garden.id} value={garden.id}>{garden.name}</option>)}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Dicatat untuk</span>
                  <select className="field-input" value={filterTargetType} onChange={(e) => setFilterTargetType(e.target.value)}>
                    <option value="">Pohon dan kebun</option>
                    <option value="tree">Per pohon</option>
                    <option value="garden">Per kebun</option>
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">Dari tanggal</span>
                  <input type="date" className="field-input" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                </label>
                <label className="field">
                  <span className="field-label">Sampai tanggal</span>
                  <input type="date" className="field-input" value={toDate} onChange={(e) => setToDate(e.target.value)} />
                </label>
                <label className="field activity-filter-search">
                  <span className="field-label">Cari kebun atau pohon</span>
                  <input type="search" className="field-input" value={activitySearch} onChange={(e) => setActivitySearch(e.target.value)} placeholder="Nama kebun, kode, atau nama pohon" />
                </label>
              </div>
            </section>
          </>
        )}

        {!isPetaniCareDashboard && (filterGardenId || fromDate || toDate) && (
          <div className="active-chips-row">
            <button
              type="button"
              className="text-link-btn"
              onClick={() => {
                setFilterGardenId('');
                setFromDate('');
                setToDate('');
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
                  const gardenName = rec.garden?.name || rec.tree?.garden_name || rec.tree?.garden?.name;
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
                    <tr key={rec.id}>
                      <td>{recDate ? formatDateId(recDate) : '-'}</td>
                      <td>
                        {rec.target_type === 'garden' ? (
                          <><strong>{gardenName || 'Kebun'}</strong><div className="text-sm text-secondary">Per kebun</div></>
                        ) : (
                          <><strong>{rec.tree?.tree_name || rec.tree?.tree_code || '-'}</strong><div className="text-sm text-secondary">{gardenName ? `${gardenName} · Per pohon` : 'Per pohon'}</div></>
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
          Catatan disimpan sebagai histori baru pada halaman {KIND_LABELS[activeKind]} dan tidak
          menimpa riwayat lama.
        </p>
        {formError && (
          <div className="alert-box alert-box--error" role="alert">
            <span className="alert-icon" aria-hidden="true">!</span>
            <span>{formError}</span>
          </div>
        )}
        <form onSubmit={handleSubmit} className="auth-form">
          {usesCareApi ? (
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
                  <select className="field-input" value={formGardenId} required onChange={(e) => { setFormGardenId(e.target.value); setTreeId(''); }}>
                    <option value="">Pilih kebun</option>
                    {gardens.map((garden) => <option key={garden.id} value={garden.id}>{garden.name}</option>)}
                  </select>
                </label>
                {targetType === 'tree' && (
                  <label className="field">
                    <span className="field-label-row"><span className="field-label">Pohon</span><span className="field-required">Wajib</span></span>
                    <select className="field-input" value={treeId} required disabled={!formGardenId} onChange={(e) => setTreeId(e.target.value)}>
                      <option value="">{formGardenId ? 'Pilih pohon' : 'Pilih kebun dahulu'}</option>
                      {selectableTrees.map((tree) => <option key={tree.id} value={tree.id}>{tree.tree_name || tree.tree_identity_number || tree.tree_code}</option>)}
                    </select>
                  </label>
                )}
                <label className="field">
                  <span className="field-label-row"><span className="field-label">Tanggal kegiatan</span><span className="field-required">Wajib</span></span>
                  <input type="date" className="field-input" value={date} required onChange={(e) => setDate(e.target.value)} />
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

          {isPetaniCareDashboard && activeKind === 'watering' && (
            <div className="form-grid-2">
              <label className="field">
                <span className="field-label">Metode penyiraman</span>
                <select className="field-input" value={wateringMethod} onChange={(e) => setWateringMethod(e.target.value)}>
                  <option value="manual">Manual</option><option value="drip">Irigasi tetes</option><option value="sprinkler">Sprinkler</option><option value="other">Lainnya</option>
                </select>
              </label>
              <label className="field">
                <span className="field-label">Volume air (opsional)</span>
                <span className="activity-amount-input"><input type="number" min="0.001" step="0.001" className="field-input" value={wateringAmount} onChange={(e) => setWateringAmount(e.target.value)} placeholder="Contoh: 20" /><span>liter</span></span>
              </label>
            </div>
          )}

          {isPetaniCareDashboard && activeKind === 'pruning' && (
            <label className="field">
              <span className="field-label">Jenis pruning</span>
              <select className="field-input" value={pruningMethod} onChange={(e) => setPruningMethod(e.target.value)}>
                <option value="sanitasi">Pemangkasan sanitasi</option><option value="bentuk">Pemangkasan bentuk</option><option value="produksi">Pemangkasan produksi</option><option value="lainnya">Lainnya</option>
              </select>
            </label>
          )}

          {activeKind === 'fertilization' && (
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

          {activeKind === 'spraying' && (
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

          {(activeKind === 'fertilization' || activeKind === 'spraying') && (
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
                        unit: activeKind === 'spraying' ? 'ml' : 'gram',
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
                    aria-label={`Produk baris ${idx + 1}`}
                    className="field-input"
                    value={row.product_id}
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
                    onChange={(e) =>
                      setProductRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, quantity: e.target.value } : r,
                        ),
                      )
                    }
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
            </div>
          )}

          {activeKind === 'flowering' && (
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
                  onChange={(e) => setFlowerCount(e.target.value)}
                  placeholder="Contoh: 45"
                />
              </div>
            </div>
          )}

          {activeKind === 'fruit_development' && (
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
                  onChange={(e) => setFruitCount(e.target.value)}
                  placeholder="Contoh: 18"
                />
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
