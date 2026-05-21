import { cn } from '@aion-mind/ui'
import { format, formatDistanceToNow } from 'date-fns'

export { cn }

export function formatCredits(credits: number): string {
  if (credits >= 1_000_000) return `${(credits / 1_000_000).toFixed(1)}M`
  if (credits >= 1_000) return `${(credits / 1_000).toFixed(1)}K`
  return credits.toLocaleString()
}

export function formatDate(date: string | Date): string {
  return format(new Date(date), 'MMM d, yyyy')
}

export function formatRelativeDate(date: string | Date): string {
  return formatDistanceToNow(new Date(date), { addSuffix: true })
}

export function truncate(str: string, maxLength: number): string {
  if (str.length <= maxLength) return str
  return `${str.slice(0, maxLength - 3)}...`
}
