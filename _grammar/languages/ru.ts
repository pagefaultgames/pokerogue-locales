import type { FormatterOptions, GrammarModule, PostProcessorModule } from "../common.ts";
import {
  findProtectedSpans,
  getSourceLanguage,
  getStringVariables,
  isProtected,
  type ProcessorOptions,
  withCapitalizeOption,
} from "../common.ts";

type RussianCase = "genitive" | "dative" | "accusative" | "instrumental" | "prepositional";
type RussianGender = "masculine" | "feminine" | "neuter";

const PREPOSITION_VARIANTS: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  [
    "в",
    new Set([
      "мне",
      "все",
      "всем",
      "всему",
      "всё",
      "вторник",
      "вторника",
      "вторнике",
      "время",
      "рту",
      "лбу",
      "льду",
      "мгле",
      "мраке",
      "многом",
      "имени",
    ]),
  ],
  [
    "с",
    new Set([
      "мной",
      "мною",
      "все",
      "всех",
      "всеми",
      "всем",
      "вторника",
      "станции",
      "стола",
      "столом",
      "стены",
      "стеной",
      "снегом",
      "сна",
      "шкафа",
      "шкафом",
      "школы",
      "щитом",
      "льдом",
      "лба",
      "рта",
      "дна",
      "дня",
      "зла",
    ]),
  ],
  ["к", new Set(["мне", "всем", "всему", "всеми", "всякому", "вторнику", "дню", "кресту"])],
  ["из", new Set(["всех", "всего", "всей", "рта", "льда", "сна"])],
  ["под", new Set(["мной", "мною", "всем", "всеми", "льдом"])],
  ["над", new Set(["мной", "мною"])],
  ["об", new Set(["мне", "всем", "всём", "всех", "что"])],
  ["о", new Set(["мне", "всем", "всём", "всех", "что"])],
]);

const PREPOSITION_VARIANT_FORMS: ReadonlyMap<string, string> = new Map([
  ["в", "во"],
  ["с", "со"],
  ["к", "ко"],
  ["из", "изо"],
  ["под", "подо"],
  ["над", "надо"],
  ["об", "обо"],
  ["о", "обо"],
]);

const PREPOSITION_PATTERN =
  /(?<![\p{L}\p{N}'’-])(в|с|к|из|под|над|об|о)(\s+)((?:@\w\{[^}]*\})*)([\p{L}][\p{L}\p{N}'’-]*)/giu;
const CYRILLIC_WORD = /\p{Script=Cyrillic}/u;
const SOFT_CONSONANT = /[гкхжчшщ]$/u;
type EndingRule = readonly [ending: RegExp, replacement: string];

const NOUN_ENDINGS: Readonly<Record<RussianCase, Readonly<Record<RussianGender, readonly EndingRule[]>>>> = {
  genitive: {
    masculine: [
      [/й$/u, "я"],
      [/ь$/u, "я"],
      [/$/u, "а"],
    ],
    feminine: [
      [/а$/u, "ы"],
      [/я$/u, "и"],
      [/ь$/u, "и"],
    ],
    neuter: [
      [/о$/u, "а"],
      [/е$/u, "я"],
    ],
  },
  dative: {
    masculine: [
      [/[йь]$/u, "ю"],
      [/$/u, "у"],
    ],
    feminine: [
      [/[ая]$/u, "е"],
      [/ь$/u, "и"],
    ],
    neuter: [
      [/о$/u, "у"],
      [/е$/u, "ю"],
    ],
  },
  accusative: {
    masculine: [],
    feminine: [
      [/а$/u, "у"],
      [/я$/u, "ю"],
    ],
    neuter: [],
  },
  instrumental: {
    masculine: [
      [/[йь]$/u, "ем"],
      [/$/u, "ом"],
    ],
    feminine: [
      [/а$/u, "ой"],
      [/я$/u, "ей"],
      [/ь$/u, "ью"],
    ],
    neuter: [
      [/о$/u, "ом"],
      [/е$/u, "ем"],
    ],
  },
  prepositional: {
    masculine: [[/$/u, "е"]],
    feminine: [
      [/[ая]$/u, "е"],
      [/ь$/u, "и"],
    ],
    neuter: [[/[ое]$/u, "е"]],
  },
};

const ADJECTIVE_ENDINGS: Readonly<
  Record<Exclude<RussianCase, "accusative">, Readonly<Record<RussianGender, readonly EndingRule[]>>>
> = {
  genitive: {
    masculine: [
      [/(ый|ой)$/u, "ого"],
      [/ий$/u, "его"],
    ],
    feminine: [
      [/ая$/u, "ой"],
      [/яя$/u, "ей"],
    ],
    neuter: [
      [/ое$/u, "ого"],
      [/ее$/u, "его"],
    ],
  },
  dative: {
    masculine: [
      [/(ый|ой)$/u, "ому"],
      [/ий$/u, "ему"],
    ],
    feminine: [
      [/ая$/u, "ой"],
      [/яя$/u, "ей"],
    ],
    neuter: [
      [/ое$/u, "ому"],
      [/ее$/u, "ему"],
    ],
  },
  instrumental: {
    masculine: [
      [/(ый|ой)$/u, "ым"],
      [/ий$/u, "им"],
    ],
    feminine: [
      [/ая$/u, "ой"],
      [/яя$/u, "ей"],
    ],
    neuter: [
      [/ое$/u, "ым"],
      [/ее$/u, "им"],
    ],
  },
  prepositional: {
    masculine: [
      [/(ый|ой)$/u, "ом"],
      [/ий$/u, "ем"],
    ],
    feminine: [
      [/ая$/u, "ой"],
      [/яя$/u, "ей"],
    ],
    neuter: [
      [/ое$/u, "ом"],
      [/ее$/u, "ем"],
    ],
  },
};

function firstPart(word: string): string {
  return word.toLocaleLowerCase("ru").split(/[-’']/)[0];
}

function preserveCapitalization(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("ru")
    ? replacement[0].toLocaleUpperCase("ru") + replacement.slice(1)
    : replacement;
}

export function applyRussianPrepositionVariants(text: string, protectedValues: readonly string[] = []): string {
  const protectedSpans = findProtectedSpans(text, protectedValues);
  return text.replace(
    PREPOSITION_PATTERN,
    (match, prep: string, whitespace: string, markup: string, word: string, offset: number) => {
      if (isProtected(protectedSpans, offset)) {
        return match;
      }
      const key = prep.toLocaleLowerCase("ru");
      if (!PREPOSITION_VARIANTS.get(key)?.has(firstPart(word))) {
        return match;
      }
      const variant = PREPOSITION_VARIANT_FORMS.get(key);
      return variant === undefined ? match : `${preserveCapitalization(prep, variant)}${whitespace}${markup}${word}`;
    },
  );
}

export class RussianPrepositionProcessor implements PostProcessorModule {
  public readonly name = "russian-preposition";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("ru")
      ? applyRussianPrepositionVariants(value, getStringVariables(options))
      : value;
  }
}

function inferGender(word: string, explicitGender?: string): RussianGender {
  if (explicitGender === "masculine" || explicitGender === "feminine" || explicitGender === "neuter") {
    return explicitGender;
  }
  if (/(а|я)$/u.test(word)) {
    return "feminine";
  }
  if (/(о|е|ё)$/u.test(word)) {
    return "neuter";
  }
  return "masculine";
}

function applyEndingRules(word: string, rules: readonly EndingRule[]): string {
  for (const [ending, replacement] of rules) {
    if (ending.test(word)) {
      return word.replace(ending, replacement);
    }
  }
  return word;
}

function declineWord(word: string, grammaticalCase: RussianCase, gender: RussianGender, animate: boolean): string {
  if (!CYRILLIC_WORD.test(word)) {
    return word;
  }
  if (grammaticalCase === "accusative" && animate && gender === "masculine") {
    return applyEndingRules(word, NOUN_ENDINGS.genitive.masculine);
  }
  const rules = NOUN_ENDINGS[grammaticalCase][gender];
  const declined = applyEndingRules(word, rules);
  if (grammaticalCase === "genitive" && gender === "feminine" && word.endsWith("а")) {
    return `${word.slice(0, -1)}${SOFT_CONSONANT.test(word.slice(0, -1)) ? "и" : "ы"}`;
  }
  return declined;
}

export function declineRussianName(name: string, grammaticalCase: RussianCase, options: FormatterOptions = {}): string {
  if (options.declinable === false || options.declinable === "false") {
    return name;
  }
  const words = name.split(/(\s+)/u);
  let targetIndex = -1;
  for (let index = words.length - 1; index >= 0; index--) {
    if (CYRILLIC_WORD.test(words[index])) {
      targetIndex = index;
      break;
    }
  }
  if (targetIndex < 0) {
    return name;
  }
  const word = words[targetIndex];
  if (/[уию]$/u.test(word)) {
    return name;
  }
  // Names ending in "о" are indeclinable unless explicitly marked as a neuter noun (окно, море).
  if (
    word.endsWith("о")
    && options.gender !== "neuter"
    && !(options.adjective === true || options.adjective === "true")
  ) {
    return name;
  }
  const gender = inferGender(word, options.gender);
  const animate = options.animate !== false && options.animate !== "false";
  const declined =
    options.adjective === true || options.adjective === "true"
      ? declineAdjective(word, grammaticalCase, animate)
      : declineWord(word, grammaticalCase, gender, animate);
  words[targetIndex] = preserveCapitalization(word, declined);
  return words.join("");
}

function declineAdjective(word: string, grammaticalCase: RussianCase, animate: boolean): string {
  if (grammaticalCase === "accusative") {
    if (animate && /(ый|ой|ий)$/u.test(word)) {
      return applyEndingRules(word, ADJECTIVE_ENDINGS.genitive.masculine);
    }
    if (word.endsWith("ая")) {
      return word.replace(/ая$/u, "ую");
    }
    if (word.endsWith("яя")) {
      return word.replace(/яя$/u, "юю");
    }
    return word;
  }
  const gender = inferGender(word);
  return grammaticalCase === "genitive"
    ? applyEndingRules(word, ADJECTIVE_ENDINGS.genitive[gender])
    : applyEndingRules(word, ADJECTIVE_ENDINGS[grammaticalCase][gender]);
}

export function selectRussianAgreement(forms: string, gender?: string): string {
  const formIndex: Record<RussianGender, number> = { masculine: 0, feminine: 1, neuter: 2 };
  if (!gender || !Object.hasOwn(formIndex, gender)) {
    return forms;
  }
  const alternatives = forms.split("|");
  return alternatives.length === 3 ? alternatives[formIndex[gender as RussianGender]] : forms;
}

const PAST_ENDINGS: Record<RussianGender | "plural", string> = {
  masculine: "л",
  feminine: "ла",
  neuter: "ло",
  plural: "ли",
};

/** Infers the gender/number a past-tense verb must agree with from the subject's head word. */
function inferSubjectAgreement(subject: string): RussianGender | "plural" {
  const first = subject.trim().split(/\s+/u)[0] ?? "";
  if (/(ые|[кгхжчшщ]ие)$/u.test(first)) {
    return "plural";
  }
  if (/(ый|ой|ий)$/u.test(first)) {
    return "masculine";
  }
  if (/(ая|яя)$/u.test(first)) {
    return "feminine";
  }
  if (/(ое|ее)$/u.test(first)) {
    return "neuter";
  }
  return inferGender(first);
}

/** Builds a past-tense verb agreeing with the subject: stem "защити" gives защитил/защитила/защитило/защитили. */
export function conjugateRussianPast(subject: string, stem: string, options: FormatterOptions = {}): string {
  if (!stem) {
    return subject;
  }
  const explicit = options.gender;
  let agreement: RussianGender | "plural";
  if (options.plural === true || options.plural === "true") {
    agreement = "plural";
  } else if (explicit === "masculine" || explicit === "feminine" || explicit === "neuter") {
    agreement = explicit;
  } else {
    agreement = inferSubjectAgreement(subject);
  }
  return `${stem}${PAST_ENDINGS[agreement]}`;
}

function createCaseFormatter(grammaticalCase: RussianCase) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    declineRussianName(String(value), grammaticalCase, options),
  );
}

function createAgreementFormatter() {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    selectRussianAgreement(String(value), options?.gender),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new RussianPrepositionProcessor()],
  formatters: {
    ru_genitive: createCaseFormatter("genitive"),
    ru_dative: createCaseFormatter("dative"),
    ru_accusative: createCaseFormatter("accusative"),
    ru_instrumental: createCaseFormatter("instrumental"),
    ru_prepositional: createCaseFormatter("prepositional"),
    ru_agreement: createAgreementFormatter(),
    ru_past: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      conjugateRussianPast(String(value), options?.verb ?? "", options),
    ),
  },
};
