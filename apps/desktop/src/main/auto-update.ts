import { BrowserWindow, dialog } from 'electron'
import { autoUpdater } from 'electron-updater'

export function setupAutoUpdater(win: BrowserWindow): void {
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  autoUpdater.on('update-available', (info) => {
    void dialog
      .showMessageBox(win, {
        type: 'info',
        title: 'Update available',
        message: `Aion Mind ${info.version} is available. Download now?`,
        buttons: ['Download', 'Later'],
      })
      .then(({ response }) => {
        if (response === 0) autoUpdater.downloadUpdate()
      })
  })

  autoUpdater.on('update-downloaded', () => {
    void dialog
      .showMessageBox(win, {
        type: 'info',
        title: 'Update ready',
        message: 'Update downloaded. Restart now to apply?',
        buttons: ['Restart', 'Later'],
      })
      .then(({ response }) => {
        if (response === 0) autoUpdater.quitAndInstall()
      })
  })

  autoUpdater.on('error', (err) => {
    console.error('Auto-updater error:', err)
  })

  // Check on startup, then every 4 hours
  autoUpdater.checkForUpdates().catch(console.error)
  setInterval(() => autoUpdater.checkForUpdates().catch(console.error), 4 * 60 * 60 * 1000)
}
