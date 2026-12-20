import crypto from 'crypto'
import { extractDocumentEvidence, DocumentEvidence, sanitizeToken, toTitleCase, evaluateFilenameOptimality } from './evidenceExtractor'

export interface UploadedDoc {
  id: number
  session_id: string
  filename: string
  original_filename: string
  file_path?: string
  extension: string
  size_bytes: number
  sha256_hash: string
  uploaded_at: string
  text_content: string
  text_snippet: string
  document_type: string
  category: string
  subcategory: string
  subject: string
  semester: string
  academic_year: string
  organization: string
  suggested_filename: string
  rename_confidence: number
  is_already_optimal: boolean
  is_locked?: boolean
  evidence?: DocumentEvidence
  verification_rationale?: string
  detected_entities: {
    Subject: string
    Type: string
    Semester: string
    Year: string
    Keywords: string[]
  }
  buffer_base64?: string
  embedding?: number[]
}

// In-memory session store (persists across requests during runtime)
declare global {
  var __docmind_sessions: Map<string, UploadedDoc[]> | undefined
  var __docmind_sort_history: Array<{ batch_id: string; timestamp: string; moves: any[] }> | undefined
}

if (!global.__docmind_sessions) {
  global.__docmind_sessions = new Map()
}

if (!global.__docmind_sort_history) {
  global.__docmind_sort_history = []
}

export const sessions = global.__docmind_sessions
export const sortHistory = global.__docmind_sort_history

export function getSessionDocs(sessionId?: string): UploadedDoc[] {
  if (sessionId && sessions.has(sessionId)) {
    return sessions.get(sessionId)!
  }
  const all: UploadedDoc[] = []
  sessions.forEach(docs => all.push(...docs))
  return all
}

export function addSessionDoc(sessionId: string, doc: UploadedDoc) {
  const current = sessions.get(sessionId) || []
  const filtered = current.filter(d => d.filename !== doc.filename)
  filtered.push(doc)
  sessions.set(sessionId, filtered)
}

export function removeSessionDoc(sessionId: string, docId: number) {
  const current = sessions.get(sessionId) || []
  const updated = current.filter(d => d.id !== docId)
  sessions.set(sessionId, updated)
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

// Clean and sanitize string for filenames
export function sanitizeName(name: string): string {
  return sanitizeToken(name)
}

/**
 * Checks if a filename is poorly named, raw, cryptic, or needs intelligent standardization.
 */
export function isPoorlyNamed(filename: string): boolean {
  const baseFilename = filename.split(/[/\\]/).pop() || filename
  const stem = baseFilename.replace(/\.[^/.]+$/, '').trim()
  const lower = stem.toLowerCase()

  // 1. WhatsApp photos and raw phone exports
  if (/whatsapp\s*(?:image|video|doc|audio)/i.test(lower)) {
    return true
  }

  // 2. Automated web screencaptures and screenshots
  if (/^(?:screencapture|screenshot|screen_capture)[_\s\-\d\.]*/i.test(lower) || lower.includes('screencapture-')) {
    return true
  }

  // 3. Generic image/photo prefixes
  if (/^(?:images?|imgs?|photos?|pics?|pictures?|dsc|pxl|vid|cam)[_\s\-\d\.]*$/i.test(lower)) {
    return true
  }

  // 4. Generic system prefixes: doc, scan, file, download, untitled, temp
  if (/^(?:doc|document|scan|file|download|new_doc|untitled|temp|tmp|item)\d*$/i.test(lower)) {
    return true
  }

  // 5. Versioning junk keywords: main final, draft final, copy, locked, v1, v2
  if (/\b(?:main\s*final|draft\s*final|final\s*new|locked|copy\d*|draft\d*|temp\d*|untitled\d*)\b/i.test(lower)) {
    return true
  }

  // Suffix ending in _final, -final, _main, _copy, _v2
  if (/(_|\s|-)(?:final|main|copy|draft|new|v\d+|_v\d+)$/i.test(lower)) {
    return true
  }

  // 6. Misspellings of key documents (e.g. "Adhar locked")
  if (/\b(?:adhar|aadhar)\s+(?:locked|copy|scan|doc)\b/i.test(lower)) {
    return true
  }

  // 7. Pure digits, timestamps, or hex hashes (e.g. 1794674456343, 943b360e, 893120)
  if (/^[0-9a-f]{6,}$/i.test(lower) || /^\d+$/.test(lower)) {
    return true
  }

  // 8. Less than 4 alphabetic letters total
  const lettersOnly = lower.replace(/[^a-z]/g, '')
  if (lettersOnly.length < 4) {
    return true
  }

  // 9. All lowercase single mashed word without separators (e.g. harrypotter, login, docment)
  if (!/[_\s\-]/.test(stem) && stem === stem.toLowerCase() && stem.length >= 5) {
    return true
  }

  // 10. Truncated abbreviations (e.g. "Parent Regis", "doc spec")
  if (/\b(?:regis|admin|spec|rec)\b/i.test(lower)) {
    return true
  }

  return false
}

/**
 * Multi-Signal Evidence-Based Document Classifier & Renamer
 * 
 * Flow:
 * Level 0: Check if given name is already sufficient and correct -> Preserve it.
 * Level 1: Document Cover Page / Top Heading Analysis (Question papers, Project Reports, Presentations).
 * Level 2: Entity & Structural Signals (Candidate names on Resumes, Brands on Logos).
 */
export function analyzeDocumentContent(
  filename: string, 
  extractedText: string,
  extraMeta?: { pageCount?: number; pptxTitle?: string; pptxSubtitle?: string; pdfTitle?: string; pdfAuthor?: string; aspectRatio?: number }
) {
  const baseFilename = filename.split(/[/\\]/).pop() || filename
  const ext = baseFilename.includes('.') ? '.' + baseFilename.split('.').pop()!.toLowerCase() : ''
  const nameStem = baseFilename.replace(/\.[^/.]+$/, '').trim()
  const lowerName = nameStem.toLowerCase()

  // Step 1: Extract Multi-Signal Evidence (Cover Page, Headings, Structures, Entities, Roles, PYQ Nomenclature)
  const evidence = extractDocumentEvidence(filename, extractedText, extraMeta)

  let topCategory = 'Other'
  let subcategory = 'General Documents'
  let docType = 'Document'
  let subject = evidence.subjectOrTopic || nameStem
  let organization = evidence.organization || '—'
  let suggestedName = baseFilename
  let isAlreadyOptimal = false

  // Step 2: Map Structured Evidence to Taxonomy and Grounded Canonical Nomenclature
  switch (evidence.documentStructure) {
    case 'book': {
      topCategory = 'Books & Literature'
      subcategory = 'Novels & Fiction'
      docType = 'Book / Novel'
      subject = evidence.title || 'Novel Series'
      suggestedName = lowerName.includes('potter') || nameStem.length >= 6
        ? baseFilename
        : sanitizeToken(evidence.title || 'Book_Collection') + ext
      break
    }

    case 'question_paper': {
      topCategory = 'Academic'
      const isBank = evidence.examType === 'Question_Bank'
      subcategory = isBank ? 'Question Banks' : 'Question Papers'
      docType = isBank ? 'Question Bank' : (evidence.examType === 'Mid_Sem' ? 'Mid-Sem Question Paper' : 'Question Paper')
      subject = evidence.subjectOrTopic || (isBank ? 'Question Bank' : 'Question Paper')

      // Canonical PYQ Nomenclature:
      // {Subject}_{SemN}_{Winter/Summer}_{Regular/Supplementary}_{Year}_{Mid_Sem_}Question_Paper.ext
      const qpTokens: string[] = []
      if (evidence.subjectOrTopic && evidence.subjectOrTopic !== 'Academic_Subject') {
        qpTokens.push(sanitizeToken(evidence.subjectOrTopic))
      }
      if (evidence.academicSemester) {
        qpTokens.push(`Sem${evidence.academicSemester}`)
      }
      if (evidence.examSeason) {
        qpTokens.push(sanitizeToken(evidence.examSeason))
      }
      if (evidence.examMode) {
        qpTokens.push(sanitizeToken(evidence.examMode))
      }
      if (evidence.academicYear) {
        qpTokens.push(evidence.academicYear)
      }
      if (evidence.examType === 'Mid_Sem') {
        qpTokens.push('Mid_Sem')
      }
      qpTokens.push(isBank ? 'Question_Bank' : 'Question_Paper')

      const uniqueQpTokens = Array.from(new Set(qpTokens.filter(Boolean)))
      suggestedName = uniqueQpTokens.join('_') + ext
      break
    }

    case 'report': {
      topCategory = 'Academic'
      subcategory = 'Project Reports'
      docType = 'Project Report'
      subject = evidence.subjectOrTopic || evidence.title || 'Project Report'
      const titleClean = sanitizeToken(evidence.subjectOrTopic || 'Project')
      suggestedName = `${titleClean}_Project_Report${ext}`
      break
    }

    case 'presentation': {
      topCategory = 'Professional'
      subcategory = 'Presentations'
      docType = 'Presentation'
      const brand = evidence.brandOrProject || 'Project'
      const topic = evidence.subjectOrTopic || 'Overview'
      subject = `${brand} Presentation`

      const presTokens = [sanitizeToken(brand)]
      if (topic && topic.toLowerCase() !== brand.toLowerCase() && topic.toLowerCase() !== 'presentation') {
        presTokens.push(sanitizeToken(topic))
      }
      presTokens.push('Presentation')
      suggestedName = presTokens.join('_') + ext
      break
    }

    case 'offer_letter': {
      topCategory = 'Professional'
      subcategory = 'Offer Letters'
      docType = 'Offer Letter'
      const org = evidence.organization || 'Company'
      const cand = evidence.personName && evidence.personName !== 'Candidate' ? evidence.personName : ''
      subject = `${org} Offer Letter`

      const olTokens = [sanitizeToken(org)]
      if (cand) olTokens.push(sanitizeToken(cand))
      olTokens.push('Offer_Letter')
      suggestedName = olTokens.join('_') + ext
      break
    }

    case 'resume': {
      topCategory = 'Professional'
      subcategory = 'Resumes'
      docType = 'Resume'
      const cand = evidence.personName && evidence.personName !== 'Candidate' ? evidence.personName : ''
      subject = cand ? `${cand} Resume` : 'Candidate Resume'

      const nameParts = [cand ? sanitizeToken(cand) : 'Candidate']
      if (evidence.candidateRole) {
        nameParts.push(sanitizeToken(evidence.candidateRole))
      }
      nameParts.push('Resume')
      suggestedName = nameParts.join('_') + ext
      break
    }

    case 'certificate': {
      const isIntern = evidence.title?.includes('Internship') || /internship/i.test(lowerName)
      const isBona = evidence.title?.includes('Bonafide') || /bonafide/i.test(lowerName)
      const isCaste = evidence.title?.includes('Caste') || /caste/i.test(lowerName)

      if (isIntern) {
        topCategory = 'Certificates'
        subcategory = 'Internship Certificates'
        docType = 'Internship Completion Certificate'
        subject = evidence.organization ? `${evidence.organization} Internship` : 'Internship Completion'

        const certTokens: string[] = []
        if (evidence.organization && evidence.organization !== '—') {
          certTokens.push(sanitizeToken(evidence.organization))
        }
        if (evidence.personName && sanitizeToken(evidence.personName) !== sanitizeToken(evidence.organization || '') && !['Intern', 'Candidate'].includes(evidence.personName)) {
          certTokens.push(sanitizeToken(evidence.personName))
        }
        certTokens.push('Internship_Completion_Certificate')
        const uniqueTokens = Array.from(new Set(certTokens))
        suggestedName = uniqueTokens.join('_') + ext
      } else if (isBona) {
        topCategory = 'Academic'
        subcategory = 'Bonafide Certificates'
        docType = 'Bonafide Certificate'
        subject = evidence.personName ? `${evidence.personName} Bonafide` : 'Bonafide Certificate'
        const rec = evidence.personName ? sanitizeToken(evidence.personName) : ''
        suggestedName = (rec ? `${rec}_` : '') + 'Bonafide_Certificate' + ext
      } else if (isCaste) {
        topCategory = 'Certificates'
        subcategory = 'Category Certificates'
        docType = 'Caste Certificate'
        subject = 'Caste Certificate'
        suggestedName = 'Caste_Certificate' + ext
      } else {
        topCategory = 'Certificates'
        subcategory = 'Certifications'
        docType = 'Certificate'
        suggestedName = (evidence.personName ? `${sanitizeToken(evidence.personName)}_` : '') + 'Certificate' + ext
      }
      break
    }

    case 'image_asset': {
      topCategory = 'Visual Assets'
      const brand = evidence.brandOrProject || ''

      if (evidence.visualType === 'logo') {
        subcategory = 'Logos & Branding'
        docType = 'Brand Logo'
        subject = brand ? `${brand} Logo` : 'Brand Logo'
        suggestedName = (brand ? `${sanitizeToken(brand)}_` : '') + 'Logo' + ext
      } else if (evidence.visualType === 'icon') {
        subcategory = 'App Icons'
        docType = 'App Icon'
        subject = brand ? `${brand} Icon` : 'App Icon'
        suggestedName = (brand ? `${sanitizeToken(brand)}_` : '') + 'App_Icon' + ext
      } else if (evidence.visualType === 'screenshot') {
        subcategory = 'Screenshots'
        docType = 'Screenshot'
        subject = brand ? `${brand} Screenshot` : 'Screenshot'
        if (lowerName.includes('aftn') || lowerName.includes('screencapture')) {
          suggestedName = `${brand ? sanitizeToken(brand) : 'App'}_Web_App_Screenshot${ext}`
        } else {
          suggestedName = (brand ? `${sanitizeToken(brand)}_` : '') + 'App_Screenshot' + ext
        }
      } else if (evidence.visualType === 'ui_mockup') {
        subcategory = 'UI & Web Mockups'
        docType = 'UI Design'
        subject = brand ? `${brand} Screen` : 'Screen Design'
        if (/login/i.test(lowerName)) suggestedName = 'Login_Screen_Design' + ext
        else if (/regis/i.test(lowerName)) suggestedName = 'Parent_Registration_UI' + ext
        else suggestedName = (brand ? `${sanitizeToken(brand)}_` : '') + 'Screen_Design' + ext
      } else if (evidence.visualType === 'photo') {
        subcategory = 'Photos'
        docType = 'Photo'
        subject = 'Photo'
        const dateMatch = baseFilename.toLowerCase().match(/\b(20[1-3][0-9])[-_\s]([01][0-9])[-_\s]([0-3][0-9])\b/)
        const dateStr = dateMatch ? `_${dateMatch[1]}_${dateMatch[2]}_${dateMatch[3]}` : ''
        suggestedName = `WhatsApp_Photo${dateStr}` + ext
      } else {
        subcategory = 'Graphics & Assets'
        docType = 'Graphic Asset'
        subject = 'Visual Asset'
        suggestedName = (brand ? `${sanitizeToken(brand)}_` : '') + 'Graphic_Asset' + ext
      }
      break
    }

    case 'video': {
      topCategory = 'Media'
      subcategory = 'Videos'
      docType = 'Video Recording'
      subject = 'Video Recording'
      suggestedName = /screen|demo/i.test(lowerName) ? 'Screen_Recording' + ext : 'Video_Recording' + ext
      break
    }

    case 'identity_card': {
      topCategory = 'Identity & Personal'
      subcategory = 'Government ID'
      docType = (evidence.title || 'Government ID').replace(/_/g, ' ')
      subject = docType
      suggestedName = sanitizeToken(docType) + ext
      break
    }

    case 'invoice': {
      topCategory = 'Financial'
      subcategory = /invoice/i.test(evidence.title || '') ? 'Invoices' : /fee/i.test(evidence.title || '') ? 'Fee Receipts' : 'Salary Slips'
      docType = (evidence.title || 'Invoice').replace(/_/g, ' ')
      subject = docType
      suggestedName = sanitizeToken(docType) + ext
      break
    }

    default: {
      topCategory = 'Other'
      subcategory = 'General Documents'
      docType = 'General Document'
      suggestedName = baseFilename
      break
    }
  }

  // Step 3: Anti-Deception & Conflict Check
  let isConflict = false
  if (evidence.documentStructure === 'certificate' && docType === 'Internship Completion Certificate') {
    if (!lowerName.includes('intern') || lowerName.includes('caste') || lowerName.includes('resume')) {
      isConflict = true
    }
  } else if (evidence.documentStructure === 'resume') {
    if (!lowerName.includes('resume') && !lowerName.includes('cv')) {
      isConflict = true
    }
  } else if (evidence.documentStructure === 'offer_letter') {
    if (lowerName.includes('resume') || lowerName.includes('cv')) {
      isConflict = true
    }
  }

  // Step 4: Strict Post-Extraction Optimality Evaluation
  // A filename is ONLY optimal if it is clean, non-deceptive, AND already encodes all detected metadata
  // (e.g. for PYQs: Subject + Sem + Winter/Summer + Regular/Supplementary + Year + Question_Paper)
  const isOptimalByEvidence = evaluateFilenameOptimality(baseFilename, evidence, suggestedName)
  isAlreadyOptimal = isOptimalByEvidence && !isConflict
  if (isAlreadyOptimal) {
    suggestedName = baseFilename
  }

  const finalConfidence = isAlreadyOptimal ? 98 : evidence.confidenceScore

  const extraKeywords = [docType, topCategory, subcategory, subject]
  if (evidence.academicSemester) extraKeywords.push(`Sem ${evidence.academicSemester}`)
  if (evidence.examSeason) extraKeywords.push(evidence.examSeason)
  if (evidence.examMode) extraKeywords.push(evidence.examMode.replace(/_/g, ' '))
  if (evidence.academicYear) extraKeywords.push(evidence.academicYear)

  return {
    category: topCategory,
    subcategory,
    docType,
    subject,
    semester: evidence.academicSemester || '—',
    year: evidence.academicYear || '—',
    organization,
    suggestedName,
    confidence: finalConfidence,
    isAlreadyOptimal,
    evidence,
    keywords: extraKeywords
  }
}
