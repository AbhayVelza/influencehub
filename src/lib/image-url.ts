/**
 * Meta's CDN picture links (Instagram / Facebook, `*.fbcdn.net`) are signed and expire: `oe` is a hex unix expiry.
 * An expired link answers 403, so the app treats it as absent (initials / a placeholder) until a sync stores a fresh
 * one. Links from other hosts (YouTube) carry no `oe` and are used as they are.
 */

/** Links that failed to load this session: never requested again (virtualised lists remount their images). */
const failed = new Set<string>()

export function markImageFailed(url: string) {
  failed.add(url)
}

/** True when the link's `oe` expiry (hex unix seconds) is in the past. A link without a readable `oe` isn't expired. */
export function isExpiredImageUrl(url: string, now = Date.now()): boolean {
  try {
    const oe = new URL(url).searchParams.get('oe')
    if (!oe || !/^[0-9a-f]{1,12}$/i.test(oe)) return false
    return parseInt(oe, 16) * 1000 <= now
  } catch {
    return false
  }
}

/** The link to render, or null when there is none, it has expired or it already failed to load. */
export function usableImageUrl(url: string | null | undefined, now = Date.now()): string | null {
  if (!url || failed.has(url) || isExpiredImageUrl(url, now)) return null
  return url
}
