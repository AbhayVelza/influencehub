// After a deploy, an open tab still points at the previous build's screen files, which no longer exist. Loading one
// fails; a reload fetches the new build. Reload once (not again within a minute, so a real outage can't loop).
const RELOADED_AT = 'influencehub-reloaded-at'

export function isStaleBuildError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS/i.test(message)
}

/** Reloads the page for a stale build, at most once a minute. Returns false when it already did recently. */
export function reloadForNewBuild(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0)
    if (Date.now() - last < 60_000) return false
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  } catch {
    // No storage: still reload; the browser's own cache stops a loop once the new build is served.
  }
  window.location.reload()
  return true
}
