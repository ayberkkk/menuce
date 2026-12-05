import "server-only";
import { Client } from "pg";
import { CHANNEL, parseEvent, type BranchEvent } from "./events";

/**
 * Süreç başına tek kalıcı LISTEN bağlantısı. Bağlantı koparsa üstel geri çekilmeyle
 * (1 sn → 30 sn) yeniden bağlanır ve tüm abonelere "resync" gönderir: istemciler
 * aradaki olayları kaçırmış olabileceği için listeyi baştan çeker.
 */
export type Subscriber = (event: BranchEvent | { t: "resync" }) => void;

interface Hub {
  subscribers: Map<string, Set<Subscriber>>; // anahtar: `${restaurantId}:${branchId}`
  client: Client | null;
  connecting: Promise<void> | null;
  retryMs: number;
}

const g = globalThis as unknown as { __menuceHub?: Hub };
// Geliştirmede modül yeniden yüklense de aynı bağlantı kullanılır
const hub: Hub = (g.__menuceHub ??= { subscribers: new Map(), client: null, connecting: null, retryMs: 1000 });

const key = (restaurantId: string, branchId: string) => `${restaurantId}:${branchId}`;

function dispatch(event: BranchEvent | { t: "resync" }, target?: string) {
  const sets = target ? [hub.subscribers.get(target)] : [...hub.subscribers.values()];
  for (const set of sets) {
    for (const fn of set ?? []) {
      try {
        fn(event);
      } catch (error) {
        console.error("[realtime] abone hatası", error);
      }
    }
  }
}

function scheduleReconnect() {
  const wait = hub.retryMs;
  hub.retryMs = Math.min(hub.retryMs * 2, 30_000);
  setTimeout(() => {
    if (hub.subscribers.size > 0) void ensureConnected();
  }, wait).unref?.();
}

async function connect() {
  const url = process.env.APP_DATABASE_URL;
  if (!url) throw new Error("APP_DATABASE_URL tanımlı değil");
  const client = new Client({ connectionString: url, keepAlive: true });
  client.on("notification", (msg) => {
    if (msg.channel !== CHANNEL) return;
    const event = parseEvent(msg.payload);
    if (event) dispatch(event, key(event.r, event.b));
  });
  const onLost = (error?: unknown) => {
    if (hub.client !== client) return;
    console.error("[realtime] LISTEN bağlantısı koptu", error ?? "");
    hub.client = null;
    client.end().catch(() => {});
    scheduleReconnect();
  };
  client.on("error", onLost);
  client.on("end", () => onLost());
  await client.connect();
  await client.query(`LISTEN ${CHANNEL}`);
  const wasReconnect = hub.retryMs > 1000;
  hub.client = client;
  hub.retryMs = 1000;
  if (wasReconnect) dispatch({ t: "resync" });
}

async function ensureConnected(): Promise<void> {
  if (hub.client) return;
  hub.connecting ??= connect()
    .catch((error) => {
      console.error("[realtime] bağlanılamadı", error);
      scheduleReconnect();
    })
    .finally(() => {
      hub.connecting = null;
    });
  return hub.connecting;
}

/** Şube olaylarına abone olur; dönen fonksiyon aboneliği bırakır. */
export async function subscribe(restaurantId: string, branchId: string, fn: Subscriber): Promise<() => void> {
  const k = key(restaurantId, branchId);
  let set = hub.subscribers.get(k);
  if (!set) hub.subscribers.set(k, (set = new Set()));
  set.add(fn);
  await ensureConnected();
  return () => {
    set.delete(fn);
    if (set.size === 0) hub.subscribers.delete(k);
  };
}
