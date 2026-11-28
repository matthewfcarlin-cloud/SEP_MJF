/**
 * Native Bluetooth transport for the RECO tape (KineTape BLE protocol v1) on iPhone and Android,
 * the phone-side twin of web-bluetooth.ts. The tape is an ESP32 running NimBLE with no bonding, so
 * this is plain GATT: find it, connect, subscribe to STATUS, HISTORY and LIVE, read STATUS and
 * write CONTROL. All decoding happens in DeviceClient (core); this file only moves bytes.
 */
import { PermissionsAndroid, Platform } from 'react-native'
import BleManager, { BleState } from 'react-native-ble-manager'
import type { EventSubscription } from 'react-native'
import type { Peripheral } from 'react-native-ble-manager'
import {
  CONTROL_UUID,
  DEVICE_NAME_PREFIX,
  Emitter,
  HISTORY_UUID,
  LIVE_UUID,
  SERVICE_UUID,
  STATUS_UUID,
  sleep,
} from '@reco/core'
import type { DeviceTransport, NotifyChannel, TransportState } from '@reco/core'

import { copy } from '@/copy'

/** How long to look for a tape before giving up. */
const SCAN_SECONDS = 8
/** After the first tape answers, keep listening this long so the nearest one wins. */
const SETTLE_MS = 1200
/** The firmware asks for 247; Android has to request it, iOS negotiates on its own. */
const ANDROID_MTU = 247
const RECONNECT_DELAYS_MS = [500, 1000, 2000, 4000, 8000, 15000, 15000, 30000]
/** CoreBluetooth needs a moment after start() before it reports a real state. */
const STATE_WAIT_MS = 1500

type Events = { status: DataView; history: DataView; live: DataView; state: TransportState }

const lower = (uuid: string): string => uuid.toLowerCase()
const CHANNEL_BY_UUID: Readonly<Record<string, NotifyChannel>> = {
  [lower(STATUS_UUID)]: 'status',
  [lower(HISTORY_UUID)]: 'history',
  [lower(LIVE_UUID)]: 'live',
}

const toView = (bytes: readonly number[]): DataView => new DataView(Uint8Array.from(bytes).buffer)

let started: Promise<void> | null = null
/** Start the Bluetooth stack once per app run. On iPhone this is when the permission prompt shows. */
function startOnce(): Promise<void> {
  started ??= BleManager.start({ showAlert: false }).catch((e: unknown) => {
    started = null
    throw e
  })
  return started
}

async function androidPermissions(): Promise<void> {
  if (Platform.OS !== 'android') return
  const needed = Number(Platform.Version) >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION]
  const result = await PermissionsAndroid.requestMultiple(needed)
  if (needed.some((p) => result[p] !== PermissionsAndroid.RESULTS.GRANTED)) throw new Error(copy.tape.bleDenied)
}

/** The adapter's state once it has settled, so the first pair after launch is not refused as "unknown". */
async function settledState(): Promise<BleState> {
  const deadline = Date.now() + STATE_WAIT_MS
  let state = await BleManager.checkState()
  while ((state === BleState.Unknown || state === BleState.Resetting) && Date.now() < deadline) {
    await sleep(150)
    state = await BleManager.checkState()
  }
  return state
}

/** Bluetooth is on and RECO may use it, or an error the tape screen can show as it is. */
async function ensureReady(): Promise<void> {
  await androidPermissions()
  await startOnce()
  const state = await settledState()
  if (state === BleState.On) return
  if (state === BleState.Unauthorized) throw new Error(copy.tape.bleDenied)
  if (state === BleState.Unsupported) throw new Error(copy.tape.bleUnsupported)
  throw new Error(copy.tape.bleOff)
}

const isTape = (p: Peripheral): boolean => {
  const name = p.name ?? p.advertising.localName ?? ''
  const services = (p.advertising.serviceUUIDs ?? []).map(lower)
  return name.startsWith(DEVICE_NAME_PREFIX) || services.includes(lower(SERVICE_UUID))
}

/** Scan for RECO tapes and return the nearest one, or undefined when none answered in time. */
function findNearestTape(): Promise<Peripheral | undefined> {
  return new Promise((resolve, reject) => {
    const found = new Map<string, Peripheral>()
    let settle: ReturnType<typeof setTimeout> | null = null
    let done = false
    const subs: EventSubscription[] = []
    const finish = () => {
      if (done) return
      done = true
      if (settle) clearTimeout(settle)
      subs.forEach((s) => s.remove())
      void BleManager.stopScan().catch(() => undefined)
      const nearest = [...found.values()].sort((a, b) => b.rssi - a.rssi)[0]
      resolve(nearest)
    }
    subs.push(
      BleManager.onDiscoverPeripheral((p) => {
        if (!isTape(p)) return
        found.set(p.id, p)
        settle ??= setTimeout(finish, SETTLE_MS)
      }),
      BleManager.onStopScan(finish),
    )
    // No service filter: the 128-bit UUID and the name may not both fit in the ESP32's advert,
    // so match on either one in isTape.
    BleManager.scan({ seconds: SCAN_SECONDS, allowDuplicates: false }).catch((e: unknown) => {
      subs.forEach((s) => s.remove())
      done = true
      reject(e instanceof Error ? e : new Error(String(e)))
    })
  })
}

export class NativeBleTransport implements DeviceTransport {
  readonly kind = 'ble' as const
  private emitter = new Emitter<Events>()
  private _state: TransportState = 'disconnected'
  private userDisconnect = false
  private subs: EventSubscription[] = []
  /** One GATT operation at a time; overlapping reads and writes fail on some stacks. */
  private opQueue: Promise<unknown> = Promise.resolve()

  private constructor(private readonly id: string, private readonly label: string) {}

  /** Turn Bluetooth on if needed, find the nearest tape and hand back a transport for it. */
  static async request(): Promise<NativeBleTransport> {
    await ensureReady()
    const tape = await findNearestTape()
    if (!tape) throw new Error(copy.tape.noTapeFound)
    return new NativeBleTransport(tape.id, tape.name ?? tape.advertising.localName ?? copy.tape.defaultName)
  }

  get deviceId(): string {
    return this.id
  }
  get name(): string {
    return this.label
  }
  get state(): TransportState {
    return this._state
  }

  private setState(s: TransportState): void {
    if (this._state === s) return
    this._state = s
    this.emitter.emit('state', s)
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const p = this.opQueue.then(fn, fn)
    this.opQueue = p.catch(() => undefined)
    return p
  }

  async connect(): Promise<void> {
    this.userDisconnect = false
    this.listen()
    this.setState('connecting')
    try {
      await this.setup()
      this.setState('connected')
    } catch (err) {
      this.setState('disconnected')
      throw err
    }
  }

  /** Native events arrive for every peripheral; keep the ones for this tape. */
  private listen(): void {
    if (this.subs.length) return
    this.subs = [
      BleManager.onDidUpdateValueForCharacteristic((e) => {
        if (e.peripheral !== this.id) return
        const channel = CHANNEL_BY_UUID[lower(e.characteristic)]
        if (channel) this.emitter.emit(channel, toView(e.value))
      }),
      BleManager.onDisconnectPeripheral((e) => {
        if (e.peripheral !== this.id) return
        if (this.userDisconnect) {
          this.setState('disconnected')
          return
        }
        void this.reconnectLoop()
      }),
    ]
  }

  private async setup(): Promise<void> {
    await BleManager.connect(this.id)
    await BleManager.retrieveServices(this.id, [SERVICE_UUID])
    if (Platform.OS === 'android') await BleManager.requestMTU(this.id, ANDROID_MTU).catch(() => undefined)
    // Subscribe one at a time: parallel CCCD writes fail on some stacks.
    await BleManager.startNotification(this.id, SERVICE_UUID, STATUS_UUID)
    await BleManager.startNotification(this.id, SERVICE_UUID, HISTORY_UUID)
    await BleManager.startNotification(this.id, SERVICE_UUID, LIVE_UUID)
  }

  private async reconnectLoop(): Promise<void> {
    this.setState('reconnecting')
    for (const delay of RECONNECT_DELAYS_MS) {
      await sleep(delay)
      if (this.userDisconnect) break
      try {
        await this.setup()
        this.setState('connected')
        return
      } catch {
        // try the next delay
      }
    }
    this.setState('disconnected')
  }

  async disconnect(): Promise<void> {
    this.userDisconnect = true
    try {
      await BleManager.disconnect(this.id).catch(() => undefined)
    } finally {
      this.subs.forEach((s) => s.remove())
      this.subs = []
      this.setState('disconnected')
    }
  }

  readStatus(): Promise<DataView> {
    return this.enqueue(async () => toView(await BleManager.read(this.id, SERVICE_UUID, STATUS_UUID)))
  }

  writeControl(bytes: Uint8Array): Promise<void> {
    // maxByteSize defaults to 20; control frames are short but pass their length so none is split.
    return this.enqueue(() => BleManager.write(this.id, SERVICE_UUID, CONTROL_UUID, Array.from(bytes), bytes.byteLength))
  }

  onNotify(channel: NotifyChannel, cb: (value: DataView) => void): () => void {
    return this.emitter.on(channel, cb)
  }

  onStateChange(cb: (state: TransportState) => void): () => void {
    return this.emitter.on('state', cb)
  }
}
