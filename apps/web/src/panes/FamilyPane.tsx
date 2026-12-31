import {
  RULES,
  hoursAvailable,
  hoursNeeded,
  type Action,
  type GameState,
  type IncomeStream,
  type Person,
  type SimEvent,
  type Skill,
  type UpdatePersonAction,
} from '@homestead/sim';
import { dateText } from '../format';
import { ConfirmButton } from './ConfirmButton';
import { Field } from './Field';

export type Dispatch = (action: Action) => SimEvent[] | null;

const SKILLS: Record<Skill, string> = {
  carpentry: 'Buildings cost 10% less',
  gardening: 'Crops +15%',
  animals: 'Livestock +15%',
  mechanic: 'Repairs half price',
  finance: 'New loans 0.5% cheaper',
  cooking: 'Food sells +10% (canning, baking)',
};
const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const NEW_HOUSEHOLD = 'new';

function IncomeEditor({
  game,
  stream,
  dispatch,
}: {
  game: GameState;
  stream: IncomeStream;
  dispatch: Dispatch;
}) {
  const save = (change: Partial<IncomeStream>) =>
    dispatch({ type: 'setIncome', stream: { ...stream, ...change } }) !== null;
  const rule = stream.contribution;
  return (
    <fieldset className="sub">
      <legend>{stream.name}</legend>
      <div className="pair">
        <Field label="Source" value={stream.name} onCommit={(name) => save({ name })} />
        <Field
          label="Amount ($)"
          type="number"
          value={stream.amount / 100}
          onCommit={(v) => save({ amount: Math.round(Number(v) * 100) })}
        />
      </div>
      <div className="pair">
        <label>
          How often
          <select
            value={stream.frequency}
            onChange={(e) => save({ frequency: e.target.value as IncomeStream['frequency'] })}
          >
            <option value="weekly">Weekly</option>
            <option value="biweekly">Every 2 weeks</option>
            <option value="monthly">Monthly</option>
            <option value="annual">Yearly</option>
          </select>
        </label>
        <Field
          label="Raise each year (%)"
          type="number"
          value={stream.annualRaiseBps / 100}
          onCommit={(v) => save({ annualRaiseBps: Math.round(Number(v) * 100) })}
        />
      </div>
      {game.moneyMode !== 'common' && (
        <div className="pair">
          <label>
            To the common fund
            <select
              value={rule.type}
              onChange={(e) =>
                save({
                  contribution:
                    e.target.value === 'percent'
                      ? { type: 'percent', bps: 5_000 }
                      : { type: 'fixed', amount: 0 },
                })
              }
            >
              <option value="percent">A percentage</option>
              <option value="fixed">A fixed amount</option>
            </select>
          </label>
          {rule.type === 'percent' ? (
            <Field
              key="percent"
              label="Share (%)"
              type="number"
              value={rule.bps / 100}
              onCommit={(v) =>
                save({ contribution: { type: 'percent', bps: Math.round(Number(v) * 100) } })
              }
            />
          ) : (
            <Field
              key="fixed"
              label="Each month ($)"
              type="number"
              value={rule.amount / 100}
              onCommit={(v) =>
                save({ contribution: { type: 'fixed', amount: Math.round(Number(v) * 100) } })
              }
            />
          )}
        </div>
      )}
      {stream.endMonth !== undefined && (
        <p className="muted">Ends after {dateText(game, stream.endMonth)}.</p>
      )}
      <ConfirmButton
        label="Remove income"
        confirm="Tap again to remove"
        onConfirm={() => dispatch({ type: 'removeIncome', streamId: stream.id })}
      />
    </fieldset>
  );
}

function PersonCard({
  game,
  person,
  dispatch,
}: {
  game: GameState;
  person: Person;
  dispatch: Dispatch;
}) {
  const update = (changes: UpdatePersonAction['changes']) =>
    dispatch({ type: 'updatePerson', personId: person.id, changes }) !== null;
  const ownWallet = game.wallets.some(
    (w) => w.owner.type === 'person' && w.owner.personId === person.id,
  );
  return (
    <section className="card form" aria-label={person.name}>
      <h2>{person.name}</h2>
      <Field label="Name" value={person.name} onCommit={(name) => update({ name })} />
      <div className="pair">
        <Field
          label="Age"
          type="number"
          value={person.age}
          onCommit={(v) => update({ age: Number(v) })}
        />
        <Field
          label="Hours a week"
          type="number"
          value={person.hoursPerWeek}
          onCommit={(v) => update({ hoursPerWeek: Number(v) })}
        />
      </div>
      <label>
        Household
        <select
          value={person.householdId}
          onChange={(e) =>
            update(
              e.target.value === NEW_HOUSEHOLD
                ? { newHousehold: `${person.name}’s household` }
                : { householdId: e.target.value },
            )
          }
        >
          {game.households.map((h) => (
            <option key={h.id} value={h.id}>
              {h.name}
            </option>
          ))}
          <option value={NEW_HOUSEHOLD}>Start a new household</option>
        </select>
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={ownWallet}
          onChange={(e) => update({ ownWallet: e.target.checked })}
        />
        Has their own wallet
      </label>
      <div className="chips" role="group" aria-label="Skills">
        {(Object.keys(SKILLS) as Skill[]).map((skill) => {
          const has = (person.skills[skill] ?? 0) > 0;
          return (
            <button
              key={skill}
              className="chip"
              aria-pressed={has}
              onClick={() => update({ skills: { ...person.skills, [skill]: has ? 0 : 1 } })}
            >
              {title(skill)}
            </button>
          );
        })}
      </div>
      {game.incomeStreams
        .filter((s) => s.personId === person.id)
        .map((s) => (
          <IncomeEditor key={s.id} game={game} stream={s} dispatch={dispatch} />
        ))}
      <div className="row">
        <button
          className="small"
          onClick={() =>
            dispatch({
              type: 'setIncome',
              stream: {
                personId: person.id,
                name: `${person.name}’s job`,
                amount: 0,
                frequency: 'monthly',
                startMonth: game.month,
                annualRaiseBps: 0,
                contribution: { type: 'percent', bps: 6_000 },
              },
            })
          }
        >
          Add income
        </button>
        <ConfirmButton
          label="Remove person"
          confirm={`Tap again to remove ${person.name}`}
          onConfirm={() => dispatch({ type: 'removePerson', personId: person.id })}
        />
      </div>
    </section>
  );
}

export function FamilyPane({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  return (
    <>
      <p className="muted">
        {Math.round(hoursAvailable(game))} h/wk available, chores need {hoursNeeded(game)} h/wk.
        Short-handed farms produce less. Kids under {RULES.labor.adultAge} count for up to{' '}
        {RULES.labor.childMaxHours} h/wk.
      </p>
      {game.people.map((p) => (
        <PersonCard key={p.id} game={game} person={p} dispatch={dispatch} />
      ))}
      <button
        className="primary"
        onClick={() => {
          const household = game.households.at(-1);
          dispatch({
            type: 'addPerson',
            name: 'New member',
            age: 30,
            hoursPerWeek: 10,
            skills: {},
            ...(household ? { householdId: household.id } : { newHousehold: 'Household' }),
          });
        }}
      >
        Add a person
      </button>
      <section className="card">
        <h2>What skills do</h2>
        <ul>
          {Object.entries(SKILLS).map(([skill, effect]) => (
            <li key={skill}>
              <b>{title(skill)}</b>
              <span>{effect}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
