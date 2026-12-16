export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  error_code?: string;
  data?: T;
  errors?: Record<string, string[]>;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: PaginationMeta;
}

export interface ApiUser {
  id: string;
  organization_id?: string | null;
  village_id?: string | null;
  name: string;
  email: string;
  phone?: string | null;
  is_active: boolean;
  organization?: { id: string; name: string } | null;
  role_names?: string[] | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface WebSessionInfo {
  mode: 'web_daily';
  timezone: string;
  idle_timeout_seconds: number;
  idle_expires_at: string;
  daily_expires_at: string;
  daily_expires_at_local?: string;
}

export interface LoginPayload {
  token: string;
  token_type: 'Bearer';
  expires_at?: string | null;
  session?: WebSessionInfo | null;
  user: ApiUser;
  roles: string[];
  permissions: string[];
  is_farmer?: boolean;
}

export interface RegisterPayload extends LoginPayload {
  onboarding?: {
    owner_id: string;
    village_id: string;
    block_id: string;
    garden_id: string;
  } | null;
}

export type ProductRoleName = 'super_admin' | 'petani';

export type SelfRegisterRole = 'petani' | 'owner';

export interface RegistrationRoleOption {
  value: SelfRegisterRole;
  label: string;
  description: string;
}

export interface RegistrationVillageOption {
  id: string;
  name: string;
  village_code?: string | null;
  district?: string | null;
  regency?: string | null;
  province?: string | null;
}

export interface RegistrationBlockOption {
  id: string;
  village_id: string;
  name: string;
  block_code?: string | null;
}

export interface RegistrationOptionsPayload {
  villages: RegistrationVillageOption[];
  blocks: RegistrationBlockOption[];
  roles: RegistrationRoleOption[];
}

export interface TerritoryCatalogItem {
  id: string;
  level: 'province' | 'regency' | 'district' | 'village';
  code: string;
  parent_code?: string | null;
  name: string;
  administrative_path?: string | null;
  source?: string | null;
  version?: string | null;
}

export interface TerritoryCompletionVillage {
  id: string | null;
  name: string;
  village_code?: string | null;
}

export interface TerritoryCompletionDistrict {
  name: string;
  villages: TerritoryCompletionVillage[];
}

export interface TerritoryCompletionRegency {
  name: string;
  districts: TerritoryCompletionDistrict[];
}

export interface TerritoryCompletionProvince {
  name: string;
  regencies: TerritoryCompletionRegency[];
}

export interface TerritoryCompletionOptionsPayload {
  provinces: TerritoryCompletionProvince[];
}

export interface ResolveVillageBlocksPayload {
  village: {
    id: string;
    name: string;
    village_code?: string | null;
    district: string;
    regency: string;
    province: string;
  };
  blocks: RegistrationBlockOption[];
}

export interface RegisterRequestPayload {
  name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  role: SelfRegisterRole;
  device_name?: string;
  owner_type?: 'individual' | 'organization' | 'cooperative';
  address?: string;
  village_id?: string;
  village?: {
    name: string;
    district?: string;
    regency?: string;
    province?: string;
  };
  block_id?: string;
  block?: {
    name: string;
    area_hectares?: number | null;
    description?: string;
  };
  garden?: {
    name: string;
    area_hectares?: number | null;
    ownership_type?: 'individual' | 'joint' | 'cooperative' | 'company';
    address?: string;
    description?: string;
  };
}

export interface MePayload {
  user: ApiUser;
  roles: string[];
  permissions: string[];
  is_farmer: boolean;
  session?: WebSessionInfo | null;
}

export interface VillageReferenceVillageOption {
  code: string;
  name: string;
  village_code: string;
}

export interface VillageReferenceDistrictOption {
  code: string;
  name: string;
  villages: VillageReferenceVillageOption[];
}

export interface VillageReferenceRegencyOption {
  code: string;
  name: string;
  districts: VillageReferenceDistrictOption[];
}

export interface VillageReferenceProvinceOption {
  code: string;
  name: string;
  regencies: VillageReferenceRegencyOption[];
}

export interface VillageReferenceCatalogPayload {
  source: string;
  version: string;
  effective_date: string;
  provinces: VillageReferenceProvinceOption[];
}

export interface VillageItem {
  id: string;
  name: string;
  village_code?: string | null;
  reference_code?: string | null;
  has_bmkg_code?: boolean;
  district?: string | null;
  regency?: string | null;
  province?: string | null;
  has_weather_coordinates?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  coordinate_source?: string | null;
  blocks_count?: number;
  gardens_count?: number;
  trees_count?: number;
  blocks?: BlockItem[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface BlockItem {
  id: string;
  village_id: string;
  name: string;
  block_code?: string | null;
  approval_status: 'approved' | 'pending_addition' | 'pending_deletion' | string;
  requested_by?: string | null;
  area_hectares?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
  village?: VillageItem | null;
  gardens_count?: number;
  trees_count?: number;
  active_farmers_count?: number;
  gardens?: GardenItem[];
  farmer_assignments?: FarmerAssignmentSummary[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface GardenOwnerSummary {
  id: string;
  garden_id?: string;
  owner_id: string;
  ownership_percentage?: number | null;
  start_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
  owner?: {
    id: string;
    name: string;
    owner_type?: string | null;
    phone?: string | null;
  } | null;
}

export interface FarmerAssignmentSummary {
  id: string;
  garden_id?: string;
  block_id?: string;
  farmer_id: string;
  assignment_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
  farmer?: {
    id: string;
    name: string;
    phone?: string | null;
  } | null;
}

export interface GardenTreeItem {
  id: string;
  tree_code: string;
  tree_identity_number?: string | null;
  garden_tree_sequence?: number | null;
  print_label_code?: string | null;
  tree_name?: string | null;
  status: string;
  status_label?: string | null;
  planted_at?: string | null;
  planting_age_months?: number | null;
  age_months?: number | null;
  variety?: {
    id: string;
    name: string;
  } | null;
}

export interface GardenItem {
  id: string;
  block_id: string | null;
  name: string;
  garden_code?: string | null;
  label_code?: string | null;
  status: string;
  is_location_complete?: boolean;
  area_m2?: number | null;
  area_hectares?: number | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
  block?: BlockItem | null;
  trees_count?: number;
  active_trees_count?: number;
  inactive_trees_count?: number;
  owners?: GardenOwnerSummary[];
  farmer_assignments?: FarmerAssignmentSummary[];
  trees?: GardenTreeItem[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface VarietyCountItem {
  variety: string;
  total: number;
}

export interface HarvestTrendPoint {
  session_id: string;
  session_name?: string | null;
  garden_name?: string | null;
  harvest_date?: string | null;
  total_fruits: number;
  total_weight_kg: number;
}

export interface LatestHarvestItem {
  id: string;
  harvest_date?: string | null;
  garden_name?: string | null;
  tree_code?: string | null;
  tree_name?: string | null;
  variety_name?: string | null;
  fruit_count: number;
  total_weight_kg: number;
}

export interface DashboardSyncStatus {
  synced_count: number;
  failed_count: number;
  conflict_count: number;
  last_synced_at?: string | null;
}

export interface DashboardSummary {
  territory?: {
    villages_count?: number;
    blocks_count?: number;
    gardens_count?: number;
    incomplete_location_gardens_count?: number;
    total_area_m2?: number;
    trees_count?: number;
    trees_missing_planting_data_count?: number;
  };
  actors?: {
    owners_count?: number;
    farmers_count?: number;
  };
  trees_by_status?: Record<string, number> | unknown[];
  trees_by_variety?: VarietyCountItem[] | Record<string, VarietyCountItem>;
  activities_last_30_days?: {
    measurements?: number;
    fertilizations?: number;
    sprayings?: number;
    flowerings?: number;
    fruit_developments?: number;
  };
  harvest_totals?: {
    total_records?: number;
    total_fruits?: number;
    total_weight_kg?: number;
  };
  harvest_trend?: HarvestTrendPoint[];
  latest_harvests?: LatestHarvestItem[];
  revenue?: {
    gross_idr?: number | string | null;
    confirmed_sales_count?: number;
  } | null;
  sync_status?: DashboardSyncStatus | null;
  totals?: {
    villages?: number;
    blocks?: number;
    gardens?: number;
    trees?: number;
  };
  harvest?: {
    total_records?: number;
    total_fruits?: number;
    total_weight_kg?: number;
  };
  [key: string]: unknown;
}

export interface NormalizedDashboardSummary {
  territory: {
    villages: number;
    blocks: number;
    gardens: number;
    incompleteLocationGardens: number;
    trees: number;
    treesMissingPlantingData: number;
  };
  actors: {
    owners: number;
    farmers: number;
  };
  treesByStatus: Array<{ status: string; total: number }>;
  treesByVariety: VarietyCountItem[];
  activitiesLast30Days: {
    measurements: number;
    fertilizations: number;
    sprayings: number;
    flowerings: number;
    fruitDevelopments: number;
  };
  harvestTotals: {
    totalRecords: number;
    totalFruits: number;
    totalWeightKg: number;
  };
  harvestTrend: HarvestTrendPoint[];
  latestHarvests: LatestHarvestItem[];
  revenueGrossIdr: number | null;
  syncStatus: DashboardSyncStatus | null;
  hasTerritoryData?: boolean;
  hasActorsData?: boolean;
  hasHarvestData?: boolean;
}

export function extractGrossRevenueIdr(raw: DashboardSummary | null | undefined): number | null {
  const value = raw?.revenue?.gross_idr;
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeDashboardSummary(raw: DashboardSummary | null | undefined): NormalizedDashboardSummary {
  const hasTerritoryData = Boolean(raw?.territory || raw?.totals);
  const hasActorsData = Boolean(
    raw?.actors &&
      (raw.actors.owners_count !== undefined || raw.actors.farmers_count !== undefined),
  );
  const hasHarvestData = Boolean(raw?.harvest_totals || raw?.harvest);

  const territory = {
    villages: Number(raw?.territory?.villages_count ?? raw?.totals?.villages ?? 0) || 0,
    blocks: Number(raw?.territory?.blocks_count ?? raw?.totals?.blocks ?? 0) || 0,
    gardens: Number(raw?.territory?.gardens_count ?? raw?.totals?.gardens ?? 0) || 0,
    incompleteLocationGardens:
      Number(raw?.territory?.incomplete_location_gardens_count ?? 0) || 0,
    trees: Number(raw?.territory?.trees_count ?? raw?.totals?.trees ?? 0) || 0,
    treesMissingPlantingData: Number(raw?.territory?.trees_missing_planting_data_count ?? 0) || 0,
  };

  const actors = {
    owners: Number(raw?.actors?.owners_count ?? 0) || 0,
    farmers: Number(raw?.actors?.farmers_count ?? 0) || 0,
  };

  const rawStatus = raw?.trees_by_status;
  const treesByStatus =
    rawStatus && typeof rawStatus === 'object' && !Array.isArray(rawStatus)
      ? Object.entries(rawStatus)
          .map(([status, total]) => ({ status, total: Number(total) || 0 }))
          .sort((a, b) => b.total - a.total)
      : [];

  const rawVarieties = raw?.trees_by_variety;
  const varietyArray: VarietyCountItem[] = Array.isArray(rawVarieties)
    ? rawVarieties
    : rawVarieties && typeof rawVarieties === 'object'
      ? Object.values(rawVarieties)
      : [];

  const treesByVariety = varietyArray
    .filter((item): item is VarietyCountItem => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      variety: item.variety || 'Belum Ditentukan',
      total: Number(item.total) || 0,
    }));

  const activities = raw?.activities_last_30_days;
  const activitiesLast30Days = {
    measurements: Number(activities?.measurements ?? 0) || 0,
    fertilizations: Number(activities?.fertilizations ?? 0) || 0,
    sprayings: Number(activities?.sprayings ?? 0) || 0,
    flowerings: Number(activities?.flowerings ?? 0) || 0,
    fruitDevelopments: Number(activities?.fruit_developments ?? 0) || 0,
  };

  const harvest = raw?.harvest_totals ?? raw?.harvest;
  const harvestTotals = {
    totalRecords: Number(harvest?.total_records ?? 0) || 0,
    totalFruits: Number(harvest?.total_fruits ?? 0) || 0,
    totalWeightKg: Number(harvest?.total_weight_kg ?? 0) || 0,
  };

  const harvestTrend: HarvestTrendPoint[] = Array.isArray(raw?.harvest_trend)
    ? raw.harvest_trend.map((p) => ({
        session_id: String(p.session_id ?? ''),
        session_name: p.session_name ?? null,
        garden_name: p.garden_name ?? null,
        harvest_date: p.harvest_date ?? null,
        total_fruits: Number(p.total_fruits ?? 0) || 0,
        total_weight_kg: Number(p.total_weight_kg ?? 0) || 0,
      }))
    : [];

  const latestHarvests: LatestHarvestItem[] = Array.isArray(raw?.latest_harvests)
    ? raw.latest_harvests.map((h) => ({
        id: String(h.id ?? ''),
        harvest_date: h.harvest_date ?? null,
        garden_name: h.garden_name ?? null,
        tree_code: h.tree_code ?? null,
        tree_name: h.tree_name ?? null,
        variety_name: h.variety_name ?? null,
        fruit_count: Number(h.fruit_count ?? 0) || 0,
        total_weight_kg: Number(h.total_weight_kg ?? 0) || 0,
      }))
    : [];

  const syncStatus: DashboardSyncStatus | null =
    raw?.sync_status && typeof raw.sync_status === 'object'
      ? {
          synced_count: Number(raw.sync_status.synced_count ?? 0) || 0,
          failed_count: Number(raw.sync_status.failed_count ?? 0) || 0,
          conflict_count: Number(raw.sync_status.conflict_count ?? 0) || 0,
          last_synced_at: raw.sync_status.last_synced_at ?? null,
        }
      : null;

  return {
    territory,
    actors,
    treesByStatus,
    treesByVariety,
    activitiesLast30Days,
    harvestTotals,
    harvestTrend,
    latestHarvests,
    revenueGrossIdr: extractGrossRevenueIdr(raw),
    syncStatus,
    hasTerritoryData,
    hasActorsData,
    hasHarvestData,
  };
}

export interface PublicTreePayload {
  tree_code?: string;
  tree_name?: string | null;
  variety?: {
    name: string;
    origin?: string | null;
    description?: string | null;
    characteristics?: string | null;
  } | null;
  garden?: {
    name: string;
  } | null;
  general_location?: {
    village?: string | null;
    district?: string | null;
    regency?: string | null;
    province?: string | null;
  } | null;
  planted_at?: string | null;
  age?: {
    months: number;
    years: number;
    label: string;
  } | null;
  status?: string | null;
  latest_measurement?: {
    measured_at?: string | null;
    diameter_cm?: number | null;
    height_m?: number | null;
    canopy_width_m?: number | null;
  } | null;
  photos?: Array<{
    url: string;
    caption?: string | null;
  }>;
}

export interface DurianVarietyItem {
  id: string;
  code?: string | null;
  name: string;
  origin?: string | null;
  description?: string | null;
  characteristics?: string | null;
  photo_url?: string | null;
  is_active?: boolean;
  trees_count?: number;
}

export interface TreePhotoItem {
  id: string;
  url?: string | null;
  thumbnail_url?: string | null;
  caption?: string | null;
  created_at?: string | null;
}

export interface TreeItem {
  id: string;
  garden_id: string;
  variety_id?: string | null;
  tree_code: string;
  tree_identity_number?: string | null;
  garden_tree_sequence?: number | null;
  print_label_code?: string | null;
  tree_name?: string | null;
  photo_url?: string | null;
  status: string;
  status_label?: string | null;
  planted_at?: string | null;
  planting_age_months?: number | null;
  age_months?: number | null;
  notes?: string | null;
  garden?: {
    id: string;
    name: string;
    garden_code?: string | null;
    label_code?: string | null;
    block?: {
      id: string;
      name: string;
      block_code?: string | null;
      village?: { id: string; name: string; village_code?: string | null } | null;
    } | null;
  } | null;
  variety?: { id: string; code?: string | null; name: string } | null;
  qr_code?: TreeQrCodeItem | null;
  latest_measurement?: TreeMeasurementItem | null;
  photos?: TreePhotoItem[];
  measurements_count?: number;
}

export interface TreeMeasurementItem {
  id: string;
  tree_id: string;
  measured_at: string;
  height_m?: number | null;
  diameter_cm?: number | null;
  canopy_width_m?: number | null;
  notes?: string | null;
  recorder?: { id: string; name: string } | null;
}

export interface TreeQrSummary {
  total_scoped: number;
  active: number;
  inactive: number;
  missing: number;
}

export interface TreePaginatedResponse extends PaginatedResponse<TreeItem> {
  qr_summary?: TreeQrSummary;
}

export interface TreeQrCodeItem {
  id: string;
  tree_id: string;
  print_label_code?: string | null;
  public_token: string;
  /** Optional backward-compat alias if provided */
  token?: string;
  public_url?: string | null;
  is_active: boolean;
  public_fields?: string[] | null;
  uses_default_public_fields?: boolean;
  image_urls?: {
    svg?: string;
    png?: string;
  };
  svg?: string | null;
  generated_at?: string | null;
}

export interface QrPublicFieldsMeta {
  available_fields: string[];
  default_fields: string[];
}

export type BatchQrMode = 'ensure' | 'regenerate' | 'activate' | 'deactivate';

export interface BatchQrItemResult {
  tree_id: string;
  tree_code: string;
  tree_identity_number?: string | null;
  garden_label_code?: string | null;
  garden_tree_sequence?: number | null;
  print_label_code?: string | null;
  tree_name?: string | null;
  variety_name?: string | null;
  garden_name?: string | null;
  block_name?: string | null;
  village_name?: string | null;
  is_active: boolean;
  public_url?: string | null;
  status: 'created' | 'regenerated' | 'activated' | 'deactivated' | 'existing' | 'failed';
  status_label: string;
  error?: string | null;
  svg?: string | null;
}

export interface BatchQrResponse {
  mode: BatchQrMode;
  summary: {
    total: number;
    created: number;
    regenerated: number;
    updated?: number;
    existing: number;
    failed: number;
  };
  items: BatchQrItemResult[];
}

export interface TreeTimelineEntry {
  id: string;
  type: 'measurement' | 'watering' | 'fertilization' | 'pruning' | 'spraying' | 'flowering' | 'fruit_development' | 'harvest' | string;
  occurred_at?: string | null;
  summary?: string | null;
}

export interface TreeHistoryPayload {
  timeline?: TreeTimelineEntry[];
  measurements?: TreeMeasurementItem[];
  fertilizations?: Array<Record<string, unknown>>;
  sprayings?: Array<Record<string, unknown>>;
  flowerings?: Array<Record<string, unknown>>;
  fruit_developments?: Array<Record<string, unknown>>;
  care_activities?: Array<Record<string, unknown>>;
  harvests?: Array<Record<string, unknown>>;
}

export interface ProductCategoryItem {
  id: string;
  name: string;
  description?: string | null;
  is_active?: boolean;
  products_count?: number;
}

export interface AgriculturalProductItem {
  id: string;
  category_id?: string | null;
  name: string;
  brand?: string | null;
  active_ingredient?: string | null;
  unit?: string | null;
  description?: string | null;
  is_active?: boolean;
  category?: { id: string; name: string } | null;
}

export interface ActivityRecordItem {
  id: string;
  tree_id?: string | null;
  garden_id?: string | null;
  activity_type?: 'watering' | 'fertilization' | 'pruning' | string;
  target_type?: 'tree' | 'garden';
  garden?: { id: string; name: string } | null;
  tree?: {
    id: string;
    tree_code: string;
    tree_name?: string | null;
    garden_id?: string | null;
    garden_name?: string | null;
    garden?: { id: string; name: string } | null;
  } | null;
  recorder?: { id: string; name: string } | null;
  activity_date?: string | null;
  flowering_date?: string | null;
  observation_date?: string | null;
  method?: string | null;
  amount?: number | null;
  unit?: string | null;
  method_label?: string | null;
  spraying_method?: string | null;
  flowering_status?: string | null;
  flowering_status_label?: string | null;
  flower_count?: number | null;
  development_stage?: string | null;
  development_stage_label?: string | null;
  fruit_count?: number | null;
  dosage_notes?: string | null;
  notes?: string | null;
  items?: Array<{
    id?: string;
    product_id?: string;
    product_name?: string | null;
    brand?: string | null;
    quantity?: number | null;
    unit?: string | null;
    notes?: string | null;
  }>;
}

export interface HarvestSeasonItem {
  id: string;
  garden_id: string;
  name: string;
  status: 'planned' | 'active' | 'completed' | string;
  start_date?: string | null;
  end_date?: string | null;
  notes?: string | null;
  garden?: { id: string; name: string } | null;
  sessions_count?: number;
}

export interface HarvestSessionItem {
  id: string;
  season_id: string;
  garden_id: string;
  harvest_date: string;
  session_name?: string | null;
  weather_condition?: string | null;
  notes?: string | null;
  season?: { id: string; name: string; status?: string } | null;
  garden?: { id: string; name: string } | null;
  records_count?: number;
  total_fruits?: number;
  total_weight_kg?: number;
}

export interface HarvestDetailGradeItem {
  id?: string;
  fruit_grade?: string | null;
  fruit_count: number;
  weight_kg: number;
  notes?: string | null;
}

export interface HarvestRecordItem {
  id: string;
  session_id: string;
  garden_id: string;
  tree_id: string;
  fruit_count: number;
  total_weight_kg: number;
  average_weight_per_fruit_kg?: number;
  notes?: string | null;
  tree?: { id: string; tree_code: string; tree_name?: string | null; variety_name?: string | null } | null;
  garden?: { id: string; name: string } | null;
  session?: { id: string; season_id?: string; harvest_date?: string | null; session_name?: string | null } | null;
  details?: HarvestDetailGradeItem[];
}

export interface HarvestSummaryBreakdownRow {
  id?: string | null;
  label: string;
  total_records: number;
  total_trees: number;
  total_fruits: number;
  total_weight_kg: number;
  average_weight_per_fruit_kg: number;
}

export interface HarvestSummaryPayload {
  group_by?: string;
  totals?: {
    total_records?: number;
    total_trees_harvested?: number;
    total_fruits?: number;
    total_weight_kg?: number;
    average_weight_per_fruit_kg?: number;
    gross_revenue_idr?: number | null;
    confirmed_sales_count?: number;
  };
  breakdown?: HarvestSummaryBreakdownRow[];
  grade_breakdown?: Array<{
    fruit_grade: string;
    total_fruits: number;
    total_weight_kg: number;
    average_weight_per_fruit_kg: number;
  }>;
  /** Legacy fallback fields */
  total_records?: number;
  total_fruits?: number;
  total_weight_kg?: number;
}

export interface HarvestSaleItemRow {
  id: string;
  sale_id: string;
  harvest_record_id: string;
  harvest_detail_id?: string | null;
  tree_id: string;
  unit: 'kg' | 'buah';
  quantity_sold: number | string;
  unit_price_idr: number | string;
  line_total_idr: number | string;
  tree?: {
    id: string;
    tree_code?: string | null;
    tree_identity_number?: string | null;
    tree_name?: string | null;
  } | null;
  harvest_detail?: {
    id: string;
    fruit_grade?: string | null;
  } | null;
}

export interface HarvestSaleRow {
  id: string;
  garden_id: string;
  sale_date: string;
  status: 'draft' | 'confirmed' | 'void';
  reference_no?: string | null;
  buyer_name?: string | null;
  notes?: string | null;
  total_gross_idr: number | string;
  recorded_by?: string | null;
  confirmed_at?: string | null;
  voided_at?: string | null;
  garden?: { id: string; name: string } | null;
  recorder?: { id: string; name: string } | null;
  items?: HarvestSaleItemRow[];
}

export interface HarvestSalesListPayload {
  items: HarvestSaleRow[];
  summary: {
    confirmed_count: number;
    gross_revenue_idr: number | null;
  };
  pagination: PaginationMeta;
}

export interface OwnerItem {
  id: string;
  name: string;
  owner_type?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gardens_count?: number;
}

export interface FarmerItem {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  gardens_count?: number;
  blocks_count?: number;
}

export interface UserListItem {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  is_active?: boolean;
  organization?: { id: string; name: string } | null;
  roles?: Array<{ id?: string; name: string } | string>;
}

export interface OrganizationItem {
  id: string;
  name: string;
  code?: string | null;
  address?: string | null;
  users_count?: number;
}

export interface RoleItem {
  id: string;
  name: string;
  description?: string | null;
  permissions?: Array<{ id?: string; name: string } | string>;
}

export interface AuditLogItem {
  id: number | string;
  action: string;
  table_name?: string | null;
  record_id?: string | null;
  auditable_type?: string | null;
  auditable_id?: string | null;
  user?: { id: string; name: string; email?: string } | null;
  created_at?: string | null;
  old_values?: Record<string, unknown> | null;
  new_values?: Record<string, unknown> | null;
}

export interface SyncBootstrapPayload {
  server_time: string;
  gardens?: Array<{ id: string; name: string }>;
  trees?: Array<{ id: string; garden_id: string }>;
  harvest_seasons?: Array<{ id: string }>;
  harvest_sessions?: Array<{ id: string }>;
}

export interface SyncLogItem {
  id: number | string;
  user_id?: string | null;
  device_identifier?: string | null;
  client_transaction_id?: string | null;
  entity_type?: string | null;
  entity_id?: string | null;
  sync_status: 'synced' | 'failed' | 'conflict' | string;
  error_message?: string | null;
  synced_at?: string | null;
  created_at?: string | null;
  user?: { id: string; name: string; email?: string } | null;
}

export interface TrashBinItem {
  entity: string;
  entity_label: string;
  id: string;
  name: string;
  code?: string | null;
  parent_label?: string | null;
  deleted_at: string;
  days_left: number;
  dependencies: string[];
  can_force_delete: boolean;
}

export interface TrashBinPayload {
  summary: Record<string, number>;
  retention_days: number;
  items: TrashBinItem[];
}

export interface WeatherRecordItem {
  id?: string;
  garden_id?: string;
  monitoring_area_id?: string | null;
  garden?: { id: string; name: string } | null;
  village?: { id: string; name: string; reference_code?: string | null } | null;
  monitoring_area?: { id: string; name: string } | null;
  location_source?: 'village_bmkg' | 'village' | 'monitoring_area' | 'garden' | null;
  location_label?: string | null;
  is_realtime?: boolean;
  local_datetime?: string | null;
  analysis_date?: string | null;
  temperature_c?: number | null;
  humidity_percent?: number | null;
  humidity_pct?: number | null;
  rainfall_mm?: number | null;
  precipitation_probability_percent?: number | null;
  wind_speed?: number | null;
  wind_speed_unit?: string | null;
  wind_direction?: string | null;
  cloud_cover_percent?: number | null;
  visibility_text?: string | null;
  weather_condition?: string | null;
  condition?: string | null;
  timezone?: string | null;
  source?: string | null;
  attribution?: string | null;
  cached?: boolean;
  recorded_at?: string | null;
  created_at?: string | null;
  fetched_at?: string | null;
  expires_at?: string | null;
}

export interface WeatherForecastPeriodItem {
  datetime?: string | null;
  local_datetime?: string | null;
  local_time?: string | null;
  weather_condition?: string | null;
  temperature_c?: number | null;
  humidity_percent?: number | null;
  rainfall_mm?: number | null;
  wind_speed?: number | null;
  wind_speed_unit?: string | null;
  wind_direction?: string | null;
  cloud_cover_percent?: number | null;
  visibility_text?: string | null;
}

export interface WeatherForecastDayItem {
  date: string;
  weather_condition?: string | null;
  temperature_max_c?: number | null;
  temperature_min_c?: number | null;
  humidity_min_percent?: number | null;
  humidity_max_percent?: number | null;
  precipitation_probability_percent?: number | null;
  precipitation_sum_mm?: number | null;
  wind_speed_max?: number | null;
  periods?: WeatherForecastPeriodItem[];
}

export interface WeatherForecastPayload {
  garden?: { id: string; name: string } | null;
  village?: { id: string; name: string; reference_code?: string | null } | null;
  monitoring_area?: { id: string; name: string } | null;
  location_source?: 'village_bmkg' | 'village' | 'monitoring_area' | 'garden' | null;
  location_label?: string | null;
  is_realtime?: boolean;
  provider?: string | null;
  attribution?: string | null;
  timezone?: string | null;
  analysis_date?: string | null;
  fetched_at?: string | null;
  expires_at?: string | null;
  cached?: boolean;
  days: WeatherForecastDayItem[];
}

export interface IotDeviceItem {
  id: string;
  name: string;
  device_code?: string | null;
  status?: string | null;
  last_seen_at?: string | null;
  monitoring_area?: { id: string; name: string; garden?: { id: string; name: string } | null } | null;
}
