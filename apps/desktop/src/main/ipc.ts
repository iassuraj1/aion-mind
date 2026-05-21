import { app, ipcMain, nativeTheme, shell } from 'electron'

import { getMainWindow } from './window'

export function registerIpcHandlers(): void {
  // ---------------------------------------------------------------------------
  // App info
  // ---------------------------------------------------------------------------
  ipcMain.handle('app:version', () => app.getVersion())

  ipcMain.handle('app:platform', () => process.platform)

  ipcMain.handle('app:open-external', async (_e, url: string) => {
    await shell.openExternal(url)
  })

  // ---------------------------------------------------------------------------
  // Custom titlebar window controls (used when frame: false)
  // ---------------------------------------------------------------------------
  ipcMain.on('window:minimize', () => {
    getMainWindow()?.minimize()
  })

  ipcMain.on('window:maximize', () => {
    const win = getMainWindow()
    if (!win) return
    if (win.isMaximized()) {
      win.unmaximize()
    } else {
      win.maximize()
    }
  })

  ipcMain.on('window:close', () => {
    getMainWindow()?.close()
  })

  ipcMain.handle('window:is-maximized', () => {
    return getMainWindow()?.isMaximized() ?? false
  })

  // Notify renderer when maximize state changes
  const win = getMainWindow()
  if (win) {
    win.on('maximize', () => win.webContents.send('window:maximized-change', true))
    win.on('unmaximize', () => win.webContents.send('window:maximized-change', false))
  }

  // ---------------------------------------------------------------------------
  // Theme
  // ---------------------------------------------------------------------------
  ipcMain.handle('theme:get', () => nativeTheme.themeSource)

  ipcMain.handle('theme:set', (_e, theme: 'dark' | 'light' | 'system') => {
    nativeTheme.themeSource = theme
  })
}
