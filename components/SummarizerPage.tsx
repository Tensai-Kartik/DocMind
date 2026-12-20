import React, { useState, useEffect, useMemo } from 'react'
import { 
  Sparkles, 
  FileText, 
  FolderTree, 
  Edit3, 
  Copy, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  Search as SearchIcon, 
  Filter, 
  Eye, 
  ArrowRight, 
  Layers, 
  BookOpen, 
  ShieldCheck, 
  Award, 
  GraduationCap, 
  Briefcase, 
  RefreshCw,
  FolderCheck,
  Check
} from 'lucide-react'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'

interface SummarizerPageProps {
  session_id?: string
  uploadedFiles?: any[]
  isLocalMode?: boolean
}

export function SummarizerPage({ session_id, uploadedFiles = [], isLocalMode = false }: SummarizerPageProps) {
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'library' | 'timeline'>('overview')
  const [stats, setStats] = useState<any>({
    total_documents: 0,
    renamed_count: 0,
    sorted_count: 0,
    duplicates_resolved: 0,
    categories: {},
    extensions: {}
  })
  const [history, setHistory] = useState<any[]>([])
  const [allDocs, setAllDocs] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchDocQuery, setSearchDocQuery] = useState('')
  const [selectedDocType, setSelectedDocType] = useState<string>('all')
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)

  const fetchStatsAndHistory = async () => {
    setIsLoading(true)
    try {
      const qs = session_id ? `?session_id=${encodeURIComponent(session_id)}` : ''
      const [statsRes, histRes, docsRes] = await Promise.all([
        fetch(`/api/activity/stats${qs}`),
        fetch(`/api/activity/history${qs}`),
        fetch(`/api/search?q=&${session_id ? `session_id=${session_id}` : ''}`)
      ])

      if (statsRes.ok) {
        setStats(await statsRes.json())
      }
      if (histRes.ok) {
        const histData = await histRes.json()
        setHistory(histData.history || [])
      }
      if (docsRes.ok) {
        const docsData = await docsRes.json()
        setAllDocs(docsData.results || [])
      }
    } catch (e) {
      console.warn('Failed to load activity summary:', e)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    fetchStatsAndHistory()
  }, [session_id])

  // Combine uploadedFiles (if present) with server docs
  const effectiveDocs = useMemo(() => {
    if (uploadedFiles && uploadedFiles.length > 0) {
      return uploadedFiles
    }
    return allDocs
  }, [uploadedFiles, allDocs])

  // Filtered documents for library view
  const filteredLibraryDocs = useMemo(() => {
    return effectiveDocs.filter(doc => {
      const fn = (doc.filename || doc.name || '').toLowerCase()
      const subj = (doc.subject || '').toLowerCase()
      const type = (doc.document_type || '').toLowerCase()
      const ext = (doc.extension || (doc.filename?.includes('.') ? '.' + doc.filename.split('.').pop() : '')).toLowerCase()

      // Search query filter
      if (searchDocQuery.trim()) {
        const q = searchDocQuery.toLowerCase()
        const matchesQuery = fn.includes(q) || subj.includes(q) || type.includes(q)
        if (!matchesQuery) return false
      }

      // Extension / DocType filter
      if (selectedDocType !== 'all') {
        if (selectedDocType === 'pdf') {
          if (ext !== '.pdf') return false
        } else if (selectedDocType === 'word') {
          if (!['.docx', '.doc'].includes(ext)) return false
        } else if (selectedDocType === 'slides') {
          if (!['.pptx', '.ppt'].includes(ext)) return false
        } else if (selectedDocType === 'sheets') {
          if (!['.xlsx', '.xls', '.csv'].includes(ext)) return false
        } else if (selectedDocType === 'images') {
          if (!['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) return false
        } else if (selectedDocType === 'text') {
          if (!['.txt', '.md'].includes(ext)) return false
        }
      }

      return true
    })
  }, [effectiveDocs, searchDocQuery, selectedDocType])

  return (
    <div className="p-4 sm:p-6 md:p-10 max-w-6xl mx-auto w-full animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center space-x-2 text-[#E87516] font-bold text-xs uppercase tracking-wider mb-1">
            <Sparkles size={15} />
            <span>Document Operations & Summarization</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] font-heading">
            Summarizer & Audit Trail
          </h1>
          <p className="mt-1 text-[#5C574F] dark:text-[#A39E93] text-xs sm:text-sm">
            Review all operations performed on your documents (sorting, renaming, deduplication) and generate instant Gemini AI summaries for any document.
          </p>
        </div>

        <button
          onClick={fetchStatsAndHistory}
          disabled={isLoading}
          className="inline-flex items-center space-x-2 px-3.5 py-2 rounded-xl border border-[#EDE7DC] dark:border-[#2D2B28] bg-white dark:bg-[#1E1D1B] hover:bg-[#FAF7F2] dark:hover:bg-[#252321] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] transition-colors shadow-2xs self-start md:self-auto"
        >
          <RefreshCw size={14} className={isLoading ? 'animate-spin text-[#E87516]' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Primary KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow">
          <div className="flex items-center justify-between text-[#8C867E] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Processed Docs</span>
            <FileText size={18} className="text-[#E87516]" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F3EF] font-heading">
            {stats.total_documents || effectiveDocs.length || 0}
          </div>
          <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] mt-1">
            Total files indexed & cataloged
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow">
          <div className="flex items-center justify-between text-[#8C867E] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Renamed Docs</span>
            <Edit3 size={18} className="text-blue-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F3EF] font-heading">
            {stats.renamed_count || 0}
          </div>
          <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] mt-1">
            Standardized with canonical names
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow">
          <div className="flex items-center justify-between text-[#8C867E] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Folders Organized</span>
            <FolderTree size={18} className="text-emerald-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F3EF] font-heading">
            {stats.sorted_count || Object.keys(stats.categories || {}).length || 0}
          </div>
          <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] mt-1">
            Categorized by subject & type
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] card-shadow">
          <div className="flex items-center justify-between text-[#8C867E] mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Duplicates Cleared</span>
            <Copy size={18} className="text-purple-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-black text-[#171717] dark:text-[#F5F3EF] font-heading">
            {stats.duplicates_resolved || 0}
          </div>
          <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] mt-1">
            Redundant files safely managed
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center space-x-2 border-b border-[#EDE7DC] dark:border-[#2D2B28] mb-6">
        <button
          onClick={() => setActiveSubTab('overview')}
          className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center space-x-2 ${
            activeSubTab === 'overview'
              ? 'border-[#E87516] text-[#E87516]'
              : 'border-transparent text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF]'
          }`}
        >
          <Sparkles size={15} />
          <span>Interactive AI Summarizer</span>
        </button>

        <button
          onClick={() => setActiveSubTab('timeline')}
          className={`pb-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition-all flex items-center space-x-2 ${
            activeSubTab === 'timeline'
              ? 'border-[#E87516] text-[#E87516]'
              : 'border-transparent text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF]'
          }`}
        >
          <Clock size={15} />
          <span>Operations History ({history.length})</span>
        </button>
      </div>

      {/* Tab 1: Interactive Document AI Summarizer Library */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Search & Doc Type Filter Bar */}
          <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-4 sm:p-5 card-shadow space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <SearchIcon size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8C867E]" />
                <input
                  type="text"
                  placeholder="Search documents by subject, question paper, book, or filename..."
                  value={searchDocQuery}
                  onChange={(e) => setSearchDocQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#EDE7DC] dark:border-[#2D2B28] bg-[#FAF8F5] dark:bg-[#22201E] text-xs sm:text-sm text-[#171717] dark:text-[#F5F3EF] placeholder-[#8C867E] focus:outline-none focus:ring-2 focus:ring-[#E87516]/30"
                />
              </div>

              {/* Doc Type Filters */}
              <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                {[
                  { id: 'all', label: 'All Files' },
                  { id: 'pdf', label: 'PDF' },
                  { id: 'word', label: 'Word' },
                  { id: 'slides', label: 'Slides' },
                  { id: 'sheets', label: 'Sheets / CSV' },
                  { id: 'images', label: 'Images' },
                  { id: 'text', label: 'Text' }
                ].map(pill => (
                  <button
                    key={pill.id}
                    onClick={() => setSelectedDocType(pill.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                      selectedDocType === pill.id
                        ? 'bg-[#FFEFE2] dark:bg-[#342416] text-[#E87516] border border-[#FADEC8] dark:border-[#4A3221]'
                        : 'bg-[#FAF8F5] dark:bg-[#252321] text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF] border border-[#EDE7DC] dark:border-[#332F2A]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Document Cards List */}
          {filteredLibraryDocs.length === 0 ? (
            <div className="p-12 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl">
              <FileText size={32} className="mx-auto text-[#8C867E] mb-2" />
              <h4 className="font-bold text-sm text-[#171717] dark:text-[#F5F3EF]">No matching documents found</h4>
              <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-1">
                Upload or index documents to summarize them with Gemini AI.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredLibraryDocs.map((doc: any, idx: number) => {
                const ext = (doc.extension || (doc.filename?.includes('.') ? '.' + doc.filename.split('.').pop() : '.doc')).replace('.', '').toUpperCase()
                const displayName = doc.suggested_filename || doc.filename || doc.name || 'Document'

                return (
                  <div 
                    key={doc.id || doc.path || idx}
                    className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] hover:border-[#E87516]/40 transition-all flex flex-col justify-between card-shadow group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3 mb-2.5">
                        <div className="flex items-center space-x-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-[#FAF7F2] dark:bg-[#25221F] border border-[#EAE3D5] dark:border-[#38332A] flex items-center justify-center text-[#E87516] shrink-0 font-bold text-[10px] font-mono">
                            {ext}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-bold text-[#171717] dark:text-[#F5F3EF] truncate font-mono">
                              {displayName}
                            </h4>
                            <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] truncate">
                              {doc.subject || doc.category || 'General Document'} • {doc.document_type || doc.subcategory || 'File'}
                            </p>
                          </div>
                        </div>

                        {doc.semester && doc.semester !== '—' && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FFEFE2] dark:bg-[#342416] text-[#E87516] text-[10px] font-bold shrink-0">
                            Sem {doc.semester}
                          </span>
                        )}
                      </div>

                      {/* Snippet preview */}
                      <p className="text-xs text-[#5C574F] dark:text-[#A39E93] line-clamp-2 leading-relaxed bg-[#FAF8F5] dark:bg-[#22201E] p-2.5 rounded-xl border border-[#F0EBE1] dark:border-[#2C2A27] font-sans">
                        {doc.text_preview || doc.text_snippet || doc.text_content?.slice(0, 160) || 'Digital content extracted and indexed. Ready for AI summary.'}
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between pt-4 mt-3 border-t border-[#F0EBE1] dark:border-[#2A2926]">
                      <div className="text-[11px] text-[#8C867E]">
                        {doc.size_bytes ? `${(doc.size_bytes / 1024).toFixed(0)} KB` : 'Local file'}
                      </div>

                      <div className="flex items-center space-x-2">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF] hover:bg-[#F2ECE1] dark:hover:bg-[#2C2926] transition-colors"
                        >
                          <Eye size={13} />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setSummaryDoc(doc)}
                          className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#E87516] bg-[#FFEFE2] dark:bg-[#342416] hover:bg-[#FFE4CC] dark:hover:bg-[#45301E] border border-[#FADEC8] dark:border-[#4A3221] transition-all shadow-2xs"
                        >
                          <Sparkles size={13} />
                          <span>AI Summary</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Operations History & Audit Trail */}
      {activeSubTab === 'timeline' && (
        <div className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-5 sm:p-6 card-shadow space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#F0EBE1] dark:border-[#2A2926]">
            <h3 className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
              Audit Log of Document Operations
            </h3>
            <span className="text-xs text-[#8C867E]">
              {history.length} operations recorded
            </span>
          </div>

          {history.length === 0 ? (
            <div className="p-10 text-center">
              <Clock size={32} className="mx-auto text-[#8C867E] mb-2" />
              <h4 className="font-bold text-sm text-[#171717] dark:text-[#F5F3EF]">No actions recorded yet</h4>
              <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-1">
                When you rename, sort, or resolve duplicates, every operation is securely audited here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F0EBE1] dark:divide-[#2A2926]">
              {history.map((item, idx) => {
                const dateStr = item.created_at ? new Date(item.created_at).toLocaleString() : 'Just now'
                const isRename = item.action_type === 'rename'
                const isSort = item.action_type === 'sort'
                const isDuplicate = item.action_type === 'duplicate_resolved'

                return (
                  <div key={item.id || idx} className="py-3.5 flex items-start space-x-3 text-xs">
                    <div className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 shadow-2xs bg-[#FAF7F2] dark:bg-[#252321] border border-[#EDE7DC] dark:border-[#38332E]">
                      {isRename ? (
                        <Edit3 size={14} className="text-blue-500" />
                      ) : isSort ? (
                        <FolderTree size={14} className="text-emerald-500" />
                      ) : isDuplicate ? (
                        <Trash2 size={14} className="text-rose-500" />
                      ) : (
                        <FileText size={14} className="text-[#E87516]" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#171717] dark:text-[#F5F3EF] uppercase tracking-wider text-[10px]">
                          {isRename ? 'File Renamed' : isSort ? 'Organized Into Folder' : isDuplicate ? 'Duplicate Removed' : 'Indexed'}
                        </span>
                        <span className="text-[10px] text-[#8C867E]">{dateStr}</span>
                      </div>

                      {isRename && (
                        <div className="mt-1 flex items-center space-x-1.5 font-mono text-[11px] text-[#5C574F] dark:text-[#A39E93] truncate">
                          <span className="text-rose-500 line-through truncate">{item.details?.original_filename || 'original'}</span>
                          <ArrowRight size={11} className="text-[#8C867E] shrink-0" />
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold truncate">{item.details?.new_filename || item.target_path}</span>
                        </div>
                      )}

                      {isSort && (
                        <div className="mt-1 text-[11px] text-[#5C574F] dark:text-[#A39E93] truncate">
                          <span>Moved to: </span>
                          <strong className="text-[#E87516] font-mono">{item.details?.category || 'Category'} / {item.details?.subcategory || 'General'}</strong>
                        </div>
                      )}

                      {isDuplicate && (
                        <div className="mt-1 text-[11px] text-[#5C574F] dark:text-[#A39E93] truncate">
                          <span>Resolved redundant copy: </span>
                          <span className="font-mono">{item.details?.filename || item.target_path}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Document Viewer Modal */}
      {previewDoc && (
        <DocumentViewerModal
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {/* Document AI Summary Modal */}
      {summaryDoc && (
        <DocumentSummaryModal
          doc={summaryDoc}
          onClose={() => setSummaryDoc(null)}
        />
      )}
    </div>
  )
}
