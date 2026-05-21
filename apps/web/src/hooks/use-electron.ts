'use client'

import { useEffect, useState } from 'react'

// Detect if running inside Electron
export function useIsElectron(): boolean {
  const [isElectron, setIsElectron] = useState(false)
  useEffect(() => {
    setIsElectron(typeof window !== 'undefined' && 'electron' in window)
  }, [])
  return isElectron
}

// Safe wrapper — returns undefined when not in Electron
export function useElectron() {
  const isElectron = useIsElectron()
  if (!isElectron || typeof window === 'undefined') return null
  return (window as Window & { electron: import('../types/electron').ElectronAPI }).electron
}
