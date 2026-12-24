// Where the mech may go in each mission: metres to each side, and from north to south.
import { CHURCH_HALF, CHURCH_Z, FIELD_HALF } from './field.ts';
import { MARCH_IDS, type MarchId, ROUTES } from './routes.ts';

export type Mission = 'drill' | 'beach' | 'church' | MarchId;
export const MISSIONS: Mission[] = ['drill', 'beach', 'church', ...MARCH_IDS];
interface Area {
  half: number;
  north: number;
  south: number;
  rim: number; // how far beyond `half` the others may stand (nobody walks off the bridge)
}
const marchArea = (id: MarchId): Area => {
  const { half, startZ, endZ } = ROUTES[id];
  return { half, north: endZ, south: startZ + 6, rim: id === 'bridge' ? 0.4 : 4 };
};
export const AREAS: Record<Mission, Area> = {
  drill: { half: 16, north: -1050, south: -978, rim: 4 },
  beach: { half: FIELD_HALF, north: -Infinity, south: Infinity, rim: 4 },
  church: { half: CHURCH_HALF, north: CHURCH_Z - 46, south: CHURCH_Z + 4, rim: 4 },
  bridge: marchArea('bridge'),
  town: marchArea('town'),
  station: marchArea('station'),
  capital: marchArea('capital'),
};
export const nextMission = (id: Mission): Mission | undefined => MISSIONS[MISSIONS.indexOf(id) + 1];
