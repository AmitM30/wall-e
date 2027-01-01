import { BUILDINGS, type Building } from './skills';
import { store } from './store';

/** Which Moon Base buildings have been earned so far. */
export async function unlockedBuildings(): Promise<Set<string>> {
  const skills = await store.allSkills();
  const mastered = new Set(skills.filter((s) => s.state === 'mastered').map((s) => s.skillId));
  const missions = new Set(await store.get<number[]>('lander.completed', []));
  const open = new Set<string>();
  for (const b of BUILDINGS) {
    if (b.skillId && mastered.has(b.skillId)) open.add(b.id);
    if (b.landerMission && missions.has(b.landerMission)) open.add(b.id);
  }
  return open;
}

export function buildingFor(opts: { skillId?: string; landerMission?: number }): Building | undefined {
  return BUILDINGS.find(
    (b) =>
      (opts.skillId !== undefined && b.skillId === opts.skillId) ||
      (opts.landerMission !== undefined && b.landerMission === opts.landerMission),
  );
}
