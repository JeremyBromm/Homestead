import type { GameState, Id, Person, Skill, Wallet } from '@homestead/shared';
import { commonWalletId } from './calc';
import { refuse, type ActionResult, type SimEvent } from './result';
import { closeWallet } from './wallets';

/** Join an existing household, or start a new one with its own wallet. */
export type HouseholdChoice =
  { householdId: Id; newHousehold?: never } | { newHousehold: string; householdId?: never };

interface PersonDetails {
  name: string;
  age: number;
  relationship?: string;
  skills: Partial<Record<Skill, number>>;
  hoursPerWeek: number;
}

export type AddPersonAction = { type: 'addPerson'; ownWallet?: boolean } & PersonDetails &
  HouseholdChoice;

export interface UpdatePersonAction {
  type: 'updatePerson';
  personId: Id;
  changes: Partial<PersonDetails> & { ownWallet?: boolean } & (HouseholdChoice | object);
}

export interface RemovePersonAction {
  type: 'removePerson';
  personId: Id;
}

function detailsProblem(d: Partial<PersonDetails>): string | null {
  if (d.name !== undefined && !d.name.trim()) return 'Enter a name.';
  if (d.age !== undefined && !(d.age >= 0 && d.age <= 130)) return 'Enter an age from 0 to 130.';
  if (d.hoursPerWeek !== undefined && !(d.hoursPerWeek >= 0 && d.hoursPerWeek <= 168)) {
    return 'Hours per week must be from 0 to 168.';
  }
  if (d.skills && !Object.values(d.skills).every((level) => level >= 0)) return 'Bad skill level.';
  return null;
}

const householdWallet = (state: GameState, householdId: Id) =>
  state.wallets.find((w) => w.owner.type === 'household' && w.owner.householdId === householdId);
const personWallet = (state: GameState, personId: Id) =>
  state.wallets.find((w) => w.owner.type === 'person' && w.owner.personId === personId);

/** Takes the next id, moving the counter on. */
function takeId(state: GameState, prefix: string): [GameState, Id] {
  return [{ ...state, nextId: state.nextId + 1 }, `${prefix}${state.nextId}`];
}

function addWallet(state: GameState, owner: Wallet['owner']): GameState {
  const [next, id] = takeId(state, 'w');
  return { ...next, wallets: [...next.wallets, { id, owner, balance: 0 }] };
}

function chooseHousehold(state: GameState, choice: HouseholdChoice): [GameState, Id] | string {
  if (choice.householdId !== undefined) {
    return state.households.some((h) => h.id === choice.householdId)
      ? [state, choice.householdId]
      : 'Unknown household.';
  }
  const name = choice.newHousehold.trim();
  if (!name) return 'Name the household.';
  const [next, id] = takeId(state, 'h');
  const added = { ...next, households: [...next.households, { id, name }] };
  return [addWallet(added, { type: 'household', householdId: id }), id];
}

/** Drops a household nobody lives in. Its wallet passes to the common fund. */
function closeIfEmpty(state: GameState, householdId: Id, events: SimEvent[]): GameState {
  if (state.people.some((p) => p.householdId === householdId)) return state;
  const wallet = householdWallet(state, householdId);
  const next = wallet ? closeWallet(state, wallet.id, commonWalletId(state), events) : state;
  return { ...next, households: next.households.filter((h) => h.id !== householdId) };
}

export function addPerson(state: GameState, action: AddPersonAction): ActionResult {
  const problem = detailsProblem(action);
  if (problem) return refuse(problem);
  const chosen = chooseHousehold(state, action);
  if (typeof chosen === 'string') return refuse(chosen);
  const [withHousehold, householdId] = chosen;
  const [withId, id] = takeId(withHousehold, 'p');
  const person: Person = {
    id,
    name: action.name.trim(),
    age: action.age,
    householdId,
    skills: { ...action.skills },
    hoursPerWeek: action.hoursPerWeek,
    ...(action.relationship && { relationship: action.relationship }),
  };
  let next: GameState = { ...withId, people: [...withId.people, person] };
  if (action.ownWallet) next = addWallet(next, { type: 'person', personId: id });
  return { ok: true, state: next, events: [{ type: 'personAdded', personId: id }] };
}

export function updatePerson(state: GameState, action: UpdatePersonAction): ActionResult {
  const person = state.people.find((p) => p.id === action.personId);
  if (!person) return refuse('No such person.');
  const changes = action.changes as Partial<PersonDetails> & {
    ownWallet?: boolean;
    householdId?: Id;
    newHousehold?: string;
  };
  const problem = detailsProblem(changes);
  if (problem) return refuse(problem);

  let next = state;
  let householdId = person.householdId;
  if (changes.householdId !== undefined || changes.newHousehold !== undefined) {
    const chosen = chooseHousehold(state, changes as HouseholdChoice);
    if (typeof chosen === 'string') return refuse(chosen);
    [next, householdId] = chosen;
  }

  const { name, age, relationship, skills, hoursPerWeek, ownWallet } = changes;
  const updated: Person = {
    ...person,
    householdId,
    ...(name !== undefined && { name: name.trim() }),
    ...(age !== undefined && { age }),
    ...(relationship !== undefined && { relationship }),
    ...(skills !== undefined && { skills: { ...skills } }),
    ...(hoursPerWeek !== undefined && { hoursPerWeek }),
  };
  next = { ...next, people: next.people.map((p) => (p.id === person.id ? updated : p)) };

  const events: SimEvent[] = [];
  const own = personWallet(next, person.id);
  if (ownWallet === true && !own) next = addWallet(next, { type: 'person', personId: person.id });
  if (ownWallet === false && own) {
    const into = householdWallet(next, householdId)?.id ?? commonWalletId(next);
    next = closeWallet(next, own.id, into, events);
  }
  if (householdId !== person.householdId) {
    next = closeIfEmpty(next, person.householdId, events);
  }
  return { ok: true, state: next, events };
}

export function removePerson(state: GameState, action: RemovePersonAction): ActionResult {
  const person = state.people.find((p) => p.id === action.personId);
  if (!person) return refuse('No such person.');
  const events: SimEvent[] = [{ type: 'personRemoved', personId: person.id }];

  let next: GameState = {
    ...state,
    people: state.people.filter((p) => p !== person),
    incomeStreams: state.incomeStreams.filter((s) => s.personId !== person.id),
    modifiers: state.modifiers.filter(
      (m) => !(m.effect.type === 'hours' && m.effect.personId === person.id),
    ),
    loans: state.loans.map((l) => ({
      ...l,
      cosignerIds: l.cosignerIds.filter((id) => id !== person.id),
    })),
  };
  const own = personWallet(next, person.id);
  if (own) {
    const stays = next.people.some((p) => p.householdId === person.householdId);
    const home = stays ? householdWallet(next, person.householdId)?.id : undefined;
    next = closeWallet(next, own.id, home ?? commonWalletId(next), events);
  }
  next = closeIfEmpty(next, person.householdId, events);
  return { ok: true, state: next, events };
}
