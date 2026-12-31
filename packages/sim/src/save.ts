import { CATALOG, EVENTS, gameStateSchema, type GameState, type Id } from '@homestead/shared';
import { payerProblem } from './validate';

export const SAVE_VERSION = 1;

/** Upgrades a save by one version, keyed by the version it starts from. None yet. */
const MIGRATIONS: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {};

export type LoadResult = { ok: true; state: GameState } | { ok: false; reason: string };

export const saveGame = (state: GameState): string => JSON.stringify(state);

/** A missing wallet, person or building that would crash the sim later, or null. */
function brokenReference(state: GameState): string | null {
  const unique = (list: { id: Id }[]) => new Set(list.map((x) => x.id)).size === list.length;
  const lists = [
    state.items,
    state.customTemplates,
    state.people,
    state.households,
    state.wallets,
    state.incomeStreams,
    state.expenses,
    state.loans,
    state.modifiers,
  ];
  if (!lists.every(unique)) return 'two entries share an id';
  if (state.wallets.filter((w) => w.owner.type === 'common').length !== 1) {
    return 'there must be exactly one common fund';
  }

  const ids = (list: readonly { id: Id }[]) => new Set(list.map((x) => x.id));
  const people = ids(state.people);
  const households = ids(state.households);
  const wallets = ids(state.wallets);
  const templates = ids([...CATALOG, ...state.customTemplates]);

  for (const { owner } of state.wallets) {
    if (owner.type === 'household' && !households.has(owner.householdId))
      return 'unknown household';
    if (owner.type === 'person' && !people.has(owner.personId)) return 'unknown person';
  }
  if (!state.people.every((p) => households.has(p.householdId))) return 'unknown household';
  if (!state.incomeStreams.every((s) => people.has(s.personId))) return 'unknown person';
  for (const item of state.items) {
    if (!templates.has(item.templateId)) return 'unknown building';
    if (!wallets.has(item.ownerWalletId)) return 'unknown wallet';
    if (!(item.paidBy ?? []).every((p) => wallets.has(p.walletId))) return 'unknown wallet';
    if (item.upkeepPayer && payerProblem(state, item.upkeepPayer)) return 'bad payer';
  }
  if (state.expenses.some((e) => payerProblem(state, e.payer))) return 'bad payer';
  for (const loan of state.loans) {
    if (!wallets.has(loan.borrowerWalletId)) return 'unknown wallet';
    if (!loan.cosignerIds.every((id) => people.has(id))) return 'unknown person';
  }
  const pending = state.pendingEvent;
  if (pending && !EVENTS.some((e) => e.id === pending.eventId)) return 'unknown event';
  return null;
}

export function loadGame(text: string): LoadResult {
  const fail = (reason: string): LoadResult => ({ ok: false, reason });
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return fail('This save is damaged and cannot be read.');
  }
  const version = (data as { version?: unknown } | null)?.version;
  if (typeof version !== 'number') return fail('This is not a Homestead save.');
  if (version > SAVE_VERSION) return fail('This save was made by a newer version of the game.');

  let record = data as Record<string, unknown>;
  for (let v = version; v < SAVE_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) return fail('This save is too old to open.');
    record = migrate(record);
  }

  const parsed = gameStateSchema.safeParse(record);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!;
    return fail(`This save is damaged (${issue.path.join('.') || 'game'}: ${issue.message}).`);
  }
  const broken = brokenReference(parsed.data);
  return broken ? fail(`This save is damaged (${broken}).`) : { ok: true, state: parsed.data };
}
