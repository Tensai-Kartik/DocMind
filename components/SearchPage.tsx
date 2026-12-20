import React, { useState, useEffect } from 'react'
import { 
  Search as SearchIcon, 
  ArrowRight, 
  ExternalLink, 
  Folder, 
  CheckCircle2, 
  Edit2,
  Eye,
  Download,
  Sparkles
} from 'lucide-react'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'
import { 
  BooksStackIllustration, 
  DeskFolderIllustration, 
  PottedPlantIllustration 
} from './illustrations/DeskIllustrations'

interface SearchPageProps {
  onTriggerRename?: (filename: string) => void
  session_id?: string
  isWebMode?: boolean
}

export function SearchPage({ onTriggerRename, session_id, isWebMode = false }: SearchPageProps) {
  const [query, setQuery] = useState('')
  const [searchMode, setSearchMode] = useState<'hybrid' | 'semantic' | 'lexical'>('hybrid')
  const [results, setResults] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [lastExecutedQuery, setLastExecutedQuery] = useState('')
  const [feedbackMsg, setFeedbackMsg] = useState('')
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)
  const [indexedCount, setIndexedCount] = useState<number | null>(null)
  const [selectedDocType, setSelectedDocType] = useState<string>('all')

  const refreshStatus = async () => {
    try {
      const res = await fetch('/api/status')
      if (res.ok) {
        const data = await res.json()
        setIndexedCount(data.indexed_documents_count ?? 0)
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshStatus()
    // Automatically browse indexed files on initial load
    handleSearch('', true, 'all')
  }, [])

  const showFeedback = (msg: string) => {
    setFeedbackMsg(msg)
    setTimeout(() => setFeedbackMsg(''), 3500)
  }

  const handleSearch = async (overrideQuery?: string, allowEmpty: boolean = false, overrideDocType?: string) => {
    const q = overrideQuery !== undefined ? overrideQuery : query
    const docType = overrideDocType !== undefined ? overrideDocType : selectedDocType
    if (!q.trim() && !allowEmpty && docType === 'all') return

    setIsLoading(true)
    setHasSearched(true)
    setLastExecutedQuery(q.trim() || (docType !== 'all' ? `Filtered by ${docType.toUpperCase()}` : 'All Indexed Documents'))

    try {
      const params = new URLSearchParams({
        q: q.trim(),
        mode: searchMode,
        ...(docType !== 'all' ? { extension: docType } : {}),
        ...(session_id ? { session_id } : {})
      })
      const res = await fetch(`/api/search?${params.toString()}`)
      const data = await res.json()
      setResults(data.results || [])
    } catch (err) {
      console.error('Search failed:', err)
      setResults([])
      showFeedback('Search request failed. Check local indexing status.')
    } finally {
      setIsLoading(false)
    }
  }

  const handleFileAction = async (filePath: string, action: 'open' | 'locate') => {
    try {
      const res = await fetch('/api/desktop/file-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_path: filePath, action })
      })
      const data = await res.json()
      if (data.success) {
        showFeedback(action === 'locate' ? 'Highlighted in Windows File Explorer' : 'Opening document in default application...')
      } else {
        showFeedback(data.error || 'Could not perform file action')
      }
    } catch (e) {
      showFeedback(`Could not execute action on ${filePath}`)
    }
  }

  return (
    <div className="relative min-h-full p-4 sm:p-6 md:p-10 flex flex-col justify-between max-w-5xl mx-auto w-full animate-fade-in">
      {/* Toast Notification */}
      {feedbackMsg && (
        <div className="fixed top-6 right-8 z-50 bg-[#171717] dark:bg-[#F5F3EF] text-white dark:text-[#171717] px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center space-x-2 animate-fade-in">
          <CheckCircle2 size={15} className="text-[#E87516]" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {/* Main Container */}
      <div className="w-full">
        {/* Hero Section */}
        <div className="relative mb-6 pt-2">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-xl z-10">
              <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] leading-[1.12] font-heading">
                Find Any File <br />
                <span className="text-[#171717] dark:text-[#F5F3EF]">on Your PC</span>
              </h1>
              <p className="mt-3 text-[#5C574F] dark:text-[#A39E93] text-sm sm:text-base font-normal">
                Search by what your files contain, not just what they're called.
              </p>
            </div>

            {/* Top Right Desk Illustration */}
            <div className="hidden md:flex items-center space-x-2 opacity-95 shrink-0 select-none pointer-events-none">
              <DeskFolderIllustration className="w-40 h-32 drop-shadow-sm" />
              <PottedPlantIllustration className="w-28 h-32 -ml-8 drop-shadow-sm" />
            </div>
          </div>

          {/* Large Search Bar */}
          <div className="mt-6 relative z-20">
            <form 
              onSubmit={(e) => {
                e.preventDefault()
                handleSearch()
              }}
              className="relative flex items-center rounded-2xl bg-white dark:bg-[#1E1D1B] border border-[#E5DFD5] dark:border-[#33312E] shadow-xs hover:border-[#D5CDBD] dark:hover:border-[#45423E] hover:shadow-md transition-all p-1.5"
            >
              <div className="pl-3 sm:pl-4 text-[#8C867E]">
                <SearchIcon size={20} />
              </div>
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search documents by content, meaning, or keywords..."
                className="w-full px-3 py-3 bg-transparent text-[#171717] dark:text-[#F5F3EF] placeholder-[#8C867E] text-sm sm:text-base font-normal focus:outline-none"
              />
              <button
                type="submit"
                disabled={isLoading}
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white flex items-center justify-center transition-all active:scale-95 disabled:opacity-50 shrink-0 shadow-xs"
                aria-label="Search"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <ArrowRight size={20} />
                )}
              </button>
            </form>
          </div>

          {/* Indexed Status & Search Mode Selector */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-3 text-xs text-[#5C574F] dark:text-[#A39E93]">
              {indexedCount !== null && (
                <span>
                  <strong className="text-[#171717] dark:text-[#F5F3EF]">{indexedCount}</strong> indexed {indexedCount === 1 ? 'document' : 'documents'}
                </span>
              )}
              {indexedCount !== null && indexedCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleSearch('', true)}
                  className="text-[#E87516] hover:underline font-semibold"
                >
                  Browse All Indexed
                </button>
              )}
            </div>

            <div className="flex items-center space-x-1 bg-[#EAE4D9]/70 dark:bg-[#252321] p-1 rounded-xl text-xs">
              <span className="text-[#8C867E] px-2 text-[11px] font-semibold">Mode:</span>
              {(['hybrid', 'semantic', 'lexical'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setSearchMode(m)}
                  className={`px-2.5 py-1 rounded-lg capitalize font-medium transition-all ${
                    searchMode === m
                      ? 'bg-white dark:bg-[#2F2D2A] text-[#171717] dark:text-white shadow-xs font-bold'
                      : 'text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {/* Doc Type Filter Pills */}
          <div className="mt-3.5 flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
            <span className="text-[11px] font-semibold text-[#8C867E] shrink-0">Filter Type:</span>
            {[
              { id: 'all', label: 'All Files' },
              { id: 'pdf', label: 'PDF' },
              { id: 'word', label: 'Word (.docx)' },
              { id: 'slides', label: 'Slides (.pptx)' },
              { id: 'sheets', label: 'Sheets (.xlsx, .csv)' },
              { id: 'images', label: 'Images' },
              { id: 'text', label: 'Text / MD' }
            ].map(pill => (
              <button
                key={pill.id}
                type="button"
                onClick={() => {
                  setSelectedDocType(pill.id)
                  handleSearch(undefined, true, pill.id)
                }}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedDocType === pill.id
                    ? 'bg-[#FFEFE2] dark:bg-[#342416] text-[#E87516] border border-[#FADEC8] dark:border-[#4A3221] shadow-2xs'
                    : 'bg-[#FAF8F5] dark:bg-[#22201E] text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF] border border-[#EDE7DC] dark:border-[#332F2A]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* RESULTS SECTION: Shown when the user performs a search. Clean empty state otherwise */}
        {hasSearched && (
          <div className="mt-6 animate-fade-in">
            {/* Header info */}
            <div className="mb-4 flex items-center justify-between text-xs text-[#8C867E]">
              <span className="font-medium">
                {isLoading ? (
                  'Searching documents...'
                ) : (
                  <>Found <strong className="text-[#171717] dark:text-white">{results.length}</strong> {results.length === 1 ? 'result' : 'results'} for &ldquo;<span className="text-[#171717] dark:text-white">{lastExecutedQuery}</span>&rdquo;</>
                )}
              </span>
              {results.length > 0 && !isLoading && (
                <span className="text-[11px] font-medium">Ranked by {searchMode} relevance</span>
              )}
            </div>

            {/* Loading Spinner */}
            {isLoading && (
              <div className="p-12 text-center text-[#8C867E] flex flex-col items-center justify-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl">
                <div className="w-8 h-8 border-3 border-[#E87516]/30 border-t-[#E87516] rounded-full animate-spin mb-3" />
                <span className="text-xs font-medium">Searching documents...</span>
              </div>
            )}

            {/* Empty Results State */}
            {!isLoading && results.length === 0 && (
              <div className="p-12 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
                <div className="w-12 h-12 rounded-2xl bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] flex items-center justify-center mx-auto mb-3">
                  <SearchIcon size={22} />
                </div>
                <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">No matching documents found</h3>
                <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93] max-w-sm mx-auto">
                  Try searching with different terms or indexing additional folders.
                </p>
              </div>
            )}

            {/* Results List */}
            {!isLoading && results.length > 0 && (
              <div className="space-y-4">
                {results.map((doc) => {
                  const exp = doc.explanation || {}
                  const reasons = exp.reasons || []
                  const ext = (doc.extension || '').replace('.', '').toUpperCase()
                  const matchScore = Math.round(doc.score ?? doc.match_score ?? 0)

                  return (
                    <div 
                      key={doc.id}
                      className="bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-4 sm:p-5 hover:border-[#D5CDBD] dark:hover:border-[#423F3A] transition-all card-shadow card-shadow-hover"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start space-x-3.5">
                          <span className="px-2.5 py-1 rounded-lg bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] font-bold text-[11px] tracking-wider uppercase border border-[#FADEC8] dark:border-[#4A3221] shrink-0">
                            {ext || 'FILE'}
                          </span>
                          <div>
                            <h2 className="text-sm sm:text-base font-bold text-[#171717] dark:text-[#F5F3EF] leading-snug">
                              {doc.subject ? `${doc.subject} — ` : ''}{doc.document_type || doc.category || doc.filename}
                            </h2>
                            <div className="flex items-center space-x-2 mt-0.5 text-xs text-[#8C867E]">
                              <span>File:</span>
                              <strong className="font-mono text-[#5C574F] dark:text-[#C7C2B8] font-semibold">{doc.filename}</strong>
                            </div>
                          </div>
                        </div>

                        <div className={`flex items-center space-x-1.5 px-3 py-1 rounded-xl text-xs font-bold shrink-0 ${
                          matchScore >= 80 
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800' 
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                        }`}>
                          <span className="text-[11px] font-medium">Match</span>
                          <span className="text-sm font-extrabold">{matchScore}%</span>
                        </div>
                      </div>

                      {/* File Path */}
                      <div className="mt-3 px-3 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-[#22211F] font-mono text-[11px] text-[#5C574F] dark:text-[#C7C2B8] border border-[#EAE3D6] dark:border-[#2D2A26] truncate flex items-center space-x-2">
                        <Folder size={12} className="text-[#8C867E] shrink-0" />
                        <span className="truncate">{doc.path}</span>
                      </div>

                      {/* Explainability: Why It Matched */}
                      {reasons.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-[#F0EBE1] dark:border-[#2A2926] text-xs">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8C867E] block mb-1.5">
                            Why it matched
                          </span>
                          <ul className="space-y-1">
                            {reasons.map((r: string, idx: number) => (
                              <li key={idx} className="flex items-center space-x-2 text-xs text-[#5C574F] dark:text-[#C7C2B8]">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#E87516] shrink-0" />
                                <span>{r}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Actions Toolbar */}
                      <div className="mt-4 pt-3 border-t border-[#F0EBE1] dark:border-[#2A2926] flex items-center justify-end space-x-2">
                        <button
                          onClick={() => setSummaryDoc(doc)}
                          className="px-3 py-1.5 rounded-xl bg-[#FFEFE2] dark:bg-[#342416] hover:bg-[#FFE4CC] dark:hover:bg-[#45301E] border border-[#FADEC8] dark:border-[#4A3221] text-xs font-bold text-[#E87516] flex items-center space-x-1.5 transition-all shadow-2xs"
                        >
                          <Sparkles size={13} />
                          <span>AI Summary</span>
                        </button>
                        <button
                          onClick={() => setPreviewDoc(doc)}
                          className="px-3.5 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] hover:bg-[#FAF7F2] dark:hover:bg-[#252321] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white flex items-center space-x-1.5 transition-colors"
                        >
                          <Eye size={13} className="text-[#8C867E]" />
                          <span>Preview</span>
                        </button>
                        <a
                          href={`/api/download/file?id=${encodeURIComponent(doc.id || '')}&filename=${encodeURIComponent(doc.filename || '')}&path=${encodeURIComponent(doc.path || '')}&name=${encodeURIComponent(doc.suggested_filename || doc.filename)}`}
                          download={doc.suggested_filename || doc.filename}
                          className="px-3.5 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] hover:bg-[#FAF7F2] dark:hover:bg-[#252321] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white flex items-center space-x-1.5 transition-colors"
                        >
                          <Download size={13} className="text-[#8C867E]" />
                          <span>Download</span>
                        </a>
                        <button
                          onClick={() => handleFileAction(doc.path, 'open')}
                          className="px-3.5 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] hover:bg-[#FAF7F2] dark:hover:bg-[#252321] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white flex items-center space-x-1.5 transition-colors"
                        >
                          <ExternalLink size={13} className="text-[#8C867E]" />
                          <span>Open</span>
                        </button>
                        <button
                          onClick={() => handleFileAction(doc.path, 'locate')}
                          className="px-3.5 py-1.5 rounded-xl border border-[#E5DFD5] dark:border-[#383531] hover:bg-[#FAF7F2] dark:hover:bg-[#252321] text-xs font-semibold text-[#5C574F] dark:text-[#C7C2B8] hover:text-[#171717] dark:hover:text-white flex items-center space-x-1.5 transition-colors"
                        >
                          <Folder size={13} className="text-[#8C867E]" />
                          <span>Locate</span>
                        </button>
                        {onTriggerRename && (
                          <button
                            onClick={() => onTriggerRename(doc.filename)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#FFEFE2] dark:bg-[#2C2117] hover:bg-[#FADEC8] dark:hover:bg-[#3D2C1C] text-xs font-semibold text-[#E87516] flex items-center space-x-1.5 transition-colors"
                          >
                            <Edit2 size={13} />
                            <span>Rename</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Desk Illustration */}
      <div className="pt-8 flex items-end justify-between select-none pointer-events-none opacity-80">
        <BooksStackIllustration className="w-36 h-20 drop-shadow-sm" />
      </div>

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
