import React, { useState } from 'react'
import { 
  Download, 
  HardDrive, 
  ShieldCheck, 
  Search, 
  MapPin, 
  CheckCircle2, 
  Smartphone,
  Lock
} from 'lucide-react'

interface DownloadAppWindowProps {
  onSimulateLocalMode?: () => void
}

export function DownloadAppWindow({ onSimulateLocalMode }: DownloadAppWindowProps) {
  const [isDownloading, setIsDownloading] = useState(false)
  const [downloadTriggered, setDownloadTriggered] = useState<string | null>(null)

  const handleDownload = (target: 'windows' | 'android') => {
    setIsDownloading(true)
    const file = target === 'windows' ? 'DocMind-Setup.exe' : 'DocMind.apk'
    const downloadUrl = target === 'windows'
      ? (process.env.NEXT_PUBLIC_WINDOWS_INSTALLER_URL || 'https://github.com/Tensai-Kartik/DocMind/releases/download/v1.0.0/DocMind-Setup.exe')
      : '/downloads/DocMind.apk'
    setDownloadTriggered(file)
    
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = file
    link.rel = 'noopener noreferrer'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setTimeout(() => {
      setIsDownloading(false)
    }, 2000)
  }

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-4xl mx-auto w-full animate-fade-in">
      {/* Download Alert Toast */}
      {downloadTriggered && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between text-xs animate-fade-in shadow-xs">
          <div className="flex items-center space-x-2.5 text-emerald-800 dark:text-emerald-300 font-medium">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span><strong>{downloadTriggered}</strong> download started! Install the app to unlock local filesystem search.</span>
          </div>
          <button 
            onClick={() => setDownloadTriggered(null)}
            className="text-xs text-emerald-700 dark:text-emerald-400 underline font-semibold ml-2 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Download Card */}
      <div className="relative bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-3xl p-6 sm:p-8 md:p-12 card-shadow-lg overflow-hidden">
        {/* Subtle background decoration */}
        <div className="absolute top-0 right-0 p-8 opacity-5 dark:opacity-10 pointer-events-none text-[#171717] dark:text-white">
          <HardDrive size={180} />
        </div>

        {/* Header */}
        <div className="relative z-10 max-w-2xl">
          <div className="flex items-center space-x-3 mb-4">
            <img src="/logo.png" alt="DocMind" className="w-10 h-10 rounded-xl object-contain shadow-xs" />
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] text-xs font-bold">
              <Lock size={13} />
              <span>App-Exclusive Feature</span>
            </div>
          </div>

          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] font-heading leading-tight">
            Search Your Entire Device <br />
            <span className="text-[#E87516]">with DocMind App</span>
          </h1>

          <p className="mt-3 text-xs sm:text-sm md:text-base text-[#5C574F] dark:text-[#A39E93] leading-relaxed font-normal">
            Web browsers run in restricted security sandboxes and cannot index local device storage or hard drives directly.
            Install <strong>DocMind</strong> to search across all your local files, documents, and folders by meaning, not just filenames.
          </p>
        </div>

        {/* Primary Download CTAs for Multi-OS */}
        <div className="relative z-10 mt-8 pt-6 border-t border-[#F0EBE1] dark:border-[#2A2926]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => handleDownload('windows')}
              disabled={isDownloading}
              className="flex-1 sm:flex-initial px-6 py-3.5 rounded-2xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition-all active:scale-98 flex items-center justify-center space-x-2.5 disabled:opacity-50"
            >
              <Download size={18} />
              <span>Download for Windows (.exe)</span>
            </button>

            <button
              onClick={() => handleDownload('android')}
              disabled={isDownloading}
              className="flex-1 sm:flex-initial px-6 py-3.5 rounded-2xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-[#171717] dark:text-[#F5F3EF] hover:bg-[#FAF7F2] dark:hover:bg-[#2A2825] text-xs sm:text-sm font-bold shadow-xs transition-all active:scale-98 flex items-center justify-center space-x-2.5 disabled:opacity-50"
            >
              <Smartphone size={18} className="text-[#E87516]" />
              <span>Download for Android (.apk)</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8C867E]">
            <span>Supports Windows 10/11 (64-bit) & Android 10+</span>
            {onSimulateLocalMode && (
              <button
                onClick={onSimulateLocalMode}
                className="underline hover:text-[#E87516] font-medium"
              >
                Preview Local Device Search Mode
              </button>
            )}
          </div>
        </div>

        {/* Step-by-Step Installation Instructions */}
        <div className="relative z-10 mt-8 p-4 sm:p-5 rounded-2xl bg-[#FAF7F2] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26]">
          <h3 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] mb-3 uppercase tracking-wider">
            Installation & Setup
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="flex items-start space-x-2.5">
              <span className="w-5 h-5 rounded-full bg-[#E87516] text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
              <div>
                <strong className="text-[#171717] dark:text-white block font-semibold">Download Installer</strong>
                <span className="text-[11px] text-[#736E65] dark:text-[#A39E93]">Download the installer package for your operating system.</span>
              </div>
            </div>
            <div className="flex items-start space-x-2.5">
              <span className="w-5 h-5 rounded-full bg-[#E87516] text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
              <div>
                <strong className="text-[#171717] dark:text-white block font-semibold">Install Locally</strong>
                <span className="text-[11px] text-[#736E65] dark:text-[#A39E93]">Adds to your system applications and desktop with clean uninstaller.</span>
              </div>
            </div>
            <div className="flex items-start space-x-2.5">
              <span className="w-5 h-5 rounded-full bg-[#E87516] text-white text-[11px] font-bold flex items-center justify-center shrink-0">3</span>
              <div>
                <strong className="text-[#171717] dark:text-white block font-semibold">Authorized Local Search</strong>
                <span className="text-[11px] text-[#736E65] dark:text-[#A39E93]">Index any folder on your device and find files even if you forgot their names.</span>
              </div>
            </div>
          </div>
        </div>

        {/* Capabilities Grid */}
        <div className="relative z-10 mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] flex items-start space-x-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center shrink-0">
              <Search size={17} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">Semantic Content Search</h4>
              <p className="text-[11px] text-[#5C574F] dark:text-[#A39E93] mt-0.5 leading-relaxed">
                Find poorly named documents simply by searching for what they actually contain.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] flex items-start space-x-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center shrink-0">
              <MapPin size={17} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">Direct File Explorer Integration</h4>
              <p className="text-[11px] text-[#5C574F] dark:text-[#A39E93] mt-0.5 leading-relaxed">
                One-click <strong>Open</strong> in default software or <strong>Locate</strong> in your system file explorer.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] flex items-start space-x-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center shrink-0">
              <HardDrive size={17} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">Background Folder Watcher</h4>
              <p className="text-[11px] text-[#5C574F] dark:text-[#A39E93] mt-0.5 leading-relaxed">
                Watches your connected folders in the background; new or updated documents index automatically.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#FAF7F2] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] flex items-start space-x-3.5">
            <div className="w-9 h-9 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center shrink-0">
              <ShieldCheck size={17} />
            </div>
            <div>
              <h4 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">100% Offline & Private</h4>
              <p className="text-[11px] text-[#5C574F] dark:text-[#A39E93] mt-0.5 leading-relaxed">
                Files stay in their original folders. DocMind never copies original files and never sends data to external servers.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
