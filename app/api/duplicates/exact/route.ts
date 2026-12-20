import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const sessionId = searchParams.get('session_id')

  let docs = sessionId ? getSessionDocs(sessionId) : []
  if (docs.length === 0) {
    sessions.forEach(dList => docs.push(...dList))
  }

  // Group by SHA-256 hash
  const hashMap = new Map<string, typeof docs>()
  docs.forEach(doc => {
    const list = hashMap.get(doc.sha256_hash) || []
    list.push(doc)
    hashMap.set(doc.sha256_hash, list)
  })

  const groups: any[] = []
  let totalDuplicateFiles = 0
  let totalRecoverableBytes = 0

  hashMap.forEach((groupDocs, hash) => {
    if (groupDocs.length > 1) {
      const copyCount = groupDocs.length
      const recoverableBytes = (copyCount - 1) * groupDocs[0].size_bytes
      totalDuplicateFiles += copyCount - 1
      totalRecoverableBytes += recoverableBytes

      groups.push({
        hash,
        copy_count: copyCount,
        file_size_bytes: groupDocs[0].size_bytes,
        recoverable_bytes: recoverableBytes,
        recoverable_mb: parseFloat((recoverableBytes / (1024 * 1024)).toFixed(2)),
        files: groupDocs.map((f, idx) => ({
          path: f.filename,
          filename: f.filename,
          is_original: idx === 0,
          created_at: f.uploaded_at
        }))
      })
    }
  })

  return NextResponse.json({
    groups_count: groups.length,
    total_duplicate_files: totalDuplicateFiles,
    total_recoverable_bytes: totalRecoverableBytes,
    total_recoverable_mb: parseFloat((totalRecoverableBytes / (1024 * 1024)).toFixed(2)),
    groups
  })
}
