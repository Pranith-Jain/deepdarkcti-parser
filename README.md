# deepdarkcti-parser

[![CI](https://github.com/Pranith-Jain/deepdarkcti-parser/actions/workflows/ci.yml/badge.svg)](https://github.com/Pranith-Jain/deepdarkcti-parser/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Parses the [fastfire/deepdarkCTI](https://github.com/fastfire/deepdarkCTI) markdown index into typed JSON. 18 categories: ransomware gangs, dark markets, criminal forums, infostealer + threat-actor Telegram, researcher + threat-actor Twitter, dark-web search engines, phishing, MaaS, RATs, exploit sources, malware sample repos, Discord servers, defacement archives, and more.

Originally extracted from the [pranithjain.qzz.io](https://pranithjain.qzz.io) threat-intel platform, where it powers the `/threatintel/deepdarkcti` index view.

## Install

```bash
npm install deepdarkcti-parser
```

## Quick start

```ts
import { fetchAll } from 'deepdarkcti-parser';

const { entries, errors } = await fetchAll();
console.log(`${entries.length} entries across ${new Set(entries.map((e) => e.category)).size} categories`);
if (errors.length) console.warn('partial failure:', errors);

// One row per directory entry, normalized:
//   { name, url, onion, status: 'online' | 'offline' | 'valid' | 'expired' | 'unknown',
//     category, source_file, notes?, actor?, attack_type? }

// Filter for live ransomware leak sites:
const liveRansom = entries.filter((e) => e.category === 'Ransomware Gangs' && e.status === 'online');

// Group by category:
const byCategory = entries.reduce<Record<string, number>>((acc, e) => {
  acc[e.category] = (acc[e.category] ?? 0) + 1;
  return acc;
}, {});
console.log(byCategory);
```

If you already have the markdown (cached, or pulled yourself):

```ts
import { parseDDCFile, DDC_FILES } from 'deepdarkcti-parser';

const cfg = DDC_FILES.find((f) => f.file === 'ransomware_gang.md')!;
const entries = parseDDCFile(markdownText, cfg);
```

## API

### `fetchAll(opts?) → Promise<{ entries, errors }>`

Fetch + parse every file in `DDC_FILES` from `raw.githubusercontent.com/fastfire/deepdarkCTI/main`. Failed files go into `errors[]`; the rest of the entries are returned. Subset via `opts.files`. Bounded concurrency via `opts.concurrency` (default 4).

### `fetchOne(cfg, opts?) → Promise<DDCEntry[] | null>`

Fetch + parse a single file. Returns `null` on fetch failure / non-200.

### `parseDDCFile(content, cfg) → DDCEntry[]`

Pure transform. Pass the markdown string + config; get back parsed rows.

### `DDC_FILES`

The canonical 18-file registry mapping `.md` filename → human label + table shape. Pass a subset to `fetchAll({ files: [...] })` for category-specific pulls.

## `DDCEntry` shape

```ts
type DDCStatus = 'online' | 'offline' | 'valid' | 'expired' | 'unknown';

interface DDCEntry {
  name: string;
  url: string;
  onion: boolean;          // .onion address?
  status: DDCStatus;       // parsed from any cell containing a recognized token
  category: string;        // human label, e.g. 'Ransomware Gangs'
  source_file: string;     // 'ransomware_gang.md'
  notes?: string;          // unconsumed cells joined with ' · '
  actor?: string;          // raw-url-first files: actor column
  attack_type?: string;    // raw-url-first files: attack-type column
}
```

## Design choices

- **Two table shapes, one parser.** deepdarkCTI uses two markdown table conventions: `link-first` (`[name](url) | status | notes`) and `raw-url-first` (`url | _ | actor | attack_type | notes`). The `DDCFileConfig.shape` discriminator picks the right path; the parser is otherwise unified.
- **Status detection is column-agnostic.** Different files put the status in different columns. The parser scans every cell for a recognized token (`online`, `offline`, `valid`, `expired`) and takes the first match. Unrecognized → `'unknown'`.
- **No filesystem reads.** The package is pure: pass strings in, get arrays out. The `fetchOne` / `fetchAll` helpers are a thin convenience over `fetch()` — easy to drop and roll your own HTTP layer.
- **Capped at 500 rows per file** to defend against accidental infinite-loop runs against malformed markdown. Configurable via `PER_FILE_CAP` if you fork.

## What it deliberately does not do

- **No status liveness checks.** The status comes from the markdown as published. Don't trust an `online` label without your own probe.
- **No .onion fetching.** The package never tries to resolve onion addresses — those are returned as strings only.
- **No de-duplication across files.** Same actor mentioned in two files = two entries. Caller decides whether to dedupe.

## Testing

```bash
npm test
```

9 vitest cases cover both table shapes, the hostname-fallback path, status detection, the actor/attack-type column wiring, registry sanity, and skip behaviour on malformed rows.

## License

MIT — see [LICENSE](LICENSE).

deepdarkCTI itself is maintained at [fastfire/deepdarkCTI](https://github.com/fastfire/deepdarkCTI) under its own licence. This parser is a separate work that consumes the public markdown index.
