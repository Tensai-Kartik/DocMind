// In-memory sliding window rate limiter for Vercel Serverless / Next.js
// Protects the private GEMINI_API_KEY from quota exhaustion and abusive bursts

interface RateLimitRecord {
  count: number
  resetTime: number
}

const ipRequestMap = new Map<string, RateLimitRecord>()

// Cleans expired records periodically to prevent memory leaks
setInterval(() => {
  const now = Date.now()
  ipRequestMap.forEach((record, ip) => {
    if (now > record.resetTime) {
      ipRequestMap.delete(ip)
    }
  })
}, 5 * 60 * 1000)

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  resetInSeconds: number
  limit: number
}

export function checkRateLimit(
  identifier: string,
  limit: number = 60,
  windowSeconds: number = 86400 // 24-hour window by default
): RateLimitResult {
  const now = Date.now()
  const windowMs = windowSeconds * 1000
  const record = ipRequestMap.get(identifier)

  if (!record || now > record.resetTime) {
    ipRequestMap.set(identifier, {
      count: 1,
      resetTime: now + windowMs
    })
    return {
      allowed: true,
      remaining: limit - 1,
      resetInSeconds: windowSeconds,
      limit
    }
  }

  if (record.count >= limit) {
    const resetInSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000))
    return {
      allowed: false,
      remaining: 0,
      resetInSeconds,
      limit
    }
  }

  record.count += 1
  const resetInSeconds = Math.max(1, Math.ceil((record.resetTime - now) / 1000))
  return {
    allowed: true,
    remaining: limit - record.count,
    resetInSeconds,
    limit
  }
}
