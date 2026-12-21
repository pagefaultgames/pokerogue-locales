import type { FormatterOptions, GrammarModule } from "../common.ts";
import { withCapitalizeOption } from "../common.ts";

export type PolishCase = "genitive" | "dative" | "accusative" | "instrumental" | "locative" | "vocative";
export type PolishGender = "masculine" | "feminine" | "neuter";

type EndingRule = readonly [ending: RegExp, replacement: string];
type CaseRules = Readonly<Record<PolishCase, Readonly<Record<PolishGender, readonly EndingRule[]>>>>;

const LATIN_WORD = /\p{Script=Latin}/u;

// Consonant alternations shared by the masculine locative/vocative and the feminine/neuter dative/locative.
const MASCULINE_LOCATIVE: readonly EndingRule[] = [
  [/(ch|[kg])$/iu, "$1u"],
  [/(sz|cz|rz|dz|ż|c|j|l)$/iu, "$1u"],
  [/t$/iu, "cie"],
  [/d$/iu, "dzie"],
  [/r$/iu, "rze"],
  [/n$/iu, "nie"],
  [/s$/iu, "sie"],
  [/z$/iu, "zie"],
  [/ł$/iu, "le"],
  [/([bpfwm])$/iu, "$1ie"],
  [/$/u, "u"],
];

const FEMININE_DATIVE: readonly EndingRule[] = [
  [/(s|c|z|n|dz)ia$/iu, "$1i"],
  [/ia$/iu, "ii"],
  [/ja$/iu, "i"],
  [/la$/iu, "li"],
  [/cha$/iu, "sze"],
  [/ka$/iu, "ce"],
  [/ga$/iu, "dze"],
  [/ta$/iu, "cie"],
  [/da$/iu, "dzie"],
  [/ra$/iu, "rze"],
  [/na$/iu, "nie"],
  [/sa$/iu, "sie"],
  [/za$/iu, "zie"],
  [/ła$/iu, "le"],
  [/([bpfwm])a$/iu, "$1ie"],
  [/(cza|sza|ża|rza|dza|ca)$/iu, "y"],
  [/a$/iu, "e"],
  [/ść$/iu, "ści"],
];

const NEUTER_LOCATIVE: readonly EndingRule[] = [
  [/(ch|[kg])o$/iu, "$1u"],
  [/to$/iu, "cie"],
  [/do$/iu, "dzie"],
  [/ro$/iu, "rze"],
  [/no$/iu, "nie"],
  [/so$/iu, "sie"],
  [/zo$/iu, "zie"],
  [/ło$/iu, "le"],
  [/([bpfwm])o$/iu, "$1ie"],
  [/[oe]$/iu, "u"],
];

const FEMININE_GENITIVE: readonly EndingRule[] = [
  [/(s|c|z|n|dz)ia$/iu, "$1i"],
  [/ia$/iu, "ii"],
  [/ja$/iu, "i"],
  [/la$/iu, "li"],
  [/([kg])a$/iu, "$1i"],
  [/a$/iu, "y"],
  [/ść$/iu, "ści"],
  [/(cz|sz|ż|rz|c)$/iu, "$1y"],
];

const CASE_ENDINGS: CaseRules = {
  genitive: {
    masculine: [[/$/u, "a"]],
    feminine: FEMININE_GENITIVE,
    neuter: [[/[oe]$/iu, "a"]],
  },
  dative: {
    masculine: [[/$/u, "owi"]],
    feminine: FEMININE_DATIVE,
    neuter: [[/[oe]$/iu, "u"]],
  },
  accusative: {
    masculine: [],
    feminine: [
      [/ia$/iu, "ię"],
      [/a$/iu, "ę"],
    ],
    neuter: [],
  },
  instrumental: {
    masculine: [
      [/([kg])$/iu, "$1iem"],
      [/$/u, "em"],
    ],
    feminine: [
      [/a$/iu, "ą"],
      [/ść$/iu, "ścią"],
      [/(cz|sz|ż|rz|c)$/iu, "$1ą"],
    ],
    neuter: [
      [/([kg])o$/iu, "$1iem"],
      [/[oe]$/iu, "em"],
    ],
  },
  locative: {
    masculine: MASCULINE_LOCATIVE,
    feminine: FEMININE_DATIVE,
    neuter: NEUTER_LOCATIVE,
  },
  vocative: {
    masculine: MASCULINE_LOCATIVE,
    feminine: [
      [/ia$/iu, "io"],
      [/a$/iu, "o"],
      [/ść$/iu, "ści"],
    ],
    neuter: [],
  },
};

const INANIMATE_GENITIVE: readonly EndingRule[] = [[/$/u, "u"]];

// Adjectives ending in -y (hard stem) or -i (after k, g or a soft consonant).
const ADJECTIVE_ENDINGS: CaseRules = {
  genitive: {
    masculine: [
      [/y$/iu, "ego"],
      [/i$/iu, "iego"],
    ],
    feminine: [
      [/([kg])a$/iu, "$1iej"],
      [/ia$/iu, "iej"],
      [/a$/iu, "ej"],
    ],
    neuter: [
      [/e$/iu, "ego"],
      [/ie$/iu, "iego"],
    ],
  },
  dative: {
    masculine: [
      [/y$/iu, "emu"],
      [/i$/iu, "iemu"],
    ],
    feminine: [
      [/([kg])a$/iu, "$1iej"],
      [/ia$/iu, "iej"],
      [/a$/iu, "ej"],
    ],
    neuter: [
      [/e$/iu, "emu"],
      [/ie$/iu, "iemu"],
    ],
  },
  accusative: {
    masculine: [
      [/y$/iu, "ego"],
      [/i$/iu, "iego"],
    ],
    feminine: [[/a$/iu, "ą"]],
    neuter: [],
  },
  instrumental: {
    masculine: [
      [/y$/iu, "ym"],
      [/i$/iu, "im"],
    ],
    feminine: [[/a$/iu, "ą"]],
    neuter: [
      [/e$/iu, "ym"],
      [/ie$/iu, "im"],
    ],
  },
  locative: {
    masculine: [
      [/y$/iu, "ym"],
      [/i$/iu, "im"],
    ],
    feminine: [
      [/([kg])a$/iu, "$1iej"],
      [/ia$/iu, "iej"],
      [/a$/iu, "ej"],
    ],
    neuter: [
      [/e$/iu, "ym"],
      [/ie$/iu, "im"],
    ],
  },
  vocative: {
    masculine: [],
    feminine: [],
    neuter: [],
  },
};

function preserveCapitalization(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("pl")
    ? replacement[0].toLocaleUpperCase("pl") + replacement.slice(1)
    : replacement;
}

function applyEndingRules(word: string, rules: readonly EndingRule[]): string {
  for (const [ending, replacement] of rules) {
    if (ending.test(word)) {
      return word.replace(ending, replacement);
    }
  }
  return word;
}

function inferGender(word: string, explicitGender?: string): PolishGender {
  if (explicitGender === "masculine" || explicitGender === "feminine" || explicitGender === "neuter") {
    return explicitGender;
  }
  if (/(a|ść)$/iu.test(word)) {
    return "feminine";
  }
  if (/[oe]$/iu.test(word)) {
    return "neuter";
  }
  return "masculine";
}

function selectNounRules(grammaticalCase: PolishCase, gender: PolishGender, animate: boolean): readonly EndingRule[] {
  if (gender === "masculine" && grammaticalCase === "genitive" && !animate) {
    return INANIMATE_GENITIVE;
  }
  if (gender === "masculine" && grammaticalCase === "accusative" && animate) {
    return CASE_ENDINGS.genitive.masculine;
  }
  return CASE_ENDINGS[grammaticalCase][gender];
}

function declinePolishWord(
  word: string,
  grammaticalCase: PolishCase,
  gender: PolishGender,
  animate: boolean,
  adjective: boolean,
): string {
  if (!LATIN_WORD.test(word)) {
    return word;
  }
  if (adjective) {
    const inanimateAccusative = grammaticalCase === "accusative" && gender === "masculine" && !animate;
    return inanimateAccusative ? word : applyEndingRules(word, ADJECTIVE_ENDINGS[grammaticalCase][gender]);
  }
  if (/[uió]$/iu.test(word)) {
    return word;
  }
  return applyEndingRules(word, selectNounRules(grammaticalCase, gender, animate));
}

export function declinePolishName(name: string, grammaticalCase: PolishCase, options: FormatterOptions = {}): string {
  if (options.declinable === false || options.declinable === "false") {
    return name;
  }
  const words = name.split(/(\s+)/u);
  let targetIndex = -1;
  for (let index = words.length - 1; index >= 0; index--) {
    if (LATIN_WORD.test(words[index])) {
      targetIndex = index;
      break;
    }
  }
  if (targetIndex < 0) {
    return name;
  }
  const word = words[targetIndex];
  const adjective = options.adjective === true || options.adjective === "true";
  const animate = options.animate !== false && options.animate !== "false";
  const gender = adjective && !options.gender ? inferAdjectiveGender(word) : inferGender(word, options.gender);
  words[targetIndex] = preserveCapitalization(
    word,
    declinePolishWord(word, grammaticalCase, gender, animate, adjective),
  );
  return words.join("");
}

function inferAdjectiveGender(word: string): PolishGender {
  if (/a$/iu.test(word)) {
    return "feminine";
  }
  return /e$/iu.test(word) ? "neuter" : "masculine";
}

export function selectPolishAgreement(forms: string, gender?: string, plural?: boolean | string): string {
  const alternatives = forms.split("|");
  if (alternatives.length !== 4 && alternatives.length !== 5) {
    return forms;
  }
  if (plural === true || plural === "true") {
    if (alternatives.length === 5) {
      if (gender === "masculine") {
        return alternatives[3];
      }
      if (gender === "feminine" || gender === "neuter") {
        return alternatives[4];
      }
      return forms;
    }
    return alternatives[3];
  }
  let index = -1;
  if (gender === "masculine") {
    index = 0;
  } else if (gender === "feminine") {
    index = 1;
  } else if (gender === "neuter") {
    index = 2;
  }
  return index < 0 ? forms : alternatives[index];
}

const PAST_ENDINGS: Record<PolishGender | "plural" | "virile", string> = {
  masculine: "ł",
  feminine: "ła",
  neuter: "ło",
  plural: "ły",
  virile: "li",
};

/** Infers the gender a past-tense verb must agree with from the subject's head word. */
function inferSubjectAgreement(subject: string): PolishGender {
  const first = subject.trim().split(/\s+/u)[0] ?? "";
  if (/a$/iu.test(first) || /ść$/iu.test(first)) {
    return "feminine";
  }
  if (/[oe]$/iu.test(first)) {
    return "neuter";
  }
  return "masculine";
}

/**
 * Builds a past-tense verb agreeing with the subject: stem "chroni" gives chronił/chroniła/chroniło/chronili/chroniły.
 * `plural: true` gives the non-virile plural (-ły); add `gender: masculine` for virile or mixed groups (-li).
 */
export function conjugatePolishPast(subject: string, stem: string, options: FormatterOptions = {}): string {
  if (!stem) {
    return subject;
  }
  const explicit = options.gender;
  const explicitGender = explicit === "masculine" || explicit === "feminine" || explicit === "neuter" ? explicit : null;
  if (options.plural === true || options.plural === "true") {
    return `${stem}${PAST_ENDINGS[explicitGender === "masculine" ? "virile" : "plural"]}`;
  }
  return `${stem}${PAST_ENDINGS[explicitGender ?? inferSubjectAgreement(subject)]}`;
}

function createCaseFormatter(grammaticalCase: PolishCase) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    declinePolishName(String(value), grammaticalCase, options),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [],
  formatters: {
    pl_genitive: createCaseFormatter("genitive"),
    pl_dative: createCaseFormatter("dative"),
    pl_accusative: createCaseFormatter("accusative"),
    pl_instrumental: createCaseFormatter("instrumental"),
    pl_locative: createCaseFormatter("locative"),
    pl_vocative: createCaseFormatter("vocative"),
    pl_past: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      conjugatePolishPast(String(value), options?.verb ?? "", options),
    ),
    pl_agreement: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      selectPolishAgreement(String(value), options?.gender, options?.plural),
    ),
  },
};
