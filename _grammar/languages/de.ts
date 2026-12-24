import type { FormatterOptions, GrammarModule, PostProcessorModule } from "../common.ts";
import {
  findProtectedSpans,
  getSourceLanguage,
  getStringVariables,
  isProtected,
  type ProcessorOptions,
  withCapitalizeOption,
} from "../common.ts";

const CONTRACTION_PATTERN =
  /(?<![\p{L}\p{N}'’])(an|auf|bei|durch|für|in|über|um|unter|von|vor|zu)(\s+)((?:@\w\{[^}]*\})*)(?:\s+)?(dem|das|der)(?![\p{L}\p{N}'’])/giu;

const CONTRACTIONS: Readonly<Record<string, string>> = {
  "an dem": "am",
  "an das": "ans",
  "auf das": "aufs",
  "bei dem": "beim",
  "durch das": "durchs",
  "für das": "fürs",
  "in dem": "im",
  "in das": "ins",
  "über dem": "überm",
  "über das": "übers",
  "um das": "ums",
  "unter dem": "unterm",
  "unter das": "unters",
  "von dem": "vom",
  "vor dem": "vorm",
  "vor das": "vors",
  "zu dem": "zum",
  "zu der": "zur",
};

function capitalizeLike(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("de")
    ? replacement[0].toLocaleUpperCase("de") + replacement.slice(1)
    : replacement;
}

function isLikelyGermanNounPhrase(text: string, end: number): boolean {
  const followingText = text.slice(end).match(/^[^.!?;:]*/u)?.[0] ?? "";
  const words = followingText.trim().split(/\s+/u).slice(0, 3);
  return words.some(word => /^\p{Lu}/u.test(word.replace(/^[^\p{L}]+/u, "")));
}

export function applyGermanContractions(text: string, protectedValues: readonly string[] = []): string {
  const protectedSpans = findProtectedSpans(text, protectedValues);
  return text.replace(
    CONTRACTION_PATTERN,
    (match, preposition: string, whitespace: string, markup: string, article: string, offset: number) => {
      if (
        isProtected(protectedSpans, offset)
        || article !== article.toLocaleLowerCase("de")
        || !isLikelyGermanNounPhrase(text, offset + match.length)
      ) {
        return match;
      }
      const contraction = CONTRACTIONS[`${preposition.toLocaleLowerCase("de")} ${article.toLocaleLowerCase("de")}`];
      if (contraction === undefined) {
        return match;
      }
      const prefix = capitalizeLike(preposition, contraction);
      return markup === "" ? prefix : `${prefix}${whitespace}${markup}`;
    },
  );
}

export class GermanContractionProcessor implements PostProcessorModule {
  public readonly name = "german-contraction";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("de")
      ? applyGermanContractions(value, getStringVariables(options))
      : value;
  }
}

export type GermanCase = "nominative" | "accusative" | "dative" | "genitive";
export type GermanGender = "masculine" | "feminine" | "neuter";
export type GermanNounCode = "m" | "f" | "n" | "mp" | "fp" | "np";

const NOUN_LISTS: Readonly<Record<GermanNounCode, string>> = {
  m: `
    Max-Beleber, Top-Beleber, Hyperheiler, Äther, Top-Äther, Beleber, EP-Teiler, EP-Ausgleicher,
    X-Volltreffer, Evolith, Seelentau, Alter Dukat, Goldschlag, Münzkorb, King-Stein,
    Barrierenstoß, Stab, Schillerpin, Fähigkeitspin, Superfangpin, IS-Scanner, DNS-Keil,
    Goldener Pokéball, Süßer Pottrottsaft, Ranziger Pottrottsaft, Giftschleim, Kugelblitz,
    Kampfknochen, Metallstaub, Flottstaub, Abysszahn, Rätselhafter Stein, Superball, Hyperball,
    Rogueball, Meisterball, Luxusball, Riesennugget, Terakristall-Orb, Trank, Supertrank, Hypertrank,
    Belebersamen, Erinnerungspilz, Toxik-Orb, Heiß-Orb, Top-Trank
  `,
  f: `
    Karte, Top-Genesung, Zauberasche, Sanftglocke, Scope-Linse, Lauchstange, Tresorkapsel,
    Griffklaue, Großlinse, Beerentüte, Flinkklaue, Muschelglocke,
    Tsitrubeere, Prunusbeere, Enigmabeere, Lydzibeere, Spezialität,
    Linganbeere, Tahaybeere, Apikobeere, Salkabeere, Lansatbeere, Krambobeere, Jonagobeere,
    Abyssschuppe, Schadensmarke,
    Schutzmarke, Wiederherstellungsmarke, Vollheilungsmarke, Ausdauer-Marke, Fusionsmarke
  `,
  n: `
    Sonderbonbon, Supersondererbonbon, Mega-Armband, Dynamax-Band, Schlohkraut, Elixir, Top-Elixir,
    AP-Plus, AP-Top, Lockparfüm, Super-Lockparfüm, Top-Lockparfüm, Glücks-Ei, Goldenes Ei,
    Bonbonglas, Fokusband, Mini schwarzes Loch, Goldenes Käfersammlernetz, Münzamulett
  `,
  mp: "Überreste, Schätze, KP",
  fp: "",
  np: "",
};

const HEAD_LISTS: Readonly<Record<"m" | "f" | "n", string>> = {
  m: `
    Beleber, Heiler, Äther, Teiler, Ausgleicher, Volltreffer, Stein, Dukat, Schlag, Korb, Stoß, Stab,
    Pin, Scanner, Keil, Pokéball, Ball, Saft, Schleim, Kugelblitz, Knochen, Staub, Zahn, Angriff,
    Spezial-Angriff, Nugget, Schatz, Überrest
  `,
  f: `
    Karte, Genesung, Asche, Glocke, Linse, Kapsel, Klaue, Münze, Tüte, Schiene, Muschel, Faust,
    Schuppe, Beere, Marke, Spezialität, Verteidigung, Spezial-Verteidigung, Initiative, Genauigkeit,
    Ausweichen, Stange
  `,
  n: `
    Bonbon, Armband, Band, Schlohkraut, Elixir, Plus, Top, Parfüm, Ei, Loch, Glas, Fokusband, Netz
  `,
};

function toGermanNounKey(name: string): string {
  return name.trim().toLocaleLowerCase("de").normalize("NFC").replace(/\s+/gu, " ");
}

let nounCodes: Map<string, GermanNounCode> | undefined;
let headCodes: Map<string, GermanGender> | undefined;

function addGermanNames(list: string, code: GermanNounCode | GermanGender, target: Map<string, string>): void {
  for (const name of list.split(",")) {
    const trimmedName = name.trim();
    if (trimmedName !== "") {
      target.set(toGermanNounKey(trimmedName), code);
    }
  }
}

function buildGermanNounLookups(): Map<string, GermanNounCode> {
  if (nounCodes === undefined || headCodes === undefined) {
    nounCodes = new Map();
    headCodes = new Map();
    for (const [code, list] of Object.entries(NOUN_LISTS) as [GermanNounCode, string][]) {
      addGermanNames(list, code, nounCodes);
    }
    const genders: Readonly<Record<"m" | "f" | "n", GermanGender>> = {
      m: "masculine",
      f: "feminine",
      n: "neuter",
    };
    for (const code of ["m", "f", "n"] as const) {
      addGermanNames(HEAD_LISTS[code], genders[code], headCodes);
    }
  }
  return nounCodes;
}

function germanGenderToNounCode(gender: GermanGender): GermanNounCode {
  if (gender === "masculine") {
    return "m";
  }
  return gender === "feminine" ? "f" : "n";
}

function findGermanCompoundGender(key: string): GermanGender | undefined {
  for (const word of key.split(/[\s-]+/u)) {
    const gender = headCodes?.get(word);
    if (gender !== undefined) {
      return gender;
    }
  }
  const matchingHeads = [...(headCodes?.keys() ?? [])]
    .filter(head => key.endsWith(head))
    .sort((left, right) => right.length - left.length);
  return matchingHeads[0] === undefined ? undefined : headCodes?.get(matchingHeads[0]);
}

export function getGermanNounCode(name: string): GermanNounCode | undefined {
  const key = toGermanNounKey(name);
  const exact = buildGermanNounLookups().get(key);
  if (exact !== undefined) {
    return exact;
  }
  const compoundGender = findGermanCompoundGender(key);
  return compoundGender === undefined ? undefined : germanGenderToNounCode(compoundGender);
}

function inferGermanGender(noun: string, options: FormatterOptions): GermanGender {
  if (options.gender === "masculine" || options.gender === "feminine" || options.gender === "neuter") {
    return options.gender;
  }
  const code = getGermanNounCode(noun);
  if (code?.startsWith("f")) {
    return "feminine";
  }
  if (code?.startsWith("n")) {
    return "neuter";
  }
  if (code?.startsWith("m")) {
    return "masculine";
  }
  const firstWord = toGermanNounKey(noun).split(" ")[0] ?? "";
  if (/(?:ung|heit|keit|schaft|tion|tät|ik|ur)$/u.test(firstWord)) {
    return "feminine";
  }
  if (/(?:chen|lein|ment|um)$/u.test(firstWord)) {
    return "neuter";
  }
  return "masculine";
}

function isEnabled(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

function getGermanCase(options: FormatterOptions): GermanCase {
  return options.case === "accusative" || options.case === "dative" || options.case === "genitive"
    ? options.case
    : "nominative";
}

const DEFINITE_ARTICLES: Readonly<Record<GermanCase, Readonly<Record<GermanGender | "plural", string>>>> = {
  nominative: { masculine: "der", feminine: "die", neuter: "das", plural: "die" },
  accusative: { masculine: "den", feminine: "die", neuter: "das", plural: "die" },
  dative: { masculine: "dem", feminine: "der", neuter: "dem", plural: "den" },
  genitive: { masculine: "des", feminine: "der", neuter: "des", plural: "der" },
};

const INDEFINITE_ARTICLES: Readonly<Record<GermanCase, Readonly<Record<GermanGender | "plural", string>>>> = {
  nominative: { masculine: "ein", feminine: "eine", neuter: "ein", plural: "" },
  accusative: { masculine: "einen", feminine: "eine", neuter: "ein", plural: "" },
  dative: { masculine: "einem", feminine: "einer", neuter: "einem", plural: "" },
  genitive: { masculine: "eines", feminine: "einer", neuter: "eines", plural: "" },
};

export type GermanArticleForm = "definite" | "indefinite";

export function withGermanArticle(noun: string, form: GermanArticleForm, options: FormatterOptions = {}): string {
  const gender = inferGermanGender(noun, options);
  const plural = isEnabled(options.plural) || Boolean(getGermanNounCode(noun)?.endsWith("p"));
  const grammaticalNumber = plural ? "plural" : gender;
  const article = (form === "definite" ? DEFINITE_ARTICLES : INDEFINITE_ARTICLES)[getGermanCase(options)][
    grammaticalNumber
  ];
  return article === "" ? noun : `${article} ${noun}`;
}

function createGermanArticleFormatter(form: GermanArticleForm) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    withGermanArticle(String(value), form, options),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new GermanContractionProcessor()],
  formatters: {
    de_definite: createGermanArticleFormatter("definite"),
    de_indefinite: createGermanArticleFormatter("indefinite"),
  },
};
