import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Plan, Profile, makePlan } from '../lib/meals/planner';
import { priceBook } from '../lib/meals/prices';
import { useHome } from './useHome';
import { DEFAULT_PROFILE, useMeals } from './useMeals';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, AppState: { addEventListener: () => ({ remove() {} }), currentState: 'active' } }));

const home = () => useHome.getState();
const meals = () => useMeals.getState();

beforeEach(() => {
  useHome.setState({ chores: [], history: [], items: [], undo: null });
  useMeals.setState({ profile: null, plan: null, stock: {}, cooked: [], chores: {} });
});

describe('undo', () => {
  it('takes back only what the action did', () => {
    const wash = home().saveChore({ name: 'Wash the dishes', room: 'Kitchen', everyDays: 1, minutes: 10, where: 'home', turns: ['Tim', 'Ana'], turn: 0 });
    const errand = home().saveChore({ name: 'Pay the rent', room: 'Errands', everyDays: null, minutes: 10, where: 'out' });
    home().markDone(wash);
    expect(home().chores[0].turn).toBe(1);
    // Added, renamed and finished while the Undo bar was up.
    home().addToList('Eggs');
    home().saveChore({ ...home().chores[0], name: 'Wash all the dishes' });
    home().undoLast();
    expect(home().items.map((i) => i.name)).toEqual(['Eggs']);
    expect(home().chores[0]).toMatchObject({ name: 'Wash all the dishes', lastDone: null, turn: 0 });
    expect(home().history).toEqual([]);

    // A finished one-off and a deleted chore come back where they were.
    home().markDone(errand);
    expect(home().chores).toHaveLength(1);
    home().undoLast();
    home().removeChore(wash);
    home().undoLast();
    expect(home().chores.map((c) => c.id)).toEqual([wash, errand]);
  });

  it('keeps earlier completions when the latest is undone', () => {
    const id = home().saveChore({ name: 'Sweep', room: 'Bedroom', everyDays: 1, minutes: 10, where: 'home' });
    const yesterday = Date.now() - 86_400_000;
    home().markDone(id, yesterday);
    home().markDone(id);
    home().undoLast();
    expect(home().history.map((h) => h.at)).toEqual([yesterday]);
    expect(home().chores[0].lastDone).toBe(yesterday);
  });

  it('takes a grocery back out of the kitchen', () => {
    home().addToList('Eggs');
    home().buy(home().items[0].id);
    expect(meals().stock.egg.qty).toBe(30);
    home().undoLast();
    expect(home().items.map((i) => i.name)).toEqual(['Eggs']);
    expect(meals().stock.egg).toBeUndefined();
  });

  it('puts back what an undone Cook chore used up', () => {
    const plan = makePlan({ ...DEFAULT_PROFILE, budget: 9000 }, priceBook(null, 'palengke'), { seed: 1, start: 1 });
    const slot = plan.slots.find((s) => s.cook)!;
    const id = home().saveChore({ name: 'Cook', room: 'Kitchen', everyDays: null, minutes: 30, where: 'home' });
    const stock = Object.fromEntries(plan.grocery.map((g) => [g.id, { qty: 5000, at: Date.now() }]));
    useMeals.setState({ plan, stock, chores: { [slot.key]: id } });
    home().markDone(id);
    expect(meals().cooked).toEqual([slot.key]);
    expect(meals().stock).not.toEqual(stock);
    home().undoLast();
    expect(meals().cooked).toEqual([]);
    expect(meals().stock).toEqual(stock);
  });
});

describe('changing a planned dish', () => {
  it("keeps what's at home off the list", () => {
    const profile: Profile = { ...DEFAULT_PROFILE, budget: 9000 };
    const book = priceBook(null, 'palengke');
    // The pantry says there's plenty of rice, garlic and onion. That's not in the profile.
    for (const name of ['Rice', 'Garlic', 'Onion']) home().saveItem({ name, aisle: 'Other', store: null, note: '', tracked: true, lastsDays: null });
    useMeals.setState({ profile, book });
    const plan: Plan = makePlan({ ...profile, have: meals().haveNow() }, book, { seed: 2, start: 1 });
    useMeals.setState({ plan });
    const before = plan.grocery.filter((g) => g.have).map((g) => g.id);
    expect(before).toContain('rice');

    const slot = plan.slots.find((s) => s.cook)!;
    meals().toggleSide(slot.key, 'ensaladang-kamatis');
    meals().toggleSide(slot.key, 'ensaladang-kamatis');
    expect(meals().plan!.grocery.filter((g) => g.have).map((g) => g.id)).toEqual(before);
    expect(meals().plan!.total).toBe(plan.total);

    // Something ticked off the list halfway through still counts toward the plan's total.
    const bought = plan.grocery.find((g) => !g.have)!;
    useMeals.setState({ stock: { [bought.id]: { qty: bought.need, at: Date.now() } } });
    meals().swap(slot.key, slot.recipeId);
    expect(meals().plan!.grocery.find((g) => g.id === bought.id)!.have).toBe(false);
  });
});
