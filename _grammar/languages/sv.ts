import type { FormatterOptions, GrammarModule, PostProcessorModule } from "../common.ts";
import { getSourceLanguage, getStringVariables, type ProcessorOptions, withCapitalizeOption } from "../common.ts";

export function applySwedishGenitives(text: string, interpolatedValues: readonly string[] = []): string {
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

export class SwedishGenitiveProcessor implements PostProcessorModule {
  public readonly name = "swedish-genitive";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("sv")
      ? applySwedishGenitives(value, getStringVariables(options))
      : value;
  }
}

export type SwedishGender = "common" | "neuter";

function normalizeSwedishNoun(noun: string): string {
  return noun.trim().toLocaleLowerCase("sv").normalize("NFC").replace(/\s+/gu, " ");
}

export function getSwedishNounGender(noun: string): SwedishGender | undefined {
  const key = normalizeSwedishNoun(noun);
  if (/(?:bär|band)$/u.test(key)) {
    return "neuter";
  }
  if (key.endsWith("boll")) {
    return "common";
  }
  return undefined;
}

function isEnabled(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

export function withSwedishIndefiniteArticle(noun: string, options: FormatterOptions = {}): string {
  if (isEnabled(options.plural)) {
    return noun;
  }
  const gender =
    options.gender === "common" || options.gender === "neuter"
      ? options.gender
      : (getSwedishNounGender(noun) ?? "common");
  return `${gender === "neuter" ? "ett" : "en"} ${noun}`;
}

export function selectSwedishAdjective(forms: string, options: FormatterOptions = {}): string {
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
  postProcessors: [new SwedishGenitiveProcessor()],
  formatters: {
    sv_indefinite: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      withSwedishIndefiniteArticle(String(value), options),
    ),
    sv_adjective: withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
      selectSwedishAdjective(String(value), options),
    ),
  },
};
