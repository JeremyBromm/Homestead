/**
 * Runs the money math straight out of prototype/index.html, so parity tests
 * compare against the original code and not a transcription of it.
 */
import html from '../../../prototype/index.html?raw';

export interface ProtoState {
  cash: number;
  outside: number;
  acres: number;
  month: number;
  startYear: number;
  mode: string;
  items: { uid: number; tid: string; x: number; y: number; rot: number; built: number }[];
  custom: {
    id: string;
    name: string;
    kind: string;
    w: number;
    h: number;
    sqft: number;
    rate: 'build' | 'outbuild';
    finish: number;
    upkeep: number;
    desc: string;
  }[];
  mods: { kind?: string; member?: string; mult: number; months: number; label: string }[];
  loans: { name: string; amt: number; apr: number; yrs: number; pay: number; bal: number }[];
  log: unknown[];
  hist: number[];
  family: { name: string; age: number; hrs: number; skills: string[] }[];
  market: Record<string, { label: string; unit: string; price: number }>;
}

interface Oracle {
  sample(): ProtoState;
  set(s: ProtoState): void;
  calc(month: number): { L: [string, number][]; net: number; lf: number };
  close(): void;
  /** Today's build cost in dollars. */
  cost(templateId: string): number;
  /** Monthly payment in dollars. */
  payment(principal: number, apr: number, years: number): number;
}

function between(start: string, end: string): string {
  const a = html.indexOf(start);
  const b = html.indexOf(end, a);
  if (a < 0 || b < 0) throw new Error(`Prototype markers not found: ${start}`);
  return html.slice(a, b);
}

export function loadPrototype(): Oracle {
  const rules = between('const MON=', '/* ---------- drawing');
  const lastLine = 'S.month++;S.hist.push(Math.round(S.cash));';
  const close = between('const c=calc(S.month);S.cash+=c.net;', lastLine) + lastLine;
  // `fmt` sits above the extracted block and the log line needs it.
  const factory = new Function(`
    const fmt = (n) => String(n);
    ${rules}
    return {
      sample,
      set: (s) => { S = s; },
      calc,
      cost: (id) => costOf(tpl(id)),
      payment: pmt,
      close: () => { ${close} },
    };
  `);
  return factory() as Oracle;
}
