import fs from 'fs'
import path from 'path'
import os from 'os'

const UPLOADS_DIR = path.join(os.tmpdir(), 'docmind_uploads')

// Ensure uploads directory exists
try {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true })
  }
} catch (e) {
  console.warn('Could not initialize docmind_uploads dir:', e)
}

/**
 * Persist an uploaded binary file (PDF, video, image, docx, etc.) to the local temp store.
 * Returns the absolute path where the file is safely stored.
 */
export function saveUploadedFile(sessionId: string, docId: number | string, filename: string, buffer: Buffer): string {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true })
    }
    const safeStem = filename.replace(/[^a-zA-Z0-9_\-\.]/g, '_')
    const uniqueName = `${sessionId}_${docId}_${safeStem}`
    const fullPath = path.join(UPLOADS_DIR, uniqueName)
    fs.writeFileSync(fullPath, buffer)
    return fullPath
  } catch (err) {
    console.warn(`Failed to write file ${filename} to disk store:`, err)
    return ''
  }
}

/**
 * Read the file buffer from disk if it exists.
 */
export function readUploadedFile(filePath: string): Buffer | null {
  try {
    if (filePath && fs.existsSync(filePath)) {
      return fs.readFileSync(filePath)
    }
  } catch (e) {
    console.warn(`Could not read file from path ${filePath}:`, e)
  }
  return null
}

/**
 * Check if a file exists on disk.
 */
export function fileExistsOnDisk(filePath?: string): boolean {
  if (!filePath) return false
  try {
    return fs.existsSync(filePath)
  } catch {
    return false
  }
}

/**
 * Find an uploaded file in the local temp directory even if in-memory session was cleared
 */
export function findUploadedFileOnDisk(idParam?: string | null, filenameParam?: string | null): string | null {
  try {
    if (!fs.existsSync(UPLOADS_DIR)) return null
    const files = fs.readdirSync(UPLOADS_DIR)
    
    if (idParam) {
      const match = files.find(f => f.includes(`_${idParam}_`))
      if (match) return path.join(UPLOADS_DIR, match)
    }

    if (filenameParam) {
      const safeStem = filenameParam.replace(/[^a-zA-Z0-9_\-\.]/g, '_')
      const match = files.find(f => f.endsWith(`_${safeStem}`) || f === safeStem)
      if (match) return path.join(UPLOADS_DIR, match)
    }
  } catch (err) {
    console.warn('Error finding file on disk in temp store:', err)
  }
  return null
}
