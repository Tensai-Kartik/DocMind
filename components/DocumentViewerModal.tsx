import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { 
  X, 
  Download, 
  FileText, 
  Eye, 
  Tag, 
  CheckCircle2, 
  Sparkles, 
  Copy, 
  Check, 
  Search,
  ExternalLink,
  Layers,
  ShieldCheck,
  Calendar,
  Lock,
  Maximize2,
  Video,
  Volume2
} from 'lucide-react'

interface DocumentViewerModalProps {
  doc: any | null
  onClose: () => void
  onDownload?: (doc: any) => void
}

export function DocumentViewerModal({ doc, onClose, onDownload }: DocumentViewerModalProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [copied, setCopied] = useState(false)
  const [activeTab, setActiveTab] = useState<'original' | 'text' | 'metadata'>('original')
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Lock background window & <main> viewport from scrolling when modal is open + support Esc key
  useEffect(() => {
    if (!doc) return
    const originalBodyOverflow = document.body.style.overflow
    const mainEl = document.querySelector('main') as HTMLElement | null
    const originalMainOverflow = mainEl ? mainEl.style.overflow : ''

    document.body.style.overflow = 'hidden'
    if (mainEl) mainEl.style.overflow = 'hidden'

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = originalBodyOverflow || ''
      if (mainEl) mainEl.style.overflow = originalMainOverflow || ''
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [doc, onClose])

  if (!doc || !mounted) return null

  const extLower = (doc.extension || (doc.filename.includes('.') ? '.' + doc.filename.split('.').pop() : '')).toLowerCase()
  const ext = extLower.replace('.', '').toUpperCase() || 'DOC'
  const isPdf = extLower === '.pdf'
  const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif'].includes(extLower)
  const isVideo = ['.webm', '.mp4', '.mov', '.mkv', '.avi', '.flv', '.wmv', '.m4v'].includes(extLower)
  const isAudio = ['.mp3', '.wav', '.aac', '.m4a', '.ogg', '.flac'].includes(extLower)
  const isOffice = ['.docx', '.xlsx', '.pptx', '.doc', '.xls'].includes(extLower)
  const text = doc.text_content || doc.text_snippet || ''
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0

  // Direct Inline Preview URL for the Real Original File
  let fileInlineUrl = ''
  if (doc.id || doc.filename || doc.file_path || doc.path) {
    const filePath = doc.file_path || doc.path || ''
    fileInlineUrl = `/api/download/file?id=${encodeURIComponent(doc.id || '')}&filename=${encodeURIComponent(doc.filename || '')}&session_id=${encodeURIComponent(doc.session_id || '')}&path=${encodeURIComponent(filePath)}&inline=true`
  } else if (doc.buffer_base64) {
    let mime = 'application/octet-stream'
    if (isPdf) mime = 'application/pdf'
    else if (extLower === '.png') mime = 'image/png'
    else if (extLower === '.jpg' || extLower === '.jpeg') mime = 'image/jpeg'
    else if (extLower === '.webp') mime = 'image/webp'
    else if (extLower === '.svg') mime = 'image/svg+xml'
    fileInlineUrl = `data:${mime};base64,${doc.buffer_base64}`
  }

  const handleCopyText = () => {
    if (!text) return
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleTriggerDownload = () => {
    if (onDownload) {
      onDownload(doc)
      return
    }
    const targetName = doc.suggested_filename || doc.filename
    const filePath = doc.file_path || doc.path || ''
    const a = document.createElement('a')
    a.href = `/api/download/file?id=${encodeURIComponent(doc.id || '')}&filename=${encodeURIComponent(doc.filename || '')}&session_id=${encodeURIComponent(doc.session_id || '')}&path=${encodeURIComponent(filePath)}&name=${encodeURIComponent(targetName)}`
    a.download = targetName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  const formatSize = (bytes?: number) => {
    if (!bytes) return 'Unknown size'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  return createPortal(
    <div 
      className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/75 backdrop-blur-sm overflow-hidden select-none animate-fade-in"
      onClick={onClose}
    >
      <div 
        className="relative w-full max-w-5xl h-[90vh] max-h-[90vh] bg-white dark:bg-[#1C1B1A] border border-[#E8E2D6] dark:border-[#2C2B29] rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-3.5 sm:p-4 border-b border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-between gap-3 bg-[#FAF7F2]/80 dark:bg-[#201F1D] shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center font-bold text-xs font-mono shrink-0">
              {ext}
            </div>
            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h3 className="text-sm sm:text-base font-bold text-[#171717] dark:text-[#F5F3EF] truncate font-sans">
                  {doc.filename}
                </h3>
                {doc.is_already_optimal ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-[10px] shrink-0">
                    Optimal Name
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold text-[10px] shrink-0">
                    Smart Rename
                  </span>
                )}
                {doc.is_locked && (
                  <span className="px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-semibold text-[10px] flex items-center space-x-1 shrink-0">
                    <Lock size={10} />
                    <span>Protected</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] mt-0.5 truncate">
                {formatSize(doc.size_bytes)} • <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.category}</strong> • <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.document_type}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {fileInlineUrl && (
              <a
                href={fileInlineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] flex items-center space-x-1.5 transition-colors shadow-2xs"
                title="Open original file in dedicated tab"
              >
                <ExternalLink size={13} />
                <span className="hidden sm:inline">Open in Tab</span>
              </a>
            )}

            <button
              onClick={handleTriggerDownload}
              className="px-3 py-1.5 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold flex items-center space-x-1.5 shadow-xs transition-colors"
              title="Download original file"
            >
              <Download size={13} />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-[#8C867E] hover:text-[#171717] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              aria-label="Close viewer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Tabs */}
        <div className="px-4 sm:px-5 pt-2.5 border-b border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-between text-xs bg-white dark:bg-[#1C1B1A] shrink-0">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => setActiveTab('original')}
              className={`pb-2 font-semibold transition-all border-b-2 flex items-center space-x-1.5 ${
                activeTab === 'original'
                  ? 'border-[#E87516] text-[#E87516] font-bold'
                  : 'border-transparent text-[#8C867E] hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              <Eye size={14} />
              <span>Original Document View</span>
            </button>

            <button
              onClick={() => setActiveTab('text')}
              className={`pb-2 font-semibold transition-all border-b-2 flex items-center space-x-1.5 ${
                activeTab === 'text'
                  ? 'border-[#E87516] text-[#E87516] font-bold'
                  : 'border-transparent text-[#8C867E] hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              <FileText size={14} />
              <span>Extracted Text ({wordCount.toLocaleString()} words)</span>
            </button>

            <button
              onClick={() => setActiveTab('metadata')}
              className={`pb-2 font-semibold transition-all border-b-2 flex items-center space-x-1.5 ${
                activeTab === 'metadata'
                  ? 'border-[#E87516] text-[#E87516] font-bold'
                  : 'border-transparent text-[#8C867E] hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              <Sparkles size={14} />
              <span>Intelligence & Metadata</span>
            </button>
          </div>

          {activeTab === 'text' && text && (
            <div className="flex items-center space-x-2 pb-1.5">
              <button
                onClick={handleCopyText}
                className="px-2.5 py-1 rounded-lg border border-[#E5DFD5] dark:border-[#383531] text-[11px] font-medium text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] flex items-center space-x-1 transition-colors"
              >
                {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy Text'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 bg-[#FAF8F5]/40 dark:bg-[#181716]/60 flex flex-col">
          {/* TAB 1: ORIGINAL DOCUMENT VIEW (THE OG FILE IS VISIBLE) */}
          {activeTab === 'original' && (
            <div className="flex-1 min-h-0 flex flex-col h-full w-full">
              {isPdf && fileInlineUrl ? (
                /* Native PDF Viewer with embedded canvas/controls */
                <div className="flex-1 min-h-0 w-full h-full rounded-xl overflow-hidden border border-[#E8E2D6] dark:border-[#2C2B29] bg-stone-100 dark:bg-stone-900 shadow-inner flex flex-col">
                  <iframe
                    src={`${fileInlineUrl}#toolbar=1`}
                    className="w-full flex-1 h-full min-h-0 border-0 rounded-xl"
                    title={`Original PDF: ${doc.filename}`}
                  />
                </div>
              ) : isVideo && fileInlineUrl ? (
                /* Native HTML5 Video Player */
                <div className="flex-1 w-full h-full min-h-[440px] flex flex-col items-center justify-center p-4 bg-black/95 rounded-xl border border-stone-800 shadow-xl overflow-hidden">
                  <video
                    controls
                    autoPlay={false}
                    src={fileInlineUrl}
                    className="max-h-[66vh] max-w-full rounded-lg shadow-2xl object-contain bg-black"
                    playsInline
                  >
                    Your browser does not support the video tag.
                  </video>
                  <div className="mt-3 flex items-center space-x-3 text-xs text-stone-400 font-mono">
                    <span className="flex items-center space-x-1.5 text-[#E87516]">
                      <Video size={14} />
                      <span>Original {ext} Video</span>
                    </span>
                    <span>•</span>
                    <span>{formatSize(doc.size_bytes)}</span>
                  </div>
                </div>
              ) : isAudio && fileInlineUrl ? (
                /* Native HTML5 Audio Player */
                <div className="flex-1 w-full h-full min-h-[350px] flex flex-col items-center justify-center p-8 bg-[#181716] rounded-xl border border-[#2E2C28] shadow-lg">
                  <div className="w-16 h-16 rounded-2xl bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] flex items-center justify-center mb-4 border border-[#FADEC8] dark:border-[#4A3221] shadow-sm">
                    <Volume2 size={32} />
                  </div>
                  <h4 className="text-sm font-bold text-white mb-1">{doc.filename}</h4>
                  <p className="text-xs text-stone-400 mb-6 font-mono">{formatSize(doc.size_bytes)} • {ext} Audio Track</p>
                  <audio controls src={fileInlineUrl} className="w-full max-w-lg" />
                </div>
              ) : isImage && fileInlineUrl ? (
                /* Native Image Viewer */
                <div className="flex-1 w-full h-full min-h-[400px] flex flex-col items-center justify-center p-4 bg-white dark:bg-[#201F1D] border border-[#EBE3D5] dark:border-[#33312E] rounded-xl shadow-xs overflow-auto">
                  <img
                    src={fileInlineUrl}
                    alt={doc.filename}
                    className="max-h-[68vh] max-w-full object-contain rounded-lg shadow-sm"
                  />
                  <div className="mt-3 text-center">
                    <span className="text-xs font-mono font-medium text-[#5C574F] dark:text-[#A39E93]">
                      Original {ext} Image • {formatSize(doc.size_bytes)}
                    </span>
                  </div>
                </div>
              ) : (
                /* Text / Office / Code Document View */
                <div className="flex-1 flex flex-col h-full space-y-3">
                  {isOffice && (
                    <div className="p-4 rounded-xl bg-[#FFF6EE] dark:bg-[#281D14] border border-[#FADEC7] dark:border-[#4A3221] flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <FileText size={24} className="text-[#E87516]" />
                        <div>
                          <p className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">
                            Microsoft {ext} Document
                          </p>
                          <p className="text-[11px] text-[#5C574F] dark:text-[#A39E93]">
                            Extracted full text and tables displayed below. You can also download or open the original binary file.
                          </p>
                        </div>
                      </div>
                      <button
                        onClick={handleTriggerDownload}
                        className="px-3 py-1.5 rounded-xl bg-[#E87516] text-white text-xs font-bold hover:bg-[#D36710] shrink-0"
                      >
                        Download Original .{ext.toLowerCase()}
                      </button>
                    </div>
                  )}

                  {text ? (
                    <div className="flex-1 p-5 rounded-xl bg-white dark:bg-[#1E1D1B] border border-[#EAE3D6] dark:border-[#2D2A26] font-mono text-xs leading-relaxed text-[#2C2925] dark:text-[#E8E4DD] whitespace-pre-wrap select-text overflow-y-auto selection:bg-[#FFEFE2] selection:text-[#E87516]">
                      {text}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-[#8C867E]">
                      <FileText size={40} className="mx-auto mb-3 opacity-40 text-[#E87516]" />
                      <p className="text-sm font-semibold text-[#171717] dark:text-[#F5F3EF]">Original File Preview</p>
                      <p className="text-xs text-[#8C867E] max-w-sm mt-1">
                        This file format ({ext}) is best viewed by downloading or opening in its native desktop viewer.
                      </p>
                      <button
                        onClick={handleTriggerDownload}
                        className="mt-4 px-4 py-2 rounded-xl bg-[#E87516] text-white text-xs font-bold shadow-xs hover:bg-[#D36710]"
                      >
                        Download & Open Original
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: EXTRACTED TEXT & SEARCH */}
          {activeTab === 'text' && (
            <div className="space-y-3 flex-1 flex flex-col">
              {text && (
                <div className="flex items-center space-x-2 shrink-0">
                  <div className="relative flex-1">
                    <Search size={14} className="absolute left-3 top-2.5 text-[#8C867E]" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search keywords inside this document..."
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs text-[#171717] dark:text-[#F5F3EF] placeholder-[#8C867E] focus:outline-none focus:border-[#E87516]"
                    />
                  </div>
                  <span className="text-[11px] text-[#8C867E] shrink-0 font-mono">
                    {wordCount.toLocaleString()} words
                  </span>
                </div>
              )}

              {text ? (
                <div className="flex-1 p-5 rounded-xl bg-white dark:bg-[#1E1D1B] border border-[#EAE3D6] dark:border-[#2D2A26] font-mono text-xs leading-relaxed text-[#2C2925] dark:text-[#E8E4DD] whitespace-pre-wrap select-text overflow-y-auto selection:bg-[#FFEFE2] selection:text-[#E87516]">
                  {searchTerm.trim() ? (
                    text.split(new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')).map((part, i) =>
                      part.toLowerCase() === searchTerm.toLowerCase() ? (
                        <mark key={i} className="bg-amber-300 dark:bg-amber-500/50 text-[#171717] dark:text-white px-0.5 rounded font-bold">
                          {part}
                        </mark>
                      ) : (
                        part
                      )
                    )
                  ) : (
                    text
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-12 text-center text-[#8C867E]">
                  {isVideo || isAudio ? (
                    <>
                      <div className="w-12 h-12 rounded-2xl bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] flex items-center justify-center mb-3">
                        {isVideo ? <Video size={24} /> : <Volume2 size={24} />}
                      </div>
                      <p className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">Media Recording ({ext})</p>
                      <p className="text-xs text-[#8C867E] max-w-sm mt-1 mb-4">
                        This is an audio/video recording. You can watch and listen to it directly in the <strong>Original Document View</strong> tab.
                      </p>
                      <button
                        onClick={() => setActiveTab('original')}
                        className="px-4 py-2 rounded-xl bg-[#E87516] text-white text-xs font-bold hover:bg-[#D36710]"
                      >
                        Play in Media Player
                      </button>
                    </>
                  ) : (
                    <>
                      <FileText size={32} className="mx-auto mb-2 opacity-40" />
                      <p className="text-xs font-medium">No extracted text content available for this file.</p>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: INTELLIGENCE & METADATA */}
          {activeTab === 'metadata' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-white dark:bg-[#1E1D1B] border border-[#EAE3D6] dark:border-[#2D2A26] space-y-2">
                  <span className="text-[10px] text-[#8C867E] uppercase font-bold tracking-wider">Classification</span>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-[#8C867E]">Category:</span>
                      <strong className="text-[#171717] dark:text-[#F5F3EF]">{doc.category}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8C867E]">Subcategory:</span>
                      <strong className="text-[#171717] dark:text-[#F5F3EF]">{doc.subcategory}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8C867E]">Document Type:</span>
                      <strong className="text-[#E87516]">{doc.document_type}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8C867E]">Subject / Entity:</span>
                      <strong className="text-[#171717] dark:text-[#F5F3EF]">{doc.subject}</strong>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-white dark:bg-[#1E1D1B] border border-[#EAE3D6] dark:border-[#2D2A26] space-y-2">
                  <span className="text-[10px] text-[#8C867E] uppercase font-bold tracking-wider">Intelligent Naming</span>
                  <div className="space-y-1.5">
                    <div>
                      <span className="text-[#8C867E] block text-[11px]">Original:</span>
                      <span className="font-mono text-[#5C574F] dark:text-[#C7C2B8] break-all">{doc.filename}</span>
                    </div>
                    <div className="pt-1">
                      <span className="text-[#8C867E] block text-[11px]">Standardized Name:</span>
                      <span className="font-mono font-bold text-[#E87516] break-all">{doc.suggested_filename}</span>
                    </div>
                    <div className="flex justify-between pt-1">
                      <span className="text-[#8C867E]">Confidence Score:</span>
                      <span className="font-bold text-emerald-600 dark:text-emerald-400">{doc.rename_confidence}%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Technical Attributes */}
              <div className="p-4 rounded-xl bg-white dark:bg-[#1E1D1B] border border-[#EAE3D6] dark:border-[#2D2A26] space-y-2">
                <span className="text-[10px] text-[#8C867E] uppercase font-bold tracking-wider">Security & Checksum</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-[#8C867E]">SHA-256 Hash:</span>
                    <p className="font-mono text-[#5C574F] dark:text-[#C7C2B8] text-[10px] break-all mt-0.5">{doc.sha256_hash || '—'}</p>
                  </div>
                  <div>
                    <span className="text-[#8C867E]">Uploaded:</span>
                    <p className="font-mono text-[#5C574F] dark:text-[#C7C2B8] text-[10px] mt-0.5">
                      {doc.uploaded_at ? new Date(doc.uploaded_at).toLocaleString() : 'Just now'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 border-t border-[#F0EBE1] dark:border-[#2A2926] bg-[#FAF7F2]/80 dark:bg-[#201F1D] flex items-center justify-between shrink-0">
          <div className="text-[11px] text-[#8C867E]">
            Status: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{doc.is_already_optimal ? 'Optimal Name' : 'Rename Available'}</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
