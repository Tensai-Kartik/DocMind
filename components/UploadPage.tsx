import React, { useState, useRef, useEffect } from 'react'
import { 
  UploadCloud, 
  FolderUp, 
  FileUp, 
  CheckCircle2, 
  Sparkles, 
  FileText, 
  Layers, 
  FolderTree, 
  Tag, 
  ArrowRight,
  Search,
  Copy,
  Edit3,
  X,
  Download,
  Check,
  Eye,
  Trash2
} from 'lucide-react'
import { 
  BooksStackIllustration, 
  PottedPlantIllustration, 
  CoffeeMugIllustration 
} from './illustrations/DeskIllustrations'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'

interface UploadPageProps {
  session_id: string
  uploadedFiles?: any[]
  onFilesUploaded?: (files: any[]) => void
  onRemoveDoc?: (id: number) => void
  onCompleteUpload?: () => void
  onNavigateTab?: (tab: 'rename' | 'duplicates' | 'sort') => void
}

export function UploadPage({ 
  session_id, 
  uploadedFiles: parentUploadedFiles = [], 
  onFilesUploaded, 
  onRemoveDoc,
  onCompleteUpload, 
  onNavigateTab 
}: UploadPageProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [localUploadedFiles, setLocalUploadedFiles] = useState<any[]>([])
  const uploadedFiles = parentUploadedFiles.length > 0 ? parentUploadedFiles : localUploadedFiles
  const [isProcessing, setIsProcessing] = useState(false)
  const [currentStep, setCurrentStep] = useState<string>('')
  const [processedCount, setProcessedCount] = useState(0)
  const [contentQuery, setContentQuery] = useState('')
  const [searchResults, setSearchResults] = useState<any[] | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)

  const openPreview = (doc: any) => {
    const full = uploadedFiles.find(f => f.filename === doc.filename || f.id === doc.id) || doc
    setPreviewDoc({ ...full, session_id: session_id })
  }
  const [isDownloadingZip, setIsDownloadingZip] = useState(false)
  const [notification, setNotification] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const folderInputRef = useRef<HTMLInputElement>(null)

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return

    setIsProcessing(true)
    setProcessedCount(0)

    const fileList = Array.from(files)
    const processedResults = []
    let failedCount = 0

    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i]
      setCurrentStep(`Reading ${file.name} (${i + 1}/${fileList.length})...`)

      const formData = new FormData()
      formData.append('file', file)
      formData.append('session_id', session_id)

      try {
        setCurrentStep(`Extracting text, OCR & analyzing content of ${file.name}...`)
        const res = await fetch('/api/web/upload', {
          method: 'POST',
          body: formData
        })
        const contentType = res.headers.get('content-type') || ''
        if (!res.ok || !contentType.includes('application/json')) {
          const errText = await res.text().catch(() => '')
          console.error(`Upload failed for ${file.name} (HTTP ${res.status}):`, errText.slice(0, 200))
          failedCount++
        } else {
          const data = await res.json()
          if (data.success && data.doc) {
            processedResults.push(data.doc)
          } else {
            failedCount++
          }
        }
      } catch (err) {
        console.error(`Error uploading ${file.name}:`, err)
        failedCount++
      }
      setProcessedCount(i + 1)
    }

    setCurrentStep('Indexing extracted text and generating smart rename suggestions...')
    setLocalUploadedFiles(prev => [...prev, ...processedResults])
    if (onFilesUploaded) {
      onFilesUploaded(processedResults)
    }
    setIsProcessing(false)
    setCurrentStep('Ready')
    if (processedResults.length === 0 && failedCount > 0) {
      setNotification(`Upload failed for ${failedCount} ${failedCount === 1 ? 'file' : 'files'}. Please check file size or try again.`)
    } else if (failedCount > 0) {
      setNotification(`Analyzed ${processedResults.length} files (${failedCount} failed — try smaller batches or the Desktop App).`)
    } else {
      setNotification(`Successfully analyzed ${processedResults.length} files by their inner content!`)
    }
    setTimeout(() => setNotification(null), 5000)
  }

  const handleRemove = (docId: number) => {
    setLocalUploadedFiles(prev => prev.filter(d => d.id !== docId))
    if (onRemoveDoc) {
      onRemoveDoc(docId)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  // Deep Content Search across uploaded files
  const handleContentSearch = async (overrideQ?: string) => {
    const q = overrideQ !== undefined ? overrideQ : contentQuery
    if (!q.trim()) {
      setSearchResults(null)
      return
    }

    setIsSearching(true)
    try {
      const params = new URLSearchParams({
        q: q.trim(),
        session_id: session_id,
        mode: 'hybrid'
      })
      const res = await fetch(`/api/search?${params.toString()}`)
      const data = await res.json()
      setSearchResults(data.results || [])
    } catch (e) {
      console.error('Content search failed:', e)
      setSearchResults([])
    } finally {
      setIsSearching(false)
    }
  }

  // Download single file with its suggested intelligent name
  const handleDownloadSingle = (doc: any) => {
    const targetName = doc.suggested_filename || doc.filename
    const filePath = doc.file_path || doc.path || ''
    const a = document.createElement('a')
    a.href = `/api/download/file?id=${encodeURIComponent(doc.id || '')}&filename=${encodeURIComponent(doc.filename || '')}&session_id=${encodeURIComponent(session_id)}&path=${encodeURIComponent(filePath)}&name=${encodeURIComponent(targetName)}`
    a.download = targetName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  // Download All Renamed / Organized as ZIP
  const handleDownloadZip = async (type: 'renamed' | 'sorted') => {
    setIsDownloadingZip(true)
    try {
      const res = await fetch('/api/download/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, session_id })
      })
      if (!res.ok) throw new Error('ZIP generation failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `DocMind_${type}_documents.zip`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setNotification(`Downloaded all ${type} files in ZIP!`)
      setTimeout(() => setNotification(null), 4000)
    } catch (e) {
      alert('Could not download ZIP archive')
    } finally {
      setIsDownloadingZip(false)
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-2rem)] p-4 sm:p-6 md:p-10 flex flex-col justify-between animate-fade-in">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-6 right-8 z-50 bg-[#171717] dark:bg-[#F5F3EF] text-white dark:text-[#171717] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center space-x-2 animate-fade-in">
          <CheckCircle2 size={15} className="text-[#E87516]" />
          <span>{notification}</span>
        </div>
      )}

      {/* Hidden file & folder inputs */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={folderInputRef}
        onChange={(e) => handleFiles(e.target.files)}
        // @ts-ignore
        webkitdirectory="true"
        directory="true"
        multiple
        className="hidden"
      />

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto w-full">
        {/* Mobile Brand Pill */}
        <div className="flex justify-center mb-3 md:hidden">
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-[#FAF6EE] dark:bg-[#1E1D1B] border border-[#E8E2D6] dark:border-[#2C2B29]">
            <img src="/logo.png" alt="DocMind" className="w-5 h-5 rounded-md object-contain" />
            <span className="font-heading font-extrabold text-xs tracking-tight text-[#171717] dark:text-[#F5F3EF]">DOCMIND</span>
          </div>
        </div>

        {/* Hero Section */}
        <div className="text-center mb-8 pt-2">
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] leading-tight font-heading">
            Upload Your Files <br />
            <span className="text-[#171717] dark:text-[#F5F3EF]">and Let DocMind Understand Them</span>
          </h1>
          <p className="mt-3 text-xs sm:text-sm md:text-base text-[#736E65] dark:text-[#A39E93]">
            Analyze, find, rename, remove duplicates or sort into folders — automatically.
          </p>
        </div>

        {/* Upload Drop Zone Card */}
        <div 
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          className={`
            relative p-6 sm:p-8 md:p-12 rounded-3xl border-2 border-dashed transition-all text-center card-shadow
            ${isDragging 
              ? 'border-[#E87516] bg-[#FFF8F2] dark:bg-[#281D14] scale-[1.01]' 
              : 'border-[#E2DBD0] dark:border-[#383531] bg-white dark:bg-[#1C1B1A]'
            }
          `}
        >
          {/* Cloud Upload Icon */}
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#FFF6EE] dark:bg-[#2A1F16] text-[#E87516] flex items-center justify-center mx-auto mb-4 border border-[#FADEC7] dark:border-[#4A3221] shadow-2xs">
            <UploadCloud size={30} />
          </div>

          <h3 className="text-base sm:text-lg md:text-xl font-bold text-[#171717] dark:text-[#F5F3EF]">
            Drag & Drop Files or Folders Here
          </h3>
          <p className="text-xs text-[#8C867B] dark:text-[#A39E93] mt-1 mb-6">
            Supports PDF, Word, PowerPoint, Excel, Images, and Text files
          </p>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold transition-all shadow-xs flex items-center space-x-2 active:scale-95 disabled:opacity-50"
            >
              <FileUp size={16} />
              <span>Upload Files</span>
            </button>
            <button
              onClick={() => folderInputRef.current?.click()}
              disabled={isProcessing}
              className="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl border border-[#E5DFD3] dark:border-[#383531] text-[#171717] dark:text-[#F5F3EF] hover:bg-[#FAF8F5] dark:hover:bg-[#242220] text-xs font-semibold transition-all flex items-center space-x-2 active:scale-95 disabled:opacity-50"
            >
              <FolderUp size={16} />
              <span>Upload Folder</span>
            </button>
          </div>

          {/* Real Processing Lifecycle Status */}
          {isProcessing && (
            <div className="mt-8 pt-6 border-t border-[#F0EBE1] dark:border-[#2E2C28] max-w-md mx-auto animate-fade-in">
              <div className="flex items-center justify-between text-xs font-semibold mb-2">
                <span className="text-[#E87516] flex items-center space-x-1.5">
                  <div className="w-3.5 h-3.5 border-2 border-[#E87516]/30 border-t-[#E87516] rounded-full animate-spin" />
                  <span>Deep Content Analysis</span>
                </span>
                <span className="font-mono text-[#736E65]">{processedCount} files processed</span>
              </div>
              <div className="w-full bg-[#EAE4D7] dark:bg-[#33312E] h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-[#E87516] h-full transition-all duration-300 rounded-full animate-pulse" 
                  style={{ width: `${Math.min(95, processedCount * 25)}%` }}
                />
              </div>
              <p className="mt-2 text-[11px] font-mono text-[#8C867B] truncate">
                {currentStep}
              </p>
            </div>
          )}
        </div>

        {/* 
          ANALYZED DOCUMENTS ACTION HUB & DEEP CONTENT SEARCH 
          Shown immediately after uploading files
        */}
        {uploadedFiles.length > 0 && !isProcessing && (
          <div className="mt-8 space-y-6 animate-fade-in">
            {/* 1. Header Toolbar with Action Buttons */}
            <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-5 card-shadow">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#F0EBE1] dark:border-[#2A2926]">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 size={19} />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-[#171717] dark:text-[#F5F3EF]">
                      {uploadedFiles.length} {uploadedFiles.length === 1 ? 'Document' : 'Documents'} Understood & Indexed
                    </h3>
                    <p className="text-xs text-[#8C867E]">
                      Extracted inside text, detected categories, and generated intelligent names.
                    </p>
                  </div>
                </div>

                {/* Operations Buttons */}
                <div className="flex flex-wrap items-center gap-2">
                  {onNavigateTab && (
                    <>
                      <button
                        onClick={() => onNavigateTab('rename')}
                        className="px-3.5 py-2 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] text-xs font-bold text-[#E87516] border border-[#FADEC8] dark:border-[#4A3221] hover:bg-[#FADEC8] flex items-center space-x-1.5 transition-colors shadow-2xs"
                      >
                        <Edit3 size={14} />
                        <span>Intelligent Rename</span>
                      </button>
                      <button
                        onClick={() => onNavigateTab('duplicates')}
                        className="px-3.5 py-2 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:border-[#E87516] flex items-center space-x-1.5 transition-colors"
                      >
                        <Copy size={14} />
                        <span>Find Duplicates</span>
                      </button>
                      <button
                        onClick={() => onNavigateTab('sort')}
                        className="px-3.5 py-2 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:border-[#E87516] flex items-center space-x-1.5 transition-colors"
                      >
                        <FolderTree size={14} />
                        <span>Sort Into Folders</span>
                      </button>
                    </>
                  )}

                  <button
                    onClick={() => handleDownloadZip('renamed')}
                    disabled={isDownloadingZip}
                    className="px-3.5 py-2 rounded-xl bg-[#171717] dark:bg-[#F5F3EF] text-white dark:text-[#171717] text-xs font-bold hover:bg-black dark:hover:bg-white flex items-center space-x-1.5 transition-all shadow-2xs disabled:opacity-50"
                  >
                    <Download size={14} />
                    <span>{isDownloadingZip ? 'Zipping...' : 'Download Renamed (.zip)'}</span>
                  </button>
                </div>
              </div>

              {/* 2. Deep Content Search Box: Finds docs by what's INSIDE them */}
              <div className="mt-4">
                <form 
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleContentSearch()
                  }}
                  className="relative flex items-center rounded-xl bg-[#FAF8F5] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] p-1 shadow-2xs"
                >
                  <div className="pl-3 text-[#8C867E]">
                    <Search size={16} />
                  </div>
                  <input
                    type="text"
                    value={contentQuery}
                    onChange={(e) => {
                      setContentQuery(e.target.value)
                      if (!e.target.value.trim()) setSearchResults(null)
                    }}
                    placeholder="Search inside your files (e.g. fee receipt, question paper, invoice, exam, marks, name)..."
                    className="w-full px-3 py-2 bg-transparent text-xs text-[#171717] dark:text-[#F5F3EF] placeholder-[#8C867E] focus:outline-none"
                  />
                  {contentQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setContentQuery('')
                        setSearchResults(null)
                      }}
                      className="px-2 text-[#8C867E] hover:text-[#171717] dark:hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isSearching}
                    className="px-3 py-1.5 rounded-lg bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold shrink-0 transition-colors"
                  >
                    {isSearching ? 'Searching...' : 'Search Content'}
                  </button>
                </form>
              </div>

              {/* Search Results Inside Content */}
              {searchResults !== null && (
                <div className="mt-4 pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926] animate-fade-in">
                  <div className="flex items-center justify-between mb-2 text-xs text-[#8C867E]">
                    <span>
                      Found <strong className="text-[#171717] dark:text-white">{searchResults.length}</strong> matching files inside content for &ldquo;{contentQuery}&rdquo;
                    </span>
                    <button 
                      onClick={() => {
                        setContentQuery('')
                        setSearchResults(null)
                      }}
                      className="underline text-[11px]"
                    >
                      Show All Uploaded Files
                    </button>
                  </div>

                  {searchResults.length === 0 ? (
                    <div className="p-8 text-center bg-[#FAF8F5] dark:bg-[#22211F] rounded-xl text-xs text-[#8C867E]">
                      No documents matched &ldquo;{contentQuery}&rdquo; in their content. Try different terms.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {searchResults.map((doc) => (
                        <div 
                          key={doc.id}
                          onClick={() => openPreview(doc)}
                          className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-[#22211F] border border-[#EAE3D6] dark:border-[#2D2A26] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs cursor-pointer hover:border-[#D5CDBD] dark:hover:border-[#423F3A] transition-colors group"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center space-x-2">
                              <span className="px-2 py-0.5 rounded bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] font-mono text-[10px] font-bold uppercase">
                                {(doc.extension || 'FILE').replace('.', '')}
                              </span>
                              <span className="font-bold text-[#171717] dark:text-[#F5F3EF] truncate group-hover:text-[#E87516] transition-colors">
                                {doc.is_already_optimal || !doc.suggested_filename ? doc.filename : doc.suggested_filename}
                              </span>
                              {doc.is_already_optimal ? (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-[9px]">
                                  Optimal
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold text-[9px]">
                                  Smart Rename
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                                {doc.score}% Match
                              </span>
                            </div>

                            <div className="mt-1 text-[11px] text-[#8C867E]">
                              Original: <span className="font-mono text-[#5C574F] dark:text-[#C7C2B8]">{doc.filename}</span> • Type: <strong>{doc.document_type}</strong> • Subject: <strong>{doc.subject}</strong>
                            </div>

                            {doc.explanation?.reasons?.length > 0 && (
                              <div className="mt-1 text-[11px] text-[#E87516] font-medium flex items-center space-x-1">
                                <span>Why it matched:</span>
                                <span>{doc.explanation.reasons.join(' • ')}</span>
                              </div>
                            )}

                            {doc.text_snippet && (
                              <p className="mt-1.5 p-1.5 rounded bg-white dark:bg-[#181716] border border-[#EFE9DC] dark:border-[#2D2A26] text-[10px] text-[#5C574F] dark:text-[#A39E93] font-mono line-clamp-2">
                                {doc.text_snippet}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                setSummaryDoc(doc)
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FFEFE2] dark:bg-[#342416] hover:bg-[#FFE4CC] dark:hover:bg-[#45301E] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] text-[11px] font-bold flex items-center space-x-1"
                              title="Generate AI Summary"
                            >
                              <Sparkles size={11} />
                              <span>AI Summary</span>
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                openPreview(doc)
                              }}
                              className="p-1.5 rounded-lg border border-[#E5DFD5] dark:border-[#383531] text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:bg-white dark:hover:bg-[#2A2825]"
                              title="View document details"
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDownloadSingle(doc)
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] text-[11px] font-bold hover:bg-[#FADEC8] flex items-center space-x-1"
                            >
                              <Download size={12} />
                              <span>Download</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 3. Full List of Uploaded & Understood Documents (when not searching) */}
              {searchResults === null && (
                <div className="mt-4 pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926]">
                  <h4 className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] mb-2 uppercase tracking-wider">
                    Intelligently Understood Files ({uploadedFiles.length})
                  </h4>
                  <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                    {uploadedFiles.map((doc, idx) => (
                      <div 
                        key={doc.id || idx}
                        onClick={() => openPreview(doc)}
                        className="p-3.5 rounded-xl bg-[#FAF8F5] dark:bg-[#22211F] border border-[#EFE9DC] dark:border-[#2D2A26] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors hover:border-[#D5CDBD] dark:hover:border-[#423F3A] cursor-pointer group"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] font-bold text-[10px] font-mono uppercase">
                              {(doc.extension || 'DOC').replace('.', '')}
                            </span>
                            {doc.is_already_optimal || doc.suggested_filename === doc.filename ? (
                              <div className="flex items-center space-x-2">
                                <span className="font-mono font-bold text-[#171717] dark:text-[#F5F3EF] text-xs">
                                  {doc.filename}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-[10px] flex items-center space-x-1">
                                  <Check size={10} />
                                  <span>Optimal Name</span>
                                </span>
                              </div>
                            ) : (
                              <>
                                <span className="font-mono text-[#8C867E] line-through text-[11px] truncate max-w-[160px]">
                                  {doc.filename}
                                </span>
                                <ArrowRight size={12} className="text-[#E87516]" />
                                <span className="font-mono font-bold text-[#171717] dark:text-[#F5F3EF] text-xs truncate max-w-[240px]">
                                  {doc.suggested_filename}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold text-[10px] flex items-center space-x-1">
                                  <Sparkles size={10} />
                                  <span>Smart Rename</span>
                                </span>
                              </>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[#8C867E]">
                            <span>Category: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.category}</strong></span>
                            <span>•</span>
                            <span>Type: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.document_type}</strong></span>
                            <span>•</span>
                            <span>Subject: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.subject}</strong></span>
                            {doc.semester !== '—' && (
                              <>
                                <span>•</span>
                                <span>Sem: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.semester}</strong></span>
                              </>
                            )}
                            {doc.academic_year !== '—' && (
                              <>
                                <span>•</span>
                                <span>Year: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{doc.academic_year}</strong></span>
                              </>
                            )}
                          </div>

                          {doc.text_snippet && (
                            <p className="mt-1.5 text-[10px] text-[#8C867B] dark:text-[#A39E93] line-clamp-1 italic font-serif">
                              &ldquo;{doc.text_snippet}&rdquo;
                            </p>
                          )}
                        </div>

                        <div className="flex items-center space-x-2 shrink-0 self-end sm:self-center">
                          <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold text-[10px]">
                            {doc.rename_confidence}% Confidence
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setSummaryDoc(doc)
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#FFEFE2] dark:bg-[#342416] hover:bg-[#FFE4CC] dark:hover:bg-[#45301E] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] text-[11px] font-bold flex items-center space-x-1"
                            title="Generate AI Summary"
                          >
                            <Sparkles size={11} />
                            <span>AI Summary</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              openPreview(doc)
                            }}
                            className="p-1.5 rounded-lg border border-[#E5DFD5] dark:border-[#383531] text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:bg-white dark:hover:bg-[#2A2825]"
                            title="Preview file content"
                          >
                            <Eye size={13} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleDownloadSingle(doc)
                            }}
                            className="p-1.5 rounded-lg border border-[#E5DFD5] dark:border-[#383531] text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:bg-white dark:hover:bg-[#2A2825]"
                            title="Download with new name"
                          >
                            <Download size={13} />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              handleRemove(doc.id)
                            }}
                            className="p-1.5 rounded-lg border border-[#E5DFD5] dark:border-[#383531] text-[#5C574F] dark:text-[#C7C2B8] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                            title="Remove document"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
          <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#E8E2D5] dark:border-[#33312E] card-shadow">
            <span className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] block">All File Types</span>
            <span className="text-[11px] text-[#736E65] dark:text-[#A39E93] mt-0.5 block">PDF, Word, Excel, PPT, Text, Images</span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#E8E2D5] dark:border-[#33312E] card-shadow">
            <span className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] block">Deep Content Inspection</span>
            <span className="text-[11px] text-[#736E65] dark:text-[#A39E93] mt-0.5 block">Extracts text & understands meaning</span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#E8E2D5] dark:border-[#33312E] card-shadow">
            <span className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] block">Intelligent Rename</span>
            <span className="text-[11px] text-[#736E65] dark:text-[#A39E93] mt-0.5 block">Replaces bad names with real names</span>
          </div>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#E8E2D5] dark:border-[#33312E] card-shadow">
            <span className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF] block">Auto Organize</span>
            <span className="text-[11px] text-[#736E65] dark:text-[#A39E93] mt-0.5 block">Categorizes into meaningful folders</span>
          </div>
        </div>
      </div>

      {/* Bottom Desk Illustrations */}
      <div className="hidden md:flex items-end justify-between max-w-4xl mx-auto w-full pt-8 select-none pointer-events-none opacity-80">
        <BooksStackIllustration className="w-36 h-20" />
        <div className="flex items-end space-x-2">
          <CoffeeMugIllustration className="w-16 h-16" />
          <PottedPlantIllustration className="w-28 h-32" />
        </div>
      </div>
      {/* Document Viewer Modal */}
      <DocumentViewerModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
        onDownload={handleDownloadSingle}
      />

      {/* Document AI Summary Modal */}
      <DocumentSummaryModal
        doc={summaryDoc}
        onClose={() => setSummaryDoc(null)}
      />
    </div>
  )
}
