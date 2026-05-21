// Mirror of apps/desktop/src/preload/index.ts ElectronAPI
// Kept in sync manually — the preload script is the source of truth.
export interface ElectronAPI {
  getVersion: () => Promise<string>
  getPlatform: () => Promise<string>
  openExternal: (url: string) => Promise<void>
  minimizeWindow: () => void
  maximizeWindow: () => void
  closeWindow: () => void
  isMaximized: () => Promise<boolean>
  onMaximizedChange: (cb: (isMaximized: boolean) => void) => () => void
  getTheme: () => Promise<'dark' | 'light' | 'system'>
  setTheme: (theme: 'dark' | 'light' | 'system') => Promise<void>
  onNewConversation: (cb: () => void) => () => void
}

declare global {
  interface Window {
    electron?: ElectronAPI
  }
}
