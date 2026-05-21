'use client'

import { Minus, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useElectron, useIsElectron } from '@/hooks/use-electron'
import { cn } from '@/lib/utils'

// Custom titlebar rendered only inside Electron (frame: false window).
// On web builds this component renders nothing.
export function TitleBar() {
  const isElectron = useIsElectron()
  const electron = useElectron()
  const [isMaximized, setIsMaximized] = useState(false)
  const isMac = typeof navigator !== 'undefined' && navigator.platform.startsWith('Mac')

  useEffect(() => {
    if (!electron) return
    electron.isMaximized().then(setIsMaximized).catch(console.error)
    const unsub = electron.onMaximizedChange(setIsMaximized)
    return unsub
  }, [electron])

  if (!isElectron) return null

  return (
    <div
      className="border-border/30 bg-background/95 flex h-9 w-full select-none items-center border-b"
      // Make the bar draggable so the window can be moved
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
    >
      {/* macOS traffic lights are shown by the OS on the left — leave space */}
      {isMac && <div className="w-20" />}

      {/* App name centered */}
      <div className="flex flex-1 items-center justify-center">
        <span className="text-muted-foreground/60 text-xs font-semibold uppercase tracking-widest">
          Aion Mind
        </span>
      </div>

      {/* Windows/Linux window controls on the right */}
      {!isMac && (
        <div
          className="flex items-center"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          <TitleBarButton onClick={() => electron?.minimizeWindow()} label="Minimize">
            <Minus className="h-3 w-3" />
          </TitleBarButton>
          <TitleBarButton
            onClick={() => electron?.maximizeWindow()}
            label={isMaximized ? 'Restore' : 'Maximize'}
          >
            <Square className="h-3 w-3" />
          </TitleBarButton>
          <TitleBarButton
            onClick={() => electron?.closeWindow()}
            label="Close"
            className="hover:bg-destructive hover:text-destructive-foreground"
          >
            <X className="h-3 w-3" />
          </TitleBarButton>
        </div>
      )}
    </div>
  )
}

function TitleBarButton({
  children,
  onClick,
  label,
  className,
}: {
  children: React.ReactNode
  onClick: () => void
  label: string
  className?: string
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      className={cn(
        'text-muted-foreground/60 hover:bg-muted hover:text-foreground flex h-9 w-11 items-center justify-center transition-colors',
        className
      )}
    >
      {children}
    </button>
  )
}
