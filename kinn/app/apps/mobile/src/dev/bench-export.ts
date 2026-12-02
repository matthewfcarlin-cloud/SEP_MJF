/** Bench-test exports through the share sheet: trials as CSV, the reference curve as JSON. */
import { File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { trialsCsv } from '@reco/core'
import type { AccuracyTrial, TapeCurve } from '@reco/core'

function write(name: string, text: string): File {
  const file = new File(Paths.cache, name)
  if (file.exists) file.delete()
  file.write(text)
  return file
}

const stamp = (): string => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')

export async function shareTrialsCsv(trials: readonly AccuracyTrial[]): Promise<void> {
  const file = write(`reco-tape-accuracy-${stamp()}.csv`, trialsCsv(trials))
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' })
}

export async function shareCurveJson(curve: TapeCurve): Promise<void> {
  const file = write(`reco-tape-curve-${stamp()}.json`, JSON.stringify(curve, null, 2))
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' })
}
