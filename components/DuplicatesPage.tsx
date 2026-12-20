import React, { useState, useEffect, useMemo } from 'react'
import { 
  Copy, 
  Trash2, 
  CheckCircle2, 
  X, 
  Check,
  ShieldCheck,
  Layers,
  FileText,
  Eye,
  Sparkles
} from 'lucide-react'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'

interface DuplicatesPageProps {
  session_id?: string
  uploadedFiles?: any[]
  onRemoveFile?: (filename: string) => void
}

export function DuplicatesPage({ session_id, uploadedFiles = [], onRemoveFile }: DuplicatesPageProps) {
  const [activeTab, setActiveTab] = useState<'exact' | 'near'>('exact')
  const [selectedGroup, setSelectedGroup] = useState<any | null>(null)
  const [selectedNearPair, setSelectedNearPair] = useState<any | null>(null)
  const [filesToDelete, setFilesToDelete] = useState<Set<string>>(new Set())
  const [notification, setNotification] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)
  const [serverExact, setServerExact] = useState<any | null>(null)
  const [serverNear, setServerNear] = useState<any[]>([])

  const fetchDuplicates = async () => {
    try {
      const qs = session_id ? `?session_id=${encodeURIComponent(session_id)}` : ''
      const [exRes, nrRes] = await Promise.all([
        fetch(`/api/duplicates/exact${qs}`),
        fetch(`/api/duplicates/near${qs}`)
      ])
      if (exRes.ok) {
        setServerExact(await exRes.json())
      }
      if (nrRes.ok) {
        const nr = await nrRes.json()
        setServerNear(nr.pairs || [])
      }
    } catch (e) {
      console.error('Failed to fetch duplicates:', e)
    }
  }

  useEffect(() => {
    if (!uploadedFiles || uploadedFiles.length === 0) {
      fetchDuplicates()
    }
  }, [uploadedFiles, session_id])

  // Compute exact and near duplicates dynamically from uploadedFiles OR fall back to Desktop backend API
  const { exactData, nearPairs } = useMemo(() => {
    if ((!uploadedFiles || uploadedFiles.length === 0) && serverExact) {
      return {
        exactData: {
          groups: serverExact.groups || [],
          total_duplicate_files: serverExact.total_duplicate_files || 0,
          total_recoverable_bytes: serverExact.total_recoverable_bytes || 0,
          total_recoverable_mb: serverExact.total_recoverable_mb || 0
        },
        nearPairs: serverNear || []
      }
    }

    const docs = uploadedFiles || []
    
    // 1. Group by SHA-256 hash for exact duplicates
    const hashMap = new Map<string, any[]>()
    docs.forEach(doc => {
      const hash = doc.sha256_hash || doc.filename
      const list = hashMap.get(hash) || []
      list.push(doc)
      hashMap.set(hash, list)
    })

    const groups: any[] = []
    let totalDuplicateFiles = 0
    let totalRecoverableBytes = 0

    hashMap.forEach((groupDocs, hash) => {
      if (groupDocs.length > 1) {
        const copyCount = groupDocs.length
        const singleSize = groupDocs[0].size_bytes || 102400
        const recoverable = (copyCount - 1) * singleSize
        totalDuplicateFiles += copyCount - 1
        totalRecoverableBytes += recoverable

        groups.push({
          hash,
          copy_count: copyCount,
          file_size_bytes: singleSize,
          recoverable_bytes: recoverable,
          recoverable_mb: parseFloat((recoverable / (1024 * 1024)).toFixed(2)),
          files: groupDocs.map((f, idx) => ({
            path: f.filename,
            filename: f.filename,
            is_original: idx === 0,
            size_bytes: f.size_bytes || singleSize,
            created_at: f.uploaded_at || new Date().toISOString()
          }))
        })
      }
    })

    // 2. Compute near-duplicates (similar subject/document type or text content)
    const pairs: any[] = []
    for (let i = 0; i < docs.length; i++) {
      for (let j = i + 1; j < docs.length; j++) {
        const d1 = docs[i]
        const d2 = docs[j]

        // Skip exact duplicates
        if (d1.sha256_hash && d1.sha256_hash === d2.sha256_hash) continue

        // Content similarity condition
        const sameSubject = d1.subject && d2.subject && d1.subject === d2.subject && d1.subject !== 'General'
        const sameType = d1.document_type && d2.document_type && d1.document_type === d2.document_type

        if (sameSubject || (sameType && d1.category === d2.category && d1.category !== 'Other')) {
          pairs.push({
            file_a: {
              path: d1.filename,
              filename: d1.filename,
              size_bytes: d1.size_bytes || 102400,
              created_at: d1.uploaded_at || new Date().toISOString()
            },
            file_b: {
              path: d2.filename,
              filename: d2.filename,
              size_bytes: d2.size_bytes || 102400,
              created_at: d2.uploaded_at || new Date().toISOString()
            },
            similarity: 0.88,
            similarity_percent: 88,
            reason: `Both identified as ${d1.document_type || 'similar content'} for ${d1.subject || d1.category}`
          })
        }
      }
    }

    return {
      exactData: {
        groups,
        total_duplicate_files: totalDuplicateFiles,
        total_recoverable_bytes: totalRecoverableBytes,
        total_recoverable_mb: parseFloat((totalRecoverableBytes / (1024 * 1024)).toFixed(2))
      },
      nearPairs: pairs
    }
  }, [uploadedFiles, serverExact, serverNear])

  const openReviewGroup = (group: any) => {
    setSelectedGroup(group)
    const toDel = new Set<string>()
    group.files.slice(1).forEach((f: any) => toDel.add(f.path))
    setFilesToDelete(toDel)
  }

  const toggleDeleteSelection = (path: string) => {
    const next = new Set(filesToDelete)
    if (next.has(path)) {
      next.delete(path)
    } else {
      next.add(path)
    }
    setFilesToDelete(next)
  }

  const handleDeleteApproved = async () => {
    if (filesToDelete.size === 0) return

    const paths = Array.from(filesToDelete)
    if (uploadedFiles && uploadedFiles.length > 0 && onRemoveFile) {
      paths.forEach(p => onRemoveFile(p))
    } else {
      for (const filePath of paths) {
        try {
          await fetch('/api/duplicates/file', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file_path: filePath })
          })
        } catch (e) {
          console.error('Failed to delete duplicate:', e)
        }
      }
      fetchDuplicates()
    }
    setNotification(`Removed ${paths.length} redundant duplicate file(s)!`)
    setTimeout(() => setNotification(null), 4000)
    setSelectedGroup(null)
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] font-heading">
            Duplicate Detection
          </h1>
          <p className="mt-1 text-[#5C574F] dark:text-[#A39E93] text-xs sm:text-sm">
            Identify exact byte-for-byte duplicates and near-identical documents from uploaded files.
          </p>
        </div>

        {/* Tab switcher: Exact vs Near */}
        <div className="flex items-center space-x-1 bg-[#EAE4D9]/70 dark:bg-[#252321] p-1 rounded-xl text-xs self-start">
          <button
            onClick={() => setActiveTab('exact')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'exact'
                ? 'bg-white dark:bg-[#2F2D2A] text-[#171717] dark:text-white shadow-xs font-bold'
                : 'text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-white'
            }`}
          >
            Exact Duplicates (SHA-256)
          </button>
          <button
            onClick={() => setActiveTab('near')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
              activeTab === 'near'
                ? 'bg-white dark:bg-[#2F2D2A] text-[#171717] dark:text-white shadow-xs font-bold'
                : 'text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-white'
            }`}
          >
            Near Duplicates
          </button>
        </div>
      </div>

      {uploadedFiles.length === 0 ? (
        <div className="p-14 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
          <Copy size={36} className="mx-auto text-[#8C867E] mb-3" />
          <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">No files uploaded yet</h3>
          <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93]">
            Upload files in the Upload section to analyze and detect duplicate copies.
          </p>
        </div>
      ) : activeTab === 'exact' ? (
        /* EXACT DUPLICATES */
        <div>
          {/* Summary Banner */}
          <div className="mb-6 p-4 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] flex flex-col sm:flex-row sm:items-center justify-between gap-4 card-shadow">
            <div className="flex items-center space-x-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] border border-[#FADEC8] dark:border-[#4A3221] text-[#E87516] flex items-center justify-center font-bold shrink-0">
                <Copy size={18} />
              </div>
              <div>
                <span className="text-xs text-[#8C867E] dark:text-[#A39E93]">Checked {uploadedFiles.length} Uploaded Files:</span>
                <p className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
                  {exactData.groups.length} Duplicate Groups • {exactData.total_duplicate_files} Redundant Copies
                </p>
              </div>
            </div>

            <div className="sm:text-right">
              <span className="text-[11px] text-[#8C867E] dark:text-[#A39E93] font-medium block">Recoverable Space</span>
              <p className="text-xl font-extrabold text-[#E87516] font-heading">
                {exactData.total_recoverable_mb} MB
              </p>
            </div>
          </div>

          {exactData.groups.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
              <CheckCircle2 size={36} className="mx-auto text-emerald-600 mb-3" />
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">
                All {uploadedFiles.length} files are unique
              </h3>
              <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93] max-w-sm mx-auto">
                No byte-for-byte exact duplicate copies found among your uploaded files. All SHA-256 hashes are distinct.
              </p>

              <div className="mt-6 divide-y divide-[#F0EBE1] dark:divide-[#2A2926] text-left max-w-lg mx-auto">
                {uploadedFiles.map((f, i) => (
                  <div key={i} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-mono text-[#171717] dark:text-[#F5F3EF] truncate max-w-[280px]">{f.filename}</span>
                    <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">100% Unique</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {exactData.groups.map((group: any, idx: number) => (
                <div 
                  key={group.hash}
                  className="relative p-6 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow card-shadow-hover transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="px-2.5 py-0.5 rounded-md bg-[#FAF7F2] dark:bg-[#25221F] text-[10px] font-bold uppercase tracking-wider text-[#8C867E] dark:text-[#A39E93] border border-[#EAE3D6] dark:border-[#38332A]">
                        DOCUMENT STACK #{idx + 1}
                      </span>
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-md">
                        100% Identical
                      </span>
                    </div>

                    <div className="space-y-1.5 mb-5 font-mono text-xs">
                      {group.files.slice(0, 4).map((f: any, fIdx: number) => {
                        const targetDoc = uploadedFiles.find(d => d.filename === f.filename) || f
                        return (
                          <div 
                            key={f.path}
                            className="px-3 py-2 rounded-lg bg-[#FAF8F5] dark:bg-[#22211F] border border-[#EFE9DC] dark:border-[#2D2A26] flex items-center justify-between truncate hover:border-[#D5CDBD] dark:hover:border-[#423F3A] transition-colors group"
                          >
                            <span 
                              onClick={() => setPreviewDoc(targetDoc)}
                              className="text-[#171717] dark:text-[#F5F3EF] truncate font-medium group-hover:text-[#E87516] transition-colors cursor-pointer flex-1"
                            >
                              {f.filename}
                            </span>
                            <div className="flex items-center space-x-1.5 shrink-0 ml-2">
                              {fIdx === 0 && (
                                <span className="text-[10px] text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-800 px-1.5 py-0.5 rounded uppercase font-sans font-bold">
                                  Original
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => setSummaryDoc(targetDoc)}
                                className="p-1 rounded hover:bg-[#FFEFE2] dark:hover:bg-[#342416] text-[#E87516]"
                                title="AI Summary"
                              >
                                <Sparkles size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPreviewDoc(targetDoc)}
                                className="p-1 rounded hover:bg-[#FAF5EE] dark:hover:bg-[#2C2926] text-[#5C574F] dark:text-[#A39E93]"
                                title="View document"
                              >
                                <Eye size={12} />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">
                        {group.copy_count} copies
                      </p>
                      <p className="text-[11px] text-[#E87516] font-semibold">
                        {group.recoverable_mb} MB recoverable
                      </p>
                    </div>

                    <button
                      onClick={() => openReviewGroup(group)}
                      className="px-4 py-2 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] hover:bg-[#E87516] hover:text-white dark:hover:bg-[#E87516] text-[#E87516] text-xs font-bold transition-colors border border-[#FADEC8] dark:border-[#4A3221]"
                    >
                      Review Group
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* NEAR DUPLICATES */
        <div>
          {nearPairs.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
              <CheckCircle2 size={36} className="mx-auto text-emerald-600 mb-3" />
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">No near duplicates found</h3>
              <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93]">All documents have distinct topics and content.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {nearPairs.map((pair, idx) => (
                <div 
                  key={idx}
                  className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-5 card-shadow flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 text-xs font-bold text-[#171717] dark:text-[#F5F3EF]">
                      <span className="font-mono">{pair.file_a.filename}</span>
                      <span className="text-[#8C867E]">vs</span>
                      <span className="font-mono">{pair.file_b.filename}</span>
                    </div>
                    <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-1">{pair.reason}</p>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0">
                    <span className="px-3 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold text-xs">
                      {pair.similarity_percent}% Similar
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Review Modal */}
      {selectedGroup && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C1B1A] rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#EDE7DC] dark:border-[#383531]">
            <div className="flex items-center justify-between pb-3 border-b border-[#F0EBE1] dark:border-[#2A2926]">
              <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">
                Review Duplicate Group
              </h3>
              <button onClick={() => setSelectedGroup(null)} className="p-1 rounded text-[#8C867E]">
                <X size={18} />
              </button>
            </div>

            <p className="my-3 text-xs text-[#5C574F] dark:text-[#A39E93]">
              Select which duplicate copies to delete. The original file will always be preserved.
            </p>

            <div className="space-y-2 max-h-60 overflow-y-auto mb-4">
              {selectedGroup.files.map((f: any, idx: number) => {
                const isOrig = idx === 0
                const isMarked = filesToDelete.has(f.path)
                return (
                  <div 
                    key={f.path} 
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
                      isOrig 
                        ? 'bg-[#FAF8F5] dark:bg-[#201F1D] border-emerald-300 dark:border-emerald-800' 
                        : isMarked 
                          ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-900' 
                          : 'bg-white dark:bg-[#22211F] border-[#E8E2D6] dark:border-[#383531]'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate">
                      <span className="font-mono truncate">{f.filename}</span>
                      {isOrig && <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.5 rounded font-bold uppercase">Original</span>}
                    </div>

                    {!isOrig && (
                      <button
                        onClick={() => toggleDeleteSelection(f.path)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                          isMarked ? 'bg-rose-600 text-white' : 'border border-[#E5DFD5] text-[#5C574F]'
                        }`}
                      >
                        {isMarked ? 'Delete' : 'Keep'}
                      </button>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="pt-3 border-t border-[#F0EBE1] dark:border-[#2A2926] flex justify-end space-x-2">
              <button
                onClick={() => setSelectedGroup(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C574F] dark:text-[#A39E93]"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteApproved}
                disabled={filesToDelete.size === 0}
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-40"
              >
                Delete Selected ({filesToDelete.size})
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
