export type DemoScope = { userId: string; revision: number };
let current: DemoScope | null = null;
export const demoSession = {
  current: () => current,
  bind: (value: DemoScope | null) => { current = value; },
  matches: (value: DemoScope | null) => value?.userId === current?.userId && value?.revision === current?.revision,
  token: (id: string) => `portfolio:${id}`,
};
