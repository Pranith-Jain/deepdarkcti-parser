import { describe, it, expect } from 'vitest';
import { parseDDCFile, DDC_FILES, type DDCFileConfig } from '../src/parser.js';

const LINK_FIRST_CFG: DDCFileConfig = {
  file: 'ransomware_gang.md',
  label: 'Ransomware Gangs',
  shape: 'link-first',
};

const RAW_URL_CFG: DDCFileConfig = {
  file: 'telegram_threat_actors.md',
  label: 'Threat-Actor Telegram',
  shape: 'raw-url-first',
  nameCol: 2,
  actorCol: 2,
  attackTypeCol: 3,
};

describe('parseDDCFile — link-first shape (most files)', () => {
  it('parses a basic markdown table with [name](url)', () => {
    const md = `# Ransomware gangs

| Name | Status | Notes |
| ---- | ------ | ----- |
| [LockBit](http://lockbitabc.onion) | online | leak site |
| [Conti](https://conti.example) | offline | retired 2022 |
`;
    const out = parseDDCFile(md, LINK_FIRST_CFG);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      name: 'LockBit',
      url: 'http://lockbitabc.onion',
      onion: true,
      status: 'online',
      notes: 'leak site',
      category: 'Ransomware Gangs',
      source_file: 'ransomware_gang.md',
    });
    expect(out[1]).toMatchObject({
      name: 'Conti',
      url: 'https://conti.example',
      onion: false,
      status: 'offline',
      notes: 'retired 2022',
    });
  });

  it('falls back to hostname when a row is a raw URL', () => {
    const md = `| Link | Status |
| ---- | ------ |
| https://raw.example/path | online |
`;
    const out = parseDDCFile(md, LINK_FIRST_CFG);
    expect(out).toHaveLength(1);
    expect(out[0]!.name).toBe('raw.example');
    expect(out[0]!.url).toBe('https://raw.example/path');
  });

  it('skips rows with no link', () => {
    const md = `| Name | Status |
| ---- | ------ |
| just text | online |
| [Valid](https://valid.example) | online |
`;
    const out = parseDDCFile(md, LINK_FIRST_CFG);
    expect(out).toHaveLength(1);
    expect(out[0]!.url).toBe('https://valid.example');
  });

  it('treats unrecognized status tokens as "unknown"', () => {
    const md = `| Name | Status |
| ---- | ------ |
| [Foo](https://foo.example) | maybe |
`;
    const out = parseDDCFile(md, LINK_FIRST_CFG);
    expect(out[0]!.status).toBe('unknown');
  });

  it('returns [] for empty input', () => {
    expect(parseDDCFile('', LINK_FIRST_CFG)).toEqual([]);
    expect(parseDDCFile('# just a heading', LINK_FIRST_CFG)).toEqual([]);
  });
});

describe('parseDDCFile — raw-url-first shape (twitter, telegram actor files)', () => {
  it('extracts actor + attack_type from configured columns', () => {
    const md = `| URL | _ | Actor | AttackType | Notes |
| --- | - | ----- | ---------- | ----- |
| https://t.me/foo |  | APT28 | espionage | russian govt-linked |
`;
    const out = parseDDCFile(md, RAW_URL_CFG);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      url: 'https://t.me/foo',
      name: 'APT28',
      actor: 'APT28',
      attack_type: 'espionage',
      notes: 'russian govt-linked',
    });
  });

  it('skips rows that do not start with a URL', () => {
    const md = `| URL | Actor |
| --- | ----- |
| not-a-url | APT28 |
`;
    expect(parseDDCFile(md, RAW_URL_CFG)).toEqual([]);
  });
});

describe('DDC_FILES registry', () => {
  it('contains the canonical fastfire/deepdarkCTI files', () => {
    expect(DDC_FILES.length).toBeGreaterThanOrEqual(15);
    expect(DDC_FILES.map((f) => f.file)).toContain('ransomware_gang.md');
    expect(DDC_FILES.map((f) => f.file)).toContain('telegram_threat_actors.md');
    expect(DDC_FILES.map((f) => f.file)).toContain('markets.md');
  });

  it('every config has the two required fields', () => {
    for (const f of DDC_FILES) {
      expect(f.file).toMatch(/\.md$/);
      expect(f.label).toBeTruthy();
      expect(['link-first', 'raw-url-first']).toContain(f.shape);
    }
  });
});
