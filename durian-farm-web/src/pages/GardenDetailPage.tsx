import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { PetaniGardenDashboard } from '../components/PetaniGardenDashboard';
import { TerritoryLocationCard } from '../components/TerritoryLocationCard';
import { TreeStatusBadge } from '../components/TreeStatusBadge';
import { ROUTES } from '../router';
import type {
  ActivityRecordItem,
  FarmerItem,
  GardenItem,
  GardenTreeItem,
  HarvestRecordItem,
  HarvestSummaryPayload,
  OwnerItem,
  RegistrationBlockOption,
  RegistrationVillageOption,
} from '../types/api';
import {
  formatAreaM2,
  formatDateId,
  formatDecimalId,
  formatGardenNumber,
  formatNumberId,
  resolveAreaM2,
} from '../utils/format';

interface GardenDetailPageProps {
  gardenId: string;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

type GardenSectionTab = 'trees' | 'activities' | 'harvest' | 'relations';

type ActivityKind = 'fertilization' | 'spraying' | 'flowering' | 'fruit_development';

interface GardenActivityEntry {
  key: string;
  kind: ActivityKind;
  kindLabel: string;
  date: string | null;
  treeId: string;
  treeLabel: string;
  summary: string;
  recorderName: string;
}

const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  fertilization: 'Pemupukan',
  spraying: 'Penyemprotan',
  flowering: 'Pembungaan',
  fruit_development: 'Perkembangan Buah',
};

const TREES_PER_PAGE = 10;

function formatTreeAge(tree: GardenTreeItem): string {
  if (typeof tree.age_months === 'number' && Number.isFinite(tree.age_months)) {
    const years = Math.floor(tree.age_months / 12);
    const months = tree.age_months % 12;
    if (years > 0 && months > 0) {
      return `${years} tahun ${months} bulan`;
    }
    if (years > 0) {
      return `${years} tahun`;
    }
    return `${months} bulan`;
  }
  if (tree.planted_at) {
    return `Tanam ${formatDateId(tree.planted_at)}`;
  }
  if (typeof tree.planting_age_months === 'number') {
    return `${tree.planting_age_months} bulan (awal tanam)`;
  }
  return 'Belum tersedia';
}

function normalizeGardenActivity(
  kind: ActivityKind,
  item: ActivityRecordItem,
): GardenActivityEntry {
  const date = item.activity_date || item.flowering_date || item.observation_date || null;
  const itemSummary = (item.items ?? [])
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
  if (kind === 'fertilization' || kind === 'spraying') {
    summary =
      [item.method_label || item.spraying_method || item.method, itemSummary, item.dosage_notes || item.notes]
        .filter(Boolean)
        .join(' • ') || 'Catatan perawatan tercatat';
  } else if (kind === 'flowering') {
    summary =
      [
        item.flowering_status_label || item.flowering_status,
        item.flower_count != null ? `${formatNumberId(item.flower_count)} bunga` : null,
        item.notes,
      ]
        .filter(Boolean)
        .join(' • ') || 'Pengamatan pembungaan tercatat';
  } else {
    summary =
      [
        item.development_stage_label || item.development_stage,
        item.fruit_count != null ? `${formatNumberId(item.fruit_count)} buah` : null,
        item.notes,
      ]
        .filter(Boolean)
        .join(' • ') || 'Pengamatan buah tercatat';
  }

  return {
    key: `${kind}-${item.id}`,
    kind,
    kindLabel: ACTIVITY_KIND_LABELS[kind],
    date,
    treeId: item.tree_id ?? '',
    treeLabel: item.tree?.tree_name || item.tree?.tree_code || 'Pohon',
    summary,
    recorderName: item.recorder?.name ?? 'Petugas',
  };
}

export function GardenDetailPage({ gardenId, searchQuery, onNavigate }: GardenDetailPageProps) {
  const { roles } = useAuth();
  if (!roles.includes('super_admin')) {
    return (
      <PetaniGardenDashboard
        gardenId={gardenId}
        searchQuery={searchQuery}
        onNavigate={onNavigate}
      />
    );
  }
  return (
    <SuperAdminGardenDetailView
      gardenId={gardenId}
      searchQuery={searchQuery}
      onNavigate={onNavigate}
    />
  );
}

function SuperAdminGardenDetailView({
  gardenId,
  searchQuery = '',
  onNavigate,
}: GardenDetailPageProps) {
  const { roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');
  const rawReturn = new URLSearchParams(searchQuery).get('return');
  const cleanReturn = rawReturn ? new URLSearchParams(rawReturn).toString() : '';
  const backToGardensPath = cleanReturn ? `${ROUTES.gardens}?${cleanReturn}` : ROUTES.gardens;
  const canManage =
    isSuperAdmin ||
    permissions.includes('gardens.manage') ||
    permissions.includes('territory.manage');
  const canManageTrees = isSuperAdmin || permissions.includes('trees.manage');
  const canManageOwnership = isSuperAdmin || permissions.includes('ownership.manage');
  const canViewActivities = isSuperAdmin || permissions.includes('activities.view');
  const canViewHarvest =
    isSuperAdmin || permissions.includes('harvest.view') || permissions.includes('reports.view');
  const canViewHarvestSummary =
    isSuperAdmin || (permissions.includes('harvest.view') && permissions.includes('reports.view')) || permissions.includes('reports.view');

  const nameRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLInputElement>(null);

  const [garden, setGarden] = useState<GardenItem | null>(null);
  const [villages, setVillages] = useState<RegistrationVillageOption[]>([]);
  const [blocks, setBlocks] = useState<RegistrationBlockOption[]>([]);
  const [territoryOptionsError, setTerritoryOptionsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAccessOrNotFound, setIsAccessOrNotFound] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Calm section tab state to prevent page overload
  const [sectionTab, setSectionTab] = useState<GardenSectionTab>('trees');
  const [treePage, setTreePage] = useState(1);

  // Garden Activity History state (isolated loading/error)
  const [activities, setActivities] = useState<GardenActivityEntry[]>([]);
  const [activityFilter, setActivityFilter] = useState<'all' | ActivityKind>('all');
  const [loadingActivities, setLoadingActivities] = useState(false);
  const [activitiesLoaded, setActivitiesLoaded] = useState(false);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  // Garden Harvest Report state (isolated loading/error)
  const [harvestFromDate, setHarvestFromDate] = useState('');
  const [harvestToDate, setHarvestToDate] = useState('');
  const [harvestSummary, setHarvestSummary] = useState<HarvestSummaryPayload | null>(null);
  const [harvestRecords, setHarvestRecords] = useState<HarvestRecordItem[]>([]);
  const [loadingHarvest, setLoadingHarvest] = useState(false);
  const [harvestError, setHarvestError] = useState<string | null>(null);

  // Edit / Lengkapi data kebun modal state (Desa -> Blok -> Kebun, Luas m², Patokan/Deskripsi)
  const [showEdit, setShowEdit] = useState(false);
  const [editModeLabel, setEditModeLabel] = useState<'edit' | 'complete'>('edit');
  const [editVillageId, setEditVillageId] = useState('');
  const [blockId, setBlockId] = useState('');
  const [editResetNotice, setEditResetNotice] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [gardenNumber, setGardenNumber] = useState('');
  const [labelCode, setLabelCode] = useState('');
  const [confirmPrefixChange, setConfirmPrefixChange] = useState(false);
  const [areaM2, setAreaM2] = useState('');
  const [address, setAddress] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Soft-delete modal state
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Add tree inside Garden context
  const [showAddTree, setShowAddTree] = useState(false);
  const [newTreeName, setNewTreeName] = useState('');
  const [newTreePlanted, setNewTreePlanted] = useState('');
  const [savingTree, setSavingTree] = useState(false);

  // Assign owner / farmer modals & unlink confirmation
  const [showAssignFarmer, setShowAssignFarmer] = useState(false);
  const [availableFarmers, setAvailableFarmers] = useState<FarmerItem[]>([]);
  const [selectedFarmerId, setSelectedFarmerId] = useState('');
  const [showAssignOwner, setShowAssignOwner] = useState(false);
  const [availableOwners, setAvailableOwners] = useState<OwnerItem[]>([]);
  const [selectedOwnerId, setSelectedOwnerId] = useState('');
  const [ownerPct, setOwnerPct] = useState('');
  const [confirmingUnlink, setConfirmingUnlink] = useState<{
    kind: 'owner' | 'farmer';
    id: string;
    name: string;
  } | null>(null);
  const [unlinking, setUnlinking] = useState(false);

  const loadDetail = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      setIsAccessOrNotFound(false);
      try {
        const data = await apiClient.gardenDetail(gardenId, signal);
        if (!signal?.aborted) {
          setGarden(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          return;
        }
        if (!signal?.aborted) {
          if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
            setIsAccessOrNotFound(true);
            setError(
              err.status === 403
                ? 'Anda tidak memiliki akses untuk melihat kebun ini.'
                : 'Data kebun tidak ditemukan atau telah dipindahkan ke Data Terhapus.',
            );
          } else {
            setError(err instanceof ApiError ? err.message : 'Gagal memuat detail kebun.');
          }
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [gardenId],
  );

  useEffect(() => {
    setSectionTab('trees');
    setTreePage(1);
    setActivities([]);
    setActivitiesLoaded(false);
    setActivitiesError(null);
    setHarvestSummary(null);
    setHarvestRecords([]);
    setHarvestError(null);

    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [loadDetail]);

  const loadTerritoryOptions = useCallback(async (signal?: AbortSignal) => {
    setTerritoryOptionsError(null);
    try {
      const res = await apiClient.registrationOptions(signal);
      if (!signal?.aborted) {
        setVillages(res?.villages ?? []);
        setBlocks(res?.blocks ?? []);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      if (!signal?.aborted) {
        setTerritoryOptionsError('Daftar wilayah belum dapat dimuat. Coba lagi.');
      }
    }
  }, []);

  useEffect(() => {
    if (!showEdit || (villages.length > 0 && blocks.length > 0)) {
      return;
    }
    const controller = new AbortController();
    void loadTerritoryOptions(controller.signal);
    return () => controller.abort();
  }, [showEdit, villages.length, blocks.length, loadTerritoryOptions]);

  const loadGardenActivities = useCallback(
    async (signal?: AbortSignal) => {
      if (!canViewActivities) {
        return;
      }
      setLoadingActivities(true);
      setActivitiesError(null);
      try {
        const kinds: ActivityKind[] = [
          'fertilization',
          'spraying',
          'flowering',
          'fruit_development',
        ];
        const responses = await Promise.all(
          kinds.map((k) => apiClient.activities(k, { garden_id: gardenId, per_page: 10 }, signal)),
        );
        if (!signal?.aborted) {
          const merged: GardenActivityEntry[] = [];
          kinds.forEach((kind, index) => {
            for (const item of responses[index]?.items ?? []) {
              merged.push(normalizeGardenActivity(kind, item));
            }
          });
          merged.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
          setActivities(merged);
          setActivitiesLoaded(true);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (!signal?.aborted) {
          setActivitiesError('Ringkasan belum dapat dimuat. Coba lagi.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingActivities(false);
        }
      }
    },
    [gardenId, canViewActivities],
  );

  useEffect(() => {
    if (sectionTab !== 'activities' || activitiesLoaded || !canViewActivities) {
      return;
    }
    const controller = new AbortController();
    void loadGardenActivities(controller.signal);
    return () => controller.abort();
  }, [sectionTab, activitiesLoaded, canViewActivities, loadGardenActivities]);

  const loadGardenHarvest = useCallback(
    async (signal?: AbortSignal) => {
      if (!canViewHarvest) {
        return;
      }
      setLoadingHarvest(true);
      setHarvestError(null);
      try {
        const summaryPromise = canViewHarvestSummary
          ? apiClient.harvestSummary(
              {
                garden_id: gardenId,
                group_by: 'session',
                from_date: harvestFromDate || undefined,
                to_date: harvestToDate || undefined,
              },
              signal,
            )
          : Promise.resolve(null);

        const recordsPromise =
          isSuperAdmin || permissions.includes('harvest.view')
            ? apiClient.harvestRecords(
                {
                  garden_id: gardenId,
                  per_page: 10,
                  from_date: harvestFromDate || undefined,
                  to_date: harvestToDate || undefined,
                },
                signal,
              )
            : Promise.resolve(null);

        const [summaryRes, recordsRes] = await Promise.all([summaryPromise, recordsPromise]);
        if (!signal?.aborted) {
          setHarvestSummary(summaryRes);
          setHarvestRecords(recordsRes?.items ?? []);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
        if (!signal?.aborted) {
          setHarvestError('Ringkasan belum dapat dimuat. Coba lagi.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoadingHarvest(false);
        }
      }
    },
    [
      gardenId,
      canViewHarvest,
      canViewHarvestSummary,
      isSuperAdmin,
      permissions,
      harvestFromDate,
      harvestToDate,
    ],
  );

  useEffect(() => {
    if (sectionTab !== 'harvest' || !canViewHarvest) {
      return;
    }
    const controller = new AbortController();
    void loadGardenHarvest(controller.signal);
    return () => controller.abort();
  }, [sectionTab, canViewHarvest, loadGardenHarvest]);

  const trees = garden?.trees ?? [];
  const totalTreePages = Math.max(1, Math.ceil(trees.length / TREES_PER_PAGE));
  const paginatedTrees = useMemo(() => {
    const start = (treePage - 1) * TREES_PER_PAGE;
    return trees.slice(start, start + TREES_PER_PAGE);
  }, [trees, treePage]);

  const visibleActivities = useMemo(
    () =>
      activityFilter === 'all'
        ? activities
        : activities.filter((a) => a.kind === activityFilter),
    [activities, activityFilter],
  );

  const varietySummary = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of trees) {
      const label = t.variety?.name ?? 'Belum diisi';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [trees]);

  const activeOwnersText = useMemo(() => {
    const names = (garden?.owners ?? [])
      .filter((o) => o.is_active !== false)
      .map((o) => o.owner?.name)
      .filter(Boolean);
    return names.length > 0 ? names.join(', ') : 'Belum tersedia';
  }, [garden]);

  const editBlocksForVillage = useMemo(
    () => (editVillageId ? blocks.filter((b) => b.village_id === editVillageId) : []),
    [blocks, editVillageId],
  );

  function openEditModal(mode: 'edit' | 'complete' = 'edit') {
    if (!garden) return;
    const parentVillageId =
      garden.block?.village_id ??
      garden.block?.village?.id ??
      blocks.find((b) => b.id === garden.block_id)?.village_id ??
      '';
    const currentAreaM2 = resolveAreaM2(garden.area_m2, garden.area_hectares);
    setEditModeLabel(mode);
    setEditVillageId(parentVillageId);
    setBlockId(garden.block_id ?? '');
    setEditResetNotice(null);
    setName(garden.name);
    setGardenNumber(garden.garden_code ? formatGardenNumber(garden.garden_code) : '');
    setLabelCode((garden.label_code ?? '').trim().toUpperCase());
    setConfirmPrefixChange(false);
    setAreaM2(currentAreaM2 != null ? String(currentAreaM2) : '');
    setAddress(garden.address ?? '');
    setDescription(garden.description ?? '');
    setFormError(null);
    setShowEdit(true);
    setTimeout(() => {
      if (mode === 'complete') {
        areaRef.current?.focus();
      } else {
        nameRef.current?.focus();
      }
    }, 0);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!garden) return;
    if (!editVillageId) {
      setFormError('Pilih desa terlebih dahulu.');
      return;
    }
    if (!blockId) {
      setFormError('Pilih blok pada desa tersebut terlebih dahulu.');
      return;
    }
    if (!name.trim()) {
      setFormError('Nama kebun wajib diisi.');
      nameRef.current?.focus();
      return;
    }

    const trimmedNum = gardenNumber.trim();
    if (trimmedNum && (!/^\d{1,3}$/.test(trimmedNum) || Number.parseInt(trimmedNum, 10) < 1)) {
      setFormError('Nomor kebun harus berupa angka 1 sampai 999.');
      return;
    }

    const originalPrefix = (garden.label_code ?? '').trim().toUpperCase();
    const normalizedPrefix = labelCode.trim().toUpperCase();
    if (normalizedPrefix && !/^[A-Z]{1,3}$/.test(normalizedPrefix)) {
      setFormError('Awalan label kebun harus berupa 1 sampai 3 huruf (contoh: V, VV, atau VVV).');
      return;
    }
    if (originalPrefix && !normalizedPrefix) {
      setFormError('Awalan label kebun wajib diisi (1 sampai 3 huruf).');
      return;
    }
    const hasTrees = (garden.trees_count ?? garden.trees?.length ?? 0) > 0;
    if (originalPrefix && normalizedPrefix !== originalPrefix && hasTrees && !confirmPrefixChange) {
      setFormError(
        'Konfirmasi terlebih dahulu bahwa label lama tetap menampilkan awalan sebelumnya dan perlu dicetak ulang.',
      );
      return;
    }

    if (areaM2.trim() && (Number.isNaN(Number(areaM2)) || Number(areaM2) < 0)) {
      setFormError('Luas kebun (m²) harus berupa angka nol atau lebih.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await apiClient.updateGarden(garden.id, {
        block_id: blockId,
        name: name.trim(),
        garden_code: trimmedNum ? formatGardenNumber(trimmedNum) : null,
        label_code: normalizedPrefix || undefined,
        area_m2: areaM2.trim() ? Number(areaM2) : null,
        address: address.trim() || undefined,
        description: description.trim() || undefined,
      });
      setShowEdit(false);
      setFeedback('Data kebun berhasil diperbarui.');
      void loadDetail();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gagal menyimpan perubahan kebun.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!garden) return;
    setDeleting(true);
    setError(null);
    try {
      await apiClient.deleteGarden(garden.id);
      setShowDelete(false);
      onNavigate(backToGardensPath);
    } catch (err) {
      setShowDelete(false);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal menghapus kebun. Pastikan tidak ada pohon yang masih terhubung.',
      );
    } finally {
      setDeleting(false);
    }
  }

  const administrativeText = garden
    ? [
        garden.name,
        garden.block?.name ? `Blok ${garden.block.name}` : null,
        garden.block?.village?.name ? `Desa ${garden.block.village.name}` : null,
        garden.block?.village?.district ? `Kec. ${garden.block.village.district}` : null,
        garden.block?.village?.regency,
        garden.block?.village?.province,
      ]
        .filter(Boolean)
        .join(', ')
    : '';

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

  return (
    <AdminLayout
      activePage="gardens"
      breadcrumbTitle={garden ? `Kebun / ${garden.name}` : 'Detail Kebun'}
      onNavigate={onNavigate}
    >
      {feedback && (
        <div className="alert-box alert-box--info" role="status">
          <span className="alert-icon" aria-hidden="true">
            ✓
          </span>
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div
          className="alert-box alert-box--error"
          role="alert"
          style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span className="alert-icon" aria-hidden="true">
              !
            </span>
            <span>{error}</span>
          </div>
          {!isAccessOrNotFound && (
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadDetail()}
            >
              Coba lagi
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="card" role="status">
          <p className="text-body text-secondary">Memuat informasi kebun…</p>
        </div>
      ) : garden ? (
        <>
          {/* 1. Identitas Inti & Pelengkapan Data Kebun */}
          <section className="card" aria-labelledby="garden-detail-title">
            <nav className="breadcrumb-trail" aria-label="Jejak wilayah">
              {isSuperAdmin ? (
                <>
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onNavigate(backToGardensPath)}
                  >
                    Kebun
                  </button>
                  {garden.block?.village && (
                    <>
                      <span aria-hidden="true">→</span>
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={() =>
                          onNavigate(
                            ROUTES.villageDetail(
                              garden.block?.village_id || garden.block?.village?.id || '',
                            ),
                          )
                        }
                      >
                        {garden.block.village.name}
                      </button>
                    </>
                  )}
                  {garden.block && garden.block_id && (
                    <>
                      <span aria-hidden="true">→</span>
                      <button
                        type="button"
                        className="breadcrumb-link"
                        onClick={() => onNavigate(ROUTES.blockDetail(garden.block_id!))}
                      >
                        {garden.block.name}
                      </button>
                    </>
                  )}
                  <span aria-hidden="true">→</span>
                  <span>{garden.name}</span>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="breadcrumb-link"
                    onClick={() => onNavigate(ROUTES.gardens)}
                  >
                    Kebun Saya
                  </button>
                  {garden.block?.village && (
                    <>
                      <span aria-hidden="true">→</span>
                      <span>{garden.block.village.name}</span>
                    </>
                  )}
                  {garden.block && (
                    <>
                      <span aria-hidden="true">→</span>
                      <span>{garden.block.name}</span>
                    </>
                  )}
                  <span aria-hidden="true">→</span>
                  <span>{garden.name}</span>
                </>
              )}
            </nav>

            <div className="page-header-row">
              <div>
                <span
                  className={
                    garden.status === 'active'
                      ? 'status-badge status-badge--success'
                      : 'status-badge'
                  }
                >
                  <span aria-hidden="true">{garden.status === 'active' ? '✓' : '○'}</span>
                  <span>{garden.status === 'active' ? 'Aktif' : garden.status}</span>
                </span>
                <h1 id="garden-detail-title" className="page-title" style={{ marginTop: 8 }}>
                  {garden.name}
                </h1>
                {(garden.garden_code || garden.label_code) && (
                  <p className="text-sm text-secondary">
                    {garden.garden_code && (
                      <>
                        Nomor kebun: <strong>{formatGardenNumber(garden.garden_code)}</strong>
                      </>
                    )}
                    {garden.garden_code && garden.label_code ? ' • ' : null}
                    {garden.label_code && (
                      <>
                        Awalan label pohon: <strong className="inline-code">{garden.label_code}</strong>
                      </>
                    )}
                  </p>
                )}
              </div>

              {canManage && (
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    aria-label={`Edit Kebun ${garden.name}`}
                    onClick={() => openEditModal('edit')}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-outline"
                    aria-label={`Hapus Kebun ${garden.name}`}
                    onClick={() => setShowDelete(true)}
                  >
                    Hapus
                  </button>
                </div>
              )}
            </div>

            {canManage &&
              (resolveAreaM2(garden.area_m2, garden.area_hectares) == null ||
                (!garden.address && !garden.description)) && (
                <div
                  className="alert-box alert-box--info"
                  role="status"
                  style={{
                    marginTop: 16,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <strong>Lengkapi data kebun</strong>
                    <div className="text-sm text-secondary">
                      Tambahkan luas kebun (m²) serta patokan atau deskripsi lokasi agar catatan
                      kebun lebih lengkap.
                    </div>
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

            <div className="meta-grid" style={{ marginTop: 20 }}>
              <div className="meta-tile">
                <span className="meta-tile-label">Desa &amp; Blok</span>
                {garden.block && garden.block_id ? (
                  isSuperAdmin ? (
                    <button
                      type="button"
                      className="table-primary-link"
                      style={{ textAlign: 'left', justifySelf: 'start' }}
                      onClick={() => onNavigate(ROUTES.blockDetail(garden.block_id!))}
                    >
                      {garden.block.name}
                    </button>
                  ) : (
                    <span className="meta-tile-value">{garden.block.name}</span>
                  )
                ) : (
                  <span className="meta-tile-value">Belum tersedia</span>
                )}
                <span className="meta-tile-sub">
                  {garden.block?.village?.name ?? 'Desa belum tersedia'}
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
                <span className="meta-tile-label">Ringkasan Pohon</span>
                <span className="meta-tile-value">
                  {formatNumberId(garden.trees_count ?? trees.length)} pohon
                </span>
                <span className="meta-tile-sub">
                  {formatNumberId(garden.active_trees_count ?? 0)} aktif •{' '}
                  {formatNumberId(garden.inactive_trees_count ?? 0)} nonaktif
                </span>
              </div>
            </div>

            {isSuperAdmin ? (
              <>
                {garden.description && (
                  <div className="card-raised" style={{ marginTop: 16 }}>
                    <p className="text-sm text-secondary">
                      <strong>Deskripsi:</strong> {garden.description}
                    </p>
                  </div>
                )}

                <TerritoryLocationCard
                  heading="Lokasi & Peta Kebun"
                  administrativeText={administrativeText}
                  addressText={garden.address}
                  latitude={garden.latitude}
                  longitude={garden.longitude}
                  fallbackLatitude={garden.block?.latitude ?? garden.block?.village?.latitude}
                  fallbackLongitude={garden.block?.longitude ?? garden.block?.village?.longitude}
                  fallbackLabel={
                    garden.block?.latitude != null ? 'Perkiraan lokasi Blok' : 'Perkiraan lokasi Desa'
                  }
                />
              </>
            ) : (
              <div className="card-raised" style={{ marginTop: 16, display: 'grid', gap: 6 }}>
                <p className="text-sm">
                  <strong>Patokan / Lokasi:</strong>{' '}
                  <span className="text-secondary">
                    {garden.address || 'Belum diisi'}
                  </span>
                </p>
                <p className="text-sm">
                  <strong>Deskripsi kebun:</strong>{' '}
                  <span className="text-secondary">
                    {garden.description || 'Belum diisi'}
                  </span>
                </p>
              </div>
            )}
          </section>

          {/* 2. Bagian Terstruktur dengan Tab Editorial (Tanpa Overload Satu Layar) */}
          <section className="card" aria-label="Rincian operasional kebun">
            <div
              className="tab-strip tab-strip--scroll"
              role="tablist"
              aria-label="Bagian detail kebun"
              style={{ marginTop: 0 }}
              onKeyDown={(e) => {
                if (
                  e.key !== 'ArrowRight' &&
                  e.key !== 'ArrowLeft' &&
                  e.key !== 'Home' &&
                  e.key !== 'End'
                ) {
                  return;
                }
                const tabs = Array.from(
                  e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
                );
                const idx = tabs.indexOf(document.activeElement as HTMLButtonElement);
                if (idx === -1) return;
                e.preventDefault();
                const next =
                  e.key === 'Home'
                    ? 0
                    : e.key === 'End'
                      ? tabs.length - 1
                      : e.key === 'ArrowRight'
                        ? (idx + 1) % tabs.length
                        : (idx - 1 + tabs.length) % tabs.length;
                tabs[next]?.focus();
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={sectionTab === 'trees'}
                className={sectionTab === 'trees' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => setSectionTab('trees')}
              >
                Pohon ({formatNumberId(garden.trees_count ?? trees.length)})
              </button>
              {canViewActivities && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={sectionTab === 'activities'}
                  className={sectionTab === 'activities' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setSectionTab('activities')}
                >
                  Riwayat Aktivitas
                </button>
              )}
              {canViewHarvest && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={sectionTab === 'harvest'}
                  className={sectionTab === 'harvest' ? 'tab-btn is-active' : 'tab-btn'}
                  onClick={() => setSectionTab('harvest')}
                >
                  Laporan Panen
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={sectionTab === 'relations'}
                className={sectionTab === 'relations' ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => setSectionTab('relations')}
              >
                Pemilik &amp; Petugas
              </button>
            </div>

            {sectionTab === 'trees' && (
              <div style={{ marginTop: 20 }}>
                <div className="page-header-row">
                  <div>
                    <h2 id="garden-trees-heading" className="panel-heading">
                      Pohon di Kebun Ini
                    </h2>
                    <p className="panel-sub">
                      Ringkasan varietas durian, usia tanam, dan kondisi setiap pohon terdaftar.
                    </p>
                  </div>
                  {canManageTrees && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setNewTreeName('');
                        setNewTreePlanted('');
                        setShowAddTree(true);
                      }}
                    >
                      Tambah Pohon
                    </button>
                  )}
                </div>

                {varietySummary.length > 0 && (
                  <div className="variety-pills" aria-label="Varietas durian di kebun ini">
                    {varietySummary.map(([varietyName, count]) => (
                      <span key={varietyName} className="status-badge status-badge--info">
                        <span>
                          {varietyName}: {formatNumberId(count)} pohon
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {trees.length === 0 ? (
                  <div className="empty-state" style={{ marginTop: 16 }}>
                    <strong>Belum ada data untuk ditampilkan.</strong>
                    <p>
                      Data pohon, varietas, usia tanam, dan status kondisi akan tampil di sini
                      setelah pohon mulai dicatat.
                    </p>
                  </div>
                ) : (
                  <>
                    <div
                      className="table-wrap"
                      tabIndex={0}
                      role="region"
                      aria-labelledby="garden-trees-heading"
                      style={{ marginTop: 16 }}
                    >
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th scope="col">Pohon</th>
                            <th scope="col">Varietas</th>
                            <th scope="col">Usia / Tanam</th>
                            <th scope="col">Status</th>
                            <th scope="col">Aksi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {paginatedTrees.map((tree) => (
                            <tr key={tree.id}>
                              <td>
                                <button
                                  type="button"
                                  className="table-primary-link"
                                  onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                                >
                                  {tree.tree_name || tree.tree_code}
                                </button>
                                <div className="text-sm text-secondary">
                                  Kode Pohon: {tree.tree_identity_number || tree.tree_code}
                                </div>
                              </td>
                              <td>
                                {tree.variety?.name ?? 'Belum tersedia'}
                              </td>
                              <td>{formatTreeAge(tree)}</td>
                              <td>
                                <TreeStatusBadge status={tree.status} />
                              </td>
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-compact"
                                  onClick={() => onNavigate(ROUTES.treeDetail(tree.id))}
                                >
                                  Lihat detail
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {totalTreePages > 1 && (
                      <div className="pagination-bar">
                        <span className="text-sm text-secondary">
                          Halaman {treePage} dari {totalTreePages} ({formatNumberId(trees.length)}{' '}
                          pohon)
                        </span>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={treePage <= 1}
                            onClick={() => setTreePage((p) => Math.max(1, p - 1))}
                          >
                            Sebelumnya
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={treePage >= totalTreePages}
                            onClick={() => setTreePage((p) => Math.min(totalTreePages, p + 1))}
                          >
                            Berikutnya
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {sectionTab === 'activities' && canViewActivities && (
              <div style={{ marginTop: 20 }}>
                <div className="page-header-row">
                  <div>
                    <h2 id="garden-activities-heading" className="panel-heading">
                      Riwayat Aktivitas Kebun
                    </h2>
                    <p className="panel-sub">
                      Catatan pemupukan, penyemprotan, pembungaan, dan perkembangan buah pada pohon
                      di kebun ini.
                    </p>
                  </div>
                  <div className="toolbar-controls">
                    <select
                      aria-label="Filter jenis aktivitas kebun"
                      className="field-input filter-select"
                      value={activityFilter}
                      onChange={(e) =>
                        setActivityFilter(e.target.value as 'all' | ActivityKind)
                      }
                    >
                      <option value="all">Semua Aktivitas</option>
                      <option value="fertilization">Pemupukan</option>
                      <option value="spraying">Penyemprotan</option>
                      <option value="flowering">Pembungaan</option>
                      <option value="fruit_development">Perkembangan Buah</option>
                    </select>
                  </div>
                </div>

                {activitiesError ? (
                  <div
                    className="alert-box alert-box--error"
                    role="alert"
                    style={{
                      marginTop: 16,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="alert-icon" aria-hidden="true">!</span>
                      <span>{activitiesError}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => void loadGardenActivities()}
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : loadingActivities ? (
                  <p className="text-body text-secondary" style={{ marginTop: 16 }}>
                    Memuat riwayat aktivitas kebun…
                  </p>
                ) : visibleActivities.length === 0 ? (
                  <div className="empty-state" style={{ marginTop: 16 }}>
                    <strong>Belum ada data untuk ditampilkan.</strong>
                    <p>
                      Riwayat pemeliharaan pohon pada kebun ini akan muncul setelah petugas atau
                      pemilik mencatat aktivitas.
                    </p>
                  </div>
                ) : (
                  <div
                    className="table-wrap"
                    tabIndex={0}
                    role="region"
                    aria-labelledby="garden-activities-heading"
                    style={{ marginTop: 16 }}
                  >
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th scope="col">Tanggal</th>
                          <th scope="col">Jenis Aktivitas</th>
                          <th scope="col">Pohon</th>
                          <th scope="col">Ringkasan Catatan</th>
                          <th scope="col">Pencatat</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleActivities.slice(0, 15).map((act) => (
                          <tr key={act.key}>
                            <td>{formatDateId(act.date)}</td>
                            <td>
                              <span className="status-badge status-badge--info">
                                <span>{act.kindLabel}</span>
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="table-primary-link"
                                onClick={() => onNavigate(ROUTES.treeDetail(act.treeId))}
                              >
                                {act.treeLabel}
                              </button>
                            </td>
                            <td>{act.summary}</td>
                            <td>{act.recorderName}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {sectionTab === 'harvest' && canViewHarvest && (
              <div style={{ marginTop: 20 }}>
                <div className="page-header-row">
                  <div>
                    <h2 id="garden-harvest-heading" className="panel-heading">
                      Laporan Hasil Panen Kebun
                    </h2>
                    <p className="panel-sub">
                      Ringkasan total panen, rincian grade buah, dan catatan panen terbaru pada
                      kebun ini.
                    </p>
                  </div>
                  <div className="toolbar-controls">
                    <input
                      type="date"
                      aria-label="Dari tanggal panen"
                      className="field-input"
                      value={harvestFromDate}
                      onChange={(e) => setHarvestFromDate(e.target.value)}
                    />
                    <input
                      type="date"
                      aria-label="Sampai tanggal panen"
                      className="field-input"
                      value={harvestToDate}
                      onChange={(e) => setHarvestToDate(e.target.value)}
                    />
                    {(harvestFromDate || harvestToDate) && (
                      <button
                        type="button"
                        className="btn btn-outline btn-compact"
                        onClick={() => {
                          setHarvestFromDate('');
                          setHarvestToDate('');
                        }}
                      >
                        Reset periode
                      </button>
                    )}
                  </div>
                </div>

                {harvestError ? (
                  <div
                    className="alert-box alert-box--error"
                    role="alert"
                    style={{
                      marginTop: 16,
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className="alert-icon" aria-hidden="true">!</span>
                      <span>{harvestError}</span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => void loadGardenHarvest()}
                    >
                      Coba lagi
                    </button>
                  </div>
                ) : loadingHarvest ? (
                  <p className="text-body text-secondary" style={{ marginTop: 16 }}>
                    Memuat ringkasan hasil panen kebun…
                  </p>
                ) : (
                  <>
                    <div className="summary-ledger-strip" aria-label="Ringkasan panen kebun">
                      <div className="summary-ledger-cell">
                        <span className="summary-ledger-label">Catatan Panen</span>
                        <span className="summary-ledger-value">
                          {formatNumberId(totalHarvestRecords)}
                        </span>
                      </div>
                      <div className="summary-ledger-cell">
                        <span className="summary-ledger-label">Total Buah</span>
                        <span className="summary-ledger-value">
                          {formatNumberId(totalHarvestFruits)}
                        </span>
                      </div>
                      <div className="summary-ledger-cell">
                        <span className="summary-ledger-label">Total Berat (kg)</span>
                        <span className="summary-ledger-value">
                          {formatDecimalId(totalHarvestWeight)} kg
                        </span>
                      </div>
                    </div>

                    {(harvestSummary?.grade_breakdown ?? []).length > 0 && (
                      <div
                        className="variety-pills"
                        aria-label="Rincian grade hasil panen"
                        style={{ marginTop: 14 }}
                      >
                        {(harvestSummary?.grade_breakdown ?? []).map((g) => (
                          <span key={g.fruit_grade} className="status-badge status-badge--success">
                            <span>
                              Grade {g.fruit_grade}: {formatNumberId(g.total_fruits)} buah (
                              {formatDecimalId(g.total_weight_kg)} kg)
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {harvestRecords.length === 0 ? (
                      <div className="empty-state" style={{ marginTop: 16 }}>
                        <strong>Belum ada data untuk ditampilkan.</strong>
                        <p>
                          Belum terdapat catatan panen pada kebun dan rentang waktu yang dipilih.
                        </p>
                      </div>
                    ) : (
                      <div
                        className="table-wrap"
                        tabIndex={0}
                        role="region"
                        aria-labelledby="garden-harvest-heading"
                        style={{ marginTop: 16 }}
                      >
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th scope="col">Tanggal / Sesi</th>
                              <th scope="col">Pohon</th>
                              <th scope="col">Jumlah Buah</th>
                              <th scope="col">Total Berat</th>
                              <th scope="col">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody>
                            {harvestRecords.map((rec) => (
                              <tr key={rec.id}>
                                <td>
                                  <div>{formatDateId(rec.session?.harvest_date ?? null)}</div>
                                  {rec.session?.session_name && (
                                    <div className="text-sm text-secondary">
                                      {rec.session.session_name}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <button
                                    type="button"
                                    className="table-primary-link"
                                    onClick={() => onNavigate(ROUTES.treeDetail(rec.tree_id))}
                                  >
                                    {rec.tree?.tree_name || rec.tree?.tree_code || 'Pohon'}
                                  </button>
                                </td>
                                <td>{formatNumberId(rec.fruit_count)} buah</td>
                                <td>{formatDecimalId(rec.total_weight_kg)} kg</td>
                                <td>{rec.notes || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {sectionTab === 'relations' && (
              <div style={{ marginTop: 20 }}>
                <div className="page-header-row">
                  <div>
                    <h2 id="garden-relations-heading" className="panel-heading">
                      Kepemilikan &amp; Cakupan Petani
                    </h2>
                    <p className="panel-sub">
                      Hubungan pemilik aktif (maks. total 100%) dan cakupan Petani yang bertugas di
                      kebun ini.
                    </p>
                  </div>
                  <div className="row-actions">
                    {canManageOwnership && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => {
                          void apiClient
                            .owners({ per_page: 100 })
                            .then((r) => setAvailableOwners(r.items ?? []));
                          setShowAssignOwner(true);
                        }}
                      >
                        + Hubungkan pemilik
                      </button>
                    )}
                    {canManage && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-compact"
                        onClick={() => {
                          void apiClient
                            .farmers({ per_page: 100 })
                            .then((r) => setAvailableFarmers(r.items ?? []));
                          setShowAssignFarmer(true);
                        }}
                      >
                        + Tugaskan petani
                      </button>
                    )}
                  </div>
                </div>

                <div className="two-col-grid" style={{ marginTop: 12 }}>
                  <div className="card-raised">
                    <strong className="text-sm">Pemilik Terhubung</strong>
                    {(garden.owners ?? []).length === 0 ? (
                      <p className="text-sm text-secondary" style={{ marginTop: 6 }}>
                        Belum ada pemilik terhubung.
                      </p>
                    ) : (
                      <ul className="status-list" style={{ marginTop: 10 }}>
                        {(garden.owners ?? []).map((ow) => (
                          <li key={ow.id} className="status-row">
                            <div>
                              <strong>{ow.owner?.name ?? 'Pemilik'}</strong>
                              <div className="text-sm text-secondary">
                                {ow.ownership_percentage != null
                                  ? `${ow.ownership_percentage}% • `
                                  : ''}
                                {ow.is_active !== false ? 'Aktif' : 'Berakhir'}
                              </div>
                            </div>
                            {canManageOwnership && (
                              <button
                                type="button"
                                className="text-link-btn"
                                aria-label={`Lepas pemilik ${ow.owner?.name ?? 'Pemilik'}`}
                                onClick={() =>
                                  setConfirmingUnlink({
                                    kind: 'owner',
                                    id: ow.id,
                                    name: ow.owner?.name ?? 'Pemilik',
                                  })
                                }
                              >
                                Lepas
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="card-raised">
                    <strong className="text-sm">Petani Bertugas di Kebun</strong>
                    {(garden.farmer_assignments ?? []).length === 0 ? (
                      <p className="text-sm text-secondary" style={{ marginTop: 6 }}>
                        Belum ada penugasan petani langsung pada kebun ini.
                      </p>
                    ) : (
                      <ul className="status-list" style={{ marginTop: 10 }}>
                        {(garden.farmer_assignments ?? []).map((fa) => (
                          <li key={fa.id} className="status-row">
                            <div>
                              <strong>{fa.farmer?.name ?? 'Petani'}</strong>
                              <div className="text-sm text-secondary">
                                Mulai:{' '}
                                {fa.assignment_date ? formatDateId(fa.assignment_date) : '-'} •{' '}
                                {fa.is_active !== false ? 'Aktif' : 'Berakhir'}
                              </div>
                            </div>
                            {canManage && (
                              <button
                                type="button"
                                className="text-link-btn"
                                aria-label={`Lepas penugasan ${fa.farmer?.name ?? 'Petani'}`}
                                onClick={() =>
                                  setConfirmingUnlink({
                                    kind: 'farmer',
                                    id: fa.id,
                                    name: fa.farmer?.name ?? 'Petani',
                                  })
                                }
                              >
                                Lepas
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      ) : null}

      <ModalDialog
        open={showEdit && Boolean(garden)}
        titleId="detail-edit-title"
        onClose={() => setShowEdit(false)}
        busy={saving}
        wide
      >
        <h2 id="detail-edit-title">
          {editModeLabel === 'complete' ? 'Lengkapi Data Kebun' : 'Edit Kebun'}
        </h2>
        {territoryOptionsError && (
          <div
            className="alert-box alert-box--error"
            role="alert"
            style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}
          >
            <span>{territoryOptionsError}</span>
            <button
              type="button"
              className="btn btn-secondary btn-compact"
              onClick={() => void loadTerritoryOptions()}
            >
              Coba lagi
            </button>
          </div>
        )}
        {editResetNotice && (
          <div className="alert-box alert-box--info" role="status">
            <span className="alert-icon" aria-hidden="true">i</span>
            <span>{editResetNotice}</span>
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
        <form onSubmit={handleSaveEdit} className="auth-form" noValidate>
          <div className="form-grid-2">
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="gd-village" className="field-label">
                  Desa
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <select
                id="gd-village"
                className="field-input"
                value={editVillageId}
                disabled={saving || Boolean(territoryOptionsError)}
                onChange={(e) => {
                  const nextVillage = e.target.value;
                  const hadBlock = Boolean(blockId);
                  setEditVillageId(nextVillage);
                  const nextBlocks = blocks.filter((b) => b.village_id === nextVillage);
                  const nextBlock = nextBlocks.length === 1 ? nextBlocks[0].id : '';
                  setBlockId(nextBlock);
                  setFormError(null);
                  if (hadBlock && nextBlock !== blockId) {
                    setEditResetNotice('Pilihan blok direset mengikuti perubahan desa.');
                  } else {
                    setEditResetNotice(null);
                  }
                }}
              >
                <option value="">-- Pilih desa --</option>
                {villages.length === 0 && garden?.block?.village && (
                  <option value={garden.block.village_id || garden.block.village.id}>
                    {garden.block.village.name}
                  </option>
                )}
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
                <label htmlFor="gd-block" className="field-label">
                  Blok
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <select
                id="gd-block"
                className="field-input"
                value={blockId}
                disabled={!editVillageId || saving || Boolean(territoryOptionsError)}
                onChange={(e) => {
                  setBlockId(e.target.value);
                  setEditResetNotice(null);
                  setFormError(null);
                }}
              >
                <option value="">
                  {!editVillageId ? 'Pilih desa terlebih dahulu' : '-- Pilih blok --'}
                </option>
                {blocks.length === 0 && garden?.block && garden.block_id && (
                  <option value={garden.block_id}>{garden.block.name}</option>
                )}
                {editBlocksForVillage.map((b) => (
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
                <label htmlFor="gd-name" className="field-label">
                  Nama Kebun
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <input
                ref={nameRef}
                id="gd-name"
                type="text"
                className="field-input"
                value={name}
                disabled={!blockId || saving}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="field">
              <div className="field-label-row">
                <label htmlFor="gd-number" className="field-label">
                  Nomor Kebun (3 Digit)
                </label>
                <span className="field-required">Opsional</span>
              </div>
              <input
                id="gd-number"
                type="text"
                inputMode="numeric"
                maxLength={3}
                className="field-input"
                value={gardenNumber}
                disabled={!blockId || saving}
                onChange={(e) => setGardenNumber(e.target.value.replace(/\D/g, '').slice(0, 3))}
                placeholder="Contoh: 027 atau 100"
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="gd-area" className="field-label">
                  Luas Kebun (m²)
                </label>
                <span className="field-required">Opsional</span>
              </div>
              <input
                ref={areaRef}
                id="gd-area"
                type="number"
                inputMode="decimal"
                step="1"
                min="0"
                className="field-input"
                value={areaM2}
                disabled={!blockId || saving}
                onChange={(e) => setAreaM2(e.target.value)}
                placeholder="Contoh: 2500"
              />
            </div>

            <div className="field">
              <div className="field-label-row">
                <label htmlFor="gd-address" className="field-label">
                  Patokan / Alamat
                </label>
                <span className="field-required">Opsional</span>
              </div>
              <input
                id="gd-address"
                type="text"
                className="field-input"
                value={address}
                disabled={!blockId || saving}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Contoh: Dekat jembatan timur desa"
              />
            </div>
          </div>

          <div className="field">
            <div className="field-label-row">
              <label htmlFor="gd-label-code" className="field-label">
                Awalan Label Pohon
              </label>
              <span className="field-required">Opsional</span>
            </div>
            <input
              id="gd-label-code"
              type="text"
              maxLength={3}
              className="field-input"
              value={labelCode}
              disabled={!blockId || saving}
              onChange={(e) => {
                setLabelCode(e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3));
                setConfirmPrefixChange(false);
              }}
              placeholder="Contoh: V, VV, atau P"
            />
            <span className="text-sm text-secondary">
              Format label fisik:{' '}
              <span className="inline-code">{(labelCode.trim().toUpperCase() || 'P') + '01'}</span>{' '}
              (nomor urut 01–99). Boleh sama dengan kebun lain.
            </span>
          </div>

          {(() => {
            const origPrefix = (garden?.label_code ?? '').trim().toUpperCase();
            const nextPrefix = labelCode.trim().toUpperCase();
            const hasTrees = (garden?.trees_count ?? garden?.trees?.length ?? 0) > 0;
            if (!origPrefix || !nextPrefix || nextPrefix === origPrefix || !hasTrees) {
              return null;
            }
            return (
              <div className="alert-box alert-box--warning" role="alert" style={{ display: 'grid', gap: 8 }}>
                <div>
                  <strong>Konfirmasi Perubahan Awalan Label ({origPrefix} → {nextPrefix})</strong>
                  <p className="text-sm" style={{ marginTop: 4 }}>
                    Mengubah awalan hanya memperbarui teks kode label (ID pohon, riwayat, dan QR
                    tetap sama). Label lama yang sudah dicetak tetap menampilkan awalan{' '}
                    <strong>{origPrefix}</strong>; disarankan mencetak ulang label pohon kebun ini.
                  </p>
                </div>
                <label className="checkbox-item">
                  <input
                    type="checkbox"
                    checked={confirmPrefixChange}
                    disabled={saving}
                    onChange={(e) => setConfirmPrefixChange(e.target.checked)}
                  />
                  <span>Saya mengerti label lama tetap memakai awalan {origPrefix} dan perlu dicetak ulang</span>
                </label>
              </div>
            );
          })()}

          <div className="field">
            <div className="field-label-row">
              <label htmlFor="gd-desc" className="field-label">
                Deskripsi / Keterangan
              </label>
              <span className="field-required">Opsional</span>
            </div>
            <input
              id="gd-desc"
              type="text"
              className="field-input"
              value={description}
              disabled={!blockId || saving}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={() => setShowEdit(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving || !blockId}>
              {saving ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showDelete && Boolean(garden)}
        titleId="detail-delete-title"
        onClose={() => setShowDelete(false)}
        busy={deleting}
      >
        <h2 id="detail-delete-title">Pindahkan Kebun ke Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Kebun <strong>{garden?.name}</strong> akan dipindahkan ke Pusat Data Terhapus. Kebun yang
          masih memiliki pohon aktif tidak dapat dihapus sampai pohon dipindahkan atau dihapus lebih
          dahulu.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={deleting}
            onClick={() => setShowDelete(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={deleting}
            onClick={() => void handleDelete()}
          >
            {deleting ? 'Memindahkan…' : 'Hapus'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmingUnlink) && Boolean(garden)}
        titleId="garden-unlink-confirm-title"
        onClose={() => setConfirmingUnlink(null)}
        busy={unlinking}
      >
        <h2 id="garden-unlink-confirm-title">
          {confirmingUnlink?.kind === 'owner'
            ? 'Lepas Hubungan Kepemilikan Kebun?'
            : 'Lepas Penugasan Petani dari Kebun?'}
        </h2>
        <p className="text-body text-secondary">
          {confirmingUnlink?.kind === 'owner' ? (
            <>
              Hubungan kepemilikan <strong>{confirmingUnlink.name}</strong> pada kebun{' '}
              <strong>{garden?.name}</strong> akan diakhiri dan cakupan akses akun terkait akan
              mengikuti perubahan ini.
            </>
          ) : (
            <>
              Penugasan <strong>{confirmingUnlink?.name}</strong> pada kebun{' '}
              <strong>{garden?.name}</strong> akan dilepas.
            </>
          )}
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={unlinking}
            onClick={() => setConfirmingUnlink(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={unlinking}
            onClick={async () => {
              if (!garden || !confirmingUnlink) return;
              setUnlinking(true);
              try {
                if (confirmingUnlink.kind === 'owner') {
                  await apiClient.removeGardenOwner(garden.id, confirmingUnlink.id);
                  setFeedback(`Hubungan kepemilikan ${confirmingUnlink.name} telah dilepas.`);
                } else {
                  await apiClient.removeGardenFarmer(garden.id, confirmingUnlink.id);
                  setFeedback(`Penugasan ${confirmingUnlink.name} telah dilepas.`);
                }
                setConfirmingUnlink(null);
                void loadDetail();
              } catch (err) {
                setConfirmingUnlink(null);
                setError(
                  err instanceof ApiError
                    ? err.message
                    : 'Gagal melepas hubungan pada kebun.',
                );
              } finally {
                setUnlinking(false);
              }
            }}
          >
            {unlinking ? 'Memproses…' : 'Ya, Lepas'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={showAddTree && Boolean(garden)}
        titleId="gd-add-tree-title"
        onClose={() => setShowAddTree(false)}
        busy={savingTree}
      >
        <h2 id="gd-add-tree-title">Tambah Pohon di {garden?.name}</h2>
        <p className="text-sm text-secondary">
          Konteks wilayah otomatis: {garden?.block?.village?.name ?? '-'} →{' '}
          {garden?.block?.name ?? '-'} → {garden?.name}. Kode Pohon dan QR dibuat otomatis oleh
          sistem.
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!garden) return;
            setSavingTree(true);
            try {
              const created = await apiClient.createTree({
                garden_id: garden.id,
                tree_name: newTreeName.trim() || undefined,
                planted_at: newTreePlanted || null,
                status: 'active',
              });
              setShowAddTree(false);
              setFeedback(
                `Pohon "${created.tree_name || created.tree_code}" berhasil ditambahkan beserta kode QR.`,
              );
              void loadDetail();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Gagal menambahkan pohon.');
            } finally {
              setSavingTree(false);
            }
          }}
          className="auth-form"
        >
          <div className="field">
            <label htmlFor="gdt-name" className="field-label">
              Nama / Label Pohon (Opsional)
            </label>
            <input
              id="gdt-name"
              type="text"
              className="field-input"
              value={newTreeName}
              onChange={(e) => setNewTreeName(e.target.value)}
              placeholder="Contoh: Musang King Baris 1"
            />
          </div>
          <div className="field">
            <label htmlFor="gdt-planted" className="field-label">
              Tanggal Tanam (Opsional)
            </label>
            <input
              id="gdt-planted"
              type="date"
              className="field-input"
              value={newTreePlanted}
              onChange={(e) => setNewTreePlanted(e.target.value)}
            />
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

      <ModalDialog
        open={showAssignOwner && Boolean(garden)}
        titleId="gd-own-title"
        onClose={() => setShowAssignOwner(false)}
        busy={saving}
      >
        <h2 id="gd-own-title">Hubungkan Pemilik ke Kebun</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!garden || !selectedOwnerId) return;
            setSaving(true);
            try {
              await apiClient.assignGardenOwner(garden.id, {
                owner_id: selectedOwnerId,
                ownership_percentage: ownerPct ? Number(ownerPct) : null,
              });
              setShowAssignOwner(false);
              setOwnerPct('');
              setFeedback('Pemilik berhasil dihubungkan ke kebun.');
              void loadDetail();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Gagal menghubungkan pemilik.');
            } finally {
              setSaving(false);
            }
          }}
          className="auth-form"
        >
          <div className="field">
            <label htmlFor="gdo-sel" className="field-label">
              Pilih Profil Pemilik
            </label>
            <select
              id="gdo-sel"
              className="field-input"
              value={selectedOwnerId}
              onChange={(e) => setSelectedOwnerId(e.target.value)}
              required
            >
              <option value="">-- Pilih pemilik --</option>
              {availableOwners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="gdo-pct" className="field-label">
              Persentase Kepemilikan % (Opsional, maks. total 100%)
            </label>
            <input
              id="gdo-pct"
              type="number"
              min="1"
              max="100"
              step="0.01"
              className="field-input"
              value={ownerPct}
              onChange={(e) => setOwnerPct(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowAssignOwner(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              Hubungkan
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={showAssignFarmer && Boolean(garden)}
        titleId="gd-far-title"
        onClose={() => setShowAssignFarmer(false)}
        busy={saving}
      >
        <h2 id="gd-far-title">Tugaskan Petani ke Kebun</h2>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!garden || !selectedFarmerId) return;
            setSaving(true);
            try {
              await apiClient.assignGardenFarmer(garden.id, { farmer_id: selectedFarmerId });
              setShowAssignFarmer(false);
              setFeedback('Petani berhasil ditugaskan ke kebun.');
              void loadDetail();
            } catch (err) {
              setError(
                err instanceof ApiError ? err.message : 'Gagal menugaskan petani.',
              );
            } finally {
              setSaving(false);
            }
          }}
          className="auth-form"
        >
          <div className="field">
            <label htmlFor="gdf-sel" className="field-label">
              Pilih Profil Petani
            </label>
            <select
              id="gdf-sel"
              className="field-input"
              value={selectedFarmerId}
              onChange={(e) => setSelectedFarmerId(e.target.value)}
              required
            >
              <option value="">-- Pilih petani --</option>
              {availableFarmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowAssignFarmer(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              Tugaskan
            </button>
          </div>
        </form>
      </ModalDialog>
    </AdminLayout>
  );
}
