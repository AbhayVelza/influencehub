import { http } from '@/services/http'
import type {
  ActivityWithInfluencer,
  TeamActivityResponse,
  Category,
  CategoryCreate,
  CategoryUpdate,
  DashboardSummary,
  InfluencerFilters,
  InstagramSettings,
  Integrations,
  Paginated,
  PipelineResponse,
  PoolSettings,
  SavedView,
  SavedViewCreate,
  SavedViewUpdate,
  SyncAllResult,
  TeamMemberCreate,
  TeamMemberUpdate,
  User,
} from '@/types'

export const meApi = {
  get: (signal?: AbortSignal) => http.get<User>('/me', undefined, signal),
}

export const pipelineApi = {
  get: (filters: InfluencerFilters = {}, signal?: AbortSignal) =>
    http.get<PipelineResponse>('/pipeline', { ...filters }, signal),
}

export const teamActivityApi = {
  summary: (period: { from: string; to: string }, signal?: AbortSignal) => http.get<TeamActivityResponse>('/team-activity', period, signal),
  recent: (userId: string, period: { from: string; to: string }, signal?: AbortSignal) =>
    http.get<Paginated<ActivityWithInfluencer>>(`/team-activity/${userId}/recent`, period, signal),
}

export const dashboardApi = {
  summary: (signal?: AbortSignal) => http.get<DashboardSummary>('/dashboard/summary', undefined, signal),
}

export const teamApi = {
  list: (signal?: AbortSignal) => http.get<Paginated<User>>('/team', undefined, signal),
  create: (body: TeamMemberCreate) => http.post<User>('/team', body),
  update: (id: string, body: TeamMemberUpdate) => http.patch<User>(`/team/${id}`, body),
  /** Deactivated members only; 409 `owns_influencers` while they still own any. */
  remove: (id: string) => http.delete(`/team/${id}`),
}

export const categoriesApi = {
  list: (signal?: AbortSignal) => http.get<Paginated<Category>>('/categories', undefined, signal),
  create: (body: CategoryCreate) => http.post<Category>('/categories', body),
  update: (id: string, body: CategoryUpdate) => http.patch<Category>(`/categories/${id}`, body),
  /** 409 `in_use` while any influencer has this category. */
  remove: (id: string) => http.delete(`/categories/${id}`),
}

/** What the API server is connected to (profile lookup per platform). */
export const integrationsApi = {
  get: (signal?: AbortSignal) => http.get<Integrations>('/integrations', undefined, signal),
  /** Admin: every account on a connected platform to the background sync (typed-in ones switch to auto-sync). */
  syncAll: () => http.post<SyncAllResult>('/integrations/sync-all'),
}

export const settingsApi = {
  instagram: (signal?: AbortSignal) => http.get<InstagramSettings>('/settings/instagram', undefined, signal),
  pool: (signal?: AbortSignal) => http.get<PoolSettings>('/settings/pool', undefined, signal),
  updatePool: (body: Partial<PoolSettings>) => http.patch<PoolSettings>('/settings/pool', body),
}

export const savedViewsApi = {
  list: (signal?: AbortSignal) => http.get<Paginated<SavedView>>('/saved-views', undefined, signal),
  create: (body: SavedViewCreate) => http.post<SavedView>('/saved-views', body),
  update: (id: string, body: SavedViewUpdate) => http.patch<SavedView>(`/saved-views/${id}`, body),
  remove: (id: string) => http.delete(`/saved-views/${id}`),
}
