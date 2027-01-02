// Shared vocabulary. Every name here is promised by the owner of that system.
import { MORE } from './morecues.js';
const L = s => s.trim().split(/\s+/);

// Score. Original music in the spirit of each moment.
export const MUSIC = L(`title chase swagger drift comic tense club sneaky wistful spree grief dread fever gameshow numb boom rave elegy heist escape`);
export const AMBIENCE = L(`room flat pub crowd club street traffic night park moor wind rain train coach hospital office underwater drone quiet`);
export const SFX = L(`
  ui back next deny tick count good bad perfect goal fail done pickup coin cash
  step stepout stepsneak stepwet land jump vault skid bump whoosh
  punch slap thud fall grab shove whistle kick bounce net post cheer groan
  cue clack pot rip glass smash clink pour gulp splash bubbles flush chain drip
  door slam knock lock bolt buzzer creak zip keys drawer paper page switch
  phone ring dial hangup shutter freeze sting heartbeat breath gasp snore cough laugh applause murmur
  horn brakes engine siren alarm trainpass traindoor bus
  click pellet bark meow weights vcr static fanfare buzzerwrong ding chips crunch squelch rattle
  cards shuffle till stamp`);

// Body animation. Loops hold; one-shots return to what came before.
export const ANIMS = L(`
  idle idle2 look nervous angry sad think arms listen proud talk talk2 talkAngry talkSad talkNervous laugh
  sit sitTable sitTalk sitThink sitGround slump recline lie lieSide lieFront sleep sprawl kneel kneelUp crouch sneakIdle
  dance dance2 dance3 cheer cheer2 work table read phone hold carry push rail drive aim cue drink smoke eat cower guard
  swim tread crawl drag stagger lean bonnet mourn clap`);
export const ONCE = L(`
  hit fall getup shrug wave yes no knock pick reach throw swing punch punch2 headbutt shove kick tackle dive header save
  jump vault roll dodge stumble shoot pot slap toast shake grab`);
export const GAITS = L(`walk walkFast walkSlow jog run sprint limp sneak carry stagger swagger`);

ANIMS.push(...MORE.anims); ONCE.push(...MORE.once); GAITS.push(...MORE.gaits);

export const LOOKS = L(`day overcast rain golden sunset dawn dusk night floodlit mist underwater`);
export const INSIDE = L(`day dim night warm squalid pub club clinical fever neon`);
// Screen treatments for g.grade(). All run 0..1.
export const GRADES = L(`haze fever drain freeze warp underwater drunk mono grain scope stretch bleach rush vhs chill`);
export const BURSTS = L(`dust splash spark smoke leaves earth paper glass glint breath beer notes feathers debris bubbles confetti spit steam`);
