// Ranks the quick switcher's channels and bots with the palette's field matcher, plus a subsequence
// fallback so "gnrl" still finds "general".
import { indexPaletteField } from '../../../../shared/palette-match/indexed-field'
import { matchPaletteField } from '../../../../shared/palette-match/match-field'
import { PALETTE_MATCH_QUALITIES } from '../../../../shared/palette-match/match-quality'
import { preparePaletteQuery } from '../../../../shared/palette-match/palette-query'

export type EcholSwitcherCandidate = {
  /** Unique across kinds, e.g. `channel:<id>`; recents are stored by it. */
  key: string
  kind: 'channel' | 'bot'
  name: string
  unread: boolean
}

const SUBSEQUENCE_RANK = PALETTE_MATCH_QUALITIES.length
const MIN_SUBSEQUENCE_LENGTH = 3

/** `#` keeps only channels and `@` only bots, as in Slack's switcher. */
export function parseEcholSwitcherQuery(raw: string): {
  text: string
  kind: EcholSwitcherCandidate['kind'] | null
} {
  const trimmed = raw.trim()
  const sigil = trimmed[0]
  if (sigil === '#' || sigil === '@') {
    return { text: trimmed.slice(1).trim(), kind: sigil === '#' ? 'channel' : 'bot' }
  }
  return { text: trimmed, kind: null }
}

function isSubsequence(needle: string, haystack: string): boolean {
  let at = 0
  for (const character of haystack) {
    if (character === needle[at]) {
      at += 1
      if (at === needle.length) {
        return true
      }
    }
  }
  return needle.length === 0
}

/** Lower is better; null when the name doesn't match. Every query word must match the name. */
export function echolSwitcherMatchRank(name: string, query: string): number | null {
  const prepared = preparePaletteQuery(query)
  if (prepared.state === 'empty') {
    return 0
  }
  const lowerName = name.toLowerCase()
  const compactQuery = query.toLowerCase().replace(/\s+/g, '')
  // Two letters scatter across most names, so the subsequence fallback waits for a third.
  const subsequence =
    compactQuery.length >= MIN_SUBSEQUENCE_LENGTH && isSubsequence(compactQuery, lowerName)
      ? SUBSEQUENCE_RANK
      : null
  if (prepared.state === 'invalid') {
    return subsequence
  }
  const field = indexPaletteField({
    id: 'name',
    profile: 'structured-label',
    text: name,
    role: 'primary',
    destinationEligible: false
  })
  if (!field) {
    return null
  }
  let worst = 0
  for (const token of prepared.tokens) {
    const match = matchPaletteField(field, token)
    if (!match) {
      return subsequence
    }
    worst = Math.max(worst, PALETTE_MATCH_QUALITIES.indexOf(match.quality))
  }
  return worst
}

/**
 * With no query: recent picks first, then unread channels, then the other channels, then bots.
 * With one: best match first; ties go to unread channels, then recent picks, then channels over bots.
 */
export function rankEcholSwitcherCandidates<Candidate extends EcholSwitcherCandidate>(
  candidates: readonly Candidate[],
  rawQuery: string,
  recentKeys: readonly string[]
): Candidate[] {
  const { text, kind } = parseEcholSwitcherQuery(rawQuery)
  const recency = new Map(recentKeys.map((key, index) => [key, index]))
  const ranked: { candidate: Candidate; rank: number; index: number }[] = []
  candidates.forEach((candidate, index) => {
    if (kind && candidate.kind !== kind) {
      return
    }
    const rank = echolSwitcherMatchRank(candidate.name, text)
    if (rank !== null) {
      ranked.push({ candidate, rank, index })
    }
  })
  const recentRank = (candidate: EcholSwitcherCandidate): number =>
    recency.get(candidate.key) ?? Number.POSITIVE_INFINITY
  const unreadRank = (candidate: EcholSwitcherCandidate): number =>
    candidate.kind === 'channel' && candidate.unread ? 0 : 1
  const kindRank = (candidate: EcholSwitcherCandidate): number =>
    candidate.kind === 'channel' ? 0 : 1
  const browsing = text === ''
  ranked.sort(
    (a, b) =>
      a.rank - b.rank ||
      (browsing
        ? recentRank(a.candidate) - recentRank(b.candidate) ||
          unreadRank(a.candidate) - unreadRank(b.candidate)
        : unreadRank(a.candidate) - unreadRank(b.candidate) ||
          recentRank(a.candidate) - recentRank(b.candidate)) ||
      kindRank(a.candidate) - kindRank(b.candidate) ||
      a.index - b.index
  )
  return ranked.map((entry) => entry.candidate)
}
