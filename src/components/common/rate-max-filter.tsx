import { ChevronDown } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatRupees, parseCompactNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

interface RateMaxFilterProps {
  /** Button text, e.g. "Per reel up to". */
  label: string
  max?: number
  onChange: (max: number | undefined) => void
}

/** "Per reel up to ₹X": one ceiling for a rate card rate. Creators with no such rate on file never match. */
export function RateMaxFilter({ label, max, onChange }: RateMaxFilterProps) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const active = max != null

  const onOpenChange = (next: boolean) => {
    if (next) {
      setText(max != null ? String(max) : '')
      setError(null)
    }
    setOpen(next)
  }

  const apply = (value: number | undefined) => {
    onChange(value)
    setOpen(false)
  }

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const cleaned = text.replace(/[₹,\s]/g, '')
    if (!cleaned) return apply(undefined)
    const value = parseCompactNumber(cleaned)
    if (value === undefined) return setError('Use a number like 5000 or 5k')
    apply(value)
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            'gap-1.5 px-3.5',
            active && 'bg-tertiary-fixed/40 hover:bg-tertiary-fixed/60 aria-expanded:bg-tertiary-fixed/60 dark:bg-tertiary-fixed/40',
          )}
        >
          <span className={cn(active ? 'text-muted-foreground' : 'text-on-surface')}>{label}</span>
          {active && <span className="font-semibold text-primary tabular-nums">{formatRupees(max)}</span>}
          <ChevronDown className="size-[15px] text-outline" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64">
        <form onSubmit={onSubmit} className="space-y-2" noValidate>
          <Label htmlFor={`${id}-max`} className="text-small">
            {label} (₹)
          </Label>
          <Input id={`${id}-max`} inputMode="numeric" placeholder="e.g. 10000" value={text} onChange={(e) => setText(e.target.value)} />
          {error && <p className="text-small text-destructive">{error}</p>}
          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={!active} onClick={() => apply(undefined)}>
              Clear
            </Button>
            <Button type="submit" size="sm">
              Apply
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  )
}
