import type { GrammarModule, PostProcessorModule } from "../common.ts";
import {
  type FormatterOptions,
  findProtectedSpans,
  getSourceLanguage,
  getStringVariables,
  isProtected,
  type ProcessorOptions,
  withCapitalizeOption,
} from "../common.ts";

const CONTRACTION_PATTERN = /(?<![\p{L}\p{N}'’])(de|a)(\s+)((?:@\w\{[^}]*\})*)(el)(?![\p{L}\p{N}'’])(\s*)/giu;

function capitalizeLike(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("es")
    ? replacement[0].toLocaleUpperCase("es") + replacement.slice(1)
    : replacement;
}

export function applySpanishContractions(text: string, protectedValues: readonly string[] = []): string {
  const protectedSpans = findProtectedSpans(text, protectedValues);
  return text.replace(
    CONTRACTION_PATTERN,
    (
      match,
      prep: string,
      whitespace: string,
      markup: string,
      article: string,
      _afterArticle: string,
      offset: number,
    ) => {
      if (isProtected(protectedSpans, offset) || article[0] === "E") {
        return match;
      }
      const contraction = prep.toLocaleLowerCase("es") === "a" ? "al" : "del";
      return `${capitalizeLike(prep, contraction)}${whitespace}${markup}`;
    },
  );
}

export class SpanishContractionProcessor implements PostProcessorModule {
  public readonly name = "spanish-contraction";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("es")
      ? applySpanishContractions(value, getStringVariables(options))
      : value;
  }
}

export type SpanishArticleForm = "definite" | "indefinite" | "a" | "de";

export type SpanishNounCode = "m" | "f" | "mp" | "fp" | "fa";

interface SpanishNounInfo {
  gender: "masculine" | "feminine";
  plural: boolean;
  stressedA: boolean;
}

const NOUN_LISTS: Readonly<Record<SpanishNounCode, string>> = {
  m: `
    Carameloraro, Caramelorarísimo, Superperfume
  `,
  f: `
    Megapulsera, Maximuñequera, Banda Dinamax, Superpoción, Hiperpoción, Supercolonia,
    Multilupa, Amuleto Curación, Superbola, Ultrabola, Roguebola, Masterbola,
    Lujobola
  `,
  mp: "Restos, Tesoros, Más PP, PP Máximos, PS",
  fp: "",
  fa: "",
};

const HEAD_LISTS: Readonly<Record<"m" | "f", string>> = {
  m: `
    Orbe, Mapa, Restaurar, Restauratodo, Revivir, Éter, Elixir, Elíxir, PP, Equilibrador, Huevo, Cascabel, Periscopio,
    Crítico, Puerro, Mineral, Rocío, Real, Puño, Monedero, Tarro, Saco, Resto, Tesoro, Asalto,
    Testigo, Amuleto, Escáner, Agujero, Lodo, Brazal, Brazalete, Cazamariposas, Hueso, Polvo,
    Diente, Caramelo, Repartir, Ataque, Atq, AtEs, At., At. Esp., Especial, PS, Perfume
  `,
  f: `
    Barrita, Pulsera, Poción, Cura, Curación, Ceniza, Semilla, Hierba, Colonia, Seta,
    Experiencia, Pepita, Moneda, Cápsula, Garra, Lupa, Cinta, Roca, Toxiesfera, Llamasfera,
    Llamaesfera, Ficha, Bola, Escama, Punta, Baya, Ball, Pokébola, Poké, Defensa, Def,
    DefEs, Def., Def. Esp., Velocidad, Vel, Precisión, Evasión
  `,
};

function enabled(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

function toSpanishNounKey(name: string): string {
  return name.trim().toLocaleLowerCase("es").normalize("NFC").replace(/\s+/gu, " ");
}

let nounCodes: Map<string, SpanishNounCode> | undefined;
let headCodes: Map<string, "m" | "f"> | undefined;

function parseNounList(list: string, code: SpanishNounCode, target: Map<string, SpanishNounCode>): void {
  for (const name of list.split(",")) {
    if (name.trim() !== "") {
      target.set(toSpanishNounKey(name), code);
    }
  }
}

function buildLookups(): Map<string, SpanishNounCode> {
  if (nounCodes === undefined || headCodes === undefined) {
    nounCodes = new Map();
    headCodes = new Map();
    for (const [code, list] of Object.entries(NOUN_LISTS) as [SpanishNounCode, string][]) {
      parseNounList(list, code, nounCodes);
    }
    for (const [code, list] of Object.entries(HEAD_LISTS) as ["m" | "f", string][]) {
      for (const name of list.split(",")) {
        if (name.trim() !== "") {
          headCodes.set(toSpanishNounKey(name), code);
        }
      }
    }
  }
  return nounCodes;
}

export function getSpanishNounCode(name: string): SpanishNounCode | undefined {
  const key = toSpanishNounKey(name);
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
  return undefined;
}

function inferNounInfo(noun: string, options: FormatterOptions = {}): SpanishNounInfo {
  const firstWord = noun.trim().split(/\s+/u)[0]?.toLocaleLowerCase("es") ?? "";
  const code = getSpanishNounCode(noun);
  const explicitGender = options.gender === "feminine" || options.gender === "masculine" ? options.gender : undefined;
  const feminineEnding = /(?:a|ción|sión|dad|tad|tud|umbre|ie|ez|itis)$/u.test(firstWord);
  let gender: SpanishNounInfo["gender"] | undefined = explicitGender;
  if (gender === undefined && code?.startsWith("f")) {
    gender = "feminine";
  } else if (gender === undefined && code?.startsWith("m")) {
    gender = "masculine";
  } else if (gender === undefined) {
    gender = feminineEnding ? "feminine" : "masculine";
  }
  return {
    gender,
    plural: options.plural === undefined ? Boolean(code?.endsWith("p")) : enabled(options.plural),
    stressedA: options.stressedA === undefined ? code === "fa" : enabled(options.stressedA),
  };
}

export function withSpanishArticle(noun: string, form: SpanishArticleForm, options: FormatterOptions = {}): string {
  const { gender, plural, stressedA } = inferNounInfo(noun, options);
  const feminine = gender === "feminine";
  let article: string;
  if (plural) {
    if (form === "definite") {
      article = feminine ? "las" : "los";
    } else if (form === "indefinite") {
      article = feminine ? "unas" : "unos";
    } else if (form === "a") {
      article = feminine ? "a las" : "a los";
    } else {
      article = feminine ? "de las" : "de los";
    }
  } else {
    const useFeminineForm = feminine && !stressedA;
    if (form === "definite") {
      article = useFeminineForm ? "la" : "el";
    } else if (form === "indefinite") {
      article = useFeminineForm ? "una" : "un";
    } else if (form === "a") {
      article = useFeminineForm ? "a la" : "al";
    } else {
      article = useFeminineForm ? "de la" : "del";
    }
  }
  return `${article} ${noun}`;
}

export const SPANISH_ARTICLE_FORMATS: Readonly<Record<string, SpanishArticleForm>> = {
  es_definite: "definite",
  es_indefinite: "indefinite",
  es_a: "a",
  es_de: "de",
};

function createSpanishArticleFormatter(form: SpanishArticleForm) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    withSpanishArticle(String(value), form, options),
  );
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new SpanishContractionProcessor()],
  formatters: {
    es_definite: createSpanishArticleFormatter("definite"),
    es_indefinite: createSpanishArticleFormatter("indefinite"),
    es_a: createSpanishArticleFormatter("a"),
    es_de: createSpanishArticleFormatter("de"),
  },
};
