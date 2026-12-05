import { lazy } from 'react'

// Each screen is code-split; the shell shows a skeleton while one loads.
export const DashboardPage = lazy(() => import('@/pages/dashboard-page'))
export const InfluencersPage = lazy(() => import('@/pages/influencers-page'))
export const InfluencerDetailPage = lazy(() => import('@/pages/influencer-detail-page'))
export const OnboardedPage = lazy(() => import('@/pages/onboarded-page'))
export const OnboardedPlatformPage = lazy(() => import('@/pages/onboarded-platform-page'))
export const PoolPage = lazy(() => import('@/pages/pool-page'))
export const RejectedPage = lazy(() => import('@/pages/rejected-page'))
export const DuplicatesPage = lazy(() => import('@/pages/duplicates-page'))
export const PipelinePage = lazy(() => import('@/pages/pipeline-page'))
export const CallsPage = lazy(() => import('@/pages/calls-page'))
export const TeamActivityPage = lazy(() => import('@/pages/team-activity-page'))
export const PackagesPage = lazy(() => import('@/pages/packages-page'))
export const DocumentsPage = lazy(() => import('@/pages/documents-page'))
export const SettingsPage = lazy(() => import('@/pages/settings-page'))
export const LoginPage = lazy(() => import('@/pages/login-page'))
export const NotFoundPage = lazy(() => import('@/pages/not-found-page'))
/** Outside the app shell, so the router gives it its own Suspense fallback. */
