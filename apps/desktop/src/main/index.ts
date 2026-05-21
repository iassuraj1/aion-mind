import { app, BrowserWindow, dialog, ipcMain, nativeTheme, shell } from 'electron'
import path from 'path'

import { setupAutoUpdater } from './auto-update'
import { registerIpcHandlers } from './ipc'
import { setupMenu } from './menu'
import { setupTray } from './tray'
import { createWindow, getMainWindow } from './window'

const isDev = process.env.NODE_ENV === 'development'

// Prevent multiple instances
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
  process.exit(0)
}

app.on('second-instance', () => {
  const win = getMainWindow()
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

// Security: disable creation of new windows from renderer
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    // Open external links in the default browser
    shell.openExternal(url).catch(console.error)
    return { action: 'deny' }
  })

  // Block navigation to untrusted origins
  contents.on('will-navigate', (event, navigationUrl) => {
    const parsed = new URL(navigationUrl)
    const allowed = isDev ? ['localhost', '127.0.0.1'] : ['localhost', '127.0.0.1']
    if (!allowed.includes(parsed.hostname)) {
      event.preventDefault()
    }
  })
})

app.whenReady().then(async () => {
  // Force dark mode to match app theme
  nativeTheme.themeSource = 'dark'

  const win = await createWindow()

  setupMenu()
  setupTray(win)
  registerIpcHandlers()

  if (!isDev) {
    setupAutoUpdater(win)
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow().catch(console.error)
    } else {
      getMainWindow()?.show()
    }
  })
})

app.on('window-all-closed', () => {
  // On macOS, keep the app running in the tray when all windows are closed
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Global error handlers
process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error)
  dialog.showErrorBox('Unexpected Error', error.message)
})
