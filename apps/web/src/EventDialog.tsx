import { describeEvent, type GameState } from '@homestead/sim';

export function EventDialog({
  game,
  onChoose,
}: {
  game: GameState;
  onChoose: (choice: number) => void;
}) {
  const event = describeEvent(game);
  if (!event) return null;
  const firstOpen = event.choices.findIndex((c) => c.affordable);

  return (
    <div className="overlay">
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="event-title">
        <div className={event.bad ? 'art bad-art' : 'art'} />
        <h2 id="event-title">{event.title}</h2>
        <p>{event.text}</p>
        {event.choices.map((choice, i) => (
          <button
            key={choice.label}
            className={i === 0 ? 'choice primary' : 'choice'}
            disabled={!choice.affordable}
            autoFocus={i === firstOpen}
            onClick={() => onChoose(i)}
          >
            <span>{choice.label}</span>
            {choice.note && <small>{choice.note}</small>}
            {!choice.affordable && <small>Not enough in the common fund.</small>}
          </button>
        ))}
      </div>
    </div>
  );
}
