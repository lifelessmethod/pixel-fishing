export const WEATHERS = [
  { id: "clear", location: 0, name: "Ясно", description: "Обычные шансы на все виды", fish: [] },
  { id: "rain", location: 0, name: "Дождь", description: "Чаще клюют скумбрия и лаврак", fish: ["mackerel", "bass"] },
  { id: "cold", location: 0, name: "Холодный туман", description: "Чаще клюют камбала и лаврак", fish: ["flounder", "bass"] },
  { id: "clear", location: 1, name: "Ясно", description: "Обычные шансы на все виды", fish: [] },
  { id: "bloom", location: 1, name: "Цветение рифа", description: "Чаще клюют клоун, попугай и скат", fish: ["clown", "parrot", "ray"] },
  { id: "rain", location: 1, name: "Тропический ливень", description: "Чаще клюёт жёлтопёрый тунец", fish: ["tuna"] },
  { id: "clear", location: 2, name: "Ясно", description: "Обычные шансы на все виды", fish: [] },
  { id: "aurora", location: 2, name: "Северное сияние", description: "Чаще клюют удильщик и Король глубин", fish: ["lantern", "king"] },
  { id: "storm", location: 2, name: "Глубокий шторм", description: "Чаще клюют хаулиодия и ремнетел", fish: ["fang", "oar"] }
];

export function weatherFor(location, id) {
  return WEATHERS.find((weather) => weather.location === location && weather.id === id) || WEATHERS.find((weather) => weather.location === location);
}

export const LOCATIONS = [
  {
    id: "bay", name: "Тихая бухта", short: "БУХТА", cost: 0, requiredCatch: 0,
    description: "Спокойная вода и некрупная рыба",
    sky: ["#79c9c5", "#d6e6c8"], water: ["#287d8c", "#155369", "#0b344e"],
    accent: "#ffd166"
  },
  {
    id: "reef", name: "Коралловый риф", short: "РИФ", cost: 900, requiredCatch: 12,
    description: "Больше редких видов и мутаций",
    sky: ["#f29f7c", "#ffd69a"], water: ["#257f87", "#15556b", "#102f4c"],
    accent: "#ef6f6c"
  },
  {
    id: "abyss", name: "Северная бездна", short: "БЕЗДНА", cost: 3000, requiredCatch: 35,
    description: "Глубоководная рыба и Король глубин",
    sky: ["#48516e", "#8a7c91"], water: ["#263f5d", "#152a48", "#091a32"],
    accent: "#9ad1d4"
  }
];

export const RARITIES = {
  common: { name: "Обычная", color: "#b8c9c3", multiplier: 1 },
  uncommon: { name: "Необычная", color: "#70d6a5", multiplier: 1.6 },
  rare: { name: "Редкая", color: "#59c3c3", multiplier: 2.7 },
  epic: { name: "Эпическая", color: "#c595e8", multiplier: 4.5 },
  legendary: { name: "Легендарная", color: "#ffd166", multiplier: 8 }
};

export const MUTATIONS = [
  { id: "none", name: "Без мутации", chance: 0.82, multiplier: 1, color: null },
  { id: "golden", name: "Золотая", chance: 0.07, multiplier: 2.4, color: "#ffd166" },
  { id: "crystal", name: "Кристальная", chance: 0.05, multiplier: 3.2, color: "#9ee7ef" },
  { id: "shadow", name: "Теневая", chance: 0.035, multiplier: 4, color: "#8e79a8" },
  { id: "albino", name: "Альбинос", chance: 0.025, multiplier: 4.8, color: "#fff4dc" }
];

export const FISH = [
  { id: "sprat", location: 0, name: "Морская килька", rarity: "common", minDepth: 0, min: 0.2, max: 1.1, base: 20, difficulty: 0.6, color: "#b7d7c8", shape: 0 },
  { id: "mackerel", location: 0, name: "Полосатая скумбрия", rarity: "common", minDepth: 12, min: 0.8, max: 3.4, base: 34, difficulty: 0.85, color: "#70a9a1", shape: 1 },
  { id: "flounder", location: 0, name: "Каменная камбала", rarity: "uncommon", minDepth: 25, min: 1.6, max: 6.8, base: 60, difficulty: 1, color: "#b29a72", shape: 2 },
  { id: "bass", location: 0, name: "Серебряный лаврак", rarity: "rare", minDepth: 48, min: 3, max: 11, base: 105, difficulty: 1.2, color: "#c1d6cf", shape: 1 },
  { id: "clown", location: 1, name: "Рифовый клоун", rarity: "common", minDepth: 0, min: 0.3, max: 1.5, base: 42, difficulty: 0.8, color: "#ee8d54", shape: 0 },
  { id: "parrot", location: 1, name: "Рыба-попугай", rarity: "uncommon", minDepth: 18, min: 1.2, max: 5.5, base: 76, difficulty: 1.05, color: "#53c4a5", shape: 2 },
  { id: "ray", location: 1, name: "Пятнистый скат", rarity: "rare", minDepth: 38, min: 5, max: 22, base: 150, difficulty: 1.45, color: "#7294a1", shape: 3 },
  { id: "tuna", location: 1, name: "Жёлтопёрый тунец", rarity: "epic", minDepth: 58, min: 12, max: 48, base: 245, difficulty: 1.7, color: "#d6be64", shape: 1 },
  { id: "lantern", location: 2, name: "Светящийся удильщик", rarity: "uncommon", minDepth: 0, min: 1, max: 5, base: 105, difficulty: 1.2, color: "#7fa49f", shape: 4 },
  { id: "fang", location: 2, name: "Клыкастая хаулиодия", rarity: "rare", minDepth: 24, min: 2, max: 9, base: 190, difficulty: 1.6, color: "#7986a3", shape: 0 },
  { id: "oar", location: 2, name: "Ремнетел-змеевик", rarity: "epic", minDepth: 52, min: 8, max: 35, base: 310, difficulty: 1.85, color: "#bd7081", shape: 5 },
  { id: "king", location: 2, name: "Король глубин", rarity: "legendary", minDepth: 96, min: 35, max: 95, base: 700, difficulty: 2.05, color: "#e0b85e", shape: 4, legendary: true }
];

export const UPGRADES = [
  { id: "rod", name: "Карбоновое удилище", description: "+10 м предельной глубины и +12 кг прочности", max: 5, baseCost: 140 },
  { id: "reel", name: "Морская катушка", description: "Быстрее вываживание рыбы", max: 5, baseCost: 160 },
  { id: "line", name: "Плетёная леска", description: "Медленнее растёт натяжение, быстрее спадает", max: 5, baseCost: 150 },
  { id: "lure", name: "Сияющая приманка", description: "Быстрее клёв и выше шанс редкой мутации", max: 5, baseCost: 180 }
];

export function upgradeCost(upgrade, level) {
  return Math.round(upgrade.baseCost * (1 + level * 1.05));
}
