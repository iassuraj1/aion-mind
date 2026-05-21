import { BrowserWindow, screen } from 'electron'
import path from 'path'

const isDev = process.env.NODE_ENV === 'development'
const NEXT_DEV_URL = 'http://localhost:3000'
// Port for the bundled Next.js standalone server in production
const NEXT_PROD_PORT = 3131

let mainWindow: BrowserWindow | null = null

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export async function createWindow(): Promise<BrowserWindow> {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize

  mainWindow = new BrowserWindow({
    width: Math.min(1400, width),
    height: Math.min(900, height),
    minWidth: 900,
    minHeight: 600,
    // Frameless with custom title bar for a premium desktop feel
    frame: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'hidden',
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: '#09090b', // matches --background dark CSS var
    show: false, // show after content loads to avoid flash
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      nodeIntegration: false, // never enable — security requirement
      contextIsolation: true, // always on — security requirement
      sandbox: true,
    },
  })

  // Show only once ready to avoid blank flash
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
    if (isDev) mainWindow?.webContents.openDevTools({ mode: 'detach' })
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (isDev) {
    await mainWindow.loadURL(NEXT_DEV_URL)
  } else {
    // In production, Next.js standalone server runs on NEXT_PROD_PORT
    // spawned by main/server.ts at app startup
    await mainWindow.loadURL(`http://localhost:${NEXT_PROD_PORT}`)
  }

  return mainWindow
}
