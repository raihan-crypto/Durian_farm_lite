import { env } from '../config/env';
import { tokenStorage, type TokenStorage } from '../auth/tokenStorage';
import type {
  ActivityRecordItem,
  AgriculturalProductItem,
  ApiEnvelope,
  AuditLogItem,
  BatchQrMode,
  BatchQrResponse,
  BlockItem,
  DashboardSummary,
  DurianVarietyItem,
  FarmerAssignmentSummary,
  FarmerItem,
  GardenItem,
  GardenOwnerSummary,
  HarvestRecordItem,
  HarvestSaleRow,
  HarvestSalesListPayload,
  HarvestSeasonItem,
  HarvestSessionItem,
  HarvestSummaryPayload,
  IotDeviceItem,
  LoginPayload,
  MePayload,
  OrganizationItem,
  OwnerItem,
  PaginatedResponse,
  ProductCategoryItem,
  PublicTreePayload,
  QrPublicFieldsMeta,
  RegisterPayload,
  RegisterRequestPayload,
  RegistrationOptionsPayload,
  RoleItem,
  SyncBootstrapPayload,
  SyncLogItem,
  TrashBinPayload,
  TreeHistoryPayload,
  TreeItem,
  TreeMeasurementItem,
  TreePaginatedResponse,
  TreePhotoItem,
  TreeQrCodeItem,
  UserListItem,
  VillageItem,
  VillageReferenceCatalogPayload,
  WeatherForecastPayload,
  WeatherRecordItem,
  WebSessionInfo,
} from '../types/api';

export type UnauthorizedReason =
  | 'session_idle_expired'
  | 'session_daily_expired'
  | 'invalid_session_token'
  | 'account_inactive'
  | 'unauthenticated';

export interface UnauthorizedEvent {
  reason: UnauthorizedReason;
  message?: string;
}

export interface SessionHeadersUpdate {
  idleExpiresAt: string | null;
  dailyExpiresAt: string | null;
}

export class ApiError extends Error {
  status: number;
  validationErrors?: Record<string, string[]>;
  errorCode?: string;

  constructor(
    message: string,
    status: number,
    validationErrors?: Record<string, string[]>,
    errorCode?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.validationErrors = validationErrors;
    this.errorCode = errorCode;
  }
}

export type UnauthorizedListener = (event?: UnauthorizedEvent) => void;
export type SessionHeadersListener = (headers: SessionHeadersUpdate) => void;

export interface ApiClientOptions {
  baseUrl?: string;
  storage?: TokenStorage;
  fetchImpl?: typeof fetch;
}

export interface ListQueryParams {
  search?: string;
  page?: number;
  per_page?: number;
  village_id?: string;
  block_id?: string;
  province?: string;
  regency?: string;
  district?: string;
  operational_only?: boolean;
  approval_status?: string;
  location_status?: 'complete' | 'incomplete';
  garden_id?: string;
  tree_id?: string;
  variety_id?: string;
  category_id?: string;
  activity_type?: string;
  target_type?: string;
  season_id?: string;
  session_id?: string;
  status?: string;
  role?: string;
  owner_type?: string;
  is_active?: boolean | string;
  from_date?: string;
  to_date?: string;
  action?: string;
  table_name?: string;
  sync_status?: string;
  entity_type?: string;
}

export interface ApiClient {
  onUnauthorized(listener: UnauthorizedListener): () => void;
  onSessionHeaders?(listener: SessionHeadersListener): () => void;
  login(email: string, password: string): Promise<LoginPayload>;
  register(payload: RegisterRequestPayload): Promise<RegisterPayload>;
  registrationOptions(signal?: AbortSignal): Promise<RegistrationOptionsPayload>;
  me(options?: { background?: boolean; suppressUnauthorized?: boolean }): Promise<MePayload>;
  logout(): Promise<void>;
  recoverWebSession?(): Promise<LoginPayload>;
  touchWebSession?(): Promise<{ session: WebSessionInfo | null }>;
  expireActiveWebSession?(): Promise<void>;
  logoutWebSession?(): Promise<void>;
  dashboardSummary(options?: { fresh?: boolean; background?: boolean; signal?: AbortSignal }): Promise<DashboardSummary>;
  publicTree(token: string): Promise<PublicTreePayload>;

  // Villages
  villageReferenceCatalog(signal?: AbortSignal): Promise<VillageReferenceCatalogPayload>;
  villages(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<VillageItem>>;
  villageDetail(id: string, signal?: AbortSignal): Promise<VillageItem>;
  createVillage(payload: { name: string; reference_code?: string; district?: string; regency?: string; province?: string }): Promise<VillageItem>;
  updateVillage(id: string, payload: { name: string; reference_code?: string; district?: string; regency?: string; province?: string }): Promise<VillageItem>;
  updateVillageCoordinates(
    id: string,
    payload: { latitude: number; longitude: number; coordinate_source?: string | null },
  ): Promise<VillageItem>;
  deleteVillageCoordinates(id: string): Promise<VillageItem>;
  deleteVillage(id: string): Promise<void>;

  // Blocks & Block Assignments
  blocks(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<BlockItem>>;
  blockDetail(id: string, signal?: AbortSignal): Promise<BlockItem>;
  createBlock(payload: { village_id: string; name: string; area_hectares?: number | null; description?: string }): Promise<BlockItem>;
  updateBlock(id: string, payload: { village_id: string; name: string; area_hectares?: number | null; description?: string }): Promise<BlockItem>;
  deleteBlock(id: string): Promise<void>;
  approveBlock(id: string): Promise<BlockItem | null>;
  rejectBlock(id: string): Promise<BlockItem | null>;
  blockFarmers(blockId: string, signal?: AbortSignal): Promise<FarmerAssignmentSummary[]>;
  assignBlockFarmer(blockId: string, payload: { farmer_id: string; assignment_date?: string; end_date?: string | null }): Promise<FarmerAssignmentSummary>;
  removeBlockFarmer(blockId: string, assignmentId: string): Promise<void>;

  // Gardens, Ownerships & Farmer Assignments
  territoryCatalog(
    params: {
      level: 'province' | 'regency' | 'district' | 'village';
      parent_code?: string;
      search?: string;
      search_by?: 'name' | 'all';
      page?: number;
      per_page?: number;
    },
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<import('../types/api').TerritoryCatalogItem>>;
  operationalTerritoryOptions(
    params: {
      level: 'province' | 'regency' | 'district' | 'village' | 'block';
      province?: string;
      regency?: string;
      district?: string;
      village_id?: string;
      search?: string;
      page?: number;
      per_page?: number;
    },
    signal?: AbortSignal,
  ): Promise<PaginatedResponse<{ id: string; value: string; name: string; village_id?: string }>>;
  territoryCompletionOptions(signal?: AbortSignal): Promise<import('../types/api').TerritoryCompletionOptionsPayload>;
  resolveVillageBlocks(payload: {
    village_id?: string | null;
    reference_code?: string | null;
    province?: string;
    regency?: string;
    district?: string;
    village_name?: string;
  }): Promise<import('../types/api').ResolveVillageBlocksPayload>;
  gardens(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<GardenItem>>;
  gardenDetail(id: string, signal?: AbortSignal): Promise<GardenItem>;
  createGarden(payload: {
    block_id?: string | null;
    name: string;
    garden_code?: string | null;
    label_code?: string | null;
    area_m2?: number | null;
    area_hectares?: number | null;
    address?: string;
    latitude?: number | null;
    longitude?: number | null;
    description?: string;
  }): Promise<GardenItem>;
  updateGarden(
    id: string,
    payload: {
      block_id?: string | null;
      village_id?: string | null;
      province?: string;
      regency?: string;
      district?: string;
      village_name?: string;
      name?: string;
      garden_code?: string | null;
      label_code?: string | null;
      area_m2?: number | null;
      area_hectares?: number | null;
      address?: string;
      latitude?: number | null;
      longitude?: number | null;
      description?: string;
    },
  ): Promise<GardenItem>;
  deleteGarden(id: string): Promise<void>;
  gardenOwners(gardenId: string, signal?: AbortSignal): Promise<GardenOwnerSummary[]>;
  assignGardenOwner(gardenId: string, payload: { owner_id: string; ownership_percentage?: number | null; start_date?: string; end_date?: string | null }): Promise<GardenOwnerSummary>;
  removeGardenOwner(gardenId: string, ownershipId: string): Promise<void>;
  gardenFarmers(gardenId: string, signal?: AbortSignal): Promise<FarmerAssignmentSummary[]>;
  assignGardenFarmer(gardenId: string, payload: { farmer_id: string; assignment_date?: string; end_date?: string | null }): Promise<FarmerAssignmentSummary>;
  removeGardenFarmer(gardenId: string, assignmentId: string): Promise<void>;

  // Varieties
  varieties(params?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<PaginatedResponse<DurianVarietyItem>>;
  varietyDetail(id: string, signal?: AbortSignal): Promise<DurianVarietyItem>;
  treeVarietyOptions(signal?: AbortSignal): Promise<{ items: DurianVarietyItem[] }>;
  createVariety(payload: { code?: string; name: string; origin?: string; description?: string; characteristics?: string; is_active?: boolean }): Promise<DurianVarietyItem>;
  updateVariety(id: string, payload: { code?: string; name: string; origin?: string; description?: string; characteristics?: string; is_active?: boolean }): Promise<DurianVarietyItem>;
  deleteVariety(id: string): Promise<void>;

  // Trees, Measurements, Photos & QR Optimization
  trees(params?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<TreePaginatedResponse>;
  treeDetail(id: string, signal?: AbortSignal): Promise<TreeItem>;
  createTree(payload: { garden_id: string; variety_id?: string | null; tree_name?: string; planted_at?: string | null; planting_age_months?: number | null; status?: string; notes?: string }): Promise<TreeItem>;
  updateTree(id: string, payload: { garden_id?: string; variety_id?: string | null; tree_name?: string; planted_at?: string | null; planting_age_months?: number | null; status?: string; notes?: string }): Promise<TreeItem>;
  deleteTree(id: string): Promise<void>;
  treeHistory(id: string, signal?: AbortSignal): Promise<TreeHistoryPayload>;
  treeMeasurements(id: string, signal?: AbortSignal): Promise<PaginatedResponse<TreeMeasurementItem>>;
  createTreeMeasurement(payload: { tree_id: string; measured_at: string; height_m?: number | null; diameter_cm?: number | null; canopy_width_m?: number | null; notes?: string }): Promise<TreeMeasurementItem>;
  uploadTreePhoto(treeId: string, file: File, caption?: string): Promise<TreePhotoItem>;
  deleteTreePhoto(treeId: string, photoId: string): Promise<void>;
  qrPublicFieldsMeta(signal?: AbortSignal): Promise<QrPublicFieldsMeta>;
  treeQrCode(
    id: string,
    optionsOrSignal?: AbortSignal | { includeSvg?: boolean; size?: number; signal?: AbortSignal },
  ): Promise<TreeQrCodeItem>;
  updateTreeQrCode(id: string, payload: { is_active?: boolean; public_fields?: string[] | null }): Promise<TreeQrCodeItem>;
  regenerateTreeQrCode(id: string, options?: { includeSvg?: boolean; size?: number }): Promise<TreeQrCodeItem>;
  fetchTreeQrImageBlob(id: string, options?: { format?: 'svg' | 'png'; size?: number; signal?: AbortSignal }): Promise<Blob>;
  batchTreeQrCodes(payload: {
    mode?: BatchQrMode;
    village_id?: string;
    block_id?: string;
    garden_id?: string;
    tree_ids?: string[];
    include_svg?: boolean;
    size?: number;
  }): Promise<BatchQrResponse>;

  // Product Categories & Agricultural Products
  productCategories(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<ProductCategoryItem>>;
  createProductCategory(payload: { name: string; description?: string; is_active?: boolean }): Promise<ProductCategoryItem>;
  updateProductCategory(id: string, payload: { name: string; description?: string; is_active?: boolean }): Promise<ProductCategoryItem>;
  deleteProductCategory(id: string): Promise<void>;
  products(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<AgriculturalProductItem>>;
  productDetail(id: string, signal?: AbortSignal): Promise<AgriculturalProductItem>;
  createProduct(payload: { category_id?: string | null; name: string; brand?: string; active_ingredient?: string; unit?: string; description?: string; is_active?: boolean }): Promise<AgriculturalProductItem>;
  updateProduct(id: string, payload: { category_id?: string | null; name: string; brand?: string; active_ingredient?: string; unit?: string; description?: string; is_active?: boolean }): Promise<AgriculturalProductItem>;
  deleteProduct(id: string): Promise<void>;

  // Plantation Activities
  activities(kind: 'fertilization' | 'spraying' | 'flowering' | 'fruit_development', params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<ActivityRecordItem>>;
  createActivity(kind: 'fertilization' | 'spraying' | 'flowering' | 'fruit_development', payload: Record<string, unknown>): Promise<ActivityRecordItem>;
  careActivities(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<ActivityRecordItem>>;
  createCareActivity(payload: Record<string, unknown>): Promise<ActivityRecordItem>;

  // Harvest & Reports
  harvestSeasons(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<HarvestSeasonItem>>;
  createHarvestSeason(payload: { garden_id: string; name: string; start_date: string; end_date?: string | null; status?: string; notes?: string }): Promise<HarvestSeasonItem>;
  updateHarvestSeason(id: string, payload: { garden_id: string; name: string; start_date: string; end_date?: string | null; status?: string; notes?: string }): Promise<HarvestSeasonItem>;
  deleteHarvestSeason(id: string): Promise<void>;
  harvestSessions(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<HarvestSessionItem>>;
  createHarvestSession(payload: { season_id?: string | null; garden_id?: string; harvest_date: string; session_name?: string; weather_condition?: string; notes?: string }): Promise<HarvestSessionItem>;
  deleteHarvestSession(id: string): Promise<void>;
  harvestRecords(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<HarvestRecordItem>>;
  createHarvestRecord(payload: {
    session_id: string;
    tree_id: string;
    fruit_count?: number;
    total_weight_kg?: number;
    notes?: string;
    details?: Array<{ fruit_grade?: string; fruit_count: number; weight_kg: number; notes?: string }>;
  }): Promise<HarvestRecordItem>;
  harvestSales(params?: ListQueryParams, signal?: AbortSignal): Promise<HarvestSalesListPayload>;
  createHarvestSale(payload: Record<string, unknown>): Promise<HarvestSaleRow>;
  confirmHarvestSale(id: string): Promise<HarvestSaleRow>;
  voidHarvestSale(id: string): Promise<HarvestSaleRow>;
  harvestSummary(params?: Record<string, string | undefined>, signal?: AbortSignal): Promise<HarvestSummaryPayload>;
  exportHarvestCsv(params?: Record<string, string | undefined>): Promise<string>;

  // Actors (Owners & Farmers)
  owners(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<OwnerItem>>;
  createOwner(payload: { name: string; owner_type?: string; phone?: string; email?: string; address?: string }): Promise<OwnerItem>;
  updateOwner(id: string, payload: { name: string; owner_type?: string; phone?: string; email?: string; address?: string }): Promise<OwnerItem>;
  deleteOwner(id: string): Promise<void>;
  farmers(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<FarmerItem>>;
  createFarmer(payload: { name: string; phone?: string; email?: string; address?: string }): Promise<FarmerItem>;
  updateFarmer(id: string, payload: { name: string; phone?: string; email?: string; address?: string }): Promise<FarmerItem>;
  deleteFarmer(id: string): Promise<void>;

  // Admin, Sync Logs & Trash Bin
  users(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<UserListItem>>;
  createUser(payload: { name: string; email: string; phone?: string; password: string; organization_id?: string | null; role_names?: string[]; is_active?: boolean }): Promise<UserListItem>;
  updateUser(id: string, payload: { name?: string; email?: string; phone?: string; password?: string; organization_id?: string | null; role_names?: string[]; is_active?: boolean }): Promise<UserListItem>;
  deactivateUser(id: string): Promise<void>;
  organizations(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<OrganizationItem>>;
  createOrganization(payload: { name: string; code?: string; address?: string }): Promise<OrganizationItem>;
  roles(signal?: AbortSignal): Promise<RoleItem[]>;
  auditLogs(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<AuditLogItem>>;
  syncBootstrap(signal?: AbortSignal): Promise<SyncBootstrapPayload>;
  syncLogs(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<SyncLogItem>>;
  trashBin(entity?: string, signal?: AbortSignal): Promise<TrashBinPayload>;
  restoreTrashItem(entity: string, id: string): Promise<{ entity: string; id: string; name: string }>;
  forceDeleteTrashItem(entity: string, id: string): Promise<void>;
  pruneTrashBin(): Promise<{ summary: string }>;

  // Weather & IoT
  weatherList(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<WeatherRecordItem>>;
  weatherLatest(gardenId?: string, signal?: AbortSignal, options?: { refresh?: boolean }): Promise<WeatherRecordItem | null>;
  weatherForecast(gardenId: string, days?: number, signal?: AbortSignal, options?: { refresh?: boolean }): Promise<WeatherForecastPayload | null>;
  weatherFetch(payload: { garden_id?: string; monitoring_area_id?: string; queue?: boolean }): Promise<WeatherRecordItem | null>;
  iotDevices(params?: ListQueryParams, signal?: AbortSignal): Promise<PaginatedResponse<IotDeviceItem>>;
}

/**
 * Extracts a 40-char QR token whether the user pastes a raw token or a full `/t/{token}` URL.
 */
export function extractPublicTreeToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return '';
  }

  const match = trimmed.match(/\/t\/([A-Za-z0-9]+)(?:[/?#]|$)/);
  if (match?.[1]) {
    return match[1];
  }

  return trimmed;
}

function toQueryString(params?: ListQueryParams | Record<string, string | number | boolean | undefined>): string {
  if (!params) {
    return '';
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const str = String(value).trim();
    if (str) {
      search.set(key, str);
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  const baseUrl = (options.baseUrl ?? env.apiBaseUrl).replace(/\/+$/, '');
  const storage = options.storage ?? tokenStorage;
  const fetchImpl = options.fetchImpl ?? fetch;
  const unauthorizedListeners = new Set<UnauthorizedListener>();
  const sessionHeadersListeners = new Set<SessionHeadersListener>();
  let isNotifyingUnauthorized = false;

  function resolveUnauthorizedReason(errorCode?: string): UnauthorizedReason {
    if (
      errorCode === 'session_idle_expired' ||
      errorCode === 'session_daily_expired' ||
      errorCode === 'invalid_session_token' ||
      errorCode === 'account_inactive'
    ) {
      return errorCode;
    }
    return 'unauthenticated';
  }

  function notifyUnauthorized(event: UnauthorizedEvent): void {
    if (isNotifyingUnauthorized) {
      return;
    }
    isNotifyingUnauthorized = true;
    try {
      for (const listener of Array.from(unauthorizedListeners)) {
        listener(event);
      }
    } finally {
      isNotifyingUnauthorized = false;
    }
  }

  function notifySessionHeaders(headers: SessionHeadersUpdate): void {
    for (const listener of Array.from(sessionHeadersListeners)) {
      listener(headers);
    }
  }

  async function request<T>(
    path: string,
    init: RequestInit = {},
    auth = true,
    reqOptions?: { background?: boolean; withCredentials?: boolean; suppressUnauthorized?: boolean },
  ): Promise<T> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    const isFormData = typeof FormData !== 'undefined' && init.body instanceof FormData;
    if (init.body && !isFormData && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (reqOptions?.background) {
      headers.set('X-Background-Request', '1');
    }
    if (auth) {
      const token = storage.get();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    const fetchInit: RequestInit = { ...init, headers };
    if (reqOptions?.withCredentials) {
      fetchInit.credentials = 'include';
    }

    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, fetchInit);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      throw new ApiError('Tidak dapat terhubung ke server API. Periksa koneksi dan URL server.', 0);
    }

    let body: ApiEnvelope<T> | null = null;
    try {
      body = (await response.json()) as ApiEnvelope<T>;
    } catch {
      body = null;
    }

    if (!response.ok) {
      const errorCode = body?.error_code;
      const isDeactivated = response.status === 403 && errorCode === 'account_inactive';
      if ((response.status === 401 || isDeactivated) && auth) {
        storage.clear();
        if (!reqOptions?.suppressUnauthorized) {
          notifyUnauthorized({
            reason: resolveUnauthorizedReason(errorCode),
            message: body?.message,
          });
        }
      }
      const msg = body?.message || `Permintaan gagal dengan kode HTTP ${response.status}`;
      throw new ApiError(msg, response.status, body?.errors, errorCode);
    }

    if (auth) {
      const idleExpiresAt = response.headers.get('X-Session-Idle-Expires-At');
      const dailyExpiresAt = response.headers.get('X-Session-Daily-Expires-At');
      if (idleExpiresAt || dailyExpiresAt) {
        notifySessionHeaders({ idleExpiresAt, dailyExpiresAt });
      }
    }

    return (body?.data as T) ?? (undefined as T);
  }

  return {
    onUnauthorized(listener: UnauthorizedListener): () => void {
      unauthorizedListeners.add(listener);
      return () => {
        unauthorizedListeners.delete(listener);
      };
    },

    onSessionHeaders(listener: SessionHeadersListener): () => void {
      sessionHeadersListeners.add(listener);
      return () => {
        sessionHeadersListeners.delete(listener);
      };
    },

    login(email: string, password: string): Promise<LoginPayload> {
      return request<LoginPayload>(
        '/api/v1/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password, device_name: 'durian-farm-web' }),
        },
        false,
        { withCredentials: true },
      );
    },

    register(payload: RegisterRequestPayload): Promise<RegisterPayload> {
      return request<RegisterPayload>(
        '/api/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ device_name: 'durian-farm-web', ...payload }),
        },
        false,
        { withCredentials: true },
      );
    },

    registrationOptions(signal?: AbortSignal): Promise<RegistrationOptionsPayload> {
      return request<RegistrationOptionsPayload>('/api/v1/public/registration-options', { method: 'GET', signal }, false);
    },

    me(reqOptions?: { background?: boolean; suppressUnauthorized?: boolean }): Promise<MePayload> {
      return request<MePayload>('/api/v1/auth/me', { method: 'GET' }, true, {
        background: reqOptions?.background,
        suppressUnauthorized: reqOptions?.suppressUnauthorized,
      });
    },

    logout(): Promise<void> {
      return request<void>('/api/v1/auth/logout', { method: 'POST' }, true, {
        withCredentials: true,
      });
    },

    recoverWebSession(): Promise<LoginPayload> {
      return request<LoginPayload>(
        '/api/v1/auth/web-session/recover',
        { method: 'POST' },
        false,
        { withCredentials: true },
      );
    },

    touchWebSession(): Promise<{ session: WebSessionInfo | null }> {
      return request<{ session: WebSessionInfo | null }>(
        '/api/v1/auth/web-session/touch',
        { method: 'POST' },
        true,
      );
    },

    expireActiveWebSession(): Promise<void> {
      return request<void>(
        '/api/v1/auth/web-session/expire-active',
        { method: 'POST' },
        true,
        { background: true },
      );
    },

    logoutWebSession(): Promise<void> {
      return request<void>(
        '/api/v1/auth/web-session/logout',
        { method: 'POST' },
        false,
        { withCredentials: true },
      );
    },

    dashboardSummary(reqOptions?: { fresh?: boolean; background?: boolean; signal?: AbortSignal }): Promise<DashboardSummary> {
      const query = reqOptions?.fresh ? '?fresh=1' : '';
      return request<DashboardSummary>(
        `/api/v1/dashboard/summary${query}`,
        { method: 'GET', signal: reqOptions?.signal },
        true,
        { background: reqOptions?.background },
      );
    },

    publicTree(token: string): Promise<PublicTreePayload> {
      const normalized = extractPublicTreeToken(token);
      return request<PublicTreePayload>(`/api/v1/public/trees/${encodeURIComponent(normalized)}`, { method: 'GET' }, false);
    },

    // Villages
    villageReferenceCatalog(signal?: AbortSignal) {
      return request<VillageReferenceCatalogPayload>(
        '/api/v1/villages/reference-catalog',
        { method: 'GET', signal },
        true,
      );
    },
    villages(params?: ListQueryParams, signal?: AbortSignal) {
      return request<PaginatedResponse<VillageItem>>(`/api/v1/villages${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    villageDetail(id: string, signal?: AbortSignal) {
      return request<VillageItem>(`/api/v1/villages/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    createVillage(payload) {
      return request<VillageItem>('/api/v1/villages', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateVillage(id, payload) {
      return request<VillageItem>(`/api/v1/villages/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    updateVillageCoordinates(id, payload) {
      return request<VillageItem>(
        `/api/v1/villages/${encodeURIComponent(id)}/coordinates`,
        { method: 'PUT', body: JSON.stringify(payload) },
        true,
      );
    },
    deleteVillageCoordinates(id) {
      return request<VillageItem>(
        `/api/v1/villages/${encodeURIComponent(id)}/coordinates`,
        { method: 'DELETE' },
        true,
      );
    },
    deleteVillage(id) {
      return request<void>(`/api/v1/villages/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },

    // Blocks
    blocks(params?: ListQueryParams, signal?: AbortSignal) {
      return request<PaginatedResponse<BlockItem>>(`/api/v1/blocks${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    blockDetail(id: string, signal?: AbortSignal) {
      return request<BlockItem>(`/api/v1/blocks/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    createBlock(payload) {
      return request<BlockItem>('/api/v1/blocks', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateBlock(id, payload) {
      return request<BlockItem>(`/api/v1/blocks/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteBlock(id) {
      return request<void>(`/api/v1/blocks/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    approveBlock(id) {
      return request<BlockItem | null>(`/api/v1/blocks/${encodeURIComponent(id)}/approve`, { method: 'POST' }, true);
    },
    rejectBlock(id) {
      return request<BlockItem | null>(`/api/v1/blocks/${encodeURIComponent(id)}/reject`, { method: 'POST' }, true);
    },
    blockFarmers(blockId, signal) {
      return request<FarmerAssignmentSummary[]>(`/api/v1/blocks/${encodeURIComponent(blockId)}/farmers`, { method: 'GET', signal }, true);
    },
    assignBlockFarmer(blockId, payload) {
      return request<FarmerAssignmentSummary>(`/api/v1/blocks/${encodeURIComponent(blockId)}/farmers`, { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    removeBlockFarmer(blockId, assignmentId) {
      return request<void>(`/api/v1/blocks/${encodeURIComponent(blockId)}/farmers/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }, true);
    },

    // Gardens & Territory Completion
    territoryCatalog(params, signal) {
      return request<PaginatedResponse<import('../types/api').TerritoryCatalogItem>>(
        `/api/v1/territory/catalog${toQueryString(params)}`,
        { method: 'GET', signal },
        true,
      );
    },
    operationalTerritoryOptions(params, signal) {
      return request<PaginatedResponse<{ id: string; value: string; name: string; village_id?: string }>>(
        `/api/v1/territory/operational-options${toQueryString(params)}`,
        { method: 'GET', signal },
        true,
      );
    },
    territoryCompletionOptions(signal?: AbortSignal) {
      return request<import('../types/api').TerritoryCompletionOptionsPayload>(
        '/api/v1/territory/completion-options',
        { method: 'GET', signal },
        true,
      );
    },
    resolveVillageBlocks(payload) {
      return request<import('../types/api').ResolveVillageBlocksPayload>(
        '/api/v1/territory/resolve-village-blocks',
        { method: 'POST', body: JSON.stringify(payload) },
        true,
      );
    },
    gardens(params?: ListQueryParams, signal?: AbortSignal) {
      return request<PaginatedResponse<GardenItem>>(`/api/v1/gardens${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    gardenDetail(id: string, signal?: AbortSignal) {
      return request<GardenItem>(`/api/v1/gardens/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    createGarden(payload) {
      return request<GardenItem>('/api/v1/gardens', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateGarden(id, payload) {
      return request<GardenItem>(`/api/v1/gardens/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteGarden(id) {
      return request<void>(`/api/v1/gardens/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    gardenOwners(gardenId, signal) {
      return request<GardenOwnerSummary[]>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/owners`, { method: 'GET', signal }, true);
    },
    assignGardenOwner(gardenId, payload) {
      return request<GardenOwnerSummary>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/owners`, { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    removeGardenOwner(gardenId, ownershipId) {
      return request<void>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/owners/${encodeURIComponent(ownershipId)}`, { method: 'DELETE' }, true);
    },
    gardenFarmers(gardenId, signal) {
      return request<FarmerAssignmentSummary[]>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/farmers`, { method: 'GET', signal }, true);
    },
    assignGardenFarmer(gardenId, payload) {
      return request<FarmerAssignmentSummary>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/farmers`, { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    removeGardenFarmer(gardenId, assignmentId) {
      return request<void>(`/api/v1/gardens/${encodeURIComponent(gardenId)}/farmers/${encodeURIComponent(assignmentId)}`, { method: 'DELETE' }, true);
    },

    // Varieties
    varieties(params, signal) {
      return request<PaginatedResponse<DurianVarietyItem>>(`/api/v1/durian-varieties${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    varietyDetail(id, signal) {
      return request<DurianVarietyItem>(`/api/v1/durian-varieties/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    treeVarietyOptions(signal) {
      return request<{ items: DurianVarietyItem[] }>('/api/v1/trees/varieties', { method: 'GET', signal }, true);
    },
    createVariety(payload) {
      return request<DurianVarietyItem>('/api/v1/durian-varieties', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateVariety(id, payload) {
      return request<DurianVarietyItem>(`/api/v1/durian-varieties/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteVariety(id) {
      return request<void>(`/api/v1/durian-varieties/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },

    // Trees, Measurements, Photos & QR
    trees(params, signal) {
      return request<TreePaginatedResponse>(`/api/v1/trees${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    treeDetail(id, signal) {
      return request<TreeItem>(`/api/v1/trees/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    createTree(payload) {
      return request<TreeItem>('/api/v1/trees', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateTree(id, payload) {
      return request<TreeItem>(`/api/v1/trees/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteTree(id) {
      return request<void>(`/api/v1/trees/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    treeHistory(id, signal) {
      return request<TreeHistoryPayload>(`/api/v1/trees/${encodeURIComponent(id)}/history`, { method: 'GET', signal }, true);
    },
    treeMeasurements(id, signal) {
      return request<PaginatedResponse<TreeMeasurementItem>>(`/api/v1/trees/${encodeURIComponent(id)}/measurements?per_page=30`, { method: 'GET', signal }, true);
    },
    createTreeMeasurement(payload) {
      return request<TreeMeasurementItem>('/api/v1/tree-measurements', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    uploadTreePhoto(treeId, file, caption) {
      const formData = new FormData();
      formData.append('photo', file);
      if (caption?.trim()) {
        formData.append('caption', caption.trim());
      }
      return request<TreePhotoItem>(`/api/v1/trees/${encodeURIComponent(treeId)}/photos`, { method: 'POST', body: formData }, true);
    },
    deleteTreePhoto(treeId, photoId) {
      return request<void>(`/api/v1/trees/${encodeURIComponent(treeId)}/photos/${encodeURIComponent(photoId)}`, { method: 'DELETE' }, true);
    },
    qrPublicFieldsMeta(signal) {
      return request<QrPublicFieldsMeta>('/api/v1/trees/qr-public-fields', { method: 'GET', signal }, true);
    },
    treeQrCode(id, optionsOrSignal) {
      const isAbortSignal =
        optionsOrSignal !== undefined &&
        typeof optionsOrSignal === 'object' &&
        'aborted' in optionsOrSignal;
      const signal = isAbortSignal ? optionsOrSignal : optionsOrSignal?.signal;
      const query = !isAbortSignal && optionsOrSignal?.includeSvg
        ? toQueryString({ include_svg: 1, size: optionsOrSignal.size ?? 320 })
        : '';
      return request<TreeQrCodeItem>(
        `/api/v1/trees/${encodeURIComponent(id)}/qr-code${query}`,
        { method: 'GET', signal },
        true,
      );
    },
    updateTreeQrCode(id, payload) {
      return request<TreeQrCodeItem>(`/api/v1/trees/${encodeURIComponent(id)}/qr-code`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    regenerateTreeQrCode(id, options) {
      const query = options?.includeSvg
        ? toQueryString({ include_svg: 1, size: options.size ?? 320 })
        : '';
      return request<TreeQrCodeItem>(
        `/api/v1/trees/${encodeURIComponent(id)}/qr-code/regenerate${query}`,
        { method: 'POST' },
        true,
      );
    },
    async fetchTreeQrImageBlob(id, reqOptions = {}): Promise<Blob> {
      const format = reqOptions.format ?? 'svg';
      const size = reqOptions.size ?? 320;
      const headers = new Headers();
      const token = storage.get();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetchImpl(
        `${baseUrl}/api/v1/trees/${encodeURIComponent(id)}/qr-code/image?format=${encodeURIComponent(format)}&size=${encodeURIComponent(String(size))}`,
        { method: 'GET', headers, signal: reqOptions.signal },
      );
      if (!res.ok) {
        let errBody: { error_code?: string; message?: string } | null = null;
        try {
          errBody = (await res.json()) as { error_code?: string; message?: string };
        } catch {
          errBody = null;
        }
        const isDeactivated = res.status === 403 && errBody?.error_code === 'account_inactive';
        if (res.status === 401 || isDeactivated) {
          storage.clear();
          notifyUnauthorized({
            reason: resolveUnauthorizedReason(errBody?.error_code),
            message: errBody?.message,
          });
        }
        throw new ApiError(
          errBody?.message || `Gagal mengambil gambar QR Code (${res.status})`,
          res.status,
          undefined,
          errBody?.error_code,
        );
      }
      const qrIdleExp = res.headers.get('X-Session-Idle-Expires-At');
      const qrDailyExp = res.headers.get('X-Session-Daily-Expires-At');
      if (qrIdleExp || qrDailyExp) {
        notifySessionHeaders({ idleExpiresAt: qrIdleExp, dailyExpiresAt: qrDailyExp });
      }
      return res.blob();
    },
    batchTreeQrCodes(payload) {
      return request<BatchQrResponse>('/api/v1/trees/qr-codes/batch', { method: 'POST', body: JSON.stringify(payload) }, true);
    },

    // Product Categories & Agricultural Products
    productCategories(params, signal) {
      return request<PaginatedResponse<ProductCategoryItem>>(`/api/v1/product-categories${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createProductCategory(payload) {
      return request<ProductCategoryItem>('/api/v1/product-categories', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateProductCategory(id, payload) {
      return request<ProductCategoryItem>(`/api/v1/product-categories/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteProductCategory(id) {
      return request<void>(`/api/v1/product-categories/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    products(params, signal) {
      return request<PaginatedResponse<AgriculturalProductItem>>(`/api/v1/agricultural-products${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    productDetail(id, signal) {
      return request<AgriculturalProductItem>(`/api/v1/agricultural-products/${encodeURIComponent(id)}`, { method: 'GET', signal }, true);
    },
    createProduct(payload) {
      return request<AgriculturalProductItem>('/api/v1/agricultural-products', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateProduct(id, payload) {
      return request<AgriculturalProductItem>(`/api/v1/agricultural-products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteProduct(id) {
      return request<void>(`/api/v1/agricultural-products/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },

    // Plantation Activities
    activities(kind, params, signal) {
      const pathMap = {
        fertilization: '/api/v1/fertilization-records',
        spraying: '/api/v1/spraying-records',
        flowering: '/api/v1/flowering-records',
        fruit_development: '/api/v1/fruit-development-records',
      };
      return request<PaginatedResponse<ActivityRecordItem>>(`${pathMap[kind]}${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createActivity(kind, payload) {
      const pathMap = {
        fertilization: '/api/v1/fertilization-records',
        spraying: '/api/v1/spraying-records',
        flowering: '/api/v1/flowering-records',
        fruit_development: '/api/v1/fruit-development-records',
      };
      return request<ActivityRecordItem>(pathMap[kind], { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    careActivities(params, signal) {
      return request<PaginatedResponse<ActivityRecordItem>>(`/api/v1/care-activities${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createCareActivity(payload) {
      return request<ActivityRecordItem>('/api/v1/care-activities', { method: 'POST', body: JSON.stringify(payload) }, true);
    },

    // Harvest & Reports
    harvestSeasons(params, signal) {
      return request<PaginatedResponse<HarvestSeasonItem>>(`/api/v1/harvest-seasons${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createHarvestSeason(payload) {
      return request<HarvestSeasonItem>('/api/v1/harvest-seasons', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateHarvestSeason(id, payload) {
      return request<HarvestSeasonItem>(`/api/v1/harvest-seasons/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteHarvestSeason(id) {
      return request<void>(`/api/v1/harvest-seasons/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    harvestSessions(params, signal) {
      return request<PaginatedResponse<HarvestSessionItem>>(`/api/v1/harvest-sessions${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createHarvestSession(payload) {
      return request<HarvestSessionItem>('/api/v1/harvest-sessions', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    deleteHarvestSession(id) {
      return request<void>(`/api/v1/harvest-sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    harvestRecords(params, signal) {
      return request<PaginatedResponse<HarvestRecordItem>>(`/api/v1/harvest-records${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createHarvestRecord(payload) {
      return request<HarvestRecordItem>('/api/v1/harvest-records', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    harvestSales(params, signal) {
      return request<HarvestSalesListPayload>(`/api/v1/harvest-sales${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createHarvestSale(payload) {
      return request<HarvestSaleRow>('/api/v1/harvest-sales', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    confirmHarvestSale(id) {
      return request<HarvestSaleRow>(`/api/v1/harvest-sales/${encodeURIComponent(id)}/confirm`, { method: 'POST' }, true);
    },
    voidHarvestSale(id) {
      return request<HarvestSaleRow>(`/api/v1/harvest-sales/${encodeURIComponent(id)}/void`, { method: 'POST' }, true);
    },
    harvestSummary(params, signal) {
      return request<HarvestSummaryPayload>(`/api/v1/reports/harvest/summary${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    async exportHarvestCsv(params): Promise<string> {
      const headers = new Headers();
      const token = storage.get();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetchImpl(`${baseUrl}/api/v1/reports/harvest/export${toQueryString(params)}`, { method: 'GET', headers });
      if (!res.ok) {
        let errBody: { error_code?: string; message?: string } | null = null;
        try {
          errBody = (await res.json()) as { error_code?: string; message?: string };
        } catch {
          errBody = null;
        }
        const isDeactivated = res.status === 403 && errBody?.error_code === 'account_inactive';
        if (res.status === 401 || isDeactivated) {
          storage.clear();
          notifyUnauthorized({
            reason: resolveUnauthorizedReason(errBody?.error_code),
            message: errBody?.message,
          });
        }
        throw new ApiError(
          errBody?.message || `Gagal mengekspor laporan (${res.status})`,
          res.status,
          undefined,
          errBody?.error_code,
        );
      }
      const csvIdleExp = res.headers.get('X-Session-Idle-Expires-At');
      const csvDailyExp = res.headers.get('X-Session-Daily-Expires-At');
      if (csvIdleExp || csvDailyExp) {
        notifySessionHeaders({ idleExpiresAt: csvIdleExp, dailyExpiresAt: csvDailyExp });
      }
      return res.text();
    },

    // Actors
    owners(params, signal) {
      return request<PaginatedResponse<OwnerItem>>(`/api/v1/owners${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createOwner(payload) {
      return request<OwnerItem>('/api/v1/owners', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateOwner(id, payload) {
      return request<OwnerItem>(`/api/v1/owners/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteOwner(id) {
      return request<void>(`/api/v1/owners/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    farmers(params, signal) {
      return request<PaginatedResponse<FarmerItem>>(`/api/v1/farmers${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createFarmer(payload) {
      return request<FarmerItem>('/api/v1/farmers', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateFarmer(id, payload) {
      return request<FarmerItem>(`/api/v1/farmers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deleteFarmer(id) {
      return request<void>(`/api/v1/farmers/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },

    // Admin, Sync Logs & Trash Bin
    users(params, signal) {
      return request<PaginatedResponse<UserListItem>>(`/api/v1/users${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createUser(payload) {
      return request<UserListItem>('/api/v1/users', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    updateUser(id, payload) {
      return request<UserListItem>(`/api/v1/users/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
    },
    deactivateUser(id) {
      return request<void>(`/api/v1/users/${encodeURIComponent(id)}`, { method: 'DELETE' }, true);
    },
    organizations(params, signal) {
      return request<PaginatedResponse<OrganizationItem>>(`/api/v1/organizations${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    createOrganization(payload) {
      return request<OrganizationItem>('/api/v1/organizations', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    roles(signal) {
      return request<RoleItem[]>('/api/v1/roles', { method: 'GET', signal }, true);
    },
    auditLogs(params, signal) {
      return request<PaginatedResponse<AuditLogItem>>(`/api/v1/audit-logs${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    syncBootstrap(signal) {
      return request<SyncBootstrapPayload>('/api/v1/sync/bootstrap', { method: 'GET', signal }, true);
    },
    syncLogs(params, signal) {
      return request<PaginatedResponse<SyncLogItem>>(`/api/v1/sync/logs${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    trashBin(entity, signal) {
      const q = entity ? `?entity=${encodeURIComponent(entity)}` : '';
      return request<TrashBinPayload>(`/api/v1/trash-bin${q}`, { method: 'GET', signal }, true);
    },
    restoreTrashItem(entity, id) {
      return request<{ entity: string; id: string; name: string }>(
        `/api/v1/trash-bin/${encodeURIComponent(entity)}/${encodeURIComponent(id)}/restore`,
        { method: 'POST' },
        true,
      );
    },
    forceDeleteTrashItem(entity, id) {
      return request<void>(
        `/api/v1/trash-bin/${encodeURIComponent(entity)}/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
        true,
      );
    },
    pruneTrashBin() {
      return request<{ summary: string }>('/api/v1/trash-bin/prune', { method: 'POST' }, true);
    },

    // Weather & IoT
    weatherList(params, signal) {
      return request<PaginatedResponse<WeatherRecordItem>>(`/api/v1/weather${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
    weatherLatest(gardenId, signal, reqOptions) {
      const params = new URLSearchParams();
      if (gardenId) params.set('garden_id', gardenId);
      if (reqOptions?.refresh) params.set('refresh', '1');
      const q = params.toString() ? `?${params.toString()}` : '';
      return request<WeatherRecordItem | null>(`/api/v1/weather/latest${q}`, { method: 'GET', signal }, true);
    },
    weatherForecast(gardenId, days = 5, signal, reqOptions) {
      const params = new URLSearchParams();
      params.set('garden_id', gardenId);
      params.set('days', String(days));
      if (reqOptions?.refresh) params.set('refresh', '1');
      return request<WeatherForecastPayload | null>(`/api/v1/weather/forecast?${params.toString()}`, { method: 'GET', signal }, true);
    },
    weatherFetch(payload) {
      return request<WeatherRecordItem | null>('/api/v1/weather/fetch', { method: 'POST', body: JSON.stringify(payload) }, true);
    },
    iotDevices(params, signal) {
      return request<PaginatedResponse<IotDeviceItem>>(`/api/v1/iot-devices${toQueryString(params)}`, { method: 'GET', signal }, true);
    },
  };
}

export const apiClient = createApiClient();
