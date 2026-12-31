import type { GrammarModule, PostProcessorModule } from "../common.ts";
import {
  findProtectedSpans,
  type FormatterOptions,
  getSourceLanguage,
  getStringVariables,
  isProtected,
  type ProcessorOptions,
  withCapitalizeOption,
} from "../common.ts";

const ELIDED_FORMS: Readonly<Record<string, string>> = {
  le: "l",
  la: "l",
  je: "j",
  me: "m",
  te: "t",
  se: "s",
  ne: "n",
  de: "d",
  que: "qu",
};

export const NO_ELISION_STEMS: readonly string[] = [
  "hâbl",
  "hach",
  "hagard",
  "hai",
  "haï",
  "hâl",
  "halbran",
  "halle",
  "hallebard",
  "hallier",
  "hamac",
  "hamada",
  "hameau",
  "hammam",
  "hamster",
  "hamburger",
  "han",
  "happ",
  "harang",
  "harass",
  "harcel",
  "harde",
  "hardi",
  "harem",
  "hareng",
  "hargn",
  "haric",
  "harnach",
  "harnais",
  "harp",
  "harfang",
  "hart",
  "hasard",
  "hasch",
  "hât",
  "hau",
  "hav",
  "hay",
  "haw",
  "heaum",
  "henn",
  "héraut",
  "hériss",
  "héron",
  "herse",
  "hêtr",
  "heurt",
  "hibou",
  "hideu",
  "hiss",
  "hobb",
  "hoch",
  "hockey",
  "holland",
  "homar",
  "hongr",
  "honni",
  "hont",
  "hoqu",
  "hord",
  "hott",
  "houbl",
  "houe",
  "houill",
  "houl",
  "houp",
  "hour",
  "housp",
  "houss",
  "houx",
  "hubl",
  "huch",
  "huard",
  "hué",
  "huer",
  "hugu",
  "huit",
  "hun",
  "hupp",
  "hurl",
  "hurlu",
  "huss",
  "husk",
  "hutt",
  "hyèn",
  "onz",
  "uhlan",
  "ya",
  "yé",
  "yeoman",
  "yeti",
  "yi",
  "yo",
  "yu",
];

export const NO_ELISION_WORDS: ReadonlySet<string> = new Set([
  "hall",
  "halls",
  "halo",
  "halos",
  "hariyama",
  "haydaim",
  "hep",
  "héricendre",
  "héros",
  "hi",
  "hic",
  "hip",
  "hippie",
  "hippies",
  "hisui",
  "hoenn",
  "hold",
  "hoopa",
  "hot",
  "ho-oh",
  "hoothoot",
  "heatran",
  "heatranite",
  "houndour",
  "houndoom",
  "hoopa",
  "hotte-de-fer",
  "hurle-queue",
  "oui",
  "yen",
]);

const VOWEL_START = /^[aeiouyàâäéèêëîïôöùûüœæh]/i;

// A standalone "1" (or 1 with decimals) is read "un" and elides after "de"/"que" ("d’1", "qu’1").
// Numbers like 10 or 1 000 and ordinals like 1er are excluded.
const ONE_PATTERN = "1(?![\\p{L}\\p{N}]|[.,]\\d{3}(?!\\d)|\\s\\d{3}(?!\\d))";
const NUMBER_ELISION_WORDS = new Set(["de", "que"]);

const ELISION_PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}'’\\-‐‑])(${Object.keys(ELIDED_FORMS).join("|")})\\s+((?:@\\w\\{[^}]*\\})*)(\\p{L}[\\p{L}'’-]*|${ONE_PATTERN})`,
  "giu",
);

export function startsWithVowelSound(word: string, ignoreExceptions = false): boolean {
  if (!VOWEL_START.test(word)) {
    return false;
  }
  if (ignoreExceptions) {
    return true;
  }
  const firstPart = word.toLowerCase().split(/[-’']/)[0];
  return !NO_ELISION_WORDS.has(firstPart) && !NO_ELISION_STEMS.some(stem => firstPart.startsWith(stem));
}

export function applyFrenchElision(text: string, protectedValues: readonly string[] = []): string {
  const spans = findProtectedSpans(text, protectedValues);
  return text.replace(ELISION_PATTERN, (match, article: string, markup: string, next: string, offset: number) => {
    const isNumber = next === "1";
    const elides = isNumber ? NUMBER_ELISION_WORDS.has(article.toLowerCase()) : startsWithVowelSound(next);
    if (!elides || isProtected(spans, offset)) {
      return match;
    }
    const base = ELIDED_FORMS[article.toLowerCase()];
    return `${article.slice(0, base.length)}’${markup}${next}`;
  });
}

// Restrict contraction to interpolated wild/foe affixes; "de le" can also introduce a pronoun.
function contractFrenchPokemonAffixes(text: string, variables: readonly string[]): string {
  const affixStarts = new Set(
    findProtectedSpans(text, variables.filter(value => /^le .+ (?:sauvage|ennemi)$/u.test(value))).map(
      ([start]) => start,
    ),
  );
  const protectedSpans = findProtectedSpans(text, variables);
  return text.replace(
    /(?<![\p{L}\p{N}'’])(de|à)(\s+)le(?=\s)/giu,
    (match, preposition: string, whitespace: string, offset: number) => {
      if (isProtected(protectedSpans, offset) || !affixStarts.has(offset + preposition.length + whitespace.length)) {
        return match;
      }
      if (preposition === "DE") {
        return "DU";
      }
      const contraction = preposition.toLocaleLowerCase("fr") === "à" ? "au" : "du";
      return preposition[0] === preposition[0].toLocaleUpperCase("fr")
        ? contraction[0].toLocaleUpperCase("fr") + contraction.slice(1)
        : contraction;
    },
  );
}

export class FrenchElisionProcessor implements PostProcessorModule {
  public readonly name = "french-elision";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    if (!getSourceLanguage(options, translator).startsWith("fr")) {
      return value;
    }
    const variables = getStringVariables(options);
    return contractFrenchPokemonAffixes(applyFrenchElision(value, variables), variables);
  }
}

export type FrenchNounCode = "m" | "f" | "mp" | "fp" | "mh" | "fh";

const NOUN_LISTS: Readonly<Record<FrenchNounCode, string>> = {
  m: `
    Méga-Bracelet, Poignet Dynamax, Total Soin, PP Plus, PP Max, Multi Exp, Équilibr’Exp, Muscle +, Poireau,
    Évoluroc, Poké Écrin, Bandeau, Témoin, Charbon, Aimant, PV Plus, Fer, Calcium, Zinc, Carbone, Aucun,
    Améliorator, CD Douteux, Tissu Fauche, Électriseur, Magmariseur, Protecteur, Chantibonbon, Métal Composite
  `,
  f: `
    Poké Ball, Super Ball, Hyper Ball, Rogue Ball, Master Ball, Luxe Ball, Poké Ball Dorée,
    Carte, Esquive, Guérison, Résugraine, Lentilscope, Loupe, Bonbonnière, Protéine, Bel’Écaille, Obsidienne,
    Gracidée, Necroluna, Necrosol, Vive Griffe
  `,
  mp: "Restes, Trésors, Maxi Champis, PV",
  fp: "Lunettes Noires, Rênes de l’Unité du Froid, Rênes de l’Unité d’Effroi, stats",
  mh: "",
  fh: "Heatranite",
};

const HEAD_LISTS: Readonly<Record<"m" | "f", string>> = {
  m: `
    Charme, Jeton, Module, Masque, Rouleau, Globe, Galet, Bol, Bracelet, Orbe, Jus, Grelot, Poing, Croc,
    Élixir, Parfum, Rappel, Bec, Pic, Sable, Mouchoir, Sac, Bonbon, Gâteau, Ducat, Trou, Bloc, Fil, Miroir,
    Vase, Bouclier, Sachet, Emblème, Scanner, Pointeau, Champi, Œuf, Sprint, Filet
  `,
  f: `
    Baie, Pierre, Plaque, ROM, Gemme, Méteorite, Potion, Huile, Poudre, Théière, Pomme, Écaille, Roche,
    Plume, Graine, Glace, Cuillère, Ceinture, Peau, Eau, Rune, Balle, Masse, Dent, Griffe, Flute, Couronne,
    Armure, Lentille, Pièce, Pépite, Boue, Cendre, Herbe, Rosée, Épée, Fraise, Boite,
    Attaque, Défense, Atq., Déf., Vitesse, Précision
  `,
};

const MEGA_STONE_PATTERN = /[iï]te( [xyz])?$/;

export function toFrenchNounKey(name: string): string {
  return name.trim().toLowerCase().normalize("NFC").replace(/\s+/g, " ");
}

let nounCodes: Map<string, FrenchNounCode> | undefined;
let headCodes: Map<string, FrenchNounCode> | undefined;

function parseList(list: string, code: FrenchNounCode, target: Map<string, FrenchNounCode>): void {
  for (const name of list.split(",")) {
    if (name.trim() !== "") {
      target.set(toFrenchNounKey(name), code);
    }
  }
}

function buildLookups(): Map<string, FrenchNounCode> {
  if (nounCodes === undefined || headCodes === undefined) {
    nounCodes = new Map();
    headCodes = new Map();
    for (const [code, list] of Object.entries(NOUN_LISTS) as [FrenchNounCode, string][]) {
      parseList(list, code, nounCodes);
    }
    for (const [code, list] of Object.entries(HEAD_LISTS) as ["m" | "f", string][]) {
      parseList(list, code, headCodes);
    }
  }
  return nounCodes;
}

export function getFrenchNounCode(name: string): FrenchNounCode | undefined {
  const key = toFrenchNounKey(name);
  const exact = buildLookups().get(key);
  if (exact !== undefined) {
    return exact;
  }
  for (const word of key.split(" ")) {
    const code = headCodes?.get(word);
    if (code !== undefined) {
      return code;
    }
  }
  return MEGA_STONE_PATTERN.test(key) ? "f" : undefined;
}

export type FrenchArticleForm = "definite" | "indefinite" | "de" | "a" | "possessive" | "demonstrative";

interface NounInfo {
  feminine: boolean;
  plural: boolean;
  elides: boolean;
}

function lookupNoun(noun: string): NounInfo {
  const code = getFrenchNounCode(noun);
  if (code === undefined) {
    return { feminine: false, plural: false, elides: startsWithVowelSound(noun) };
  }
  return {
    feminine: code.startsWith("f"),
    plural: code.includes("p"),
    elides: !code.includes("h") && startsWithVowelSound(noun, true),
  };
}

interface ArticleForms {
  masculine: string;
  feminine: string;
  elided?: string;
  vowelMasculine?: string;
  vowelFeminine?: string;
  plural: string;
}

const ARTICLE_FORMS: Readonly<Record<FrenchArticleForm, ArticleForms>> = {
  definite: { masculine: "le", feminine: "la", elided: "l’", plural: "les" },
  indefinite: { masculine: "un", feminine: "une", plural: "des" },
  de: { masculine: "du", feminine: "de la", elided: "de l’", plural: "des" },
  a: { masculine: "au", feminine: "à la", elided: "à l’", plural: "aux" },
  possessive: { masculine: "son", feminine: "sa", vowelFeminine: "son", plural: "ses" },
  demonstrative: { masculine: "ce", feminine: "cette", vowelMasculine: "cet", plural: "ces" },
};

export function withFrenchArticle(noun: string, form: FrenchArticleForm): string {
  const { feminine, plural, elides } = lookupNoun(noun);
  const forms = ARTICLE_FORMS[form];

  if (plural) {
    return `${forms.plural} ${noun}`;
  }
  if (elides && forms.elided) {
    return `${forms.elided}${noun}`;
  }
  const plainForm = feminine ? forms.feminine : forms.masculine;
  const vowelForm = feminine ? forms.vowelFeminine : forms.vowelMasculine;
  return `${(elides && vowelForm) || plainForm} ${noun}`;
}

function withFrenchPossessiveDeterminer(noun: string): string {
  const { feminine, plural, elides } = lookupNoun(noun);
  const forms = ARTICLE_FORMS.possessive;
  if (plural) {
    return forms.plural;
  }
  if (feminine && !elides) {
    return forms.feminine;
  }
  return (elides && forms.vowelFeminine) || forms.masculine;
}

const AL_EXCEPTIONS = new Set(["bal", "festival", "carnaval", "chacal", "récital", "régal"]);

export function pluralizeFrenchWord(word: string): string {
  const lower = word.toLowerCase();
  if (/^[\p{Lu}\d.+]+$/u.test(word) || /[.’'+]$/.test(word) || /[sxz]$/.test(lower)) {
    return word;
  }
  if (/e?au$/.test(lower)) {
    return `${word}x`;
  }
  if (lower.endsWith("al") && !AL_EXCEPTIONS.has(lower)) {
    return `${word.slice(0, -2)}aux`;
  }
  return `${word}s`;
}

// Multi-word names are never guessed: each one needs an explicit plural here, otherwise it stays unchanged.
// Format: singular = plural (one per line). Names that are invariable can be omitted.
const PLURAL_FORMS = `
  Accro Griffe = Accros Griffe
  Balle Lumière = Balles Lumière
  Bandeau Choix = Bandeaux Choix
  Boite Jetons = Boites Jetons
  Boue Noire = Boues Noires
  Bracelet Macho = Bracelets Macho
  Cendre Sacrée = Cendres Sacrées
  Champi Mémoriel = Champis Mémoriels
  Charme Chroma = Charmes Chroma
  Charme Exp = Charmes Exp
  Charme Exp Doré = Charmes Exp Dorés
  Charme Ovale = Charmes Ovales
  Charme Soin = Charmes Soin
  Charme Stabilité = Charmes Stabilité
  Charme Talent = Charmes Talent
  Dent Océan = Dents Océan
  Écaille Océan = Écailles Océan
  Élixir Max = Élixirs Max
  Filet Doré = Filets Dorés
  Graine Magique = Graines Magiques
  Grelot Coque = Grelots Coque
  Grelot Zen = Grelots Zen
  Herbe Blanche = Herbes Blanches
  Huile Max = Huiles Max
  Hyper Bonbon = Hyper Bonbons
  Hyper Potion = Hyper Potions
  Jeton Brulure = Jetons Brulure
  Jeton Dégâts = Jetons Dégâts
  Jeton Fusion = Jetons Fusion
  Jeton Paralysie = Jetons Paralysie
  Jeton Poison = Jetons Poison
  Jeton Protection = Jetons Protection
  Jeton Soin = Jetons Soin
  Jeton Ténacité = Jetons Ténacité
  Jeton Total Soin = Jetons Total Soin
  Jus de Caratroc Pourri = Jus de Caratroc Pourris
  Jus de Caratroc Sucré = Jus de Caratroc Sucrés
  Lentille Multi = Lentilles Multi
  Masse Os = Masses Os
  Maxi Pépite = Maxi Pépites
  Mini Trou Noir = Mini Trous Noirs
  Métal Composite = Métaux Composites
  Méga-Bracelet = Méga-Bracelets
  Œuf Chance = Œufs Chance
  Œuf d’Or = Œufs d’Or
  Orbe Flamme = Orbes Flamme
  Orbe Téracristal = Orbes Téracristal
  Orbe Toxique = Orbes Toxiques
  Parfum Max = Parfums Max
  Pièce Rune = Pièces Rune
  Poignet Dynamax = Poignets Dynamax
  Poing de Colère = Poings de Colère
  Poing Doré = Poings Dorés
  Pointeau ADN = Pointeaux ADN
  Poké Écrin = Poké Écrins
  Potion Max = Potions Max
  Poudre Métal = Poudres Métal
  Poudre Vite = Poudres Vite
  Rappel Max = Rappels Max
  Roche Mystique = Roches Mystiques
  Roche Royale = Roches Royales
  Rosée Âme = Rosées Âme
  Sac à Baies = Sacs à Baies
  Scanner d’IV = Scanners d’IV
  Sprint Bouclier = Sprints Bouclier
  Super Bonbon = Super Bonbons
  Super Charme Exp = Super Charmes Exp
  Super Parfum = Super Parfums
  Super Potion = Super Potions
  Tissu Fauche = Tissus Fauche
  Total Soin = Total Soins
  Vieux Ducat = Vieux Ducats
  Vieux Gâteau = Vieux Gâteaux
  Vive Griffe = Vives Griffes
`;

let pluralForms: Map<string, string> | undefined;

function getPluralForms(): Map<string, string> {
  if (pluralForms === undefined) {
    pluralForms = new Map();
    for (const line of PLURAL_FORMS.split("\n")) {
      const [singular, plural] = line.split("=").map(part => part.trim());
      if (singular && plural) {
        pluralForms.set(toFrenchNounKey(singular), plural);
      }
    }
  }
  return pluralForms;
}

// Names that stay unchanged: plural-only nouns, invariable words, acronyms and abbreviations
const INVARIABLE_NAMES = new Set(["équilibr’exp", "multi exp", "muscle +"]);

export function pluralizeFrenchName(name: string): string {
  const key = toFrenchNounKey(name);
  const code = buildLookups().get(key);
  if (code?.includes("p") || INVARIABLE_NAMES.has(key)) {
    return name;
  }
  const listed = getPluralForms().get(key);
  if (listed !== undefined) {
    return listed;
  }
  const words = name.trim().split(" ");
  if (words.length === 1) {
    return getFrenchNounCode(name) === undefined ? name : pluralizeFrenchWord(name);
  }
  if (/^baie \S+$/.test(key) || MEGA_STONE_PATTERN.test(key)) {
    return [pluralizeFrenchWord(words[0]), ...words.slice(1)].join(" ");
  }
  const ball = /^(.+ )Ball( Dorée)?$/.exec(name.trim());
  if (ball) {
    return `${ball[1]}Balls${ball[2] ? " Dorées" : ""}`;
  }
  return name;
}

function shouldPluralize(options?: FormatterOptions): boolean {
  if (options?.plural === false || options?.plural === "false") {
    return false;
  }
  if (options?.plural === true || options?.plural === "true") {
    return true;
  }
  const count = Number((options as (FormatterOptions & { count?: unknown }) | undefined)?.count);
  return Number.isFinite(count) && Math.abs(count) >= 2;
}

export function agreeFrenchWord(word: string, feminine: boolean, plural: boolean): string {
  let result = word;
  if (feminine && !/e$/i.test(result)) {
    result += "e";
  }
  if (plural && !/[sx]$/i.test(result)) {
    result += "s";
  }
  return result;
}

function agreeWithNoun(value: unknown, options?: FormatterOptions): string {
  const word = (options as (FormatterOptions & { word?: string }) | undefined)?.word;
  if (!word) {
    return "";
  }
  const info = lookupNoun(String(value));
  const gender = (options as (FormatterOptions & { gender?: string }) | undefined)?.gender?.toLowerCase();
  const feminine = gender === undefined ? info.feminine : gender.startsWith("f");
  return agreeFrenchWord(word, feminine, info.plural || shouldPluralize(options));
}

function agreeVerbWithNoun(value: unknown, options?: FormatterOptions): string {
  const { singular, pluralForm } = options as (FormatterOptions & { singular?: string; pluralForm?: string }) ?? {};
  if (!singular || !pluralForm) {
    throw new Error("fr_verb requires both singular and pluralForm options");
  }
  return lookupNoun(String(value)).plural || shouldPluralize(options) ? pluralForm : singular;
}

export const FRENCH_ARTICLE_FORMATS: Readonly<Record<string, FrenchArticleForm>> = {
  fr_definite: "definite", //le; la; l’; les
  fr_indefinite: "indefinite", //un; une; des
  fr_de: "de", //du; de la; de l’; des
  fr_a: "a", //au; à la; à l’; aux
  fr_possessive: "possessive", //son; sa; son; ses
  fr_demonstrative: "demonstrative", //ce; cette; cet; ces
};

export function createFrenchArticleFormatter(form: FrenchArticleForm) {
  return withCapitalizeOption((value: unknown) => withFrenchArticle(String(value), form));
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new FrenchElisionProcessor()],
  formatters: {
    fr_definite: createFrenchArticleFormatter("definite"),
    fr_indefinite: createFrenchArticleFormatter("indefinite"),
    fr_de: createFrenchArticleFormatter("de"),
    fr_a: createFrenchArticleFormatter("a"),
    fr_possessive: createFrenchArticleFormatter("possessive"),
    fr_possessive_det: withCapitalizeOption((value: unknown) => withFrenchPossessiveDeterminer(String(value))),
    fr_demonstrative: createFrenchArticleFormatter("demonstrative"),
    fr_agree: withCapitalizeOption(agreeWithNoun),
    fr_verb: withCapitalizeOption(agreeVerbWithNoun),
    fr_plural: withCapitalizeOption((value, options) =>
      shouldPluralize(options) ? pluralizeFrenchName(String(value)) : String(value),
    ),
  },
};
