import { openDB, type DBSchema } from 'idb';
import type { Job, NewJob } from './api';
import type { Preview, Rate } from './editor/types';

interface Studio extends DBSchema {
  jobs: { key: number; value: NewJob & { id?: number; createdDate: string } };
  prices: { key: string; value: Record<string, number> };
}

const database = openDB<Studio>('stoneform', 1, {
  upgrade(db) {
    db.createObjectStore('jobs', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('prices');
  },
});

interface Calculator {
  Rates(): string;
  Preview(design: string, rates: string): string;
}

const modulePath = '/engine/main.js';
const engine: Promise<Calculator> = import(/* @vite-ignore */ modulePath).then(module => module.default);

async function rates(changes?: Record<string, number>): Promise<Rate[]> {
  const defaults: Rate[] = JSON.parse((await engine).Rates());
  const db = await database;
  const tx = db.transaction('prices', 'readwrite');
  const overrides = { ...await tx.store.get('rates'), ...changes };
  if (changes) await tx.store.put(overrides, 'rates');
  await tx.done;
  return defaults.map(item => ({ ...item, rate: overrides[item.id] ?? item.rate }));
}

async function save(job: NewJob, id?: number) {
  const db = await database;
  const tx = db.transaction('jobs', 'readwrite');
  const existing = id ? await tx.store.get(id) : undefined;
  if (id && !existing) throw new Error('Quote not found in this browser.');
  const record = { ...job, customerName: job.customerName.trim(), createdDate: existing?.createdDate ?? new Date().toISOString() };
  const key = await tx.store.put(id ? { ...record, id } : record);
  await tx.done;
  return { ...record, id: key };
}

export async function hostedRequest(path: string, method: string, body: unknown, signal?: AbortSignal) {
  if (path === '/api/price-book') return rates((body as { rates: Record<string, number> } | undefined)?.rates);
  if (path === '/api/quotes/preview') {
    const book = await rates();
    signal?.throwIfAborted();
    return JSON.parse((await engine).Preview(JSON.stringify(body), JSON.stringify(book))) as Preview;
  }
  if (method === 'POST') return save(body as NewJob);
  const db = await database;
  if (path === '/api/jobs') return (await db.getAll('jobs')).reverse() as Job[];
  const id = Number(path.split('/').pop());
  if (method === 'PUT') return save(body as NewJob, id);
  const job = await db.get('jobs', id);
  if (!job) throw new Error('Quote not found in this browser.');
  return job;
}
