// Who is who.
export const VOICES = {"dingphone": "ding", "shenphone": "shen", "warn": "listener", "janitor": "elder", "magang": "man", "zhang": "officer", "cmdr": "elder", "lihua": "woman", "control": "officer", "cop": "sha", "major": "bai", "cia": "stanton", "brit": "newton", "doctor": "officer", "labdir": "man", "wen": "sage", "follower": "man", "zhou": "king", "fuxi": "elder", "minister": "guardm", "mozi": "sage", "rider": "guardm", "pope": "king", "aristotle": "sage", "galileo": "scholar", "vinci": "elder", "knight": "guardm", "crowd": "man", "xu": "woman", "abbot": "elder", "qin": "king", "astro": "sha", "admin": "pan", "philo": "sage", "writer": "woman", "coder": "man", "exec": "officer", "journo": "bai", "secgen": "chang", "advisor": "scholar", "envoy": "yang", "rebel": "man", "rebel2": "guardm", "rafael": "bai", "maiden": "guard", "guard2": "man", "expert": "man", "accomplice": "guardm", "pupil": "sha", "pupil2": "dong", "hunter": "elder", "feng": "wife", "minister2": "officer", "rg1": "woman", "rg2": "guard", "rg3": "shen", "chief": "man", "chief2": "officer", "radio": "guardm", "consul2": "officer", "warlord": "stanton", "sophon": "game"};
export const NAMES = {"narr": "", "wang": "Wang Miao", "shi": "Shi Qiang", "ye": "Ye Wenjie", "yeold": "Ye Wenjie", "ding": "Ding Yi", "dingphone": "Ding Yi", "chang": "General Chang Weisi", "shen": "Shen Yufei", "shenphone": "Shen Yufei", "wei": "Wei Cheng", "pan": "Pan Han", "zhetai": "Ye Zhetai", "shao": "Shao Lin", "lei": "Commissar Lei", "yang": "Yang Weining", "bai": "Bai Mulin", "evans": "Mike Evans", "stanton": "Colonel Stanton", "sha": "Sha Ruishan", "wife": "Li Yao", "dong": "Yang Dong", "guard": "Red Guard", "guardm": "Red Guard", "officer": "Interrogator", "newton": "Newton", "neumann": "Von Neumann", "einstein": "Einstein", "game": "Three Body", "listener": "Listener 1379", "warn": "The message", "princeps": "Princeps", "consul": "Science Consul", "janitor": "Old janitor", "magang": "Ma Gang", "zhang": "Director Zhang", "cmdr": "Company commander", "lihua": "Cheng Lihua", "control": "Control room", "cop": "Young officer", "major": "Major", "cia": "CIA officer", "brit": "British colonel", "doctor": "Eye doctor", "labdir": "Lab director", "wen": "King Wen of Zhou", "follower": "Follower", "zhou": "King Zhou of Shang", "fuxi": "Fu Xi", "minister": "Minister", "mozi": "Mozi", "rider": "Rider", "pope": "Pope Gregory", "aristotle": "Aristotle", "galileo": "Galileo", "vinci": "Leonardo da Vinci", "knight": "Knight", "crowd": "The crowd", "xu": "Xu Bingbing", "abbot": "Abbot", "qin": "Qin Shi Huang", "astro": "Astronomy minister", "admin": "Game administrator", "philo": "Philosopher", "writer": "Novelist", "coder": "Software executive", "exec": "Power executive", "journo": "Reporter", "secgen": "Secretary-General", "advisor": "Science advisor", "envoy": "Trisolaran", "rebel": "ETO member", "rebel2": "ETO member", "rafael": "Rafael", "maiden": "Bodyguard", "guard2": "Duty officer", "expert": "Explosives expert", "accomplice": "ETO fighter", "pupil": "Village student", "pupil2": "Village student", "hunter": "Hunter Qi", "feng": "Feng", "minister2": "Deputy minister", "rg1": "Former Red Guard", "rg2": "Former Red Guard", "rg3": "Former Red Guard", "chief": "Village chief", "chief2": "Team leader", "radio": "Observation post", "consul2": "Monitoring Consul", "warlord": "Military Consul", "sophon": "Sophon"};
export const nameOf = (w, scene) => (w === 'wang' && scene?.ch?.id === 'copernicus' ? 'Wang Miao (Copernicus)' : NAMES[w] ?? w);
export const COLORS = {
  wang: '#8fc4ff', shi: '#f0b070', ye: '#e8a0a8', yeold: '#e8a0a8', ding: '#b8e08a', dingphone: '#b8e08a', chang: '#c8d0a0', shen: '#a8e0e8', shenphone: '#a8e0e8',
  wei: '#d8c8a0', pan: '#ff8a70', zhetai: '#d0d0e0', lei: '#e0a060', yang: '#a8d8b0', evans: '#e0d080', game: '#ffc860', warn: '#ff7060', listener: '#80d0ff',
  princeps: '#ffb040', consul: '#70ffc8', warlord: '#ff7050', sophon: '#ff7060', consul2: '#c0c8d0', wen: '#d8c0a0', zhou: '#e08080', qin: '#f0a040', einstein: '#e8e8e8',
};
// Voices with no body in the scene.
export const UNSEEN = ['narr', 'dingphone', 'shenphone', 'warn', 'game', 'control', 'doctor', 'crowd', 'admin', 'radio', 'sophon', 'janitor', 'dong', 'rider', 'chief2'];

const BODY = {
  officer: 'interrogator', zhang: 'cadre', minister2: 'cadre', rebel: 'civm2', rebel2: 'civm', accomplice: 'civm', expert: 'trooper',
  minister: 'astro', guard2: 'soldier67', consul2: 'warlord',
};
const INGAME = new Set(['kingwen', 'mozi', 'copernicus', 'newton', 'pendulum']);
const CORPS = new Set(['spring', 'redcoast1']);
const LATER = new Set(['evans', 'second']);

export function bodyOf(id, scene) {
  if (UNSEEN.includes(id)) return null;
  if (scene?.o?.form === 'fly' && id === scene.who) return null;
  const ch = scene?.ch?.id;
  if (id in BODY) return BODY[id];
  if (id === 'wang') return INGAME.has(ch) ? 'wanggame' : scene?.id === 'lab' ? 'wanglab' : 'wang';
  if (id === 'ye') return CORPS.has(ch) ? 'yecorps' : LATER.has(ch) || scene?.id === 'reunion' || scene?.id === 'grounds' ? 'yemid' : ch === 'madness' ? 'ye' : 'yebase';
  if (id === 'shao' && ch === 'repent') return 'shaoold';
  if (id === 'evans' && ch === 'second') return 'evans2';
  return id;
}
// Body language for each emotion: [clip, head pitch, head tilt]
export const EMO = {
  angry: ['angry', 0.05, 0], furious: ['angry', 0.08, 0], commanding: ['talk', -0.05, 0], determined: ['talk', 0, 0], urgent: ['talk', 0.05, 0], shouting: ['angry', -0.05, 0],
  afraid: ['nervous', 0.05, 0.05], panicked: ['nervous', 0, 0.08], anxious: ['nervous', 0.08, 0.05], desperate: ['nervous', 0.05, 0.06], pleading: ['nervous', 0.05, 0.1],
  sad: ['talk2', 0.18, 0.05], grieving: ['talk2', 0.25, 0.05], weary: ['talk2', 0.12, 0.04], hollow: ['idle', 0.1, 0], pained: ['nervous', 0.15, 0.1],
  tender: ['talk2', 0.05, 0.1], warm: ['talk', 0, 0.06], amused: ['talk', -0.04, 0.08], joking: ['talk', -0.05, 0.1], smug: ['talk', -0.1, 0.06], sarcastic: ['talk2', -0.03, 0.1], wry: ['talk2', 0, 0.07],
  cold: ['talk2', -0.04, 0], menacing: ['talk2', 0.12, 0.04], grave: ['talk2', 0.05, 0], dread: ['talk2', 0.05, 0], whisper: ['talk2', 0.06, 0.05],
  curious: ['talk', 0, 0.12], confused: ['talk2', 0, 0.14], surprised: ['talk', -0.1, 0], awed: ['talk2', -0.15, 0], reverent: ['talk2', -0.08, 0],
  excited: ['talk', -0.05, 0.05], triumphant: ['cheer', -0.1, 0], relieved: ['talk', -0.06, 0.05], impatient: ['talk', 0.03, -0.06], disgusted: ['talk2', -0.08, -0.08],
};
