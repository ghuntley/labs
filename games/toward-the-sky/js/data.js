// Game catalog: parts, fuel recipes, chores, meals, flight computer modules, perks, quests

export const PARTS = {
  nose: [
    { id: "cap", name: "Bottle Cap", mass: 0.02, drag: 0.34, cpOffset: 0.14, cost: 0, tier: 1, color: 0x35c5ff, desc: "Starter soda bottle cap." },
    { id: "paper", name: "Paper Cone", mass: 0.03, drag: 0.24, cpOffset: 0.12, cost: 8, tier: 1, color: 0xf4e8c1, desc: "Taped notebook cone. Cuts drag." },
    { id: "aero", name: "Blue Aero Cone", mass: 0.06, drag: 0.16, cpOffset: 0.10, cost: 22, tier: 1, color: 0x26b7ff, desc: "Smooth molded nose cone." },
    { id: "fiberglass", name: "Fiberglass Ogive", mass: 0.22, drag: 0.10, cpOffset: 0.09, cost: 65, tier: 2, color: 0xff4c3b, desc: "High-speed model rocket nose." },
    { id: "titanium", name: "Orbital Fairing", mass: 0.90, drag: 0.06, cpOffset: 0.08, cost: 240, tier: 3, color: 0xe6ecf5, desc: "Space-rated heat-shield fairing." },
  ],
  body: [
    { id: "soda500", name: "500ml Soda Bottle", mass: 0.08, length: 0.78, radius: 0.14, maxFuel: 1.0, burnBonus: 0.0, cost: 0, tier: 1, kind: "water", desc: "Classic backyard bottle." },
    { id: "fizz2l", name: "2L Fizzy Bottle", mass: 0.14, length: 1.02, radius: 0.17, maxFuel: 1.65, burnBonus: 0.7, cost: 14, tier: 1, kind: "water", desc: "Holds more water & pressure." },
    { id: "tandem", name: "Twin-Bottle Stack", mass: 0.24, length: 1.38, radius: 0.17, maxFuel: 2.3, burnBonus: 1.3, cost: 34, tier: 1, kind: "water", desc: "Duct-taped double bottle." },
    { id: "alutube", name: "Aluminum Airframe", mass: 0.85, length: 1.75, radius: 0.18, maxFuel: 4.5, burnBonus: 1.8, cost: 90, tier: 2, kind: "solid", desc: "Built for solid rocket motors." },
    { id: "composite", name: "Two-Stage Core", mass: 2.4, length: 2.35, radius: 0.22, maxFuel: 11.0, burnBonus: 3.5, cost: 260, tier: 3, kind: "liquid", hasStage: true, desc: "Booster + upper stage decoupler!" },
    { id: "orbital", name: "Orbital Heavy Stack", mass: 5.5, length: 2.95, radius: 0.26, maxFuel: 26.0, burnBonus: 7.0, cost: 620, tier: 3, kind: "liquid", hasStage: true, sideBoosters: true, desc: "Side boosters built to breach 100 km." },
  ],
  fins: [
    { id: "cardboard", name: "Cardboard Fins", mass: 0.01, lift: 2.4, drag: 0.05, cost: 0, tier: 1, color: 0xc99c63, desc: "Cut from cereal boxes." },
    { id: "balsa", name: "Balsa Wood Fins", mass: 0.025, lift: 3.4, drag: 0.04, cost: 12, tier: 1, color: 0xd9b37c, desc: "Stiff & light model wood." },
    { id: "plastic", name: "Blue Plastic Fins", mass: 0.018, lift: 4.1, drag: 0.032, cost: 28, tier: 1, color: 0x2aa8ff, desc: "Waterproof, crisp lift." },
    { id: "carbon", name: "Swept Carbon Fins", mass: 0.04, lift: 6.2, drag: 0.02, cost: 95, tier: 2, color: 0x2d3748, desc: "Supersonic swept profile." },
    { id: "gimbal", name: "Active Grid Fins", mass: 0.09, lift: 8.5, drag: 0.016, cost: 280, tier: 3, color: 0x8e9fb8, desc: "High-authority orbital control." },
  ],
  fuel: [
    { id: "water", name: "Tap Water + Air", mass: 0.35, thrust: 26, burnTime: 1.5, cost: 0, tier: 1, mode: "water", desc: "Pump with your bike pump!" },
    { id: "fizzy", name: "Fizzy Soda + Mints", mass: 0.42, thrust: 48, burnTime: 2.1, cost: 18, tier: 1, mode: "water", desc: "Extra foam kick on launch." },
    { id: "solid_s", name: "Small Candy Grain", mass: 0.9, thrust: 135, burnTime: 3.4, cost: 55, tier: 2, mode: "solid", craftable: true, desc: "Craft in Fuel Lab for quality boost." },
    { id: "solid_l", name: "Large Solid Booster", mass: 1.8, thrust: 340, burnTime: 5.5, cost: 145, tier: 2, mode: "solid", craftable: true, desc: "Roars past the cloud deck." },
    { id: "cryo", name: "Cryo Liquid Engine", mass: 4.2, thrust: 1250, burnTime: 11.5, cost: 360, tier: 3, mode: "liquid", craftable: true, desc: "Deep-throttling stratosphere drive." },
    { id: "hyper", name: "Orbital Hyper-Drive", mass: 8.0, thrust: 3600, burnTime: 20.0, cost: 780, tier: 3, mode: "liquid", craftable: true, desc: "Pushes past the 100 km Kármán line!" },
  ],
  nozzle: [
    { id: "cork", name: "Cork Stopper", mass: 0.02, eff: 1.0, hasChute: false, cost: 0, tier: 1, desc: "Basic rubber-cork release." },
    { id: "garden", name: "Garden Valve Nozzle", mass: 0.04, eff: 1.18, hasChute: false, cost: 16, tier: 1, desc: "+18% thrust efficiency." },
    { id: "chute_noz", name: "Chute-Pack Nozzle", mass: 0.08, eff: 1.24, hasChute: true, cost: 42, tier: 1, desc: "Adds recovery parachute +24% eff." },
    { id: "delaval", name: "De Laval Bell + Chute", mass: 0.25, eff: 1.48, hasChute: true, cost: 135, tier: 2, desc: "Supersonic bell nozzle + chute." },
    { id: "vacbell", name: "Vacuum Bell + Chute", mass: 0.60, eff: 1.85, hasChute: true, cost: 380, tier: 3, desc: "Space-optimized nozzle + chute." },
  ],
};

export const PAINTS = [
  { id: "coke", name: "Classic Soda", color: "#d63031", accent: "#ffffff" },
  { id: "sky", name: "Sky Blue", color: "#29b6f6", accent: "#fff3b0" },
  { id: "nasa", name: "White & Red", color: "#f1f5f9", accent: "#e53935" },
  { id: "orange", name: "SLS Orange", color: "#f59e0b", accent: "#ffffff" },
  { id: "mint", name: "Backyard Mint", color: "#34d399", accent: "#0f172a" },
  { id: "midnight", name: "Starlight", color: "#1e293b", accent: "#38bdf8" },
];

export const DECALS = ["NONE", "SKY", "FUTURE", "STAR", "USA-01"];

export const CHORES = [
  { id: "mow", name: "Mow Neighbor's Lawn", pay: 7, energy: 18, icon: "🌿", desc: "Swipe/tap all tall grass patches clean." },
  { id: "trash", name: "Trash Bag Pickup", pay: 6, energy: 14, icon: "🗑️", desc: "Toss every trash bag into the wheelie bin." },
  { id: "paper", name: "Newspaper Delivery", pay: 5, energy: 12, icon: "📰", desc: "Hit all 6 suburban mailboxes." },
  { id: "garage", name: "Garage Cleanup", pay: 10, energy: 24, icon: "🧰", desc: "Clear & organize the neighbor's garage." },
];

export const MEALS = [
  { id: "toast", name: "Butter Toast", ingCost: 1, energy: 22, knowledge: 6, sell: 3, steps: ["Bread", "Toast", "Butter"], icon: "🍞" },
  { id: "hotdog", name: "Backyard Hotdog", ingCost: 2, energy: 34, knowledge: 14, sell: 6, steps: ["Bun", "Sausage", "Mustard"], icon: "🌭" },
  { id: "burger", name: "Birthday Burger", ingCost: 4, energy: 50, knowledge: 24, sell: 12, steps: ["Bottom Bun", "Patty", "Cheese", "Lettuce", "Top Bun"], icon: "🍔" },
  { id: "lobster", name: "Boiled Lobster", ingCost: 8, energy: 75, knowledge: 45, sell: 24, steps: ["Pot", "Lobster", "Lemon", "Butter"], icon: "🦞" },
];

export const FUEL_RECIPES = [
  { id: "solid_s", name: "Small Candy Grain", ingredientA: "Sugar", targetA: 25, ingredientB: "Fizz oxidizer", targetB: 17, cost: 6, desc: "Weigh both ingredients on the kitchen scale, then static-fire in the vice!" },
  { id: "solid_l", name: "Large Solid Booster", ingredientA: "Caramel Mix", targetA: 42, ingredientB: "Booster Salt", targetB: 28, cost: 14, desc: "High-impulse solid grain for cloud-piercing launches." },
  { id: "cryo", name: "Cryo Liquid Blend", ingredientA: "Cold Fuel", targetA: 55, ingredientB: "Oxidizer", targetB: 35, cost: 28, desc: "Precision ratio for stratosphere & spaceflight." },
];

export const FLIGHT_MODULES = [
  { id: "camera", name: "Camera Module", cost: 28, icon: "📷", desc: "Live onboard Rocket-Cam PiP + 30% bonus MyTube earnings." },
  { id: "ejection", name: "Ejection Module", cost: 40, icon: "🪂", desc: "Auto-deploys parachute at apogee for safe recovery." },
  { id: "wings", name: "Wing Control Module", cost: 55, icon: "🎛️", desc: "Unlocks left/right flight steering & active fin stabilization." },
  { id: "autostage", name: "Auto-Stage Sequencer", cost: 110, icon: "⚡", desc: "Auto-decouples & ignites Stage 2 right at booster burnout." },
];

export const PERKS = [
  { id: "glue", name: "Ultralight Tape", reqLevel: 2, desc: "-10% dry rocket mass." },
  { id: "sand", name: "Sanded Nose & Fins", reqLevel: 3, desc: "-14% aerodynamic drag." },
  { id: "pour", name: "Steady Hands", reqLevel: 4, desc: "+15% Fuel Lab thrust quality." },
  { id: "viral", name: "Viral Thumbnails", reqLevel: 5, desc: "+35% MyTube cash & subs." },
];

export const ALTITUDE_ZONES = [
  { min: 0, name: "BACKYARD", skyTop: "#3898ff", skyBot: "#bfe6ff" },
  { min: 80, name: "NEIGHBORHOOD", skyTop: "#287ee8", skyBot: "#9fd6ff" },
  { min: 500, name: "CLOUD DECK", skyTop: "#1a5ec8", skyBot: "#85c1f5" },
  { min: 3000, name: "TROPOSPHERE", skyTop: "#0e3c96", skyBot: "#4c8be0" },
  { min: 15000, name: "STRATOSPHERE", skyTop: "#06194a", skyBot: "#1c4a9c" },
  { min: 50000, name: "MESOSPHERE", skyTop: "#020717", skyBot: "#0b2254" },
  { min: 100000, name: "OUTER SPACE", skyTop: "#000208", skyBot: "#030b1e" },
];

export const QUESTS = [
  { id: "q1", label: "Launch your birthday bottle rocket", check: (s) => s.flights >= 1 },
  { id: "q2", label: "Upload a flight video to MyTube", check: (s) => s.mytubeUploads >= 1 },
  { id: "q3", label: "Do a neighborhood chore for cash", check: (s) => s.choresDone >= 1 },
  { id: "q4", label: "Cook a meal in the kitchen", check: (s) => s.mealsCooked >= 1 },
  { id: "q5", label: "Reach 150 m altitude", check: (s) => s.bestAlt >= 150 },
  { id: "q6", label: "Craft & test fuel in the Fuel Lab", check: (s) => s.fuelCrafted >= 1 },
  { id: "q7", label: "Break through the 1 km cloud deck", check: (s) => s.bestAlt >= 1000 },
  { id: "q8", label: "Reach the 15 km Stratosphere", check: (s) => s.bestAlt >= 15000 },
  { id: "q9", label: "Reach 100 km Outer Space!", check: (s) => s.bestAlt >= 100000 },
];
