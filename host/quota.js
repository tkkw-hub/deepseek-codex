/**
 * Codex quota-limit detection and reset-time extraction.
 *
 * The Codex CLI reports a spent usage window as a failed turn whose message
 * ends with "try again at <clock time>".  This module keeps that parsing pure
 * so it can be unit-tested without a DSH host.
 */

const QUOTA_SIGNAL = /(usage limit|hit your usage limit|rate.?limit|too many requests|quota (?:exceeded|exhausted|reached)|try again (?:at|in)\b|额度|限额)/i

const MONTHS = {
  jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2, apr: 3, april: 3,
  may: 4, jun: 5, june: 5, jul: 6, july: 6, aug: 7, august: 7, sep: 8, sept: 8,
  september: 8, oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11,
}

/**
 * One supported reset-time shape parsed from text.
 *
 * @typedef {{ at: number, raw: string, kind: 'absolute' | 'relative' | 'fallback' }} QuotaReset
 */

function localDate(nowMs) {
  return new Date(nowMs)
}

/**
 * Parse the date prefix plus clock of strings such as "Dec 28, 6:58 PM",
 * "2026-12-27 18:58", or just "6:58 PM".  Date-less clock times are placed on
 * the current local day, or the next local day when that instant has passed.
 */
function parseClock(raw, nowMs) {
  const text = String(raw).trim().replace(/\s+/g, ' ')
  const now = localDate(nowMs)

  // Full ISO-like timestamps are unambiguous enough for Date.parse.
  if (/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(text)) {
    const parsed = Date.parse(text)
    if (Number.isFinite(parsed) && parsed > nowMs - 60_000) return parsed
  }

  const clock = /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?\b/i.exec(text)
    ?? /\b(\d{1,2})\s*(am|pm)\b/i.exec(text)
  if (clock === null) return null
  const hasMeridiem = clock[3] !== undefined
  let hour = Number(clock[1])
  const minute = clock[2] === undefined ? 0 : Number(clock[2])
  if (minute > 59) return null
  if (hasMeridiem) {
    if (hour < 1 || hour > 12) return null
    const pm = clock[3].toLowerCase() === 'pm'
    hour = (hour % 12) + (pm ? 12 : 0)
  } else if (hour > 23) {
    return null
  }

  let year = now.getFullYear()
  let month = now.getMonth()
  let day = now.getDate()
  let explicitDate = false
  let explicitYear = false

  // Month-name date ("Dec 28, 6:58 PM", "December 28 2026").
  const monthName = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:\s*,?\s*(\d{4}))?\b/.exec(text)
  if (monthName !== null && MONTHS[monthName[1].toLowerCase()] !== undefined) {
    month = MONTHS[monthName[1].toLowerCase()]
    day = Number(monthName[2])
    if (monthName[3] !== undefined) {
      year = Number(monthName[3])
      explicitYear = true
    }
    explicitDate = true
  } else {
    // Numeric date ("2026-12-28" or "12/28") when a clock is also present.
    const numeric = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(text)
      ?? /\b(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?\b/.exec(text)
    if (numeric !== null) {
      if (numeric[1].length === 4) {
        year = Number(numeric[1])
        explicitYear = true
        month = Number(numeric[2]) - 1
        day = Number(numeric[3])
      } else {
        month = Number(numeric[1]) - 1
        day = Number(numeric[2])
        if (numeric[3] !== undefined) {
          year = Number(numeric[3])
          if (year < 100) year += 2000
          explicitYear = true
        }
      }
      explicitDate = true
    }
  }

  let candidate = new Date(year, month, day, hour, minute, 0, 0)
  if (!Number.isFinite(candidate.getTime())) return null

  // Date-less clocks: the next occurrence in local time.
  if (!explicitDate) {
    candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0)
    if (candidate.getTime() <= nowMs + 5_000) {
      candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, hour, minute, 0, 0)
    }
  } else if (!explicitYear) {
    // A month/day without a year that already passed belongs to next year.
    if (month < now.getMonth() || (month === now.getMonth() && day < now.getDate())) {
      candidate = new Date(year + 1, month, day, hour, minute, 0, 0)
    } else if (candidate.getTime() <= nowMs + 5_000) {
      // Same date, clock already past: use the next day rather than a
      // year-long wait caused by a slightly stale clock reading.
      candidate = new Date(year, month, day + 1, hour, minute, 0, 0)
    }
  }
  return candidate.getTime()
}

/**
 * Parse a relative duration ("try again in 2 hours 5 minutes").
 */
function parseRelative(raw, nowMs) {
  const unitMs = { second: 1000, minute: 60_000, hour: 3_600_000, day: 86_400_000 }
  let found = false
  let total = 0
  for (const match of String(raw).matchAll(/(\d+(?:\.\d+)?)\s*(seconds?|minutes?|hours?|days?)\b/gi)) {
    const unit = match[2].toLowerCase().replace(/s$/, '')
    total += Number(match[1]) * unitMs[unit]
    found = true
  }
  return found && total > 0 ? nowMs + Math.ceil(total) : null
}

/**
 * Find a reset time in a Codex failure message.
 *
 * @param {string} text - Combined Codex failure/error text.
 * @param {number} [nowMs] - Clock used for date-less clocks.
 * @returns {QuotaReset | null} Reset instant, or null when no quota signal exists.
 */
export function detectQuotaLimit(text, nowMs = Date.now()) {
  const source = String(text ?? '')
  if (!QUOTA_SIGNAL.test(source)) return null

  const relative = /try again in\s+([^\n.]+)/i.exec(source)
  if (relative !== null) {
    const at = parseRelative(relative[1], nowMs)
    if (at !== null) return { at, raw: relative[0], kind: 'relative' }
  }

  const absolute = /try again at\s+([^\n.]+?)(?:\.\s|\n|\.$|$)/i.exec(source)
  if (absolute !== null) {
    const raw = absolute[1].trim().replace(/[.\s]+$/, '')
    const at = parseClock(raw, nowMs)
    if (at !== null) return { at, raw, kind: 'absolute' }
  }

  // Some diagnostics only include "resets at <time>".
  const resetsAt = /\bresets?(?:\s+at)?\s*[:\-]?\s*([^\n.]+?)(?:\.\s|\n|\.$|$)/i.exec(source)
  if (resetsAt !== null) {
    const raw = resetsAt[1].trim().replace(/[.\s]+$/, '')
    const at = parseClock(raw, nowMs)
    if (at !== null) return { at, raw, kind: 'absolute' }
  }

  return { at: null, raw: null, kind: 'fallback' }
}

/**
 * Describe a reset instant compactly in the machine's local time.
 */
export function formatQuotaTime(at, nowMs = Date.now()) {
  if (!Number.isFinite(at)) return '未知时间'
  const date = new Date(at)
  const now = new Date(nowMs)
  const sameDay = date.getFullYear() === now.getFullYear()
    && date.getMonth() === now.getMonth()
    && date.getDate() === now.getDate()
  const time = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
  if (sameDay) return time
  return `${date.getMonth() + 1}月${date.getDate()}日 ${time}`
}

/**
 * Resolve the wait that starts after a quota failure.  A parsed reset is used
 * verbatim; an unparseable failure falls back to the configured retry delay.
 */
export function quotaResumeAt(detected, nowMs, fallbackDelayMs = 30 * 60_000) {
  if (detected !== null && Number.isFinite(detected.at)) return detected.at
  return nowMs + Math.max(60_000, fallbackDelayMs)
}
