// Chooses the scene that shows each kind of mission.
import { IndustryScene } from './industry.js';
import { BattleScene } from './battle.js';
import { FlightScene } from './flight.js';
import { ForgeScene } from './forge.js';
import { OpsScene, LandScene } from './maps.js';
import { DealScene, AuctionScene, HypeScene } from './trade.js';
import { SortScene, TrackScene, SearchScene, LeadsScene } from './survey.js';
import { OutfitScene, RingsScene, RouteScene } from './rig.js';

const SCENES = { industry: IndustryScene, command: BattleScene, fly: FlightScene, ops: OpsScene, land: LandScene, deal: DealScene, auction: AuctionScene, hype: HypeScene, sort: SortScene, track: TrackScene, search: SearchScene, leads: LeadsScene, outfit: OutfitScene, rings: RingsScene, route: RouteScene };
for (const k of ['heat', 'trace', 'spin', 'pull', 'billiards', 'align', 'chop']) SCENES[k] = ForgeScene;
export const sceneFor = (v, m, o) => new SCENES[m.kind](v, m, o);
