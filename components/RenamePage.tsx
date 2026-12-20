import React, { useState, useEffect, useMemo } from 'react'
import { 
  Edit3, 
  Check, 
  AlertTriangle, 
  Sparkles, 
  CheckSquare, 
  Square, 
  ArrowRight, 
  CheckCircle2, 
  RefreshCw,
  X,
  FileCheck,
  Download,
  FolderDown,
  Eye
} from 'lucide-react'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'

interface RenamePageProps {
  session_id?: string
  initialFocusFilename?: string
  uploadedFiles?: any[]
  onUpdateFiles?: (updater: (prev: any[]) => any[]) => void
}

export function RenamePage({ 
  session_id, 
  initialFocusFilename, 
  uploadedFiles = [], 
  onUpdateFiles 
}: RenamePageProps) {
  const [candidates, setCandidates] = useState<any[]>([])
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set())
  const [isLoading, setIsLoading] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [isDownloadingZip, setIsDownloadingZip] = useState(false)
  const [editingPath, setEditingPath] = useState<string | null>(null)
  const [customName, setCustomName] = useState('')
  const [notification, setNotification] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)

  // Sync candidates whenever uploadedFiles changes
  useEffect(() => {
    if (uploadedFiles && uploadedFiles.length > 0) {
      const list = uploadedFiles.map(doc => ({
        id: doc.id,
        current_path: doc.filename,
        current_filename: doc.filename,
        suggested_filename: doc.suggested_filename,
        confidence: doc.rename_confidence,
        is_already_optimal: doc.is_already_optimal || (doc.suggested_filename === doc.filename),
        has_collision: false,
        extension: doc.extension || (doc.filename.includes('.') ? '.' + doc.filename.split('.').pop() : ''),
        reason: `Identified as ${doc.document_type || 'Document'} • ${doc.category || 'General'}`,
        detected_entities: doc.detected_entities || {
          Subject: doc.subject,
          Type: doc.document_type,
          Semester: doc.semester,
          Year: doc.academic_year,
          Keywords: []
        },
        buffer_base64: doc.buffer_base64
      }))

      setCandidates(list)

      // Pre-select poorly-named files that need renaming
      const toSelect = new Set<string>()
      list.forEach((c: any) => {
        if (!c.is_already_optimal) {
          toSelect.add(c.current_path)
        }
      })
      setSelectedPaths(toSelect)
      setIsLoading(false)
    } else {
      fetchCandidates()
    }
  }, [uploadedFiles, session_id])

  const fetchCandidates = async () => {
    setIsLoading(true)
    try {
      const url = `/api/rename/candidates${session_id ? `?session_id=${session_id}` : ''}`
      const res = await fetch(url)
      const data = await res.json()
      const list = data.candidates || []
      setCandidates(list)

      const toSelect = new Set<string>()
      list.forEach((c: any) => {
        if (!c.is_already_optimal && c.confidence >= 80 && !c.has_collision) {
          toSelect.add(c.current_path)
        }
      })
      setSelectedPaths(toSelect)
    } catch (e) {
      console.error('Failed to load rename candidates:', e)
    } finally {
      setIsLoading(false)
    }
  }

  const bannerInfo = useMemo(() => {
    const needRename = candidates.filter(c => !c.is_already_optimal)
    const optimal = candidates.filter(c => c.is_already_optimal)
    return {
      total: candidates.length,
      needRename: needRename.length,
      optimal: optimal.length
    }
  }, [candidates])

  const toggleSelect = (path: string) => {
    const next = new Set(selectedPaths)
    if (next.has(path)) {
      next.delete(path)
    } else {
      next.add(path)
    }
    setSelectedPaths(next)
  }

  const toggleSelectAll = () => {
    if (selectedPaths.size === candidates.length) {
      setSelectedPaths(new Set())
    } else {
      setSelectedPaths(new Set(candidates.map(c => c.current_path)))
    }
  }

  const handleEdit = (c: any) => {
    setEditingPath(c.current_path)
    setCustomName(c.suggested_filename)
  }

  const saveCustomName = (current_path: string) => {
    if (!customName.trim()) return
    const newName = customName.trim()
    setCandidates(prev => prev.map(item => {
      if (item.current_path === current_path) {
        return {
          ...item,
          suggested_filename: newName,
          is_already_optimal: false
        }
      }
      return item
    }))
    // Also auto-select the edited file
    setSelectedPaths(prev => new Set(prev).add(current_path))
    setEditingPath(null)
  }

  const handleRenameSelected = async () => {
    if (selectedPaths.size === 0) return
    setIsApplying(true)

    const items = candidates
      .filter(c => selectedPaths.has(c.current_path))
      .map(c => ({
        current_path: c.current_path,
        new_filename: c.suggested_filename
      }))

    try {
      // 1. Notify backend session
      await fetch('/api/rename/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, session_id })
      })

      // 2. Update frontend state
      if (onUpdateFiles) {
        onUpdateFiles(prev => prev.map(doc => {
          const matched = items.find(i => i.current_path === doc.filename)
          if (matched) {
            return {
              ...doc,
              filename: matched.new_filename,
              suggested_filename: matched.new_filename,
              is_already_optimal: true
            }
          }
          return doc
        }))
      }

      setNotification(`Successfully renamed ${items.length} files!`)
      setTimeout(() => setNotification(null), 4000)
      setSelectedPaths(new Set())
    } catch (e) {
      setNotification('Failed to execute batch rename.')
      setTimeout(() => setNotification(null), 4000)
    } finally {
      setIsApplying(false)
    }
  }

  const handleDownloadZip = async () => {
    if (candidates.length === 0) return
    setIsDownloadingZip(true)
    try {
      const res = await fetch('/api/download/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'renamed', session_id })
      })
      if (!res.ok) throw new Error('ZIP failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'DocMind_Renamed_Documents.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setNotification('Downloaded all renamed documents in ZIP!')
      setTimeout(() => setNotification(null), 4000)
    } catch (e) {
      setNotification('Could not download ZIP archive.')
      setTimeout(() => setNotification(null), 4000)
    } finally {
      setIsDownloadingZip(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-5xl mx-auto w-full animate-fade-in">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-6 right-8 z-50 bg-[#171717] dark:bg-[#F5F3EF] text-white dark:text-[#171717] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center space-x-2 animate-fade-in">
          <CheckCircle2 size={15} className="text-[#E87516]" />
          <span>{notification}</span>
        </div>
      )}

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] font-heading">
          Rename Files Intelligently
        </h1>
        <p className="mt-1 text-[#5C574F] dark:text-[#A39E93] text-xs sm:text-sm">
          Content-aware naming that preserves well-named files and standardizes poorly named documents.
        </p>
      </div>

      {/* Suggestion Summary Banner */}
      <div className="mb-8 p-4 rounded-2xl bg-[#FFF6EE] dark:bg-[#281D14] border border-[#FADEC8] dark:border-[#4A3221] flex items-center justify-between shadow-2xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#E87516] text-white flex items-center justify-center shadow-xs shrink-0">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
              {bannerInfo.total} {bannerInfo.total === 1 ? 'file analyzed' : 'files analyzed'}
            </h2>
            <p className="text-xs text-[#5C574F] dark:text-[#A39E93]">
              {bannerInfo.needRename > 0 ? (
                <>
                  <strong className="text-[#E87516] font-semibold">{bannerInfo.needRename} files can be intelligently renamed</strong> • {bannerInfo.optimal} already well-named
                </>
              ) : (
                <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
                  All {bannerInfo.total} files already have optimal descriptive names
                </strong>
              )}
            </p>
          </div>
        </div>

        <button
          onClick={fetchCandidates}
          disabled={isLoading}
          className="p-2 text-[#8C867E] hover:text-[#171717] dark:hover:text-white rounded-lg hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
          title="Refresh suggestions"
        >
          <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Candidate Files List */}
      {isLoading ? (
        <div className="p-16 text-center text-[#8C867E] flex flex-col items-center">
          <div className="w-8 h-8 border-3 border-[#E87516]/30 border-t-[#E87516] rounded-full animate-spin mb-3" />
          <span className="text-xs font-medium">Analyzing documents for intelligent renaming...</span>
        </div>
      ) : candidates.length === 0 ? (
        <div className="p-14 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
          <FileCheck size={36} className="mx-auto text-emerald-600 mb-3" />
          <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">No files uploaded yet</h3>
          <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93]">
            Upload documents in the Upload section to analyze and generate intelligent names.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl overflow-hidden card-shadow">
          <div className="divide-y divide-[#F0EBE1] dark:divide-[#2A2926]">
            {candidates.map((c) => {
              const isSelected = selectedPaths.has(c.current_path)
              const isEditing = editingPath === c.current_path
              const extClean = (c.extension || 'DOC').replace('.', '').toUpperCase()

              return (
                <div 
                  key={c.current_path} 
                  className={`p-4 md:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-[#FCFAF6] dark:bg-[#22201D]' : 'hover:bg-[#FAF8F5] dark:hover:bg-[#201F1D]'
                  }`}
                >
                  {/* Left: Checkbox & File Info */}
                  <div className="flex items-center space-x-3.5 flex-1 min-w-0">
                    <button 
                      onClick={() => toggleSelect(c.current_path)}
                      className="text-[#E87516] focus:outline-none shrink-0"
                    >
                      {isSelected ? (
                        <CheckSquare size={18} className="fill-[#E87516] text-white" />
                      ) : (
                        <Square size={18} className="text-[#C2BCB0] dark:text-[#524E48]" />
                      )}
                    </button>

                    <div className="w-9 h-9 rounded-lg bg-[#FAF7F2] dark:bg-[#25221F] border border-[#EAE3D5] dark:border-[#38332A] flex items-center justify-center text-[#E87516] shrink-0 font-bold text-[10px] font-mono">
                      {extClean}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {c.is_already_optimal && !isEditing ? (
                          <div className="flex items-center space-x-2">
                            <span className="font-mono text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">
                              {c.current_filename}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-semibold text-[10px] flex items-center space-x-1">
                              <Check size={10} />
                              <span>Optimal Name</span>
                            </span>
                          </div>
                        ) : (
                          <>
                            {/* Current poorly named filename */}
                            <span className="font-mono text-xs text-[#8C867E] dark:text-[#A39E93] line-through truncate max-w-[180px]">
                              {c.current_filename}
                            </span>
                            
                            <ArrowRight size={13} className="text-[#E87516] shrink-0" />

                            {/* Suggested / Edited filename */}
                            {isEditing ? (
                              <div className="flex items-center space-x-1.5 flex-1 min-w-[200px]">
                                <input
                                  type="text"
                                  value={customName}
                                  onChange={(e) => setCustomName(e.target.value)}
                                  className="px-2 py-1 rounded bg-white dark:bg-[#22211F] border border-[#E87516] text-xs font-mono text-[#171717] dark:text-[#F5F3EF] w-full"
                                  autoFocus
                                />
                                <button
                                  onClick={() => saveCustomName(c.current_path)}
                                  className="p-1 rounded bg-[#E87516] text-white hover:bg-[#D36710]"
                                >
                                  <Check size={12} />
                                </button>
                                <button
                                  onClick={() => setEditingPath(null)}
                                  className="p-1 rounded bg-[#EAE4D7] dark:bg-[#383531] text-[#5C574F] dark:text-[#C7C2B8]"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                            ) : (
                              <span className="font-mono text-xs font-bold text-[#171717] dark:text-[#F5F3EF] truncate max-w-[280px]">
                                {c.suggested_filename}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {/* Detected Entities pills */}
                      <div className="mt-1 flex flex-wrap gap-2 text-[10px] text-[#8C867E]">
                        <span>Subject: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{c.detected_entities?.Subject || '—'}</strong></span>
                        <span>•</span>
                        <span>Type: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{c.detected_entities?.Type || '—'}</strong></span>
                        {c.detected_entities?.Semester && c.detected_entities?.Semester !== '—' && (
                          <>
                            <span>•</span>
                            <span>Sem: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{c.detected_entities.Semester}</strong></span>
                          </>
                        )}
                        {c.detected_entities?.Year && c.detected_entities?.Year !== '—' && (
                          <>
                            <span>•</span>
                            <span>Year: <strong className="text-[#5C574F] dark:text-[#C7C2B8]">{c.detected_entities.Year}</strong></span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Confidence badge & Edit button */}
                  <div className="flex items-center space-x-3 shrink-0 self-end md:self-center">
                    {c.has_collision && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 text-[10px] font-semibold flex items-center space-x-1 border border-amber-200 dark:border-amber-800">
                        <AlertTriangle size={11} />
                        <span>Collision</span>
                      </span>
                    )}

                    <span className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
                      c.confidence >= 80 
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    }`}>
                      {c.confidence}%
                    </span>

                    <button
                      onClick={() => {
                        const originalDoc = uploadedFiles.find(d => d.filename === c.current_filename) || c
                        setSummaryDoc(originalDoc)
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#FFEFE2] dark:bg-[#342416] hover:bg-[#FFE4CC] dark:hover:bg-[#45301E] border border-[#FADEC8] dark:border-[#4A3221] text-xs font-bold text-[#E87516] flex items-center space-x-1 transition-all shadow-2xs"
                      title="AI Summary"
                    >
                      <Sparkles size={12} />
                      <span>AI Summary</span>
                    </button>

                    <button
                      onClick={() => {
                        const originalDoc = uploadedFiles.find(d => d.filename === c.current_filename) || c
                        setPreviewDoc(originalDoc)
                      }}
                      className="p-1.5 rounded-lg border border-[#EAE3D6] dark:border-[#383531] text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#E87516] hover:bg-[#F0EBE1] dark:hover:bg-[#2A2825]"
                      title="View file content"
                    >
                      <Eye size={13} />
                    </button>

                    {!isEditing && (
                      <button
                        onClick={() => handleEdit(c)}
                        className="px-2.5 py-1 text-xs text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white rounded-lg hover:bg-[#F0EBE1] dark:hover:bg-[#2A2825] border border-[#EAE3D6] dark:border-[#383531]"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Bottom Action Footer */}
          <div className="p-4 bg-[#FAF7F2] dark:bg-[#1A1817] border-t border-[#E8E2D6] dark:border-[#2D2B28] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <button
                onClick={toggleSelectAll}
                className="flex items-center space-x-2 text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white"
              >
                {selectedPaths.size === candidates.length ? (
                  <CheckSquare size={16} className="fill-[#E87516] text-white" />
                ) : (
                  <Square size={16} className="text-[#C2BCB0] dark:text-[#524E48]" />
                )}
                <span>Select All ({candidates.length})</span>
              </button>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleDownloadZip}
                disabled={isDownloadingZip || candidates.length === 0}
                className="px-4 py-2.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] bg-white dark:bg-[#22211F] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white flex items-center space-x-1.5 transition-colors disabled:opacity-40"
              >
                <Download size={14} />
                <span>{isDownloadingZip ? 'Zipping...' : 'Download Renamed (.zip)'}</span>
              </button>

              <button
                onClick={handleRenameSelected}
                disabled={selectedPaths.size === 0 || isApplying}
                className="px-6 py-2.5 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold shadow-xs transition-all active:scale-95 disabled:opacity-40 flex items-center space-x-2"
              >
                {isApplying ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Edit3 size={14} />
                )}
                <span>Apply Renames ({selectedPaths.size})</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Document Viewer Modal */}
      <DocumentViewerModal
        doc={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Document AI Summary Modal */}
      <DocumentSummaryModal
        doc={summaryDoc}
        onClose={() => setSummaryDoc(null)}
      />
    </div>
  )
}
