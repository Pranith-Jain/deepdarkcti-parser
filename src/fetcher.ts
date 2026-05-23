import { DDC_FILES, parseDDCFile, type DDCEntry, type DDCFileConfig } from './parser.js';

/**
 * Fetch a single deepdarkCTI markdown file from the upstream GitHub repo
 * and parse it. Returns `null` (not throws) on fetch failure or non-200.
 *
 * Default base points at the `raw.githubusercontent.com/fastfire/deepdarkCTI/main`
 * mirror — public, unauthenticated. Override `baseUrl` for forks / pinned
 * commits / mirrors.
 */
export interface FetchOneOptions {
  baseUrl?: string;
  timeoutMs?: number;
  userAgent?: string;
  signal?: AbortSignal;
}

const DEFAULT_BASE = 'https://raw.githubusercontent.com/fastfire/deepdarkCTI/main';

export async function fetchOne(cfg: DDCFileConfig, opts: FetchOneOptions = {}): Promise<DDCEntry[] | null> {
  const baseUrl = opts.baseUrl ?? DEFAULT_BASE;
  const timeoutMs = opts.timeoutMs ?? 8000;
  const userAgent =
    opts.userAgent ?? 'deepdarkcti-parser/0.1 (+https://github.com/Pranith-Jain/deepdarkcti-parser)';

  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort();
  opts.signal?.addEventListener('abort', onParentAbort);
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const r = await fetch(`${baseUrl.replace(/\/$/, '')}/${cfg.file}`, {
      signal: ctrl.signal,
      headers: { accept: 'text/plain, text/markdown', 'user-agent': userAgent },
    });
    if (!r.ok) return null;
    const md = await r.text();
    return parseDDCFile(md, cfg);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onParentAbort);
  }
}

/**
 * Fetch + parse every file in `DDC_FILES`. Failed files are recorded under
 * `errors[]` and silently dropped from `entries[]`; the rest of the pipeline
 * continues. This matches the behaviour you want for an aggregator that
 * doesn't want one missing file to abort the whole sweep.
 *
 * Subset selection: pass `opts.files` to limit which categories you pull.
 * Defaults to all 19 files.
 *
 * Concurrency: bounded by `opts.concurrency` (default 4) so a 19-file sweep
 * doesn't open 19 simultaneous sockets to GitHub.
 */
export interface FetchAllOptions extends FetchOneOptions {
  files?: DDCFileConfig[];
  concurrency?: number;
}

export interface FetchAllResult {
  entries: DDCEntry[];
  errors: { file: string; reason: string }[];
}

export async function fetchAll(opts: FetchAllOptions = {}): Promise<FetchAllResult> {
  const files = opts.files ?? DDC_FILES;
  const concurrency = opts.concurrency ?? 4;

  const entries: DDCEntry[] = [];
  const errors: { file: string; reason: string }[] = [];

  let nextIdx = 0;
  const worker = async () => {
    while (true) {
      const i = nextIdx++;
      if (i >= files.length) return;
      const cfg = files[i]!;
      const parsed = await fetchOne(cfg, opts);
      if (parsed === null) {
        errors.push({ file: cfg.file, reason: 'fetch or parse failed' });
      } else {
        entries.push(...parsed);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));

  return { entries, errors };
}
