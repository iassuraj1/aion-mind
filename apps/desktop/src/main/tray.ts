import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron'
import path from 'path'

let tray: Tray | null = null

export function setupTray(win: BrowserWindow): void {
  // Use a simple named icon — replace with actual icon in resources/
  const iconPath = path.join(__dirname, '../../resources/tray-icon.png')
  const icon = nativeImage.createFromPath(iconPath)

  // Fall back to an empty image if the icon file doesn't exist yet
  tray = new Tray(icon.isEmpty() ? nativeImage.createEmpty() : icon)
  tray.setToolTip('Aion Mind')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Open Aion Mind',
      click: () => {
        win.show()
        win.focus()
      },
    },
    {
      label: 'New Conversation',
      click: () => {
        win.show()
        win.focus()
        win.webContents.send('app:new-conversation')
      },
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.quit()
      },
    },
  ])

  tray.setContextMenu(contextMenu)

  tray.on('double-click', () => {
    if (win.isVisible()) {
      win.hide()
    } else {
      win.show()
      win.focus()
    }
  })
}
