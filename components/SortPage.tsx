import React, { useState, useEffect, useMemo } from 'react'
import { 
  FolderTree, 
  Folder, 
  ChevronRight, 
  ChevronDown, 
  GraduationCap, 
  Wallet, 
  Award, 
  LayoutGrid, 
  Sparkles, 
  RotateCcw, 
  CheckCircle2, 
  AlertTriangle,
  FileText,
  Download,
  BookOpen,
  Briefcase,
  Image as ImageIcon,
  Scale,
  ShieldCheck,
  Eye,
  Presentation
} from 'lucide-react'
import { DocumentViewerModal } from './DocumentViewerModal'
import { DocumentSummaryModal } from './DocumentSummaryModal'

interface SortPageProps {
  session_id?: string
  uploadedFiles?: any[]
}

export function SortPage({ session_id, uploadedFiles = [] }: SortPageProps) {
  const [isApplying, setIsApplying] = useState(false)
  const [isDownloadingZip, setIsDownloadingZip] = useState(false)
  const [previewDoc, setPreviewDoc] = useState<any | null>(null)
  const [summaryDoc, setSummaryDoc] = useState<any | null>(null)
  const [selectedDocType, setSelectedDocType] = useState<string>('all')
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    'root': true,
    'Books & Literature': true,
    'Presentations': true,
    'Identity & Personal': true,
    'Certificates': true,
    'Professional': true,
    'Academic': true,
    'Financial': true,
    'Visual Assets': true,
    'Media & Visuals': true,
    'Media': true,
    'Legal': true,
    'Other': true
  })
  const [notification, setNotification] = useState<string | null>(null)
  const [serverPlan, setServerPlan] = useState<any | null>(null)

  const fetchSortPlan = async () => {
    try {
      const qs = session_id ? `?session_id=${encodeURIComponent(session_id)}` : ''
      const res = await fetch(`/api/sort/preview${qs}`)
      if (res.ok) {
        setServerPlan(await res.json())
      }
    } catch (e) {
      console.error('Failed to fetch sort plan:', e)
    }
  }

  useEffect(() => {
    if (!uploadedFiles || uploadedFiles.length === 0) {
      fetchSortPlan()
    }
  }, [uploadedFiles, session_id])

  // Filter helper for doc types
  const filterByDocType = (doc: any, filterType: string) => {
    if (filterType === 'all') return true
    const ext = (doc.extension || (doc.filename?.includes('.') ? '.' + doc.filename.split('.').pop() : '')).toLowerCase()
    if (filterType === 'pdf') return ext === '.pdf'
    if (filterType === 'word') return ['.docx', '.doc'].includes(ext)
    if (filterType === 'slides') return ['.pptx', '.ppt'].includes(ext)
    if (filterType === 'sheets') return ['.xlsx', '.xls', '.csv'].includes(ext)
    if (filterType === 'images') return ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)
    if (filterType === 'text') return ['.txt', '.md'].includes(ext)
    return true
  }

  // Dynamically compute the folder taxonomy from uploadedFiles OR Desktop backend /api/sort/preview
  const plan = useMemo(() => {
    if ((!uploadedFiles || uploadedFiles.length === 0) && serverPlan) {
      if (selectedDocType === 'all') {
        return {
          total_files: serverPlan.total_files || 0,
          folder_counts: serverPlan.folder_counts || {},
          tree_preview: serverPlan.tree_preview || [],
          planned_moves: serverPlan.planned_moves || []
        }
      }

      // Filter serverPlan by selected doc type
      let filteredTotal = 0
      const filteredCounts: Record<string, number> = {}
      const filteredTree = (serverPlan.tree_preview || []).map((cat: any) => {
        const filteredSubs = (cat.subcategories || []).map((sub: any) => {
          const files = (sub.files || []).filter((f: any) => filterByDocType(f, selectedDocType))
          return { ...sub, count: files.length, files }
        }).filter((sub: any) => sub.count > 0)

        const catCount = filteredSubs.reduce((acc: number, s: any) => acc + s.count, 0)
        filteredCounts[cat.name] = catCount
        filteredTotal += catCount
        return { ...cat, count: catCount, subcategories: filteredSubs }
      }).filter((cat: any) => cat.count > 0)

      return {
        total_files: filteredTotal,
        folder_counts: filteredCounts,
        tree_preview: filteredTree,
        planned_moves: serverPlan.planned_moves || []
      }
    }

    let docs = uploadedFiles || []
    if (selectedDocType !== 'all') {
      docs = docs.filter(d => filterByDocType(d, selectedDocType))
    }

    const categoryTree: Record<string, { name: string; count: number; subcategories: Record<string, any> }> = {}
    const folderCounts: Record<string, number> = {}

    docs.forEach(doc => {
      const cat = doc.category || 'Other'
      const subcat = doc.subcategory || 'General Documents'

      folderCounts[cat] = (folderCounts[cat] || 0) + 1

      if (!categoryTree[cat]) {
        categoryTree[cat] = {
          name: cat,
          count: 0,
          subcategories: {}
        }
      }
      categoryTree[cat].count++

      if (!categoryTree[cat].subcategories[subcat]) {
        categoryTree[cat].subcategories[subcat] = {
          name: subcat,
          count: 0,
          files: []
        }
      }
      categoryTree[cat].subcategories[subcat].count++
      categoryTree[cat].subcategories[subcat].files.push(doc)
    })

    const treePreview = Object.values(categoryTree).map(cat => ({
      name: cat.name,
      count: cat.count,
      subcategories: Object.values(cat.subcategories)
    }))

    return {
      total_files: docs.length,
      folder_counts: folderCounts,
      tree_preview: treePreview
    }
  }, [uploadedFiles, serverPlan, selectedDocType])

  const toggleNode = (nodeName: string) => {
    setExpandedNodes(prev => ({
      ...prev,
      [nodeName]: !prev[nodeName]
    }))
  }

  const handleDownloadZip = async () => {
    if (plan.total_files === 0) return
    setIsDownloadingZip(true)
    try {
      const res = await fetch('/api/download/zip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'sorted', session_id })
      })
      if (!res.ok) throw new Error('ZIP failed')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'DocMind_Organized_Folders.zip'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
      setNotification('Downloaded organized directory structure as ZIP!')
      setTimeout(() => setNotification(null), 4000)
    } catch (e) {
      setNotification('Could not download organized folders ZIP.')
      setTimeout(() => setNotification(null), 4000)
    } finally {
      setIsDownloadingZip(false)
    }
  }

  const getCategoryIcon = (catName: string) => {
    switch (catName.toLowerCase()) {
      case 'books & literature': return <BookOpen size={16} className="text-purple-600 dark:text-purple-400" />
      case 'presentations': return <Presentation size={16} className="text-rose-600 dark:text-rose-400" />
      case 'identity & personal': return <ShieldCheck size={16} className="text-blue-600 dark:text-blue-400" />
      case 'academic': return <GraduationCap size={16} className="text-[#E87516]" />
      case 'financial': return <Wallet size={16} className="text-emerald-600 dark:text-emerald-400" />
      case 'certificates': return <Award size={16} className="text-amber-600 dark:text-amber-400" />
      case 'professional': return <Briefcase size={16} className="text-indigo-600 dark:text-indigo-400" />
      case 'media & visuals': return <ImageIcon size={16} className="text-cyan-600 dark:text-cyan-400" />
      case 'legal': return <Scale size={16} className="text-stone-600 dark:text-stone-400" />
      default: return <LayoutGrid size={16} className="text-[#8C867E]" />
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F3EF] font-heading">
            Sort Into Document Types
          </h1>
          <p className="mt-1 text-[#5C574F] dark:text-[#A39E93] text-xs sm:text-sm">
            Organize your uploaded files into meaningful category folders automatically based on content. Click any file to view.
          </p>
        </div>
      </div>

      {plan.total_files === 0 ? (
        <div className="p-14 text-center bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl shadow-xs">
          <FolderTree size={36} className="mx-auto text-[#8C867E] mb-3" />
          <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F3EF]">No files uploaded yet</h3>
          <p className="mt-1 text-xs text-[#5C574F] dark:text-[#A39E93]">
            Upload files in the Upload section to preview their organized folder taxonomy.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Detected Structure (Preview) Tree */}
          <div className="lg:col-span-7 bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-5 sm:p-6 card-shadow">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-bold text-[#171717] dark:text-[#F5F3EF]">
                Detected Structure (Preview)
              </h2>
              {/* Doc Type Filters */}
              <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'pdf', label: 'PDF' },
                  { id: 'word', label: 'Word' },
                  { id: 'slides', label: 'Slides' },
                  { id: 'sheets', label: 'Sheets' },
                  { id: 'images', label: 'Images' }
                ].map(pill => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setSelectedDocType(pill.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      selectedDocType === pill.id
                        ? 'bg-[#FFEFE2] dark:bg-[#342416] text-[#E87516] border border-[#FADEC8] dark:border-[#4A3221]'
                        : 'bg-[#FAF8F5] dark:bg-[#252321] text-[#5C574F] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-[#F5F3EF]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Tree Root */}
            <div className="space-y-2 font-sans text-xs">
              <div 
                onClick={() => toggleNode('root')}
                className="flex items-center space-x-2 py-1.5 px-2 rounded-lg hover:bg-[#FAF8F5] dark:hover:bg-[#252321] cursor-pointer font-bold text-[#171717] dark:text-[#F5F3EF]"
              >
                {expandedNodes['root'] ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <Folder size={17} className="text-[#E87516] fill-[#E87516]/20" />
                <span>Uploaded Files ({plan.total_files})</span>
              </div>

              {expandedNodes['root'] && (
                <div className="pl-6 border-l border-[#EBE5DA] dark:border-[#2C2A27] ml-4 space-y-2 mt-1">
                  {plan.tree_preview.map((cat: any) => {
                    const isCatOpen = expandedNodes[cat.name] !== false
                    return (
                      <div key={cat.name} className="space-y-1">
                        <div 
                          onClick={() => toggleNode(cat.name)}
                          className="flex items-center space-x-2 py-1 px-2 rounded-lg hover:bg-[#FAF8F5] dark:hover:bg-[#252321] cursor-pointer font-semibold text-[#171717] dark:text-[#F5F3EF]"
                        >
                          {isCatOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          {getCategoryIcon(cat.name)}
                          <span>{cat.name} ({cat.count})</span>
                        </div>

                        {isCatOpen && (
                          <div className="pl-6 border-l border-[#EBE5DA] dark:border-[#2C2A27] ml-3.5 space-y-1 mt-1">
                            {cat.subcategories.map((sub: any) => (
                              <div key={sub.name} className="space-y-0.5">
                                <div className="flex items-center space-x-2 py-1 px-2 text-[#5C574F] dark:text-[#C7C2B8] font-medium">
                                  <Folder size={14} className="text-[#C2BCB0] dark:text-[#524E48]" />
                                  <span>{sub.name} ({sub.count})</span>
                                </div>
                                <div className="pl-6 space-y-0.5">
                                  {sub.files.map((f: any) => (
                                    <div 
                                      key={f.id || f.filename} 
                                      className="flex items-center justify-between py-1 px-2 rounded hover:bg-[#FAF8F5] dark:hover:bg-[#252321] text-[11px] font-mono text-[#8C867E] dark:text-[#A39E93] truncate group transition-colors"
                                    >
                                      <div 
                                        onClick={() => setPreviewDoc(f)}
                                        className="flex items-center space-x-1.5 truncate cursor-pointer flex-1"
                                      >
                                        <FileText size={12} className="text-[#B5AFA4] dark:text-[#615C54] group-hover:text-[#E87516] shrink-0" />
                                        <span className="truncate group-hover:underline group-hover:text-[#171717] dark:group-hover:text-[#F5F3EF]">{f.filename}</span>
                                      </div>
                                      <div className="flex items-center space-x-1.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity ml-2">
                                        <button
                                          type="button"
                                          onClick={() => setSummaryDoc(f)}
                                          className="p-1 rounded hover:bg-[#FFEFE2] dark:hover:bg-[#342416] text-[#E87516]"
                                          title="AI Summary"
                                        >
                                          <Sparkles size={12} />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setPreviewDoc(f)}
                                          className="p-1 rounded hover:bg-[#FAF5EE] dark:hover:bg-[#2F2C29] text-[#5C574F] dark:text-[#C7C2B8]"
                                          title="View Document"
                                        >
                                          <Eye size={12} />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Sort Summary & ZIP Download */}
          <div className="lg:col-span-5 bg-white dark:bg-[#1C1B1A] border border-[#EDE7DC] dark:border-[#2D2B28] rounded-2xl p-6 card-shadow space-y-6">
            <div>
              <div className="flex items-center space-x-2 text-xs font-bold text-[#E87516] mb-2 uppercase tracking-wider">
                <FolderTree size={16} />
                <span>Sort Summary</span>
              </div>
              <h3 className="text-3xl font-extrabold text-[#171717] dark:text-[#F5F3EF] font-heading">
                {plan.total_files} files
              </h3>
              <p className="text-xs text-[#5C574F] dark:text-[#A39E93] mt-1">
                Organized into {Object.keys(plan.folder_counts).length} categories by content understanding
              </p>
            </div>

            {/* Folder count rows */}
            <div className="divide-y divide-[#F0EBE1] dark:divide-[#2A2926] pt-2">
              {Object.entries(plan.folder_counts).map(([catName, count]) => (
                <div key={catName} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="flex items-center space-x-2.5">
                    {getCategoryIcon(catName)}
                    <span className="font-semibold text-[#171717] dark:text-[#F5F3EF]">{catName}</span>
                  </div>
                  <span className="font-bold text-[#5C574F] dark:text-[#C7C2B8]">{String(count)} files</span>
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2">
              <button
                onClick={handleDownloadZip}
                disabled={isDownloadingZip || plan.total_files === 0}
                className="w-full py-3.5 rounded-xl bg-[#E87516] hover:bg-[#D36710] text-white text-xs font-bold shadow-md hover:shadow-lg transition-all active:scale-98 disabled:opacity-40 flex items-center justify-center space-x-2"
              >
                <Download size={16} />
                <span>{isDownloadingZip ? 'Zipping...' : 'Download Organized Folders (.zip)'}</span>
              </button>

              <p className="text-[11px] text-[#8C867E] dark:text-[#A39E93] text-center">
                Creates an organized archive with category folders based on detected document types.
              </p>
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
