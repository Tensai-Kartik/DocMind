import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  let docs = sessionId ? getSessionDocs(sessionId) : []
  if (docs.length === 0) {
    sessions.forEach(dList => docs.push(...dList))
  }

  const categoryTree: Record<string, { name: string; count: number; subcategories: Record<string, any> }> = {}
  const folderCounts: Record<string, number> = {}
  const plannedMoves: any[] = []

  docs.forEach(doc => {
    const cat = doc.category || 'Other'
    const subcat = doc.subcategory || 'General'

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
    categoryTree[cat].subcategories[subcat].files.push({
      id: doc.id,
      filename: doc.filename,
      source_path: doc.filename,
      destination_path: `${cat}/${subcat}/${doc.filename}`
    })

    plannedMoves.push({
      doc_id: doc.id,
      source_path: doc.filename,
      target_folder: `${cat}/${subcat}`,
      destination_path: `${cat}/${subcat}/${doc.filename}`,
      category: cat,
      subcategory: subcat
    })
  })

  // Format tree for frontend
  const treePreview = Object.values(categoryTree).map(cat => ({
    name: cat.name,
    count: cat.count,
    subcategories: Object.values(cat.subcategories)
  }))

  return NextResponse.json({
    total_files: docs.length,
    folder_counts: folderCounts,
    tree_preview: treePreview,
    planned_moves: plannedMoves,
    conflicts: []
  })
}
