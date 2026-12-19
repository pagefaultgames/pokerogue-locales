import type { FormatterOptions, GrammarModule } from "../common.ts";
import { withCapitalizeOption } from "../common.ts";

export type UkrainianCase = "genitive" | "dative" | "accusative" | "instrumental" | "locative" | "vocative";
export type UkrainianGender = "masculine" | "feminine" | "neuter";

type EndingRule = readonly [ending: RegExp, replacement: string];

const SOFT_CONSONANT = /[гґкхжчшщ]$/iu;
const CASE_ENDINGS: Readonly<Record<UkrainianCase, Readonly<Record<UkrainianGender, readonly EndingRule[]>>>> = {
  genitive: {
    masculine: [
      [/й$/iu, "я"],
      [/ь$/iu, "я"],
      [/о$/iu, "а"],
      [/е$/iu, "я"],
      [/$/u, "а"],
    ],
    feminine: [
      [/а$/iu, "и"],
      [/я$/iu, "і"],
      [/ь$/iu, "і"],
    ],
    neuter: [
      [/о$/iu, "а"],
      [/е$/iu, "я"],
    ],
  },
  dative: {
    masculine: [
      [/[йь]$/iu, "ю"],
      [/о$/iu, "у"],
      [/$/u, "у"],
    ],
    feminine: [
      [/[ая]$/iu, "і"],
      [/ь$/iu, "і"],
    ],
    neuter: [
      [/о$/iu, "у"],
      [/е$/iu, "ю"],
    ],
  },
  accusative: {
    masculine: [],
    feminine: [
      [/а$/iu, "у"],
      [/я$/iu, "ю"],
    ],
    neuter: [],
  },
  instrumental: {
    masculine: [
      [/й$/iu, "єм"],
      [/ь$/iu, "ем"],
      [/о$/iu, "ом"],
      [/е$/iu, "ем"],
      [/$/u, "ом"],
    ],
    feminine: [
      [/а$/iu, "ою"],
      [/я$/iu, "ею"],
      [/ь$/iu, "ю"],
    ],
    neuter: [
      [/о$/iu, "ом"],
      [/е$/iu, "ем"],
    ],
  },
  locative: {
    masculine: [
      [/й$/iu, "ї"],
      [/$/u, "і"],
    ],
    feminine: [[/[аяь]$/iu, "і"]],
    neuter: [[/[ое]$/iu, "і"]],
  },
  vocative: {
    masculine: [
      [/й$/iu, "ю"],
      [/о$/iu, "е"],
      [/е$/iu, "е"],
      [/$/u, "е"],
    ],
    feminine: [
      [/а$/iu, "о"],
      [/я$/iu, "є"],
      [/ь$/iu, "е"],
    ],
    neuter: [],
  },
};

const ADJECTIVE_ENDINGS: Readonly<Record<UkrainianCase, Readonly<Record<UkrainianGender, readonly EndingRule[]>>>> = {
  genitive: {
    masculine: [
      [/ий$/iu, "ого"],
      [/ій$/iu, "ього"],
    ],
    feminine: [
      [/а$/iu, "ої"],
      [/я$/iu, "ьої"],
    ],
    neuter: [
      [/е$/iu, "ого"],
      [/є$/iu, "ього"],
    ],
  },
  dative: {
    masculine: [
      [/ий$/iu, "ому"],
      [/ій$/iu, "ьому"],
    ],
    feminine: [
      [/а$/iu, "ій"],
      [/я$/iu, "ій"],
    ],
    neuter: [
      [/е$/iu, "ому"],
      [/є$/iu, "ьому"],
    ],
  },
  accusative: {
    masculine: [
      [/ий$/iu, "ого"],
      [/ій$/iu, "ього"],
    ],
    feminine: [
      [/а$/iu, "у"],
      [/я$/iu, "ю"],
    ],
    neuter: [],
  },
  instrumental: {
    masculine: [
      [/ий$/iu, "им"],
      [/ій$/iu, "ім"],
    ],
    feminine: [
      [/а$/iu, "ою"],
      [/я$/iu, "ьою"],
    ],
    neuter: [
      [/е$/iu, "им"],
      [/є$/iu, "ім"],
    ],
  },
  locative: {
    masculine: [
      [/ий$/iu, "ому"],
      [/ій$/iu, "ьому"],
      [/$/u, "і"],
    ],
    feminine: [
      [/а$/iu, "ій"],
      [/я$/iu, "і"],
      [/ь$/iu, "і"],
    ],
    neuter: [
      [/е$/iu, "ому"],
      [/є$/iu, "ьому"],
      [/[ое]$/iu, "і"],
    ],
  },
  vocative: {
    masculine: [[/(ий|ій)$/iu, "ий"]],
    feminine: [[/(а|я)$/iu, "а"]],
    neuter: [],
  },
};

function preserveCapitalization(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("uk")
    ? replacement[0].toLocaleUpperCase("uk") + replacement.slice(1)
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

function inferGender(word: string, explicitGender?: string): UkrainianGender {
  if (explicitGender === "masculine" || explicitGender === "feminine" || explicitGender === "neuter") {
    return explicitGender;
  }
  if (/[ая]$/iu.test(word)) {
    return "feminine";
  }
  if (/[оеє]$/iu.test(word)) {
    return "neuter";
  }
  return "masculine";
}

function declineUkrainianWord(
  word: string,
  grammaticalCase: UkrainianCase,
  gender: UkrainianGender,
  animate: boolean,
  adjective: boolean,
): string {
  if (!/\p{Script=Cyrillic}/u.test(word) || /[уюєії]$/iu.test(word)) {
    return word;
  }
  let rules = adjective ? ADJECTIVE_ENDINGS[grammaticalCase][gender] : CASE_ENDINGS[grammaticalCase][gender];
  if (grammaticalCase === "accusative" && gender === "masculine" && animate) {
    rules = adjective ? ADJECTIVE_ENDINGS.genitive.masculine : CASE_ENDINGS.genitive.masculine;
  }
  const declined = applyEndingRules(word, rules);
  if (!adjective && grammaticalCase === "genitive" && gender === "feminine" && word.endsWith("а")) {
    const stem = word.slice(0, -1);
    return `${stem}${SOFT_CONSONANT.test(stem) ? "і" : "и"}`;
  }
  return declined;
}

export function declineUkrainianName(
  name: string,
  grammaticalCase: UkrainianCase,
  options: FormatterOptions = {},
): string {
  if (options.declinable === false || options.declinable === "false") {
    return name;
  }
  const words = name.split(/(\s+)/u);
  let targetIndex = -1;
  for (let index = words.length - 1; index >= 0; index--) {
    if (/\p{Script=Cyrillic}/u.test(words[index])) {
      targetIndex = index;
      break;
    }
  }
  if (targetIndex < 0) {
    return name;
  }
  const word = words[targetIndex];
  const gender = inferGender(word, options.gender);
  const animate = options.animate !== false && options.animate !== "false";
  const adjective = options.adjective === true || options.adjective === "true";
  words[targetIndex] = preserveCapitalization(
    word,
    declineUkrainianWord(word, grammaticalCase, gender, animate, adjective),
  );
  return words.join("");
}

export function selectUkrainianAgreement(forms: string, gender?: string, plural?: boolean | string): string {
  const alternatives = forms.split("|");
  if (alternatives.length !== 4) {
    return forms;
  }
  if (plural === true || plural === "true") {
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

const PAST_ENDINGS: Record<UkrainianGender | "plural", string> = {
  masculine: "в",
  feminine: "ла",
  neuter: "ло",
  plural: "ли",
};

/** Infers the gender/number a past-tense verb must agree with from the subject's head word. */
function inferSubjectAgreement(subject: string): UkrainianGender | "plural" {
  const first = subject.trim().split(/\s+/u)[0] ?? "";
  if (/і$/iu.test(first)) {
    return "plural";
  }
  if (/[иі]й$/iu.test(first)) {
    return "masculine";
  }
  return inferGender(first);
}

/** Builds a past-tense verb agreeing with the subject: stem "захисти" gives захистив/захистила/захистило/захистили. */
export function conjugateUkrainianPast(subject: string, stem: string, options: FormatterOptions = {}): string {
  if (!stem) {
    return subject;
  }
  const explicit = options.gender;
  let agreement: UkrainianGender | "plural";
  if (options.plural === true || options.plural === "true") {
    agreement = "plural";
  } else if (explicit === "masculine" || explicit === "feminine" || explicit === "neuter") {
    agreement = explicit;
  } else {
    agreement = inferSubjectAgreement(subject);
  }
  return `${stem}${PAST_ENDINGS[agreement]}`;
}

function createCaseFormatter(grammaticalCase: UkrainianCase) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    declineUkrainianName(String(value), grammaticalCase, options),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [],
  formatters: {
    uk_genitive: createCaseFormatter("genitive"),
    uk_dative: createCaseFormatter("dative"),
    uk_accusative: createCaseFormatter("accusative"),
    uk_instrumental: createCaseFormatter("instrumental"),
    uk_locative: createCaseFormatter("locative"),
    uk_vocative: createCaseFormatter("vocative"),
    uk_past: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      conjugateUkrainianPast(String(value), options?.verb ?? "", options),
    ),
    uk_agreement: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      selectUkrainianAgreement(String(value), options?.gender, options?.plural),
    ),
  },
};
