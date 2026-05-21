'use client'

import { File, Film, FileText, Image, X } from 'lucide-react'

export interface AttachedFile {
  id: string
  name: string
  type: string // MIME type
  size: number
  dataUrl: string // base64 data URL
}

export function FilePreviewChips({
  files,
  onRemove,
}: {
  files: AttachedFile[]
  onRemove: (id: string) => void
}) {
  if (files.length === 0) return null

  return (
    <div className="flex flex-wrap gap-2 px-4 pt-3">
      {files.map((f) => (
        <FileChip key={f.id} file={f} onRemove={() => onRemove(f.id)} />
      ))}
    </div>
  )
}

function FileChip({ file, onRemove }: { file: AttachedFile; onRemove: () => void }) {
  const isImage = file.type.startsWith('image/')
  const isVideo = file.type.startsWith('video/')

  return (
    <div className="border-border/60 bg-muted/40 group relative flex items-center gap-2 rounded-xl border p-1.5 pr-3 text-xs">
      {/* Thumbnail or icon */}
      <div className="bg-muted flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg">
        {isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.dataUrl} alt={file.name} className="h-full w-full object-cover" />
        ) : isVideo ? (
          <Film className="text-muted-foreground h-5 w-5" />
        ) : (
          <FileText className="text-muted-foreground h-5 w-5" />
        )}
      </div>

      {/* Name + size */}
      <div className="min-w-0">
        <p className="text-foreground/80 max-w-[120px] truncate font-medium">{file.name}</p>
        <p className="text-muted-foreground text-[10px]">{formatSize(file.size)}</p>
      </div>

      {/* Remove button */}
      <button
        onClick={onRemove}
        className="bg-muted-foreground/80 text-background absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100"
      >
        <X className="h-2.5 w-2.5" />
      </button>
    </div>
  )
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
