/**
 * The prototype's sample homestead. Its single $7,500 of outside income is split between four
 * made-up earners in two households.
 */
export const SAMPLE = {
  name: 'Willow Creek',
  acres: 5,
  startYear: 2027,
  cash: 12_000_000,
  contributionBps: 6_000,
  households: ['Mom and Dad', 'Son and Daughter-in-law'],
  people: [
    {
      name: 'Dad',
      age: 52,
      household: 0,
      hoursPerWeek: 15,
      income: 350_000,
      skills: ['carpentry', 'mechanic'],
    },
    {
      name: 'Mom',
      age: 50,
      household: 0,
      hoursPerWeek: 20,
      income: 100_000,
      skills: ['gardening', 'cooking', 'finance'],
    },
    { name: 'Son', age: 24, household: 1, hoursPerWeek: 10, income: 250_000, skills: ['animals'] },
    {
      name: 'Daughter-in-law',
      age: 23,
      household: 1,
      hoursPerWeek: 8,
      income: 50_000,
      skills: ['gardening'],
    },
  ],
  mortgage: { principal: 25_000_000 },
  items: [
    { templateId: 'house', x: 200, y: 90 },
    { templateId: 'garden', x: 90, y: 200 },
    { templateId: 'coop', x: 150, y: 170 },
    { templateId: 'well', x: 270, y: 150 },
    { templateId: 'orchard', x: 300, y: 260 },
  ],
  intro:
    'Sample homestead loaded: a 5-acre plot with a farmhouse, garden, coop, well and young orchard, financed with a 30-year mortgage.',
} as const;
