import React, { useState, useEffect, useRef } from 'react'
import { 
  Trash2, 
  RefreshCw, 
  CheckCircle2, 
  ShieldCheck, 
  Folder, 
  X, 
  Plus,
  Sun,
  Moon,
  Database,
  Square,
  FolderOpen,
  AlertCircle,
  Download,
  Lock
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'

interface SettingsPageProps {
  isLocalMode?: boolean
  onOpenDownloadApp?: () => void
}

export function SettingsPage({ isLocalMode = false, onOpenDownloadApp }: SettingsPageProps) {
  const { theme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const [activeSubTab, setActiveSubTab] = useState<'locations' | 'general' | 'performance' | 'privacy'>('locations')
  const [locations, setLocations] = useState<any[]>([])
  const [settings, setSettings] = useState<any>({
    theme: 'light',
    default_search_mode: 'hybrid',
    rename_template: '{subject}_{document_type}_{semester}_{year}',
    confirm_destructive: true,
    auto_watch: true,
    batch_size: 32,
    semantic_weight: 0.55,
    lexical_weight: 0.35,
    metadata_weight: 0.10
  })

  const [isScanning, setIsScanning] = useState(false)
  const [liveProgress, setLiveProgress] = useState<any | null>(null)
  const [scanResult, setScanResult] = useState<any | null>(null)
  const [isAddingLocation, setIsAddingLocation] = useState(false)
  const [newLocationPath, setNewLocationPath] = useState('')
  const [newLocationLabel, setNewLocationLabel] = useState('')
  const [notification, setNotification] = useState<{ text: string; isError?: boolean } | null>(null)
  const [confirmModal, setConfirmModal] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null)
  const pollRef = useRef<any>(null)

  const showToast = (text: string, isError = false) => {
    setNotification({ text, isError })
    setTimeout(() => setNotification(null), 4000)
  }

  const stopPolling = () => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const startProgressPolling = () => {
    stopPolling()
    setIsScanning(true)
    let idleTicks = 0
    pollRef.current = setInterval(async () => {
      try {
        const pRes = await fetch('/api/scan/progress')
        if (!pRes.ok) return
        const pData = await pRes.json()
        setLiveProgress(pData)

        if (pData.status === 'completed' || pData.status === 'stopped') {
          stopPolling()
          setIsScanning(false)
          setScanResult(pData)
          fetchLocations()
          showToast(pData.status === 'stopped' ? 'Scan stopped. Indexed files saved.' : 'Scanning and indexing completed!')
        } else if (pData.status === 'idle') {
          idleTicks++
          if (idleTicks >= 3) {
            stopPolling()
            setIsScanning(false)
            fetchLocations()
          }
        } else {
          idleTicks = 0
        }
      } catch (e) {
        console.error('Progress poll error:', e)
      }
    }, 600)
  }

  const fetchLocations = async () => {
    try {
      const res = await fetch('/api/locations')
      const data = await res.json()
      setLocations(data.locations || [])
    } catch (e) {
      console.error(e)
    }
  }

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings')
      const data = await res.json()
      setSettings(data)
    } catch (e) {
      console.error(e)
    }
  }

  useEffect(() => {
    setMounted(true)
    fetchLocations()
    fetchSettings()
    // Resume live progress bar if a scan is already running in backend
    fetch('/api/scan/progress')
      .then(r => r.json())
      .then(p => {
        if (p && (p.status === 'scanning' || p.status === 'discovering')) {
          setLiveProgress(p)
          startProgressPolling()
        }
      })
      .catch(() => {})
    return () => stopPolling()
  }, [])

  const handleScanNow = async () => {
    setIsScanning(true)
    setScanResult(null)
    setLiveProgress({ status: 'discovering', current_file: 'Starting scan...', discovered: 0, processed: 0, percent: 0 })
    try {
      const res = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: false })
      })
      const data = await res.json()
      if (!data.success && !data.already_running) {
        setIsScanning(false)
        setLiveProgress(null)
        showToast(data.message || 'No connected locations to scan.', true)
        return
      }
      startProgressPolling()
    } catch (e) {
      setIsScanning(false)
      setLiveProgress(null)
      showToast('Failed to start scan. Check backend status.', true)
    }
  }

  const handleStopScan = async () => {
    try {
      await fetch('/api/scan/stop', { method: 'POST' })
      showToast('Stopping scan...')
    } catch (e) {
      console.error(e)
    }
  }

  const handlePickFolder = async () => {
    try {
      const res = await fetch('/api/desktop/pick-folder', { method: 'POST' })
      const data = await res.json()
      if (data.success && data.path) {
        setNewLocationPath(data.path)
      }
    } catch (e) {
      showToast('Folder picker is available in Desktop mode — type path manually.', true)
    }
  }

  const handleAddLocation = async () => {
    if (!newLocationPath.trim()) return
    try {
      const res = await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: newLocationPath.trim(), label: newLocationLabel.trim() || undefined })
      })
      const data = await res.json()
      if (data.success) {
        const addedPath = data.location?.path || newLocationPath.trim()
        setIsAddingLocation(false)
        setNewLocationPath('')
        setNewLocationLabel('')
        fetchLocations()
        showToast('Location connected! Starting automatic scan...')
        setLiveProgress({ status: 'discovering', current_file: 'Discovering documents...', discovered: 0, processed: 0, percent: 0 })
        await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ location_path: addedPath })
        })
        startProgressPolling()
      } else {
        showToast(data.detail || data.error || 'Could not add location — verify folder exists.', true)
      }
    } catch (e) {
      showToast('Failed to connect folder.', true)
    }
  }

  const handleDeleteLocation = (locId: number) => {
    setConfirmModal({
      title: 'Disconnect Folder Location',
      message: 'Disconnect this folder location from DocMind? Your original files on disk will not be touched.',
      onConfirm: async () => {
        setConfirmModal(null)
        try {
          await fetch(`/api/locations/${locId}`, { method: 'DELETE' })
          fetchLocations()
          showToast('Location disconnected.')
        } catch (e) {
          showToast('Failed to disconnect location.', true)
        }
      }
    })
  }

  const handleSaveSettings = async (partial: any) => {
    const updated = { ...settings, ...partial }
    setSettings(updated)
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      })
      showToast('Preferences saved.')
    } catch (e) {
      console.error(e)
    }
  }

  const handleResetIndex = () => {
    setConfirmModal({
      title: 'Reset Local Index',
      message: 'Clear the search index and extracted metadata? Your original files on disk will NOT be touched.',
      onConfirm: async () => {
        setConfirmModal(null)
        try {
          const res = await fetch('/api/reset-index', { method: 'POST' })
          const data = await res.json()
          if (data.success) {
            setScanResult(null)
            setLiveProgress(null)
            fetchLocations()
            showToast('Index cleared. Ready to scan your local folders.')
          } else {
            showToast('Could not reset index.', true)
          }
        } catch (e) {
          showToast('Reset request failed.', true)
        }
      }
    })
  }

  return (
    <div className="p-6 md:p-10 max-w-5xl mx-auto w-full">
      {/* Native In-App Toast Notification (Zero Chrome alert popups) */}
      {notification && (
        <div className={`fixed top-6 right-8 z-50 px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center space-x-2 animate-fade-in ${
          notification.isError
            ? 'bg-rose-600 text-white'
            : 'bg-[#171717] dark:bg-[#F5F3EF] text-white dark:text-[#171717]'
        }`}>
          {notification.isError ? <AlertCircle size={15} /> : <CheckCircle2 size={15} className="text-[#E87516]" />}
          <span>{notification.text}</span>
        </div>
      )}

      {/* Native In-App Confirmation Modal (Zero Chrome confirm popups) */}
      {confirmModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1E1D1B] rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#EDE7DC] dark:border-[#383531]">
            <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">{confirmModal.title}</h3>
            <p className="mt-2 text-xs text-[#5C574F] dark:text-[#A39E93] leading-relaxed">{confirmModal.message}</p>
            <div className="mt-5 flex justify-end space-x-2">
              <button
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C574F] dark:text-[#A39E93] hover:bg-[#F0EBE1] dark:hover:bg-[#2A2825]"
              >
                Cancel
              </button>
              <button
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF]">
            Settings
          </h1>
          <p className="mt-1 text-[#5C574F] dark:text-[#A39E93] text-sm">
            Manage connected folders, indexing and app preferences.
          </p>
        </div>

        {activeSubTab === 'locations' && isLocalMode && (
          <button
            onClick={() => setIsAddingLocation(true)}
            className="px-4 py-2.5 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold shadow-xs flex items-center space-x-1.5 self-start transition-all"
          >
            <Plus size={15} />
            <span>Add Location</span>
          </button>
        )}
      </div>

      {/* Sub Tabs: Locations, General, Performance, Privacy */}
      <div className="flex border-b border-[#E8E2D6] dark:border-[#2C2B29] mb-6 space-x-6 text-xs font-semibold">
        {[
          { id: 'locations', label: 'Locations' },
          { id: 'general', label: 'General' },
          { id: 'performance', label: 'Performance' },
          { id: 'privacy', label: 'Privacy' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveSubTab(tab.id as any)}
            className={`pb-3 relative transition-colors ${
              activeSubTab === tab.id
                ? 'text-[#E87516] border-b-2 border-[#E87516] font-bold'
                : 'text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 1. LOCATIONS TAB */}
      {activeSubTab === 'locations' && (
        <div className="space-y-6">
          {!isLocalMode && (
            <div className="p-5 rounded-2xl bg-[#FFF6EE] dark:bg-[#281D14] border border-[#FADEC8] dark:border-[#4A3221] flex flex-col sm:flex-row sm:items-center justify-between gap-4 card-shadow">
              <div className="flex items-start space-x-3">
                <div className="w-9 h-9 rounded-xl bg-[#E87516] text-white flex items-center justify-center shrink-0">
                  <Lock size={16} />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
                    Local Folder Indexing Requires DocMind Desktop App
                  </h4>
                  <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-0.5 leading-relaxed">
                    Web browsers block cloud apps from scanning your PC drives or watching folders in the background. Use the <strong>Upload</strong> tab for cloud analysis, or install the Desktop App for full offline drive search and indexing.
                  </p>
                </div>
              </div>
              {onOpenDownloadApp && (
                <button
                  type="button"
                  onClick={onOpenDownloadApp}
                  className="px-4 py-2.5 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold flex items-center space-x-1.5 shrink-0 transition-all shadow-xs"
                >
                  <Download size={14} />
                  <span>Get Desktop App</span>
                </button>
              )}
            </div>
          )}

          <div className={`bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl divide-y divide-[#F0EBE1] dark:divide-[#2A2926] overflow-hidden card-shadow ${!isLocalMode ? 'opacity-65' : ''}`}>
            {locations.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5C574F] dark:text-[#A39E93]">
                {isLocalMode
                  ? 'No connected locations. Click "+ Add Location" to start indexing your folders.'
                  : 'Folder connections are available exclusively in the DocMind Desktop App.'}
              </div>
            ) : (
              locations.map((loc) => (
                <div key={loc.id} className="p-4 md:p-5 flex items-center justify-between">
                  <div className="flex items-center space-x-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#FAF6EE] dark:bg-[#25221F] border border-[#EBE1CD] dark:border-[#38332A] flex items-center justify-center text-[#E87516]">
                      <Folder size={18} />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <h4 className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
                          {loc.path}
                        </h4>
                      </div>
                      <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-0.5" suppressHydrationWarning>
                        {loc.file_count || 0} files • Last scan: {mounted && loc.last_scanned_at ? new Date(loc.last_scanned_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => handleDeleteLocation(loc.id)}
                      className="p-2 rounded-lg text-[#8C867E] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                      title="Disconnect location"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Scan Now Button & Live Progress Card */}
          <div className={`p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow space-y-4 ${!isLocalMode ? 'opacity-60 pointer-events-none' : ''}`}>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center space-x-2.5">
                <button
                  onClick={handleScanNow}
                  disabled={isScanning || !isLocalMode}
                  className="px-6 py-3 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold shadow-xs transition-all flex items-center space-x-2 disabled:opacity-50"
                >
                  <RefreshCw size={15} className={isScanning ? 'animate-spin' : ''} />
                  <span>{isScanning ? 'Scanning...' : 'Scan Now'}</span>
                </button>

                {isScanning && (
                  <button
                    onClick={handleStopScan}
                    className="px-4 py-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition-all flex items-center space-x-1.5"
                  >
                    <Square size={12} />
                    <span>Stop</span>
                  </button>
                )}
              </div>

              <span className="text-xs text-[#5C574F] dark:text-[#A39E93]" suppressHydrationWarning>
                Last full scan: Today{mounted ? `, ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </span>
            </div>

            {/* Live Progress Bar */}
            {isScanning && liveProgress && (
              <div className="pt-2 border-t border-[#F0EBE1] dark:border-[#2A2926] space-y-2 animate-fade-in">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#171717] dark:text-[#F5F3EF] truncate max-w-[75%]">
                    {liveProgress.status === 'discovering'
                      ? `Discovering documents... (${liveProgress.discovered || 0} found)`
                      : `Indexing ${(liveProgress.processed || 0) + (liveProgress.skipped || 0) + (liveProgress.updated || 0)} / ${liveProgress.total || 0} — ${liveProgress.current_file || ''}`}
                  </span>
                  <span className="font-mono font-bold text-[#E87516]">
                    {liveProgress.status === 'discovering' ? '...' : `${liveProgress.percent || 0}%`}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F0EBE1] dark:bg-[#2A2825] overflow-hidden">
                  <div
                    className={`h-full bg-[#E87516] rounded-full transition-all duration-300 ${
                      liveProgress.status === 'discovering' ? 'w-1/3 animate-pulse' : ''
                    }`}
                    style={liveProgress.status !== 'discovering' ? { width: `${Math.max(4, liveProgress.percent || 0)}%` } : undefined}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Scan Summary Details */}
          {scanResult && (
            <div className="p-4 rounded-xl bg-[#FFF6EE] dark:bg-[#281D14] border border-[#FADEC7] dark:border-[#4A3221] text-xs font-mono space-y-1">
              <p className="font-bold text-[#171717] dark:text-[#F5F3EF] mb-2 font-sans">Scan Reconciliation Summary:</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center pt-1">
                <div className="p-2 bg-white dark:bg-[#1E1D1B] rounded-lg border border-[#FADEC7] dark:border-[#4A3221]">
                  <span className="text-[10px] text-[#5C574F] dark:text-[#A39E93]">Discovered</span>
                  <p className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">{scanResult.discovered}</p>
                </div>
                <div className="p-2 bg-white dark:bg-[#1E1D1B] rounded-lg border border-[#FADEC7] dark:border-[#4A3221]">
                  <span className="text-[10px] text-[#5C574F] dark:text-[#A39E93]">Processed</span>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">{scanResult.processed}</p>
                </div>
                <div className="p-2 bg-white dark:bg-[#1E1D1B] rounded-lg border border-[#FADEC7] dark:border-[#4A3221]">
                  <span className="text-[10px] text-[#5C574F] dark:text-[#A39E93]">Skipped (Unchanged)</span>
                  <p className="text-sm font-bold text-stone-600 dark:text-stone-400">{scanResult.skipped}</p>
                </div>
                <div className="p-2 bg-white dark:bg-[#1E1D1B] rounded-lg border border-[#FADEC7] dark:border-[#4A3221]">
                  <span className="text-[10px] text-[#5C574F] dark:text-[#A39E93]">Updated</span>
                  <p className="text-sm font-bold text-amber-600 dark:text-amber-400">{scanResult.updated}</p>
                </div>
                <div className="p-2 bg-white dark:bg-[#1E1D1B] rounded-lg border border-[#FADEC7] dark:border-[#4A3221]">
                  <span className="text-[10px] text-[#5C574F] dark:text-[#A39E93]">Errors</span>
                  <p className="text-sm font-bold text-rose-600 dark:text-rose-400">{scanResult.errors}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. GENERAL TAB */}
      {activeSubTab === 'general' && (
        <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-6 space-y-6 card-shadow text-xs">
          {/* Appearance / Theme Choice */}
          <div>
            <label className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">
              Application Theme
            </label>
            <p className="text-[#5C574F] dark:text-[#A39E93] mb-3">
              Choose between the clean white Swiss editorial aesthetic or the dark console theme.
            </p>
            <div className="flex items-center space-x-3">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all duration-200 active:scale-95 ${
                  theme === 'light'
                    ? 'border-[#E87516] bg-[#FFEFE2] text-[#E87516] shadow-xs'
                    : 'border-[#E8E2D6] dark:border-[#383531] text-[#5C574F] dark:text-[#A39E93] hover:bg-[#FAF8F5] dark:hover:bg-[#252321]'
                }`}
              >
                <Sun size={15} />
                <span>Light Theme</span>
              </button>

              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex items-center space-x-2 px-4 py-2.5 rounded-xl border text-xs font-semibold transition-all duration-200 active:scale-95 ${
                  theme === 'dark'
                    ? 'border-[#E87516] bg-[#2C2117] text-[#E87516] shadow-xs'
                    : 'border-[#E8E2D6] dark:border-[#383531] text-[#5C574F] dark:text-[#A39E93] hover:bg-[#FAF8F5] dark:hover:bg-[#252321]'
                }`}
              >
                <Moon size={15} />
                <span>Dark Theme</span>
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <label className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">
              Default Search Mode
            </label>
            <p className="text-[#5C574F] dark:text-[#A39E93] mb-2">Controls retrieval fusion strategy.</p>
            <select
              value={settings.default_search_mode}
              onChange={(e) => handleSaveSettings({ default_search_mode: e.target.value })}
              className="px-3 py-2 rounded-xl border border-[#E8E2D6] dark:border-[#383531] bg-white dark:bg-[#22211F] text-[#171717] dark:text-[#F5F3EF]"
            >
              <option value="hybrid">Hybrid (Semantic + Lexical + Metadata)</option>
              <option value="semantic">Semantic Only</option>
              <option value="lexical">Lexical Only (BM25 FTS5)</option>
            </select>
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <label className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">
              Default Rename Template
            </label>
            <p className="text-[#5C574F] dark:text-[#A39E93] mb-2">Variables: {'{subject}'}, {'{document_type}'}, {'{semester}'}, {'{year}'}</p>
            <input
              type="text"
              value={settings.rename_template}
              onChange={(e) => handleSaveSettings({ rename_template: e.target.value })}
              className="px-3 py-2 rounded-xl border border-[#E8E2D6] dark:border-[#383531] bg-white dark:bg-[#22211F] text-[#171717] dark:text-[#F5F3EF] font-mono w-full max-w-md"
            />
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-between">
            <div>
              <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block">
                Confirm Destructive Actions
              </span>
              <span className="text-[#5C574F] dark:text-[#A39E93]">Always require explicit approval before renaming, deleting or moving files.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.confirm_destructive}
              onChange={(e) => handleSaveSettings({ confirm_destructive: e.target.checked })}
              className="w-4 h-4 accent-[#E87516]"
            />
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-between">
            <div>
              <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block">
                Automatically Watch Connected Locations
              </span>
              <span className="text-[#5C574F] dark:text-[#A39E93]">Incrementally update index when files are created, modified or deleted.</span>
            </div>
            <input
              type="checkbox"
              checked={settings.auto_watch}
              onChange={(e) => handleSaveSettings({ auto_watch: e.target.checked })}
              className="w-4 h-4 accent-[#E87516]"
            />
          </div>
        </div>
      )}

      {/* 3. PERFORMANCE TAB */}
      {activeSubTab === 'performance' && (
        <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-6 space-y-6 card-shadow text-xs">
          <div>
            <label className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">
              Processing Batch Size: {settings.batch_size}
            </label>
            <p className="text-[#5C574F] dark:text-[#A39E93] mb-2">Controls RAM utilization during streaming document indexing.</p>
            <input
              type="range"
              min="16"
              max="128"
              step="16"
              value={settings.batch_size}
              onChange={(e) => handleSaveSettings({ batch_size: parseInt(e.target.value) })}
              className="w-64 accent-[#E87516]"
            />
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">OCR Engine Status</span>
            {isLocalMode ? (
              <>
                <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>RapidOCR (PaddleOCR ONNX) — Ready</span>
                </div>
                <p className="text-[#5C574F] dark:text-[#A39E93] mt-1">Executes fast, CPU-accelerated OCR with confidence thresholds.</p>
              </>
            ) : (
              <>
                <div className="flex items-center space-x-2 text-amber-600 dark:text-amber-400 font-semibold">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Cloud Mode — Uses Gemini Vision (Offline RapidOCR requires Desktop App)</span>
                </div>
                <p className="text-[#5C574F] dark:text-[#A39E93] mt-1">Scanned images and PDFs are analyzed via Cloud AI Booster when enabled.</p>
              </>
            )}
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">Document Extraction Engine</span>
            <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>
                {isLocalMode
                  ? 'PyMuPDF (fitz) + DOCX + PPTX + XLSX — Ready'
                  : 'pdf-parse + mammoth (DOCX) + JSZip (PPTX) + SheetJS (XLSX) — Ready'}
              </span>
            </div>
            <p className="text-[#5C574F] dark:text-[#A39E93] mt-1">
              {isLocalMode
                ? 'Extracts full text and layout in milliseconds directly on your device.'
                : 'Runs natively in the cloud with zero external server required. Install Desktop App for offline OCR and local drive scanning.'}
            </p>
          </div>

          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block mb-1">Dense Vector Embedding Model</span>
            <div className="flex items-center space-x-2 text-emerald-600 dark:text-emerald-400 font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Transformers.js ONNX all-MiniLM-L6-v2 (384-dimensional) — Ready</span>
            </div>
            <p className="text-[#5C574F] dark:text-[#A39E93] mt-0.5">Unlimited local CPU cosine similarity search.</p>
          </div>

          {/* Cloud AI Booster Toggle (Server-side Vercel ENV key, never collected from users) */}
          <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-[#171717] dark:text-[#F5F3EF] block">
                  Cloud AI Booster
                </span>
                <span className="text-[#5C574F] dark:text-[#A39E93]">
                  Only triggers for files with low confidence or unreadable scanned images.
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.enable_cloud_booster !== false}
                onClick={() => handleSaveSettings({ enable_cloud_booster: settings.enable_cloud_booster === false })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
                  settings.enable_cloud_booster !== false
                    ? 'bg-[#E87516]'
                    : 'bg-[#D8D2C5] dark:bg-[#3A3733]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    settings.enable_cloud_booster !== false ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. PRIVACY TAB */}
      {activeSubTab === 'privacy' && (
        <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-6 space-y-4 card-shadow text-xs leading-relaxed text-[#5C574F] dark:text-[#C7C2B8]">
          <div className="flex items-center space-x-2 text-[#E87516] font-bold text-sm mb-2">
            <ShieldCheck size={20} />
            <span>Strict Local Privacy & File Integrity Guarantee</span>
          </div>

          <div className="p-4 rounded-xl bg-[#FAF8F5] dark:bg-[#201F1D] border border-[#EAE3D6] dark:border-[#2C2A27] space-y-2.5">
            <p>
              • <strong>Original files remain where they already are:</strong> DocMind does not copy your documents into a permanent central repository.
            </p>
            <p>
              • <strong>No Document Database:</strong> Only metadata, cryptographic SHA-256 hashes, extracted text snippets, and numerical embeddings are saved into local SQLite.
            </p>
            <p>
              • <strong>Local Processing:</strong> All parsing, OCR, and embedding computations occur directly on your PC hardware without outbound transmission of document contents.
            </p>
            <p>
              • <strong>Web Upload Policy:</strong> Uploads in web mode are treated strictly as transient processing buffers and are purged upon session termination or expiration.
            </p>
          </div>
        </div>
      )}

      {/* Add Location Modal */}
      {isAddingLocation && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1E1D1B] rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#EDE7DC] dark:border-[#383531]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0EBE1] dark:border-[#2A2926]">
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">
                Connect Folder Location
              </h3>
              <button onClick={() => setIsAddingLocation(false)} className="p-1 rounded text-[#8C867E]">
                <X size={18} />
              </button>
            </div>

            <div className="my-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold block mb-1 text-[#171717] dark:text-[#F5F3EF]">
                  Folder Absolute Path
                </label>
                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    placeholder="e.g. C:\Users\Kartik\Documents or D:\College"
                    value={newLocationPath}
                    onChange={(e) => setNewLocationPath(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-xl border border-[#E8E2D6] dark:border-[#383531] bg-white dark:bg-[#22211F] text-[#171717] dark:text-[#F5F3EF] font-mono text-xs focus:outline-none focus:border-[#E87516]"
                  />
                  <button
                    type="button"
                    onClick={handlePickFolder}
                    className="px-3 py-2 rounded-xl border border-[#E8E2D6] dark:border-[#383531] bg-[#FAF7F2] dark:bg-[#252321] hover:border-[#E87516] text-xs font-semibold text-[#171717] dark:text-[#F5F3EF] flex items-center space-x-1 shrink-0 transition-colors"
                    title="Browse folder on PC"
                  >
                    <FolderOpen size={14} className="text-[#E87516]" />
                    <span>Browse</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="font-semibold block mb-1 text-[#171717] dark:text-[#F5F3EF]">
                  Friendly Label (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. College Coursework"
                  value={newLocationLabel}
                  onChange={(e) => setNewLocationLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E8E2D6] dark:border-[#383531] bg-white dark:bg-[#22211F] text-[#171717] dark:text-[#F5F3EF] text-xs focus:outline-none focus:border-[#E87516]"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#F0EBE1] dark:border-[#2A2926] flex justify-end space-x-2">
              <button
                onClick={() => setIsAddingLocation(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C574F] dark:text-[#A39E93] hover:bg-[#F0EBE1] dark:hover:bg-[#2A2825]"
              >
                Cancel
              </button>
              <button
                onClick={handleAddLocation}
                disabled={!newLocationPath.trim()}
                className="px-5 py-2 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold disabled:opacity-40"
              >
                Connect & Index
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
