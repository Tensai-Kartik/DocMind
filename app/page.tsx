'use client'

import React, { useState, useEffect } from 'react'
import { Sidebar, NavTab } from '../components/Sidebar'
import { UploadPage } from '../components/UploadPage'
import { SearchPage } from '../components/SearchPage'
import { DownloadAppWindow } from '../components/DownloadAppWindow'
import { RenamePage } from '../components/RenamePage'
import { DuplicatesPage } from '../components/DuplicatesPage'
import { SortPage } from '../components/SortPage'
import { SummarizerPage } from '../components/SummarizerPage'
import { SettingsPage } from '../components/SettingsPage'
import { 
  UploadCloud, 
  Search, 
  Edit3, 
  Copy, 
  FolderTree, 
  Sparkles,
  Settings 
} from 'lucide-react'

export default function Home() {
  const [mounted, setMounted] = useState(false)
  const [currentTab, setCurrentTab] = useState<NavTab>('upload')
  const [isLocalMode, setIsLocalMode] = useState(false)
  const [sessionId, setSessionId] = useState('web_session_default')
  const [focusedRenameFilename, setFocusedRenameFilename] = useState<string | undefined>(undefined)
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([])

  useEffect(() => {
    setMounted(true)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      const modeParam = params.get('mode')
      if (modeParam === 'desktop') {
        setIsLocalMode(true)
        setCurrentTab('search')
      } else {
        setIsLocalMode(false)
        setCurrentTab('upload')
      }

      // Generate or retrieve session id for temporary web processing
      const existingSid = sessionStorage.getItem('docmind_session_id')
      if (existingSid) {
        setSessionId(existingSid)
      } else {
        const newSid = 'sess_' + Math.random().toString(36).substring(2, 10)
        sessionStorage.setItem('docmind_session_id', newSid)
        setSessionId(newSid)
      }
    }
  }, [])

  const handleTriggerRename = (filename: string) => {
    setFocusedRenameFilename(filename)
    setCurrentTab('rename')
  }

  const handleNavigateFromUpload = (tab: 'rename' | 'duplicates' | 'sort') => {
    setCurrentTab(tab)
  }

  // Mobile navigation items
  const mobileNavItems = isLocalMode
    ? [
        { id: 'search', label: 'Search', icon: Search },
        { id: 'rename', label: 'Rename', icon: Edit3 },
        { id: 'duplicates', label: 'Duplicates', icon: Copy },
        { id: 'sort', label: 'Sort', icon: FolderTree },
        { id: 'summary', label: 'Summary', icon: Sparkles },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]
    : [
        { id: 'upload', label: 'Upload', icon: UploadCloud },
        { id: 'search', label: 'Search', icon: Search },
        { id: 'rename', label: 'Rename', icon: Edit3 },
        { id: 'duplicates', label: 'Duplicates', icon: Copy },
        { id: 'sort', label: 'Sort', icon: FolderTree },
        { id: 'summary', label: 'Summary', icon: Sparkles },
        { id: 'settings', label: 'Settings', icon: Settings },
      ]

  return (
    <div className="h-screen w-screen max-h-screen overflow-hidden flex bg-white dark:bg-[#141413] text-[#171717] dark:text-[#F5F3EF]">
      {/* 
        Sidebar: Permanent and static on desktop, bottom navigation on mobile
      */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        isLocalMode={isLocalMode}
      />

      {/* 
        Main Viewport: The ONLY scrollable region in the application.
      */}
      <main className="flex-1 h-screen max-h-screen overflow-y-auto overflow-x-hidden bg-white dark:bg-[#141413] relative scroll-smooth pb-16 md:pb-0">
        {/* 0. UPLOAD SECTION (Web UI Home Screen) */}
        {!isLocalMode && (
          <div className={currentTab === 'upload' ? 'block' : 'hidden'}>
            <UploadPage 
              session_id={sessionId} 
              uploadedFiles={uploadedFiles}
              onFilesUploaded={(newDocs) => setUploadedFiles(prev => [...prev, ...newDocs])}
              onRemoveDoc={(docId) => setUploadedFiles(prev => prev.filter(d => d.id !== docId))}
              onCompleteUpload={() => setCurrentTab('search')}
              onNavigateTab={handleNavigateFromUpload}
            />
          </div>
        )}

        {/* 1. SEARCH SECTION */}
        <div className={currentTab === 'search' ? 'block' : 'hidden'}>
          {isLocalMode ? (
            <SearchPage onTriggerRename={handleTriggerRename} />
          ) : (
            <DownloadAppWindow onSimulateLocalMode={() => {
              setIsLocalMode(true)
              setCurrentTab('search')
            }} />
          )}
        </div>

        {/* 2. RENAME SECTION */}
        <div className={currentTab === 'rename' ? 'block' : 'hidden'}>
          <RenamePage 
            session_id={!isLocalMode ? sessionId : undefined} 
            initialFocusFilename={focusedRenameFilename} 
            uploadedFiles={uploadedFiles}
            onUpdateFiles={setUploadedFiles}
          />
        </div>

        {/* 3. DUPLICATES SECTION */}
        <div className={currentTab === 'duplicates' ? 'block' : 'hidden'}>
          <DuplicatesPage 
            session_id={!isLocalMode ? sessionId : undefined} 
            uploadedFiles={uploadedFiles}
            onRemoveFile={(path) => setUploadedFiles(prev => prev.filter(d => d.filename !== path))}
          />
        </div>

        {/* 4. SORT SECTION */}
        <div className={currentTab === 'sort' ? 'block' : 'hidden'}>
          <SortPage 
            session_id={!isLocalMode ? sessionId : undefined} 
            uploadedFiles={uploadedFiles}
          />
        </div>

        {/* 5. SUMMARIZER SECTION */}
        <div className={currentTab === 'summary' ? 'block' : 'hidden'}>
          <SummarizerPage 
            session_id={!isLocalMode ? sessionId : undefined} 
            uploadedFiles={uploadedFiles}
            isLocalMode={isLocalMode}
          />
        </div>

        {/* 6. SETTINGS SECTION (Globally accessible, persistent) */}
        <div className={currentTab === 'settings' ? 'block' : 'hidden'}>
          <SettingsPage
            isLocalMode={isLocalMode}
            onOpenDownloadApp={() => setCurrentTab('search')}
          />
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (Phone & Tablet) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#1C1B1A]/95 border-t border-[#E8E2D6] dark:border-[#2C2B29] backdrop-blur-md px-2 py-1 flex items-center justify-around shadow-lg">
        {mobileNavItems.map((item) => {
          const Icon = item.icon
          const isActive = currentTab === item.id
          return (
            <button
              key={item.id}
              onClick={() => setCurrentTab(item.id as NavTab)}
              className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-all ${
                isActive 
                  ? 'text-[#E87516] font-bold scale-105' 
                  : 'text-[#8C867E] dark:text-[#A39E93] hover:text-[#171717] dark:hover:text-white'
              }`}
            >
              <Icon size={18} className={isActive ? 'text-[#E87516]' : ''} />
              <span className="text-[10px] mt-0.5">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
