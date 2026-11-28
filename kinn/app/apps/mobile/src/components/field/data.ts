/**
 * What the Field tiles show, worked out from the day's view. Every number here is one RECO
 * already records: range measurements, tape minutes and the load score against the person's line.
 */
import { addDays } from '@reco/core'
import type { RomDay, TapeDay, TodayView } from '@reco/core'

const WEEK = 7

export interface FlexionWeek {
  readonly latest: number
  /** Degrees gained since the measurement a week before the latest one. */
  readonly delta: number
  /** Up to the last seven measurements, oldest first, for the tile's line. */
  readonly series: readonly number[]
}

export function flexionWeek(romDays: readonly RomDay[]): FlexionWeek | undefined {
  if (romDays.length === 0) return undefined
  const sorted = [...romDays].sort((a, b) => a.date.localeCompare(b.date))
  const latest = sorted[sorted.length - 1]!
  const weekBefore = addDays(latest.date, -WEEK)
  const base = [...sorted].reverse().find((d) => d.date <= weekBefore) ?? sorted[0]!
  return { latest: latest.flexionDeg, delta: latest.flexionDeg - base.flexionDeg, series: sorted.slice(-WEEK).map((d) => d.flexionDeg) }
}

export interface TapeWeek {
  readonly today: TapeDay
  /** Bends per day over the last week, oldest first, today last. */
  readonly reps: readonly number[]
  /** Mean active minutes on the other days the tape was worn; 0 when there are none. */
  readonly usualActive: number
}

export function tapeWeek(view: TodayView): TapeWeek | undefined {
  const today = view.todayTape
  if (!today) return undefined
  const byDate = new Map(view.tapeDays.map((d) => [d.date, d]))
  const dates = Array.from({ length: WEEK }, (_, i) => addDays(view.date, i - (WEEK - 1)))
  const others = view.tapeDays.filter((d) => d.date !== view.date && d.date >= dates[0]! && d.wornMinutes > 0)
  const usualActive = others.length ? others.reduce((s, d) => s + d.activeMinutes, 0) / others.length : 0
  return { today, reps: dates.map((d) => byDate.get(d)?.reps ?? 0), usualActive }
}

export interface Strain {
  readonly score: number
  readonly usual: number
  /** The person's own line: past it is where flare-ups have followed. */
  readonly line: number
  readonly over: boolean
  /** Today has nothing logged yet, so this is yesterday's load. */
  readonly yesterday: boolean
}

export function strain(view: TodayView): Strain | undefined {
  const yesterday = view.todayLoad.units <= 0
  const day = yesterday ? view.yesterdayLoad : view.todayLoad
  if (day.units <= 0) return undefined
  return { score: day.score, usual: Math.round(view.baselineScore), line: view.line.score, over: day.score > view.line.score, yesterday }
}
