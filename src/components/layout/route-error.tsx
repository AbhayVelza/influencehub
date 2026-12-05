import { useEffect } from 'react'
import { useRouteError } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { isStaleBuildError, reloadForNewBuild } from '@/lib/stale-build'

/** Shown instead of the router's developer error screen. */
export function RouteError() {
  const error = useRouteError()
  const stale = isStaleBuildError(error)

  useEffect(() => {
    if (stale) reloadForNewBuild()
    else console.error(error)
  }, [error, stale])

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">{stale ? 'InfluenceHub was updated' : 'Something went wrong'}</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {stale ? 'Reload to get the latest version.' : 'Reload the page. If it keeps happening, tell an admin.'}
      </p>
      <Button onClick={() => window.location.reload()}>Reload</Button>
    </div>
  )
}
