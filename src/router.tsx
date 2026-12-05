import { Suspense } from 'react'
import { createBrowserRouter } from 'react-router-dom'
import { AppShell, LoginSkeleton } from '@/components/layout/app-shell'
import { RequireAuth } from '@/components/layout/require-auth'
import { RouteError } from '@/components/layout/route-error'
import { RequirePermission } from '@/components/common/require-permission'
import {
  CallsPage,
  DashboardPage,
  DocumentsPage,
  DuplicatesPage,
  InfluencerDetailPage,
  InfluencersPage,
  LoginPage,
  NotFoundPage,
  OnboardedPage,
  OnboardedPlatformPage,
  PackagesPage,
  PipelinePage,
  PoolPage,
  RejectedPage,
  SettingsPage,
  TeamActivityPage,
} from '@/pages/lazy'

export const router = createBrowserRouter([
  {
    path: 'login',
    errorElement: <RouteError />,
    element: (
      <Suspense fallback={<LoginSkeleton />}>
        <LoginPage />
      </Suspense>
    ),
  },
  {
    // Signed-out visits go to /login (server mode; prototype mode always has an acting member).
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'influencers', element: <RequirePermission permission="influencer:view"><InfluencersPage /></RequirePermission> },
          { path: 'influencers/:id', element: <InfluencerDetailPage /> },
          { path: 'pool', element: <RequirePermission permission="pool:view"><PoolPage /></RequirePermission> },
          {
            path: 'duplicates',
            element: (
              <RequirePermission permission="influencer:merge">
                <DuplicatesPage />
              </RequirePermission>
            ),
          },
          {
            path: 'onboarded',
            children: [
              {
                index: true,
                element: (
                  <RequirePermission permission="influencer:view">
                    <OnboardedPage />
                  </RequirePermission>
                ),
              },
              {
                path: ':platform',
                element: (
                  <RequirePermission permission="influencer:view">
                    <OnboardedPlatformPage />
                  </RequirePermission>
                ),
              },
            ],
          },
          { path: 'pipeline', element: <RequirePermission permission="crm:access"><PipelinePage /></RequirePermission> },
          { path: 'calls', element: <RequirePermission permission="crm:access"><CallsPage /></RequirePermission> },
          { path: 'team-activity', element: <RequirePermission permission="team:activity"><TeamActivityPage /></RequirePermission> },
          { path: 'packages', element: <RequirePermission permission="crm:access"><PackagesPage /></RequirePermission> },
          { path: 'rejected', element: <RequirePermission permission="crm:access"><RejectedPage /></RequirePermission> },
          { path: 'documents', element: <RequirePermission permission="crm:access"><DocumentsPage /></RequirePermission> },
          {
            path: 'settings',
            element: (
              <RequirePermission permission="integrations:manage">
                <SettingsPage />
              </RequirePermission>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
