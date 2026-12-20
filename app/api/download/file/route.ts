import { NextRequest, NextResponse } from 'next/server'
import { getSessionDocs, sessions } from '@/lib/sessionStore'
import { readUploadedFile, fileExistsOnDisk, findUploadedFileOnDisk } from '@/lib/fileStorage'
import path from 'path'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const idParam = searchParams.get('id')
    const filenameParam = searchParams.get('filename')
    const sessionId = searchParams.get('session_id')
    const pathParam = searchParams.get('path')
    const targetName = searchParams.get('name')
    const inline = searchParams.get('inline') === 'true'

    // Retrieve all docs across session or all sessions
    let allDocs = sessionId ? getSessionDocs(sessionId) : []
    if (allDocs.length === 0) {
      sessions.forEach(docs => allDocs.push(...docs))
    }

    // Find requested doc
    let doc = allDocs.find(d => {
      if (idParam && String(d.id) === String(idParam)) return true
      if (filenameParam && (d.filename === filenameParam || d.original_filename === filenameParam)) return true
      if (pathParam && (d.file_path === pathParam || (d as any).path === pathParam)) return true
      return false
    })

    // Fallback 1: If file path on disk was passed directly and exists
    if (!doc && pathParam && fileExistsOnDisk(pathParam)) {
      doc = {
        id: idParam || Date.now(),
        filename: path.basename(pathParam),
        file_path: pathParam,
        extension: path.extname(pathParam),
        suggested_filename: targetName || path.basename(pathParam)
      } as any
    }

    // Fallback 2: Check persistent temp uploads cache for this ID or filename
    if (!doc) {
      const cachedDiskPath = findUploadedFileOnDisk(idParam, filenameParam)
      if (cachedDiskPath && fileExistsOnDisk(cachedDiskPath)) {
        const resolvedName = filenameParam || path.basename(cachedDiskPath)
        doc = {
          id: idParam || 'cached',
          filename: resolvedName,
          file_path: cachedDiskPath,
          extension: path.extname(cachedDiskPath) || (resolvedName.includes('.') ? '.' + resolvedName.split('.').pop() : ''),
          suggested_filename: targetName || resolvedName
        } as any
      }
    }

    if (!doc) {
      return NextResponse.json({ error: 'File not found in active session or disk cache' }, { status: 404 })
    }

    const downloadFilename = targetName || doc.suggested_filename || doc.filename
    const ext = (doc.extension || (doc.filename.includes('.') ? '.' + doc.filename.split('.').pop() : '')).toLowerCase()

    let mimeType = 'application/octet-stream'
    // Media & Visuals
    if (ext === '.webm') mimeType = 'video/webm'
    else if (ext === '.mp4' || ext === '.m4v') mimeType = 'video/mp4'
    else if (ext === '.mov') mimeType = 'video/quicktime'
    else if (ext === '.mkv') mimeType = 'video/x-matroska'
    else if (ext === '.avi') mimeType = 'video/x-msvideo'
    else if (ext === '.mp3') mimeType = 'audio/mpeg'
    else if (ext === '.wav') mimeType = 'audio/wav'
    else if (ext === '.aac') mimeType = 'audio/aac'
    else if (ext === '.m4a') mimeType = 'audio/mp4'
    else if (ext === '.ogg') mimeType = 'audio/ogg'
    else if (ext === '.flac') mimeType = 'audio/flac'
    // Documents & Images
    else if (ext === '.pdf') mimeType = 'application/pdf'
    else if (ext === '.png') mimeType = 'image/png'
    else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg'
    else if (ext === '.webp') mimeType = 'image/webp'
    else if (ext === '.gif') mimeType = 'image/gif'
    else if (ext === '.svg') mimeType = 'image/svg+xml'
    else if (ext === '.txt') mimeType = 'text/plain; charset=utf-8'
    else if (ext === '.csv') mimeType = 'text/csv; charset=utf-8'
    else if (ext === '.json') mimeType = 'application/json; charset=utf-8'
    else if (ext === '.docx') mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    else if (ext === '.xlsx') mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

    // Retrieve the actual original file buffer
    let buffer: Buffer | null = null

    if (doc.file_path && fileExistsOnDisk(doc.file_path)) {
      buffer = readUploadedFile(doc.file_path)
    }

    if (!buffer && doc.buffer_base64) {
      buffer = Buffer.from(doc.buffer_base64, 'base64')
    }

    if (!buffer && doc.text_content) {
      buffer = Buffer.from(doc.text_content, 'utf-8')
    }

    if (!buffer) {
      buffer = Buffer.from(`Document content for ${doc.filename}`, 'utf-8')
    }

    const totalLength = buffer.length
    const rangeHeader = req.headers.get('range')
    const disposition = inline ? 'inline' : `attachment; filename="${encodeURIComponent(downloadFilename)}"`

    // Handle HTTP Range requests for video/audio streaming and smooth seeking
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace('bytes=', '').split('-')
      const start = parseInt(parts[0], 10)
      const end = parts[1] ? parseInt(parts[1], 10) : totalLength - 1

      if (!isNaN(start) && start >= 0 && start < totalLength && end >= start) {
        const clampedEnd = Math.min(end, totalLength - 1)
        const chunk = buffer.subarray(start, clampedEnd + 1)

        return new Response(new Uint8Array(chunk), {
          status: 206,
          headers: {
            'Content-Type': mimeType,
            'Content-Range': `bytes ${start}-${clampedEnd}/${totalLength}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': chunk.length.toString(),
            'Content-Disposition': disposition,
            'Cache-Control': 'public, max-age=3600'
          }
        })
      }
    }

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': disposition,
        'Content-Length': totalLength.toString(),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=3600'
      }
    })
  } catch (err: any) {
    console.error('File download route error:', err)
    return NextResponse.json({ error: err.message || 'Download failed' }, { status: 500 })
  }
}
