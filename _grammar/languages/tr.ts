import type { FormatterOptions, GrammarModule } from "../common.ts";
import { withCapitalizeOption } from "../common.ts";

export type TurkishCase = "genitive" | "dative" | "accusative" | "locative" | "ablative" | "instrumental";
type Harmony = "front" | "back";

const VOWELS = /[aeıioöuüâîû]/u;
const FRONT_VOWELS = /[eiöüîû]/u;
const ROUNDED_VOWELS = /[oöuü]/u;
const VOICELESS = /[çfhkpsşt]$/u;
const LATIN_WORD = /\p{Script=Latin}/u;

function lastVowel(word: string): string | undefined {
  for (let index = word.length - 1; index >= 0; index--) {
    if (VOWELS.test(word[index])) {
      return word[index];
    }
  }
  return undefined;
}

function getHarmony(vowel: string, override?: string): Harmony {
  if (override === "front" || override === "back") {
    return override;
  }
  return FRONT_VOWELS.test(vowel) ? "front" : "back";
}

function fourWayVowel(vowel: string, harmony: Harmony): string {
  const rounded = ROUNDED_VOWELS.test(vowel);
  if (harmony === "front") {
    return rounded ? "ü" : "i";
  }
  return rounded ? "u" : "ı";
}

function twoWayVowel(harmony: Harmony): string {
  return harmony === "front" ? "e" : "a";
}

function buildSuffix(
  grammaticalCase: TurkishCase,
  vowel: string,
  harmony: Harmony,
  endsInVowel: boolean,
  lowerWord: string,
): string {
  const four = fourWayVowel(vowel, harmony);
  const two = twoWayVowel(harmony);
  switch (grammaticalCase) {
    case "accusative":
      return `${endsInVowel ? "y" : ""}${four}`;
    case "dative":
      return `${endsInVowel ? "y" : ""}${two}`;
    case "genitive":
      return endsInVowel ? `n${four}n` : `${four}n`;
    case "locative":
      return `${VOICELESS.test(lowerWord) ? "t" : "d"}${two}`;
    case "ablative":
      return `${VOICELESS.test(lowerWord) ? "t" : "d"}${two}n`;
    case "instrumental":
      return `${endsInVowel ? "y" : ""}l${two}`;
  }
}

export function declineTurkishName(name: string, grammaticalCase: TurkishCase, options: FormatterOptions = {}): string {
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
  const lowerWord = word.toLocaleLowerCase("tr");
  const vowel = lastVowel(lowerWord);
  if (!vowel) {
    return name;
  }
  const endsInVowel = VOWELS.test(lowerWord.at(-1) ?? "");
  const suffix = buildSuffix(grammaticalCase, vowel, getHarmony(vowel, options.harmony), endsInVowel, lowerWord);
  const separator = options.apostrophe === false || options.apostrophe === "false" ? "" : "’";
  words[targetIndex] = `${word}${separator}${suffix}`;
  return words.join("");
}

export function pluralizeTurkish(name: string, options: FormatterOptions = {}): string {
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
  const vowel = lastVowel(word.toLocaleLowerCase("tr"));
  if (!vowel) {
    return name;
  }
  words[targetIndex] = `${word}l${twoWayVowel(getHarmony(vowel, options.harmony))}r`;
  return words.join("");
}

function createCaseFormatter(grammaticalCase: TurkishCase) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    declineTurkishName(String(value), grammaticalCase, options),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [],
  formatters: {
    tr_genitive: createCaseFormatter("genitive"),
    tr_dative: createCaseFormatter("dative"),
    tr_accusative: createCaseFormatter("accusative"),
    tr_locative: createCaseFormatter("locative"),
    tr_ablative: createCaseFormatter("ablative"),
    tr_instrumental: createCaseFormatter("instrumental"),
    tr_plural: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      pluralizeTurkish(String(value), options),
    ),
  },
};
