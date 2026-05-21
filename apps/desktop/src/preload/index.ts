import { contextBridge, ipcRenderer } from 'electron'

// Expose a type-safe, minimal API to the renderer via contextBridge.
// This is the ONLY way the web app can communicate with the Electron main process.
// nodeIntegration is OFF — this bridge is the complete IPC surface.

export interface ElectronAPI {
  // App
  getVersion: () => Promise<string>
  getPlatform: () => Promise<string>
  openExternal: (url: string) => Promise<void>

  // Window controls (for custom frameless titlebar)
  minimizeWindow: () => void
  maximizeWindow: () => void
  closeWindow: () => void
  isMaximized: () => Promise<boolean>
  onMaximizedChange: (cb: (isMaximized: boolean) => void) => () => void

  // Theme
  getTheme: () => Promise<'dark' | 'light' | 'system'>
  setTheme: (theme: 'dark' | 'light' | 'system') => Promise<void>

  // Events from main → renderer
  onNewConversation: (cb: () => void) => () => void
}

const api: ElectronAPI = {
  // App
  getVersion: () => ipcRenderer.invoke('app:version'),
  getPlatform: () => ipcRenderer.invoke('app:platform'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),

  // Window controls
  minimizeWindow: () => ipcRenderer.send('window:minimize'),
  maximizeWindow: () => ipcRenderer.send('window:maximize'),
  closeWindow: () => ipcRenderer.send('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),

  onMaximizedChange: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, value: boolean) => cb(value)
    ipcRenderer.on('window:maximized-change', handler)
    // Return an unsubscribe function
    return () => ipcRenderer.removeListener('window:maximized-change', handler)
  },

  // Theme
  getTheme: () => ipcRenderer.invoke('theme:get'),
  setTheme: (theme) => ipcRenderer.invoke('theme:set', theme),

  // Events
  onNewConversation: (cb) => {
    const handler = () => cb()
    ipcRenderer.on('app:new-conversation', handler)
    return () => ipcRenderer.removeListener('app:new-conversation', handler)
  },
}

contextBridge.exposeInMainWorld('electron', api)

// Type declaration for the renderer — auto-injected into window
declare global {
  interface Window {
    electron: ElectronAPI
  }
}
