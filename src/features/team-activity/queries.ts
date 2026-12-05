import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { teamActivityApi } from '@/services'

export interface TeamPeriod {
  /** yyyy-MM-dd, IST. */
  from: string
  to: string
}

/** Every active executive and manager with their counts over the period. */
export function useTeamActivity(period: TeamPeriod) {
  return useQuery({
    queryKey: ['team-activity', period.from, period.to] as const,
    queryFn: ({ signal }) => teamActivityApi.summary(period, signal),
    placeholderData: keepPreviousData,
  })
}

/** One member's own entries in the activity log over the period, newest first. */
export function useMemberActivity(userId: string | null, period: TeamPeriod) {
  return useQuery({
    queryKey: ['team-activity', 'recent', userId, period.from, period.to] as const,
    queryFn: ({ signal }) => teamActivityApi.recent(userId!, period, signal),
    enabled: userId !== null,
    placeholderData: keepPreviousData,
  })
}
