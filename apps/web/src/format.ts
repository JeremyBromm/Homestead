import { dollars, type GameState, type Wallet } from '@homestead/sim';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const money = dollars;
export const signedMoney = (cents: number) => `${cents >= 0 ? '+' : ''}${dollars(cents)}`;

export const monthName = (month: number) => MONTHS[month % 12]!;
export const dateText = (game: GameState, month = game.month) =>
  `${monthName(month)} ${game.startYear + Math.floor(month / 12)}`;

export function walletName(game: GameState, { owner }: Wallet): string {
  if (owner.type === 'common') return 'Common fund';
  if (owner.type === 'household') {
    return game.households.find((h) => h.id === owner.householdId)?.name ?? 'Household';
  }
  return `${game.people.find((p) => p.id === owner.personId)?.name ?? 'Someone'}’s own`;
}
