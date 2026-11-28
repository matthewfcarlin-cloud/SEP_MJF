// Native side of tape pairing: CoreBluetooth on iPhone, the Android Bluetooth stack on Android,
// through react-native-ble-manager. The browser build swaps in ble.web.ts (Web Bluetooth).
import type { DeviceTransport } from '@reco/core'

import { NativeBleTransport } from './native-ble'

export interface BluetoothSupport {
  readonly ok: boolean
  readonly reason?: string
}

/** Phones always offer pairing; Bluetooth being off or refused is reported when pairing starts. */
export function bluetoothSupport(): BluetoothSupport {
  return { ok: true }
}

/** Finds the nearest RECO tape and returns a transport for it. Call from a tap. */
export function requestBleTransport(): Promise<DeviceTransport> {
  return NativeBleTransport.request()
}
