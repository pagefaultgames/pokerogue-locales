import type { FormatterOptions, GrammarModule, PostProcessorModule } from "../common.ts";
import { getSourceLanguage, getStringVariables, type ProcessorOptions, withCapitalizeOption } from "../common.ts";

export function applyDanishGenitives(text: string, interpolatedValues: readonly string[] = []): string {
  let result = text;
  for (const value of interpolatedValues) {
    if (!/[sxz]$/iu.test(value)) {
      continue;
    }
    let index = result.indexOf(value);
    while (index !== -1) {
      const suffixIndex = index + value.length;
      if (result[suffixIndex] === "s") {
        result = `${result.slice(0, suffixIndex)}’${result.slice(suffixIndex + 1)}`;
        index = result.indexOf(value, suffixIndex + 1);
      } else {
        index = result.indexOf(value, suffixIndex);
      }
    }
  }
  return result;
}

export class DanishGenitiveProcessor implements PostProcessorModule {
  public readonly name = "danish-genitive";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("da")
      ? applyDanishGenitives(value, getStringVariables(options))
      : value;
  }
}

export type DanishGender = "common" | "neuter";

function normalizeDanishNoun(noun: string): string {
  return noun.trim().toLocaleLowerCase("da").normalize("NFC").replace(/\s+/gu, " ");
}

export function getDanishNounGender(noun: string): DanishGender | undefined {
  const key = normalizeDanishNoun(noun);
  if (/(?:bær|bånd)$/u.test(key)) {
    return "neuter";
  }
  if (key.endsWith("bold")) {
    return "common";
  }
  return undefined;
}

function isEnabled(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

export function withDanishIndefiniteArticle(noun: string, options: FormatterOptions = {}): string {
  if (isEnabled(options.plural)) {
    return noun;
  }
  const gender =
    options.gender === "common" || options.gender === "neuter"
      ? options.gender
      : (getDanishNounGender(noun) ?? "common");
  return `${gender === "neuter" ? "et" : "en"} ${noun}`;
}

export function selectDanishAdjective(forms: string, options: FormatterOptions = {}): string {
  const alternatives = forms.split("|").map(form => form.trim());
  if (alternatives.length !== 4 || alternatives.some(form => form === "")) {
    return forms;
  }
  if (isEnabled(options.plural)) {
    return alternatives[2];
  }
  if (isEnabled(options.definite)) {
    return alternatives[3];
  }
  if (options.gender === "common") {
    return alternatives[0];
  }
  if (options.gender === "neuter") {
    return alternatives[1];
  }
  return forms;
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new DanishGenitiveProcessor()],
  formatters: {
    da_indefinite: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      withDanishIndefiniteArticle(String(value), options),
    ),
    da_adjective: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      selectDanishAdjective(String(value), options),
    ),
  },
};
