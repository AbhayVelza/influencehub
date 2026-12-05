import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { initials } from '@/lib/format'
import { markImageFailed, usableImageUrl } from '@/lib/image-url'
import { cn } from '@/lib/utils'

interface PersonAvatarProps {
  name: string
  src?: string | null
  className?: string
  'aria-hidden'?: boolean
}

export function PersonAvatar({ name, src, className, 'aria-hidden': ariaHidden }: PersonAvatarProps) {
  // Expired or failed links show the initials, and aren't requested again.
  const image = usableImageUrl(src)
  return (
    <Avatar className={cn('size-8', className)} aria-hidden={ariaHidden}>
      {image && (
        <AvatarImage
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          onLoadingStatusChange={(status) => status === 'error' && markImageFailed(image)}
        />
      )}
      <AvatarFallback className="text-small font-medium text-secondary-foreground">{initials(name)}</AvatarFallback>
    </Avatar>
  )
}
