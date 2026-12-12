import type { Design, Preview, Rate } from './editor/types';

export interface Job {
  id: number;
  customerName: string;
  material: string;
  createdDate: string;
  design: Design | null;
}

export type NewJob = Pick<Job, 'customerName' | 'material'> & { design?: Design };

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  if (import.meta.env.MODE === 'hosted') {
    const { hostedRequest } = await import('./hosted');
    return await hostedRequest(path, method, body, signal) as T;
  }
  const response = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const reasons = problem?.errors ? Object.values(problem.errors).flat().join(' ') : '';
    throw new Error(reasons || problem?.message || 'Request failed (' + response.status + ').');
  }
  return response.json();
}

export const getJobs = () => request<Job[]>('/api/jobs');
export const getJob = (id: number) => request<Job>('/api/jobs/' + id);
export const createJob = (job: NewJob) => request<Job>('/api/jobs', 'POST', job);
export const updateJob = (id: number, job: NewJob) => request<Job>('/api/jobs/' + id, 'PUT', job);
export const getRates = () => request<Rate[]>('/api/price-book');
export const saveRates = (rates: Record<string, number>) => request<Rate[]>('/api/price-book', 'PUT', { rates });
export const getPreview = (design: Design, signal?: AbortSignal) =>
  request<Preview>('/api/quotes/preview', 'POST', { ...design, slab: undefined }, signal);
