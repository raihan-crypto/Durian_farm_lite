import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AdminLayout } from '../components/AdminLayout';
import { ModalDialog } from '../components/ModalDialog';
import { ROUTES } from '../router';
import type {
  AuditLogItem,
  OrganizationItem,
  PaginationMeta,
  RoleItem,
  SyncLogItem,
  TrashBinItem,
  TrashBinPayload,
  UserListItem,
} from '../types/api';
import {
  describeRoleScope,
  formatDateId,
  formatNumberId,
  formatRoleLabel,
  isActiveProductRole,
} from '../utils/format';

export type AdminModuleMode = 'roles' | 'audit' | 'sync' | 'trash';
type AccessSectionKey = 'usage' | 'organizations' | 'users' | 'roles';

interface AdminPageProps {
  fixedMode?: AdminModuleMode;
  searchQuery?: string;
  onNavigate: (path: string) => void;
}

function resolveAdminModuleMode(
  fixedMode?: AdminModuleMode,
  searchQuery?: string,
): AdminModuleMode {
  if (fixedMode) return fixedMode;
  const params = new URLSearchParams(searchQuery ?? '');
  const t = params.get('tab');
  if (t === 'audit') return 'audit';
  if (t === 'sync') return 'sync';
  if (t === 'trash') return 'trash';
  return 'roles';
}

function parseRequestedAccessSection(searchQuery?: string): AccessSectionKey | null {
  const params = new URLSearchParams(searchQuery ?? '');
  const s = params.get('section') || params.get('tab');
  if (s === 'usage' || s === 'organizations' || s === 'users' || s === 'roles') {
    return s;
  }
  return null;
}

export function AdminPage({ fixedMode, searchQuery, onNavigate }: AdminPageProps) {
  const { user, roles, permissions } = useAuth();
  const isSuperAdmin = roles.includes('super_admin');

  const canViewUsers =
    isSuperAdmin || permissions.includes('users.view') || permissions.includes('users.manage');
  const canManageUsers = isSuperAdmin || permissions.includes('users.manage');
  const canViewOrgs = isSuperAdmin || permissions.includes('organizations.view');
  const canManageOrgs = isSuperAdmin || permissions.includes('organizations.manage');
  const canViewRoles = isSuperAdmin || permissions.includes('roles.view');
  const canViewUsage = canViewUsers || canViewOrgs || canViewRoles;
  const canViewSync =
    isSuperAdmin || permissions.includes('audit.view') || (isSuperAdmin && permissions.includes('sync.access'));
  const canViewAudit = isSuperAdmin || permissions.includes('audit.view');

  const moduleMode = resolveAdminModuleMode(fixedMode, searchQuery);

  const allowedAccessSections = useMemo<
    Array<{ key: AccessSectionKey; label: string }>
  >(() => {
    const list: Array<{ key: AccessSectionKey; label: string }> = [];
    if (canViewUsage) list.push({ key: 'usage', label: 'Penggunaan' });
    if (canViewOrgs) list.push({ key: 'organizations', label: 'Organisasi' });
    if (canViewUsers) list.push({ key: 'users', label: 'Pengguna' });
    if (canViewRoles) list.push({ key: 'roles', label: 'Role & Permission' });
    return list;
  }, [canViewUsage, canViewOrgs, canViewUsers, canViewRoles]);

  const resolveValidAccessSection = useCallback(
    (query?: string): AccessSectionKey => {
      const requested = parseRequestedAccessSection(query);
      if (requested && allowedAccessSections.some((s) => s.key === requested)) {
        return requested;
      }
      if (allowedAccessSections.some((s) => s.key === 'roles')) return 'roles';
      return allowedAccessSections[0]?.key ?? 'usage';
    },
    [allowedAccessSections],
  );

  const [accessSection, setAccessSection] = useState<AccessSectionKey>(() =>
    resolveValidAccessSection(searchQuery),
  );

  useEffect(() => {
    if (moduleMode === 'roles') {
      setAccessSection(resolveValidAccessSection(searchQuery));
    }
  }, [moduleMode, searchQuery, resolveValidAccessSection]);

  const [users, setUsers] = useState<UserListItem[]>([]);
  const [usersPagination, setUsersPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
  });
  const [orgs, setOrgs] = useState<OrganizationItem[]>([]);
  const [rolesList, setRolesList] = useState<RoleItem[]>([]);
  const [expandedRoleId, setExpandedRoleId] = useState<string | null>(null);
  const [syncLogs, setSyncLogs] = useState<SyncLogItem[]>([]);
  const [audits, setAudits] = useState<AuditLogItem[]>([]);
  const [trashData, setTrashData] = useState<TrashBinPayload | null>(null);

  const [search, setSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('');
  const [usersPage, setUsersPage] = useState(1);
  const [syncStatusFilter, setSyncStatusFilter] = useState(() => {
    const raw = new URLSearchParams(searchQuery ?? '').get('sync_status') ?? '';
    return raw === 'synced' || raw === 'failed' || raw === 'conflict' ? raw : '';
  });
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [trashEntityFilter, setTrashEntityFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedAudit, setSelectedAudit] = useState<AuditLogItem | null>(null);
  const [confirmToggleUser, setConfirmToggleUser] = useState<UserListItem | null>(null);
  const [showConfirmPrune, setShowConfirmPrune] = useState(false);
  const [confirmRestoreItem, setConfirmRestoreItem] = useState<TrashBinItem | null>(null);
  const [confirmPurgeItem, setConfirmPurgeItem] = useState<TrashBinItem | null>(null);

  useEffect(() => {
    if (moduleMode === 'sync') {
      const raw = new URLSearchParams(searchQuery ?? '').get('sync_status') ?? '';
      if (raw === 'synced' || raw === 'failed' || raw === 'conflict') {
        setSyncStatusFilter(raw);
      }
    }
  }, [moduleMode, searchQuery]);

  useEffect(() => {
    setSearch('');
    setShowFilters(false);
  }, [moduleMode]);

  // Create user modal
  const [showUserForm, setShowUserForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRoleName, setNewRoleName] = useState<'petani' | 'super_admin'>('petani');
  const [savingUser, setSavingUser] = useState(false);
  const [userFormError, setUserFormError] = useState<string | null>(null);

  // Edit user role modal
  const [editingRoleUser, setEditingRoleUser] = useState<UserListItem | null>(null);
  const [editRoleTarget, setEditRoleTarget] = useState<'petani' | 'super_admin'>('petani');
  const [savingRoleEdit, setSavingRoleEdit] = useState(false);

  // Create organization modal
  const [showOrgForm, setShowOrgForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgCode, setOrgCode] = useState('');
  const [orgAddress, setOrgAddress] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgFormError, setOrgFormError] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Strictly surface only active product roles (`super_admin` and `petani`)
  const visibleRolesList = useMemo(
    () => rolesList.filter((r) => isActiveProductRole(r.name)),
    [rolesList],
  );

  const serverSearch = moduleMode === 'roles' ? search.trim() : '';

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        if (moduleMode === 'roles') {
          if (accessSection === 'usage') {
            const [uRes, oRes, rRes] = await Promise.all([
              canViewUsers ? apiClient.users({ per_page: 50 }, signal).catch(() => null) : Promise.resolve(null),
              canViewOrgs ? apiClient.organizations({ per_page: 50 }, signal).catch(() => null) : Promise.resolve(null),
              canViewRoles ? apiClient.roles(signal).catch(() => null) : Promise.resolve(null),
            ]);
            if (!signal?.aborted) {
              if (uRes) {
                setUsers(uRes.items ?? []);
                if (uRes.pagination) setUsersPagination(uRes.pagination);
              }
              if (oRes) setOrgs(oRes.items ?? []);
              if (Array.isArray(rRes)) setRolesList(rRes);
            }
          } else if (accessSection === 'organizations' && canViewOrgs) {
            const res = await apiClient.organizations(
              { search: serverSearch || undefined, per_page: 50 },
              signal,
            );
            if (!signal?.aborted) setOrgs(res?.items ?? []);
          } else if (accessSection === 'users' && canViewUsers) {
            const res = await apiClient.users(
              {
                search: serverSearch || undefined,
                role: userRoleFilter || undefined,
                is_active:
                  userStatusFilter === 'active'
                    ? true
                    : userStatusFilter === 'inactive'
                      ? false
                      : undefined,
                page: usersPage,
                per_page: 20,
              },
              signal,
            );
            if (!signal?.aborted) {
              setUsers(res?.items ?? []);
              if (res?.pagination) setUsersPagination(res.pagination);
            }
          } else if (accessSection === 'roles' && canViewRoles) {
            const res = await apiClient.roles(signal);
            if (!signal?.aborted) setRolesList(Array.isArray(res) ? res : []);
          }
        } else if (moduleMode === 'sync' && canViewSync) {
          const res = await apiClient.syncLogs(
            { sync_status: syncStatusFilter || undefined, per_page: 40 },
            signal,
          );
          if (!signal?.aborted) setSyncLogs(res?.items ?? []);
        } else if (moduleMode === 'audit' && canViewAudit) {
          const res = await apiClient.auditLogs({ per_page: 40 }, signal);
          if (!signal?.aborted) setAudits(res?.items ?? []);
        } else if (moduleMode === 'trash' && isSuperAdmin) {
          const res = await apiClient.trashBin(trashEntityFilter || undefined, signal);
          if (!signal?.aborted) setTrashData(res);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal?.aborted) {
          setError(err instanceof ApiError ? err.message : 'Gagal memuat data sistem & audit.');
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [
      moduleMode,
      accessSection,
      serverSearch,
      userRoleFilter,
      userStatusFilter,
      usersPage,
      syncStatusFilter,
      trashEntityFilter,
      isSuperAdmin,
      canViewUsers,
      canViewOrgs,
      canViewRoles,
      canViewSync,
      canViewAudit,
    ],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => void loadData(controller.signal), 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadData]);

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || newPassword.length < 8) {
      setUserFormError('Nama, email, dan kata sandi minimal 8 karakter wajib diisi.');
      return;
    }
    setSavingUser(true);
    setUserFormError(null);
    setError(null);
    try {
      await apiClient.createUser({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role_names: [newRoleName],
        is_active: true,
      });
      setShowUserForm(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRoleName('petani');
      setFeedback('Pengguna baru berhasil ditambahkan.');
      void loadData();
    } catch (err) {
      setUserFormError(err instanceof ApiError ? err.message : 'Gagal membuat akun pengguna.');
    } finally {
      setSavingUser(false);
    }
  }

  async function handleSaveUserRole(e: FormEvent) {
    e.preventDefault();
    if (!editingRoleUser) return;
    setSavingRoleEdit(true);
    setError(null);
    try {
      await apiClient.updateUser(editingRoleUser.id, {
        role_names: [editRoleTarget],
      });
      setFeedback(
        `Peran akun ${editingRoleUser.name} diperbarui menjadi ${formatRoleLabel(editRoleTarget)}.`,
      );
      setEditingRoleUser(null);
      void loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal memperbarui peran pengguna.');
      setEditingRoleUser(null);
    } finally {
      setSavingRoleEdit(false);
    }
  }

  async function handleCreateOrganization(e: FormEvent) {
    e.preventDefault();
    if (!orgName.trim()) {
      setOrgFormError('Nama organisasi wajib diisi.');
      return;
    }
    setSavingOrg(true);
    setOrgFormError(null);
    setError(null);
    try {
      await apiClient.createOrganization({
        name: orgName.trim(),
        code: orgCode.trim() || undefined,
        address: orgAddress.trim() || undefined,
      });
      setShowOrgForm(false);
      setOrgName('');
      setOrgCode('');
      setOrgAddress('');
      setFeedback('Organisasi baru berhasil ditambahkan.');
      void loadData();
    } catch (err) {
      setOrgFormError(err instanceof ApiError ? err.message : 'Gagal menambahkan organisasi.');
    } finally {
      setSavingOrg(false);
    }
  }

  async function handleToggleUserActive(u: UserListItem) {
    setBusyAction(`user-${u.id}`);
    setError(null);
    try {
      const nextActive = u.is_active === false;
      await apiClient.updateUser(u.id, { is_active: nextActive });
      setConfirmToggleUser(null);
      setFeedback(
        nextActive
          ? `Akun ${u.name} diaktifkan kembali.`
          : `Akun ${u.name} dinonaktifkan dan seluruh sesi/token dicabut.`,
      );
      void loadData();
    } catch (err) {
      setConfirmToggleUser(null);
      setError(err instanceof ApiError ? err.message : 'Gagal memperbarui status pengguna.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmRestoreTrash() {
    if (!confirmRestoreItem) return;
    setBusyAction(`restore-${confirmRestoreItem.id}`);
    setError(null);
    try {
      await apiClient.restoreTrashItem(confirmRestoreItem.entity, confirmRestoreItem.id);
      setConfirmRestoreItem(null);
      setFeedback('Data berhasil dipulihkan.');
      void loadData();
    } catch (err) {
      setConfirmRestoreItem(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal memulihkan data terhapus karena konflik atau ketergantungan induk.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleForceDeleteTrash() {
    if (!confirmPurgeItem) return;
    setBusyAction(`purge-${confirmPurgeItem.id}`);
    setError(null);
    try {
      await apiClient.forceDeleteTrashItem(confirmPurgeItem.entity, confirmPurgeItem.id);
      setFeedback(
        `${confirmPurgeItem.entity_label} "${confirmPurgeItem.name}" telah dimusnahkan permanen.`,
      );
      setConfirmPurgeItem(null);
      void loadData();
    } catch (err) {
      setConfirmPurgeItem(null);
      setError(
        err instanceof ApiError
          ? err.message
          : 'Gagal menghapus permanen karena ketergantungan data.',
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunRetentionPrune() {
    setBusyAction('prune-all');
    setError(null);
    try {
      const res = await apiClient.pruneTrashBin();
      setShowConfirmPrune(false);
      setFeedback(res.summary || 'Pemangkasan data melewati masa retensi selesai dijalankan.');
      void loadData();
    } catch (err) {
      setShowConfirmPrune(false);
      setError(err instanceof ApiError ? err.message : 'Gagal menjalankan pemangkasan retensi.');
    } finally {
      setBusyAction(null);
    }
  }

  const auditActionOptions = useMemo(() => {
    const set = new Set<string>();
    audits.forEach((a) => {
      if (a.action) set.add(a.action);
    });
    return Array.from(set).sort();
  }, [audits]);

  const filteredAudits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return audits.filter((a) => {
      if (auditActionFilter && a.action !== auditActionFilter) return false;
      if (!q) return true;
      const actor = (a.user?.name ?? 'Sistem').toLowerCase();
      const action = (a.action ?? '').toLowerCase();
      const target = (a.table_name || a.auditable_type?.split('\\').pop() || '').toLowerCase();
      return actor.includes(q) || action.includes(q) || target.includes(q);
    });
  }, [audits, auditActionFilter, search]);

  const filteredSyncLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return syncLogs;
    return syncLogs.filter((log) => {
      const actor = (log.user?.name ?? 'Petani').toLowerCase();
      const device = (log.device_identifier ?? '').toLowerCase();
      const entity = (log.entity_type ?? '').toLowerCase();
      const message = (log.error_message ?? '').toLowerCase();
      return actor.includes(q) || device.includes(q) || entity.includes(q) || message.includes(q);
    });
  }, [syncLogs, search]);

  const filteredTrashItems = useMemo(() => {
    const items = trashData?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const name = (item.name ?? '').toLowerCase();
      const code = (item.code ?? '').toLowerCase();
      const parent = (item.parent_label ?? '').toLowerCase();
      const label = (item.entity_label ?? '').toLowerCase();
      return name.includes(q) || code.includes(q) || parent.includes(q) || label.includes(q);
    });
  }, [trashData, search]);

  const trashEntityLabels: Record<string, string> = {
    villages: 'Desa',
    blocks: 'Blok',
    gardens: 'Kebun',
    trees: 'Pohon Durian',
    varieties: 'Varietas Durian',
    products: 'Produk Pertanian',
    categories: 'Kategori Produk',
    owners: 'Profil Petani / Pemilik',
    farmers: 'Penugasan Kebun',
    users: 'Pengguna',
  };

  const syncStatusLabels: Record<string, string> = {
    synced: 'Tersinkron',
    failed: 'Gagal',
    conflict: 'Konflik',
  };

  const activeNavKey =
    moduleMode === 'audit'
      ? 'admin-audit'
      : moduleMode === 'sync'
        ? 'admin-sync'
        : moduleMode === 'trash'
          ? 'admin-trash'
          : accessSection === 'users'
            ? 'admin-users'
            : accessSection === 'organizations'
              ? 'admin-orgs'
              : 'admin-roles';

  const pageTitle =
    moduleMode === 'audit'
      ? 'Audit Log'
      : moduleMode === 'sync'
        ? 'Log Sinkronisasi'
        : moduleMode === 'trash'
          ? 'Pusat Data Terhapus'
          : accessSection === 'users'
            ? 'Pengguna'
            : accessSection === 'organizations'
              ? 'Organisasi'
              : accessSection === 'usage'
                ? 'Penggunaan Akses'
                : 'Role & Permission';

  const activeUsersCount = users.filter((u) => u.is_active !== false).length;
  const activeSessionRoles = roles.filter((r) => isActiveProductRole(r));
  const displayedSessionRoles = activeSessionRoles.length > 0 ? activeSessionRoles : roles;
  const userPanelFilterCount = (userRoleFilter ? 1 : 0) + (userStatusFilter ? 1 : 0);

  function selectAccessSection(nextKey: AccessSectionKey) {
    setAccessSection(nextKey);
    setSearch('');
    setUserRoleFilter('');
    setUserStatusFilter('');
    setShowFilters(false);
    setUsersPage(1);
    onNavigate(`${ROUTES.adminRoles}?section=${nextKey}`);
  }

  return (
    <AdminLayout
      activePage={activeNavKey}
      breadcrumbTitle={pageTitle}
      onNavigate={onNavigate}
    >
      <section className="card">
        {/* Consolidated internal sections ONLY inside Pengguna & Akses (FR-NAV-08) */}
        {moduleMode === 'roles' && allowedAccessSections.length > 0 && (
          <div
            className="tab-strip"
            role="tablist"
            aria-label="Bagian administrasi Pengguna dan Akses"
            style={{ marginTop: 0, marginBottom: 16 }}
            onKeyDown={(e) => {
              if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
              const currentIdx = allowedAccessSections.findIndex((s) => s.key === accessSection);
              if (currentIdx < 0) return;
              e.preventDefault();
              let nextIdx = currentIdx;
              if (e.key === 'ArrowRight') {
                nextIdx = (currentIdx + 1) % allowedAccessSections.length;
              } else if (e.key === 'ArrowLeft') {
                nextIdx =
                  (currentIdx - 1 + allowedAccessSections.length) % allowedAccessSections.length;
              } else if (e.key === 'Home') {
                nextIdx = 0;
              } else if (e.key === 'End') {
                nextIdx = allowedAccessSections.length - 1;
              }
              const nextSec = allowedAccessSections[nextIdx];
              if (nextSec) {
                selectAccessSection(nextSec.key);
                const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                buttons[nextIdx]?.focus();
              }
            }}
          >
            {allowedAccessSections.map((sec) => (
              <button
                key={sec.key}
                type="button"
                role="tab"
                tabIndex={accessSection === sec.key ? 0 : -1}
                aria-selected={accessSection === sec.key}
                className={accessSection === sec.key ? 'tab-btn is-active' : 'tab-btn'}
                onClick={() => selectAccessSection(sec.key)}
              >
                {sec.label}
              </button>
            ))}
          </div>
        )}

        <div className="page-header-row">
          <div>
            <h1 className="page-title">{pageTitle}</h1>
            <p className="text-body text-secondary">
              {moduleMode === 'audit'
                ? 'Rekam jejak perubahan data, pemulihan, dan aktivitas sistem yang tidak dapat diubah.'
                : moduleMode === 'sync'
                  ? 'Pemantauan status transaksi sinkronisasi perangkat mobile lapangan.'
                  : moduleMode === 'trash'
                    ? 'Pusat pemulihan dan pemangkasan data terhapus lunak khusus Super Admin.'
                    : 'Administrasi penggunaan akses, organisasi, pengguna, serta peran Super Admin dan Petani.'}
            </p>
          </div>

          <div className="page-header-actions">
            {moduleMode === 'roles' && accessSection === 'users' && canManageUsers && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setUserFormError(null);
                  setShowUserForm(true);
                }}
              >
                Tambah Pengguna
              </button>
            )}

            {moduleMode === 'roles' && accessSection === 'organizations' && canManageOrgs && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setOrgFormError(null);
                  setShowOrgForm(true);
                }}
              >
                Tambah Organisasi
              </button>
            )}

            {moduleMode === 'trash' && isSuperAdmin && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busyAction === 'prune-all'}
                onClick={() => setShowConfirmPrune(true)}
              >
                {busyAction === 'prune-all' ? 'Memangkas…' : 'Bersihkan > 30 Hari'}
              </button>
            )}
          </div>
        </div>

        {((moduleMode === 'roles' &&
          ((accessSection === 'users' && canViewUsers) ||
            (accessSection === 'organizations' && canViewOrgs))) ||
          (moduleMode === 'sync' && canViewSync) ||
          (moduleMode === 'audit' && canViewAudit) ||
          (moduleMode === 'trash' && isSuperAdmin)) && (
          <search
            className="page-header-actions"
            style={{ marginTop: 14, justifyContent: 'flex-start' }}
          >
            <input
              type="search"
              aria-label={
                moduleMode === 'audit'
                  ? 'Cari catatan audit'
                  : moduleMode === 'sync'
                    ? 'Cari log sinkronisasi'
                    : moduleMode === 'trash'
                      ? 'Cari data terhapus'
                      : accessSection === 'users'
                        ? 'Cari pengguna'
                        : 'Cari organisasi'
              }
              className="field-input search-input"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (moduleMode === 'roles' && accessSection === 'users') {
                  setUsersPage(1);
                }
              }}
              placeholder={
                moduleMode === 'audit'
                  ? 'Cari pelaku, aksi, atau tabel…'
                  : moduleMode === 'sync'
                    ? 'Cari pengguna, perangkat, atau objek…'
                    : moduleMode === 'trash'
                      ? 'Cari nama, kode, atau wilayah induk…'
                      : accessSection === 'users'
                        ? 'Cari nama atau email…'
                        : 'Cari nama atau kode organisasi…'
              }
            />

            {moduleMode === 'roles' && accessSection === 'users' && canViewUsers && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{userPanelFilterCount > 0 ? ` (${userPanelFilterCount})` : ''}
              </button>
            )}

            {moduleMode === 'sync' && canViewSync && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{syncStatusFilter ? ' (1)' : ''}
              </button>
            )}

            {moduleMode === 'audit' && canViewAudit && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{auditActionFilter ? ' (1)' : ''}
              </button>
            )}

            {moduleMode === 'trash' && isSuperAdmin && (
              <button
                type="button"
                className="btn btn-secondary"
                aria-expanded={showFilters}
                onClick={() => setShowFilters((prev) => !prev)}
              >
                Filter{trashEntityFilter ? ' (1)' : ''}
              </button>
            )}
          </search>
        )}

        {showFilters && moduleMode === 'roles' && accessSection === 'users' && canViewUsers && (
          <div className="filter-panel" aria-label="Filter pengguna">
            <div className="field">
              <label htmlFor="adm-user-role" className="field-label">
                Peran
              </label>
              <select
                id="adm-user-role"
                className="field-input"
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUsersPage(1);
                }}
              >
                <option value="">Semua Peran</option>
                <option value="super_admin">Super Admin</option>
                <option value="petani">Petani</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="adm-user-status" className="field-label">
                Status
              </label>
              <select
                id="adm-user-status"
                className="field-input"
                value={userStatusFilter}
                onChange={(e) => {
                  setUserStatusFilter(e.target.value);
                  setUsersPage(1);
                }}
              >
                <option value="">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!userRoleFilter && !userStatusFilter}
                onClick={() => {
                  setUserRoleFilter('');
                  setUserStatusFilter('');
                  setUsersPage(1);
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

        {moduleMode === 'roles' &&
          accessSection === 'users' &&
          (userRoleFilter || userStatusFilter) && (
            <div className="active-chips-row" aria-label="Filter pengguna aktif">
              {userRoleFilter && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    setUserRoleFilter('');
                    setUsersPage(1);
                  }}
                >
                  <span>Peran: {formatRoleLabel(userRoleFilter)}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
              {userStatusFilter && (
                <button
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    setUserStatusFilter('');
                    setUsersPage(1);
                  }}
                >
                  <span>Status: {userStatusFilter === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
          )}

        {showFilters && moduleMode === 'sync' && canViewSync && (
          <div className="filter-panel" aria-label="Filter status sinkronisasi">
            <div className="field">
              <label htmlFor="adm-sync-status" className="field-label">
                Status Sinkronisasi
              </label>
              <select
                id="adm-sync-status"
                className="field-input"
                value={syncStatusFilter}
                onChange={(e) => setSyncStatusFilter(e.target.value)}
              >
                <option value="">Semua Status Sync</option>
                <option value="synced">Tersinkron</option>
                <option value="failed">Gagal</option>
                <option value="conflict">Konflik</option>
              </select>
            </div>
            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!syncStatusFilter}
                onClick={() => setSyncStatusFilter('')}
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

        {moduleMode === 'sync' && syncStatusFilter && (
          <div className="active-chips-row" aria-label="Filter sinkronisasi aktif">
            <button
              type="button"
              className="filter-chip"
              onClick={() => setSyncStatusFilter('')}
            >
              <span>Status: {syncStatusLabels[syncStatusFilter] ?? syncStatusFilter}</span>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )}

        {showFilters && moduleMode === 'audit' && canViewAudit && (
          <div className="filter-panel" aria-label="Filter catatan audit">
            <div className="field">
              <label htmlFor="adm-audit-action" className="field-label">
                Jenis Aksi
              </label>
              <select
                id="adm-audit-action"
                className="field-input"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
              >
                <option value="">Semua Aksi</option>
                {auditActionOptions.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>
            </div>
            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!auditActionFilter}
                onClick={() => setAuditActionFilter('')}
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

        {moduleMode === 'audit' && auditActionFilter && (
          <div className="active-chips-row" aria-label="Filter audit aktif">
            <button
              type="button"
              className="filter-chip"
              onClick={() => setAuditActionFilter('')}
            >
              <span>Aksi: {auditActionFilter}</span>
              <span aria-hidden="true">×</span>
            </button>
          </div>
        )}

        {showFilters && moduleMode === 'trash' && isSuperAdmin && (
          <div className="filter-panel" aria-label="Filter objek data terhapus">
            <div className="field">
              <label htmlFor="adm-trash-entity" className="field-label">
                Jenis Objek
              </label>
              <select
                id="adm-trash-entity"
                className="field-input"
                value={trashEntityFilter}
                onChange={(e) => setTrashEntityFilter(e.target.value)}
              >
                <option value="">Semua Objek</option>
                <option value="villages">Desa</option>
                <option value="blocks">Blok</option>
                <option value="gardens">Kebun</option>
                <option value="trees">Pohon Durian</option>
                <option value="varieties">Varietas Durian</option>
                <option value="products">Produk Pertanian</option>
                <option value="categories">Kategori Produk</option>
                <option value="owners">Profil Petani / Pemilik</option>
                <option value="farmers">Penugasan Kebun</option>
                <option value="users">Pengguna</option>
              </select>
            </div>
            <div
              className="field"
              style={{ alignSelf: 'end', display: 'flex', gap: 8, flexWrap: 'wrap' }}
            >
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                disabled={!trashEntityFilter}
                onClick={() => setTrashEntityFilter('')}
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

        {moduleMode === 'trash' && trashEntityFilter && (
          <div className="active-chips-row" aria-label="Filter data terhapus aktif">
            <button
              type="button"
              className="filter-chip"
              onClick={() => setTrashEntityFilter('')}
            >
              <span>Objek: {trashEntityLabels[trashEntityFilter] ?? trashEntityFilter}</span>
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
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-secondary btn-compact"
                onClick={() => void loadData()}
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-body text-secondary" role="status" style={{ marginTop: 20 }}>
            Memuat data…
          </p>
        ) : moduleMode === 'roles' ? (
          allowedAccessSections.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Akses ditolak</strong>
              <p>Akun Anda tidak memiliki izin untuk mengakses bagian administrasi ini.</p>
            </div>
          ) : accessSection === 'usage' ? (
            <div style={{ marginTop: 20, display: 'grid', gap: 18 }}>
              <div className="summary-ledger-strip" aria-label="Ringkasan penggunaan akses">
                <div className="summary-ledger-cell">
                  <span className="summary-ledger-label">Peran Sesi Saat Ini</span>
                  <span className="summary-ledger-value" style={{ fontSize: '1.125rem' }}>
                    {displayedSessionRoles.length > 0
                      ? displayedSessionRoles.map((r) => formatRoleLabel(r)).join(', ')
                      : 'Petani'}
                  </span>
                </div>
                {canViewOrgs && (
                  <div className="summary-ledger-cell">
                    <span className="summary-ledger-label">Organisasi Terdaftar</span>
                    <span className="summary-ledger-value">{formatNumberId(orgs.length)}</span>
                  </div>
                )}
                {canViewUsers && (
                  <div className="summary-ledger-cell">
                    <span className="summary-ledger-label">Pengguna Aktif</span>
                    <span className="summary-ledger-value">
                      {formatNumberId(activeUsersCount)}{' '}
                      <span className="text-sm text-secondary" style={{ fontWeight: 400 }}>
                        dari {formatNumberId(usersPagination.total || users.length)}
                      </span>
                    </span>
                  </div>
                )}
                {canViewRoles && (
                  <div className="summary-ledger-cell">
                    <span className="summary-ledger-label">Peran Produk Aktif</span>
                    <span className="summary-ledger-value">
                      {formatNumberId(visibleRolesList.length)}
                    </span>
                  </div>
                )}
              </div>

              <div className="card-raised" style={{ display: 'grid', gap: 6 }}>
                <strong className="text-sm">Cakupan Akses &amp; Izin Aktif</strong>
                <p className="text-sm text-secondary">{describeRoleScope(roles)}</p>
                <p className="text-sm text-secondary">
                  Akun masuk: <strong>{user?.name || '—'}</strong> ({user?.email || '—'}) •{' '}
                  {isSuperAdmin
                    ? 'Seluruh izin administrasi aktif (Super Admin).'
                    : `${formatNumberId(permissions.length)} izin operasional aktif.`}
                </p>
              </div>
            </div>
          ) : accessSection === 'organizations' ? (
            !canViewOrgs ? (
              <div className="empty-state" style={{ marginTop: 20 }}>
                <strong>Akses ditolak</strong>
                <p>Anda tidak memiliki izin untuk melihat daftar organisasi.</p>
              </div>
            ) : orgs.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 20 }}>
                <strong>Belum ada data organisasi untuk ditampilkan.</strong>
              </div>
            ) : (
              <div
                className="table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Daftar organisasi"
                style={{ marginTop: 20 }}
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Nama Organisasi</th>
                      <th scope="col">Kode</th>
                      <th scope="col">Alamat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orgs.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <strong>{o.name}</strong>
                        </td>
                        <td>{o.code ? <span className="inline-code">{o.code}</span> : '—'}</td>
                        <td>{o.address || 'Belum tersedia'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : accessSection === 'users' ? (
            !canViewUsers ? (
              <div className="empty-state" style={{ marginTop: 20 }}>
                <strong>Akses ditolak</strong>
                <p>Anda tidak memiliki izin untuk melihat daftar pengguna.</p>
              </div>
            ) : users.length === 0 ? (
              <div className="empty-state" style={{ marginTop: 20 }}>
                <strong>Tidak ada pengguna yang cocok</strong>
                <p>Ubah kata kunci pencarian atau reset filter peran/status.</p>
                {(search || userRoleFilter || userStatusFilter) && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => {
                        setSearch('');
                        setUserRoleFilter('');
                        setUserStatusFilter('');
                        setUsersPage(1);
                      }}
                    >
                      Reset filter pengguna
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <div
                  className="table-wrap territory-desktop-table"
                  tabIndex={0}
                  role="region"
                  aria-label="Daftar pengguna"
                  style={{ marginTop: 20 }}
                >
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Nama</th>
                        <th scope="col">Email</th>
                        <th scope="col">Peran</th>
                        <th scope="col">Status</th>
                        {canManageUsers && <th scope="col">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => {
                        const rawRoles = (u.roles ?? []).map((r) =>
                          typeof r === 'string' ? r : r.name,
                        );
                        const isTargetSuper = rawRoles.includes('super_admin');
                        const productRolesOnly = rawRoles.filter((r) => isActiveProductRole(r));
                        const roleLabel =
                          productRolesOnly.length > 0
                            ? productRolesOnly.map((r) => formatRoleLabel(r)).join(', ')
                            : 'Petani';
                        const isSelf = user?.id === u.id;
                        return (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.name}</strong>
                            </td>
                            <td>{u.email}</td>
                            <td>
                              <span
                                className={
                                  isTargetSuper
                                    ? 'status-badge status-badge--info'
                                    : 'status-badge'
                                }
                              >
                                <span>{roleLabel}</span>
                              </span>
                            </td>
                            <td>
                              <span
                                className={
                                  u.is_active !== false
                                    ? 'status-badge status-badge--success'
                                    : 'status-badge'
                                }
                              >
                                <span aria-hidden="true">
                                  {u.is_active !== false ? '✓' : '○'}
                                </span>
                                <span>{u.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                              </span>
                            </td>
                            {canManageUsers && (
                              <td>
                                <div className="row-actions-split">
                                  {isSuperAdmin && !isSelf && (
                                    <button
                                      type="button"
                                      className="btn btn-outline btn-compact"
                                      onClick={() => {
                                        setEditingRoleUser(u);
                                        setEditRoleTarget(isTargetSuper ? 'super_admin' : 'petani');
                                      }}
                                    >
                                      Ubah peran
                                    </button>
                                  )}
                                  {(!isTargetSuper || isSuperAdmin) && !isSelf && (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-compact"
                                      disabled={busyAction === `user-${u.id}`}
                                      onClick={() => setConfirmToggleUser(u)}
                                    >
                                      {u.is_active !== false ? 'Nonaktifkan' : 'Aktifkan'}
                                    </button>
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

                <div className="territory-mobile-list" style={{ marginTop: 16 }}>
                  {users.map((u) => {
                    const rawRoles = (u.roles ?? []).map((r) =>
                      typeof r === 'string' ? r : r.name,
                    );
                    const isTargetSuper = rawRoles.includes('super_admin');
                    const productRolesOnly = rawRoles.filter((r) => isActiveProductRole(r));
                    const roleLabel =
                      productRolesOnly.length > 0
                        ? productRolesOnly.map((r) => formatRoleLabel(r)).join(', ')
                        : 'Petani';
                    const isSelf = user?.id === u.id;
                    return (
                      <article key={u.id} className="garden-mobile-card">
                        <div className="garden-mobile-head">
                          <div>
                            <h2 className="garden-mobile-title">{u.name}</h2>
                            <p className="text-sm text-secondary">{u.email}</p>
                          </div>
                          <span
                            className={
                              u.is_active !== false
                                ? 'status-badge status-badge--success'
                                : 'status-badge'
                            }
                          >
                            <span>{u.is_active !== false ? 'Aktif' : 'Nonaktif'}</span>
                          </span>
                        </div>
                        <p className="text-sm text-secondary">Peran: {roleLabel}</p>
                        {canManageUsers && !isSelf && (!isTargetSuper || isSuperAdmin) && (
                          <div className="garden-mobile-actions">
                            {isSuperAdmin && (
                              <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                  setEditingRoleUser(u);
                                  setEditRoleTarget(isTargetSuper ? 'super_admin' : 'petani');
                                }}
                              >
                                Ubah peran
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-outline"
                              disabled={busyAction === `user-${u.id}`}
                              onClick={() => setConfirmToggleUser(u)}
                            >
                              {u.is_active !== false ? 'Nonaktifkan' : 'Aktifkan'}
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {usersPagination.last_page > 1 && (
                  <div className="pagination-bar">
                    <span className="text-sm text-secondary">
                      Halaman {usersPagination.current_page} dari {usersPagination.last_page} (
                      {formatNumberId(usersPagination.total)} pengguna)
                    </span>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={usersPagination.current_page <= 1}
                        onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                      >
                        Sebelumnya
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={usersPagination.current_page >= usersPagination.last_page}
                        onClick={() => setUsersPage((p) => p + 1)}
                      >
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </>
            )
          ) : !canViewRoles ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Akses ditolak</strong>
              <p>Anda tidak memiliki izin untuk melihat definisi peran dan izin.</p>
            </div>
          ) : visibleRolesList.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Belum ada definisi peran untuk ditampilkan.</strong>
            </div>
          ) : (
            <div style={{ marginTop: 20, display: 'grid', gap: 14 }}>
              {visibleRolesList.map((r) => {
                const isExpanded = expandedRoleId === r.id;
                const permList = r.permissions ?? [];
                return (
                  <article key={r.id} className="card-raised" style={{ display: 'grid', gap: 10 }}>
                    <div className="page-header-row">
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong>{formatRoleLabel(r.name)}</strong>
                          <span className="inline-code">{r.name}</span>
                        </div>
                        <p className="text-sm text-secondary" style={{ marginTop: 4 }}>
                          {r.name === 'super_admin'
                            ? 'Administrasi penuh lintas organisasi, pengguna, role/permission, audit, dan pusat data terhapus.'
                            : 'Mengelola kebun dalam cakupan akun, pohon durian, pengukuran, aktivitas perawatan, dan laporan hasil panen.'}
                        </p>
                      </div>
                      <div className="row-actions">
                        <span className="status-badge status-badge--info">
                          <span>{formatNumberId(permList.length)} izin</span>
                        </span>
                        {permList.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-compact"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedRoleId(isExpanded ? null : r.id)}
                          >
                            {isExpanded ? 'Sembunyikan izin' : 'Rincian izin'}
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && permList.length > 0 && (
                      <div className="variety-pills" style={{ marginTop: 4 }}>
                        {permList.map((p) => {
                          const permName = typeof p === 'string' ? p : p.name;
                          return (
                            <span key={permName} className="status-badge" title={permName}>
                              <span>{permName}</span>
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )
        ) : moduleMode === 'sync' ? (
          !canViewSync ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Akses ditolak</strong>
              <p>Anda tidak memiliki izin untuk melihat log sinkronisasi mobile.</p>
            </div>
          ) : filteredSyncLogs.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>
                {search || syncStatusFilter
                  ? 'Tidak ada log sinkronisasi yang cocok'
                  : 'Belum ada log sinkronisasi mobile'}
              </strong>
              <p>
                {search || syncStatusFilter
                  ? 'Ubah kata kunci pencarian atau reset filter status sinkronisasi.'
                  : 'Operasi sinkronisasi dari aplikasi mobile lapangan akan tercatat di sini.'}
              </p>
              {(search || syncStatusFilter) && (
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => {
                      setSearch('');
                      setSyncStatusFilter('');
                    }}
                  >
                    Reset semua
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Log sinkronisasi"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Waktu</th>
                    <th scope="col">Pengguna / Perangkat</th>
                    <th scope="col">Objek</th>
                    <th scope="col">Status</th>
                    <th scope="col">Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSyncLogs.map((log) => (
                    <tr key={String(log.id)}>
                      <td>
                        {log.synced_at || log.created_at
                          ? formatDateId(log.synced_at || log.created_at || '')
                          : '—'}
                      </td>
                      <td>
                        <strong>{log.user?.name ?? 'Petani'}</strong>
                        {log.device_identifier && (
                          <div className="text-sm text-secondary">{log.device_identifier}</div>
                        )}
                      </td>
                      <td>{log.entity_type || '—'}</td>
                      <td>
                        <span
                          className={
                            log.sync_status === 'synced'
                              ? 'status-badge status-badge--success'
                              : log.sync_status === 'conflict'
                                ? 'status-badge status-badge--warning'
                                : 'status-badge status-badge--error'
                          }
                        >
                          <span aria-hidden="true">
                            {log.sync_status === 'synced' ? '✓' : '!'}
                          </span>
                          <span>
                            {log.sync_status === 'synced'
                              ? 'Tersinkron'
                              : log.sync_status === 'conflict'
                                ? 'Konflik'
                                : 'Gagal'}
                          </span>
                        </span>
                      </td>
                      <td>{log.error_message || 'Berhasil'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : moduleMode === 'audit' ? (
          !canViewAudit ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>Akses ditolak</strong>
              <p>Anda tidak memiliki izin untuk melihat Audit Log.</p>
            </div>
          ) : filteredAudits.length === 0 ? (
            <div className="empty-state" style={{ marginTop: 20 }}>
              <strong>
                {search || auditActionFilter
                  ? 'Tidak ada catatan audit yang cocok'
                  : 'Belum ada catatan audit'}
              </strong>
              <p>
                {search || auditActionFilter
                  ? 'Ubah kata kunci pencarian atau reset filter jenis aksi.'
                  : 'Perubahan data penting, pemulihan, dan operasi QR massal akan tampil di sini.'}
              </p>
              {(search || auditActionFilter) && (
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => {
                      setSearch('');
                      setAuditActionFilter('');
                    }}
                  >
                    Reset semua
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              className="table-wrap"
              tabIndex={0}
              role="region"
              aria-label="Audit log perubahan"
              style={{ marginTop: 20 }}
            >
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Waktu</th>
                    <th scope="col">Pelaku</th>
                    <th scope="col">Aksi</th>
                    <th scope="col">Tabel / Objek</th>
                    <th scope="col">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAudits.map((a) => (
                    <tr key={String(a.id)}>
                      <td>{a.created_at ? formatDateId(a.created_at) : '—'}</td>
                      <td>{a.user?.name ?? 'Sistem'}</td>
                      <td>
                        <span className="status-badge">
                          <span>{a.action}</span>
                        </span>
                      </td>
                      <td>{a.table_name || a.auditable_type?.split('\\').pop() || '—'}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-compact"
                          onClick={() => setSelectedAudit(a)}
                        >
                          Lihat perubahan
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !isSuperAdmin ? (
          <div className="empty-state" style={{ marginTop: 20 }}>
            <strong>Akses ditolak</strong>
            <p>Pusat Data Terhapus hanya dapat dilihat dan diakses oleh Super Admin.</p>
          </div>
        ) : (
          <div style={{ marginTop: 20, display: 'grid', gap: 16 }}>
            <div className="alert-box alert-box--neutral">
              <span>
                Data terhapus lunak dapat dipulihkan dalam masa retensi{' '}
                {trashData?.retention_days ?? 30} hari. Pemulihan memeriksa status wilayah induk
                dan keunikan kode terlebih dahulu.
              </span>
            </div>

            {filteredTrashItems.length === 0 ? (
              <div className="empty-state">
                <strong>
                  {search || trashEntityFilter
                    ? 'Tidak ada data terhapus yang cocok'
                    : 'Belum ada data untuk ditampilkan.'}
                </strong>
                <p>Tidak ada data terhapus lunak pada filter saat ini.</p>
                {(search || trashEntityFilter) && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={() => {
                        setSearch('');
                        setTrashEntityFilter('');
                      }}
                    >
                      Reset semua
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div
                className="table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Daftar data terhapus lunak"
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Jenis Objek</th>
                      <th scope="col">Identitas</th>
                      <th scope="col">Wilayah / Induk</th>
                      <th scope="col">Dihapus Pada</th>
                      <th scope="col">Status Ketergantungan</th>
                      <th scope="col">Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTrashItems.map((item) => (
                      <tr key={`${item.entity}-${item.id}`}>
                        <td>
                          <span className="status-badge">
                            <span>{item.entity_label}</span>
                          </span>
                        </td>
                        <td>
                          <strong>{item.name}</strong>
                          {item.code && (
                            <div className="text-sm text-secondary">Kode: {item.code}</div>
                          )}
                        </td>
                        <td>{item.parent_label || '—'}</td>
                        <td>
                          <div>{formatDateId(item.deleted_at)}</div>
                          <div className="text-sm text-secondary">
                            Sisa retensi: {item.days_left} hari
                          </div>
                        </td>
                        <td>
                          {item.can_force_delete ? (
                            <span className="status-badge status-badge--success">
                              <span aria-hidden="true">✓</span>
                              <span>Tanpa turunan</span>
                            </span>
                          ) : (
                            <div>
                              <span className="status-badge status-badge--warning">
                                <span aria-hidden="true">!</span>
                                <span>Memiliki turunan</span>
                              </span>
                              <div className="text-sm text-secondary" style={{ marginTop: 4 }}>
                                Terhubung ke: {item.dependencies.join(', ')}
                              </div>
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="row-actions-split">
                            <button
                              type="button"
                              className="btn btn-primary btn-compact"
                              disabled={busyAction !== null}
                              onClick={() => setConfirmRestoreItem(item)}
                            >
                              Pulihkan
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-compact"
                              disabled={!item.can_force_delete || busyAction !== null}
                              onClick={() => setConfirmPurgeItem(item)}
                            >
                              Hapus permanen
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      <ModalDialog
        open={showUserForm}
        titleId="usr-add-title"
        onClose={() => setShowUserForm(false)}
        busy={savingUser}
        wide
      >
        <h2 id="usr-add-title">Tambah Pengguna</h2>
        <p className="text-sm text-secondary">
          Pilih peran sesuai cakupan produk: <strong>Petani</strong> untuk pengelolaan kebun sesuai
          cakupan akun, atau <strong>Super Admin</strong> untuk administrasi sistem menyeluruh.
        </p>
        {userFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{userFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateUser} className="auth-form">
          <fieldset className="form-section-fieldset">
            <legend className="form-section-legend">1. Identitas Akun</legend>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="nu-name" className="field-label">
                  Nama Lengkap
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <input
                id="nu-name"
                type="text"
                className="field-input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                autoComplete="name"
                required
              />
            </div>
            <div className="field">
              <div className="field-label-row">
                <label htmlFor="nu-email" className="field-label">
                  Email
                </label>
                <span className="field-required">Wajib</span>
              </div>
              <input
                id="nu-email"
                type="email"
                className="field-input"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </div>
          </fieldset>

          <fieldset className="form-section-fieldset">
            <legend className="form-section-legend">2. Kredensial &amp; Peran Aplikasi</legend>
            <div className="form-grid-2">
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="nu-pass" className="field-label">
                    Kata Sandi Awal
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <input
                  id="nu-pass"
                  type="password"
                  className="field-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="nu-role" className="field-label">
                    Peran Aplikasi
                  </label>
                  <span className="field-required">Wajib</span>
                </div>
                <select
                  id="nu-role"
                  className="field-input"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value as 'petani' | 'super_admin')}
                >
                  <option value="petani">Petani</option>
                  {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                </select>
              </div>
            </div>
          </fieldset>

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingUser}
              onClick={() => setShowUserForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingUser}>
              {savingUser ? 'Menyimpan…' : 'Buat pengguna'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingRoleUser)}
        titleId="usr-role-edit-title"
        onClose={() => setEditingRoleUser(null)}
        busy={savingRoleEdit}
      >
        <h2 id="usr-role-edit-title">Ubah Peran Pengguna</h2>
        <p className="text-sm text-secondary">
          Akun: <strong>{editingRoleUser?.name}</strong> ({editingRoleUser?.email})
        </p>
        <form onSubmit={handleSaveUserRole} className="auth-form">
          <div className="field">
            <label htmlFor="er-role" className="field-label">
              Peran Aplikasi
            </label>
            <select
              id="er-role"
              className="field-input"
              value={editRoleTarget}
              onChange={(e) => setEditRoleTarget(e.target.value as 'petani' | 'super_admin')}
            >
              <option value="petani">Petani</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </div>
          <div className="alert-box alert-box--neutral">
            <span className="text-sm">
              {editRoleTarget === 'super_admin'
                ? 'Perhatian: Super Admin memperoleh hak penuh atas pengguna, master wilayah, audit log, dan pusat data terhapus.'
                : 'Akun Petani hanya dapat mengakses kebun, pohon, aktivitas, dan panen yang berada dalam cakupan kepemilikan/penugasannya.'}
            </span>
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingRoleEdit}
              onClick={() => setEditingRoleUser(null)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingRoleEdit}>
              {savingRoleEdit ? 'Menyimpan…' : 'Simpan peran'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmToggleUser)}
        titleId="usr-toggle-confirm-title"
        onClose={() => setConfirmToggleUser(null)}
        busy={busyAction !== null}
      >
        <h2 id="usr-toggle-confirm-title">
          {confirmToggleUser?.is_active !== false
            ? 'Nonaktifkan Akun Pengguna?'
            : 'Aktifkan Kembali Akun Pengguna?'}
        </h2>
        <p className="text-body text-secondary">
          {confirmToggleUser?.is_active !== false ? (
            <>
              Anda akan menonaktifkan akun <strong>{confirmToggleUser?.name}</strong> (
              {confirmToggleUser?.email}). Seluruh sesi masuk dan token API/mobile akun ini akan
              langsung dicabut hingga diaktifkan kembali.
            </>
          ) : (
            <>
              Anda akan mengaktifkan kembali akun <strong>{confirmToggleUser?.name}</strong> (
              {confirmToggleUser?.email}) sehingga pengguna dapat masuk sesuai peran yang terdaftar.
            </>
          )}
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={busyAction !== null}
            onClick={() => setConfirmToggleUser(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className={
              confirmToggleUser?.is_active !== false ? 'btn btn-danger' : 'btn btn-primary'
            }
            disabled={busyAction !== null}
            onClick={() => {
              if (confirmToggleUser) {
                void handleToggleUserActive(confirmToggleUser);
              }
            }}
          >
            {busyAction
              ? 'Memproses…'
              : confirmToggleUser?.is_active !== false
                ? 'Ya, Nonaktifkan'
                : 'Ya, Aktifkan'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={showOrgForm}
        titleId="org-add-title"
        onClose={() => setShowOrgForm(false)}
        busy={savingOrg}
        wide
      >
        <h2 id="org-add-title">Tambah Organisasi</h2>
        {orgFormError && (
          <div className="alert-box alert-box--error" role="alert">
            <span>{orgFormError}</span>
          </div>
        )}
        <form onSubmit={handleCreateOrganization} className="auth-form">
          <div className="field">
            <div className="field-label-row">
              <label htmlFor="no-name" className="field-label">
                Nama Organisasi
              </label>
              <span className="field-required">Wajib</span>
            </div>
            <input
              id="no-name"
              type="text"
              className="field-input"
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="no-code" className="field-label">
              Kode Organisasi (Opsional)
            </label>
            <input
              id="no-code"
              type="text"
              className="field-input"
              value={orgCode}
              onChange={(e) => setOrgCode(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="no-addr" className="field-label">
              Alamat (Opsional)
            </label>
            <input
              id="no-addr"
              type="text"
              className="field-input"
              value={orgAddress}
              onChange={(e) => setOrgAddress(e.target.value)}
            />
          </div>
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={savingOrg}
              onClick={() => setShowOrgForm(false)}
            >
              Batal
            </button>
            <button type="submit" className="btn btn-primary" disabled={savingOrg}>
              {savingOrg ? 'Menyimpan…' : 'Simpan organisasi'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(selectedAudit)}
        titleId="aud-detail-title"
        onClose={() => setSelectedAudit(null)}
        wide
      >
        <h2 id="aud-detail-title">Detail Audit Perubahan</h2>
        <p className="text-sm text-secondary">
          Aksi: <strong>{selectedAudit?.action}</strong> • Tabel:{' '}
          <strong>{selectedAudit?.table_name || '—'}</strong> • Pelaku:{' '}
          <strong>{selectedAudit?.user?.name ?? 'Sistem'}</strong>
        </p>
        <div className="form-grid-2">
          <div className="card-raised">
            <strong className="text-sm">Nilai Sebelum</strong>
            <pre className="audit-json-box">
              {selectedAudit?.old_values
                ? JSON.stringify(selectedAudit.old_values, null, 2)
                : 'Tidak ada'}
            </pre>
          </div>
          <div className="card-raised">
            <strong className="text-sm">Nilai Sesudah</strong>
            <pre className="audit-json-box">
              {selectedAudit?.new_values
                ? JSON.stringify(selectedAudit.new_values, null, 2)
                : 'Tidak ada'}
            </pre>
          </div>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setSelectedAudit(null)}
          >
            Tutup
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={showConfirmPrune}
        titleId="prune-confirm-title"
        onClose={() => setShowConfirmPrune(false)}
        busy={busyAction === 'prune-all'}
      >
        <h2 id="prune-confirm-title">Bersihkan Data Melewati Masa Retensi?</h2>
        <p className="text-body text-secondary">
          Anda akan menghapus permanen seluruh data terhapus lunak yang telah melewati masa retensi{' '}
          <strong>{trashData?.retention_days ?? 30} hari</strong> dan tidak lagi memiliki
          ketergantungan turunan. Tindakan ini tidak dapat dibatalkan.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={busyAction === 'prune-all'}
            onClick={() => setShowConfirmPrune(false)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busyAction === 'prune-all'}
            onClick={() => void handleRunRetentionPrune()}
          >
            {busyAction === 'prune-all' ? 'Memangkas…' : 'Ya, Bersihkan Permanen'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmRestoreItem)}
        titleId="restore-confirm-title"
        onClose={() => setConfirmRestoreItem(null)}
        busy={busyAction !== null}
      >
        <h2 id="restore-confirm-title">Pulihkan Data Terhapus?</h2>
        <p className="text-body text-secondary">
          Anda akan memulihkan {confirmRestoreItem?.entity_label}{' '}
          <strong>{confirmRestoreItem?.name}</strong>
          {confirmRestoreItem?.parent_label ? ` (${confirmRestoreItem.parent_label})` : ''}{' '}
          kembali ke daftar aktif. Data turunan yang dihapus terpisah tidak ikut dipulihkan
          otomatis.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={busyAction !== null}
            onClick={() => setConfirmRestoreItem(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={busyAction !== null}
            onClick={() => void handleConfirmRestoreTrash()}
          >
            {busyAction ? 'Memulihkan…' : 'Pulihkan'}
          </button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(confirmPurgeItem)}
        titleId="purge-confirm-title"
        onClose={() => setConfirmPurgeItem(null)}
        busy={busyAction !== null}
      >
        <h2 id="purge-confirm-title">Hapus Permanen Data?</h2>
        <p className="text-body text-secondary">
          Anda akan memusnahkan permanen {confirmPurgeItem?.entity_label}{' '}
          <strong>{confirmPurgeItem?.name}</strong> dari basis data. Berbeda dengan pemindahan ke
          Data Terhapus, tindakan ini tidak dapat dipulihkan kembali.
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-secondary"
            autoFocus
            disabled={busyAction !== null}
            onClick={() => setConfirmPurgeItem(null)}
          >
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busyAction !== null}
            onClick={() => void handleForceDeleteTrash()}
          >
            {busyAction ? 'Memusnahkan…' : 'Ya, Hapus Permanen'}
          </button>
        </div>
      </ModalDialog>
    </AdminLayout>
  );
}
