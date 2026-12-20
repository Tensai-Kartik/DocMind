import React from 'react'
import { 
  UploadCloud,
  Search, 
  Edit3, 
  Copy, 
  FolderTree, 
  Sparkles,
  Settings, 
  X
} from 'lucide-react'

export type NavTab = 'upload' | 'search' | 'rename' | 'duplicates' | 'sort' | 'summary' | 'settings'

interface SidebarProps {
  currentTab: NavTab
  onSelectTab: (tab: NavTab) => void
  isMobileOpen?: boolean
  setIsMobileOpen?: (open: boolean) => void
  isLocalMode?: boolean
}

export function Sidebar({
  currentTab,
  onSelectTab,
  isLocalMode = false
}: SidebarProps) {
  // Desktop mode has Search as primary tab; Web mode has Upload as primary tab + Search showing download app prompt
  const mainNavItems = isLocalMode
    ? [
        { id: 'search', label: 'Search', icon: Search },
        { id: 'rename', label: 'Rename', icon: Edit3 },
        { id: 'duplicates', label: 'Duplicates', icon: Copy },
        { id: 'sort', label: 'Sort', icon: FolderTree },
        { id: 'summary', label: 'Summarizer', icon: Sparkles },
      ]
    : [
        { id: 'upload', label: 'Upload', icon: UploadCloud },
        { id: 'search', label: 'Search', icon: Search },
        { id: 'rename', label: 'Rename', icon: Edit3 },
        { id: 'duplicates', label: 'Duplicates', icon: Copy },
        { id: 'sort', label: 'Sort', icon: FolderTree },
        { id: 'summary', label: 'Summarizer', icon: Sparkles },
      ]

  return (
    <aside className="hidden md:flex w-[250px] h-screen max-h-screen bg-[#F4EFEA] dark:bg-[#1C1B1A] border-r border-[#E8E2D6] dark:border-[#2C2B29] flex-col justify-between p-6 select-none shrink-0">
      {/* Brand & Main Navigation */}
      <div className="flex flex-col">
        {/* Brand Header */}
        <div className="flex items-center justify-between mb-8">
          <div 
            className="flex items-center space-x-3 cursor-pointer group" 
            onClick={() => onSelectTab(isLocalMode ? 'search' : 'upload')}
          >
            <img 
              src="/logo.png" 
              alt="DocMind" 
              className="w-8 h-8 rounded-lg object-contain shadow-xs shrink-0 transition-transform duration-200 group-hover:scale-105 active:scale-95" 
            />
            <span className="font-heading font-extrabold text-lg tracking-tight text-[#171717] dark:text-[#F5F3EF] group-hover:text-[#E87516] transition-colors">
              DOCMIND
            </span>
          </div>
        </div>

        {/* Primary Nav Links */}
        <nav className="space-y-1.5">
            {mainNavItems.map((item) => {
              const Icon = item.icon
              const isActive = currentTab === item.id

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id as NavTab)
                  }}
                  className={`
                    w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-200 text-left group
                    active:scale-[0.98]
                    ${isActive 
                      ? 'bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] font-bold shadow-2xs' 
                      : 'text-[#5C574F] dark:text-[#A39E93] hover:bg-[#EAE4D9]/70 dark:hover:bg-[#262422] hover:text-[#171717] dark:hover:text-[#F5F3EF] font-medium'
                    }
                  `}
                >
                  <Icon 
                    size={18} 
                    className={`transition-all duration-200 shrink-0 ${
                      isActive 
                        ? 'text-[#E87516] scale-110' 
                        : 'text-[#8C867E] group-hover:text-[#171717] dark:group-hover:text-[#F5F3EF] group-hover:scale-105'
                    }`} 
                  />
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* Global Settings Navigation (Pinned & Always Visible at Bottom) */}
        <div className="pt-4 border-t border-[#E8E2D6] dark:border-[#2C2B29] mt-auto">
          <button
            type="button"
            onClick={() => {
              onSelectTab('settings')
            }}
            className={`
              w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-200 text-left group
              active:scale-[0.98]
              ${currentTab === 'settings'
                ? 'bg-[#FFEFE2] dark:bg-[#2C2117] text-[#E87516] font-bold shadow-2xs' 
                : 'text-[#5C574F] dark:text-[#A39E93] hover:bg-[#EAE4D9]/70 dark:hover:bg-[#262422] hover:text-[#171717] dark:hover:text-[#F5F3EF] font-medium'
              }
            `}
          >
            <Settings 
              size={18} 
              className={`transition-all duration-200 shrink-0 ${
                currentTab === 'settings' 
                  ? 'text-[#E87516] scale-110 rotate-45' 
                  : 'text-[#8C867E] group-hover:text-[#171717] dark:group-hover:text-[#F5F3EF] group-hover:rotate-45'
              }`} 
            />
            <span>Settings</span>
          </button>
        </div>
      </aside>
  )
}
