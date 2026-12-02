/**
 * A small value kept on this phone under its own storage key, shared by every screen that reads
 * it. For things that belong to the device rather than the person's record: developer mode, the
 * tape's reference curve, bench-test trials. Restored once at launch; until then it reads as the
 * initial value. Whatever comes back from storage is validated before use.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'

export interface Persisted<T> {
  readonly get: () => T
  readonly set: (next: T) => void
  /** A hook: name it like one so the React Compiler keeps it in order (a bare `use` reads as React's use()). */
  readonly useValue: () => T
}

export function createPersisted<T>(key: string, initial: T, parse: (stored: unknown) => T | undefined): Persisted<T> {
  let value = initial
  const listeners = new Set<() => void>()
  const emit = () => listeners.forEach((l) => l())

  AsyncStorage.getItem(key)
    .then((raw) => {
      if (raw === null) return
      const parsed = parse(JSON.parse(raw))
      if (parsed === undefined) {
        console.warn(`RECO: ignored an unreadable value saved under ${key}.`)
        return
      }
      value = parsed
      emit()
    })
    .catch((error: unknown) => console.warn(`RECO: could not read ${key}.`, error))

  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }

  return {
    get: () => value,
    set: (next) => {
      value = next
      emit()
      AsyncStorage.setItem(key, JSON.stringify(next)).catch((error: unknown) => console.warn(`RECO: could not save ${key}.`, error))
    },
    useValue: () => useSyncExternalStore(subscribe, () => value),
  }
}

export const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)
export const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
