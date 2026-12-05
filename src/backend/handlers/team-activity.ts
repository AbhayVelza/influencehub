import { http, HttpResponse } from 'msw'
import { can } from '@/lib/permissions'
import type { TeamActivityResponse } from '@/types'
import { currentUser } from '../db'
import { computeTeamActivity, parsePeriod, recentActivityFor, trackedMembers } from '../team-activity'
import { all, api, apiError, forbidden, notFound } from '../utils'

const noAccess = () => (can(currentUser().role, 'team:activity') ? null : forbidden('Only managers and admins can see team activity'))
const badPeriod = () => apiError(422, 'validation_error', 'Pick valid dates (from on or before to, at most a year apart)')

/** Team activity: what each executive and manager is doing (managers and admins; every member, no teams). */
export const teamActivityHandlers = [
  http.get(api('/team-activity'), async ({ request }) => {
    const denied = noAccess()
    if (denied) return denied
    const params = new URL(request.url).searchParams
    const period = parsePeriod(params.get('from'), params.get('to'))
    if (!period) return badPeriod()
    return HttpResponse.json({ from: period.from, to: period.to, members: computeTeamActivity(period) } satisfies TeamActivityResponse)
  }),

  http.get(api('/team-activity/:id/recent'), async ({ params, request }) => {
    const denied = noAccess()
    if (denied) return denied
    const id = String(params.id)
    if (!trackedMembers().some((m) => m.id === id)) return notFound('Team member')
    const search = new URL(request.url).searchParams
    const period = parsePeriod(search.get('from'), search.get('to'))
    if (!period) return badPeriod()
    return HttpResponse.json(all(recentActivityFor(id, period)))
  }),
]
