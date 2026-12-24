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

const CONTRACTION_PATTERN =
  /(?<![\p{L}\p{N}'’])(de|em|a|por)(\s+)((?:@\w\{[^}]*\})*)(?:\s+)?(os|as|o|a|estes|estas|este|esta|esses|essas|esse|essa|aqueles|aquelas|aquele|aquela|isto|isso|aquilo)(?![\p{L}\p{N}'’])/giu;

const CONTRACTIONS: Readonly<Record<string, string>> = {
  "de o": "do",
  "de a": "da",
  "de os": "dos",
  "de as": "das",
  "em o": "no",
  "em a": "na",
  "em os": "nos",
  "em as": "nas",
  "a o": "ao",
  "a a": "à",
  "a os": "aos",
  "a as": "às",
  "por o": "pelo",
  "por a": "pela",
  "por os": "pelos",
  "por as": "pelas",
  "de este": "deste",
  "de esta": "desta",
  "de estes": "destes",
  "de estas": "destas",
  "de esse": "desse",
  "de essa": "dessa",
  "de esses": "desses",
  "de essas": "dessas",
  "de aquele": "daquele",
  "de aquela": "daquela",
  "de aqueles": "daqueles",
  "de aquelas": "daquelas",
  "de isto": "disto",
  "de isso": "disso",
  "de aquilo": "daquilo",
  "em este": "neste",
  "em esta": "nesta",
  "em estes": "nestes",
  "em estas": "nestas",
  "em esse": "nesse",
  "em essa": "nessa",
  "em esses": "nesses",
  "em essas": "nessas",
  "em aquele": "naquele",
  "em aquela": "naquela",
  "em aqueles": "naqueles",
  "em aquelas": "naquelas",
  "em isto": "nisto",
  "em isso": "nisso",
  "em aquilo": "naquilo",
  "a aquele": "àquele",
  "a aquela": "àquela",
  "a aqueles": "àqueles",
  "a aquelas": "àquelas",
  "a aquilo": "àquilo",
};

function capitalizeLike(source: string, replacement: string): string {
  return source[0] === source[0].toLocaleUpperCase("pt")
    ? replacement[0].toLocaleUpperCase("pt") + replacement.slice(1)
    : replacement;
}

export function applyPortugueseContractions(text: string, protectedValues: readonly string[] = []): string {
  const protectedSpans = findProtectedSpans(text, protectedValues);
  return text.replace(
    CONTRACTION_PATTERN,
    (match, preposition: string, whitespace: string, markup: string, article: string, offset: number) => {
      if (isProtected(protectedSpans, offset) || article !== article.toLocaleLowerCase("pt")) {
        return match;
      }
      const contraction = CONTRACTIONS[`${preposition.toLocaleLowerCase("pt")} ${article.toLocaleLowerCase("pt")}`];
      if (contraction === undefined) {
        return match;
      }
      const prefix = capitalizeLike(preposition, contraction);
      return markup === "" ? prefix : `${prefix}${whitespace}${markup}`;
    },
  );
}

export class PortugueseContractionProcessor implements PostProcessorModule {
  public readonly name = "portuguese-contraction";
  public readonly type = "postProcessor";

  process(
    value: string,
    _key: string | string[],
    options: ProcessorOptions | undefined,
    translator: { language?: string },
  ): string {
    return getSourceLanguage(options, translator).startsWith("pt")
      ? applyPortugueseContractions(value, getStringVariables(options))
      : value;
  }
}

export type PortugueseArticleForm = "definite" | "indefinite" | "de" | "a" | "em" | "por";
export type PortugueseNounCode = "m" | "f" | "mp" | "fp";

interface PortugueseNounInfo {
  gender: "masculine" | "feminine";
  plural: boolean;
}

const NOUN_LISTS: Readonly<Record<PortugueseNounCode, string>> = {
  m: `
    Mega Bracelete, Máximo Reviver, Mais PP, Mini Buraco Negro, Soco Dourado, Rage Fist, Psyshield Bash
  `,
  f: `
    Moedeira, Garra-Aperto, Eviolita, Concha-Sino
  `,
  mp: "Tesouros, PS",
  fp: "Sobras, Lentes de Mira, Multi Lentes, atributos",
};

const HEAD_LISTS: Readonly<Record<"m" | "f", string>> = {
  m: `
    Doce, Bracelete, Orbe, Mapa, Restaurador, Reviver, Éter, Elixir, PP, Incenso, Cogumemória,
    Compart., Balanceador, Amuleto, Ovo, Guizo, Direto, Alho-poró, Pote, Scanner, Token, Suco, Lodo,
    Colete, Osso, Dente, Pó, Ataque, Atq., Atq. Esp., Atq Esp., PS
  `,
  f: `
    Poção, Cura, Cinza, Semente, Erva, Pepita, Relíquia, Moeda, Cápsula, Garra, Lente,
    Bolsa, Bandana, Pedra, Concha, Esfera, Bastão, Ponta, Rede, Bola, Escama, Fruta, Joia, Defesa,
    Def., Def. Esp., Def Esp., Velocidade, Precisão, Evasão
  `,
};

function enabled(value: boolean | string | undefined): boolean {
  return value === true || value === "true";
}

function isPortuguesePlural(noun: string, options: FormatterOptions = {}, useCount = false): boolean {
  if (options.plural !== undefined) {
    return enabled(options.plural);
  }
  const code = getPortugueseNounCode(noun);
  const count = (options as FormatterOptions & { count?: unknown }).count;
  const countIsPlural = useCount && typeof count === "number" && Number.isFinite(count) && Math.abs(count) !== 1;
  return Boolean(code?.endsWith("p")) || countIsPlural;
}

function toPortugueseNounKey(name: string): string {
  return name.trim().toLocaleLowerCase("pt").normalize("NFC").replace(/\s+/gu, " ");
}

let nounCodes: Map<string, PortugueseNounCode> | undefined;
let headCodes: Map<string, "m" | "f"> | undefined;

function parsePortugueseNounList(
  list: string,
  code: PortugueseNounCode,
  target: Map<string, PortugueseNounCode>,
): void {
  for (const name of list.split(",")) {
    if (name.trim() !== "") {
      target.set(toPortugueseNounKey(name), code);
    }
  }
}

function parsePortugueseHeadList(list: string, code: "m" | "f", target: Map<string, "m" | "f">): void {
  for (const name of list.split(",")) {
    if (name.trim() !== "") {
      target.set(toPortugueseNounKey(name), code);
    }
  }
}

function buildPortugueseNounLookups(): Map<string, PortugueseNounCode> {
  if (nounCodes === undefined || headCodes === undefined) {
    nounCodes = new Map();
    headCodes = new Map();
    for (const [code, list] of Object.entries(NOUN_LISTS) as [PortugueseNounCode, string][]) {
      parsePortugueseNounList(list, code, nounCodes);
    }
    for (const [code, list] of Object.entries(HEAD_LISTS) as ["m" | "f", string][]) {
      parsePortugueseHeadList(list, code, headCodes);
    }
  }
  return nounCodes;
}

export function getPortugueseNounCode(name: string): PortugueseNounCode | undefined {
  const key = toPortugueseNounKey(name);
  const exact = buildPortugueseNounLookups().get(key);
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

function inferPortugueseNounInfo(noun: string, options: FormatterOptions = {}, useCount = false): PortugueseNounInfo {
  const code = getPortugueseNounCode(noun);
  const firstWord = noun.trim().split(/\s+/u)[0]?.toLocaleLowerCase("pt") ?? "";
  let gender: PortugueseNounInfo["gender"] = "masculine";
  if (code?.startsWith("f")) {
    gender = "feminine";
  } else if (code === undefined && /(?:a|ção|são|dade|tade|tude|gem)$/u.test(firstWord)) {
    gender = "feminine";
  }
  if (options.gender === "feminine" || options.gender === "masculine") {
    gender = options.gender;
  }
  return {
    gender,
    plural: isPortuguesePlural(noun, options, useCount),
  };
}

function selectPortugueseArticle(
  feminine: boolean,
  plural: boolean,
  masculineSingular: string,
  feminineSingular: string,
  masculinePlural: string,
  femininePlural: string,
): string {
  if (plural) {
    return feminine ? femininePlural : masculinePlural;
  }
  return feminine ? feminineSingular : masculineSingular;
}

const ARTICLE_FORMS: Readonly<Record<PortugueseArticleForm, (feminine: boolean, plural: boolean) => string>> = {
  definite: (feminine, plural) => selectPortugueseArticle(feminine, plural, "o", "a", "os", "as"),
  indefinite: (feminine, plural) => selectPortugueseArticle(feminine, plural, "um", "uma", "uns", "umas"),
  de: (feminine, plural) => selectPortugueseArticle(feminine, plural, "do", "da", "dos", "das"),
  a: (feminine, plural) => selectPortugueseArticle(feminine, plural, "ao", "à", "aos", "às"),
  em: (feminine, plural) => selectPortugueseArticle(feminine, plural, "no", "na", "nos", "nas"),
  por: (feminine, plural) => selectPortugueseArticle(feminine, plural, "pelo", "pela", "pelos", "pelas"),
};

export function withPortugueseArticle(
  noun: string,
  form: PortugueseArticleForm,
  options: FormatterOptions = {},
): string {
  const { gender, plural } = inferPortugueseNounInfo(noun, options);
  return `${ARTICLE_FORMS[form](gender === "feminine", plural)} ${noun}`;
}

export const PORTUGUESE_ARTICLE_FORMATS: Readonly<Record<string, PortugueseArticleForm>> = {
  pt_definite: "definite",
  pt_indefinite: "indefinite",
  pt_de: "de",
  pt_a: "a",
  pt_em: "em",
  pt_por: "por",
};

function createPortugueseArticleFormatter(form: PortugueseArticleForm) {
  return withCapitalizeOption((value: unknown, options?: FormatterOptions) =>
    withPortugueseArticle(String(value), form, options),
  );
}

const PORTUGUESE_PLURAL_FORMS: ReadonlyMap<string, string> = new Map([
  ["Poção", "Poções"],
  ["Super Poção", "Super Poções"],
  ["Hiper Poção", "Hiper Poções"],
  ["Poção Máxima", "Poções Máximas"],
  ["Doce Raro", "Doces Raros"],
  ["Doce Raríssimo", "Doces Raríssimos"],
  ["Ovo da Sorte", "Ovos da Sorte"],
  ["Ovo Dourado", "Ovos Dourados"],
  ["Eviolita", "Eviolitas"],
]);

function pluralizePortugueseName(value: unknown, options?: FormatterOptions): string {
  const noun = String(value);
  if (!inferPortugueseNounInfo(noun, options, true).plural) {
    return noun;
  }
  const pluralForm = (options as (FormatterOptions & { pluralForm?: string }) | undefined)?.pluralForm;
  return pluralForm ?? PORTUGUESE_PLURAL_FORMS.get(noun) ?? noun;
}

function agreePortugueseWords(value: unknown, options?: FormatterOptions): string {
  const word = (options as (FormatterOptions & { word?: string }) | undefined)?.word;
  if (!word) {
    throw new Error("pt_agree requires a word option");
  }
  const { gender, plural } = inferPortugueseNounInfo(String(value), options, true);
  return word.replace(/\S+/gu, part => {
    const feminine = gender === "feminine" && /o$/u.test(part) ? `${part.slice(0, -1)}a` : part;
    return plural && /[aeo]$/u.test(feminine) ? `${feminine}s` : feminine;
  });
}

function agreePortugueseVerb(value: unknown, options?: FormatterOptions): string {
  const { singular, pluralForm } =
    (options as (FormatterOptions & { singular?: string; pluralForm?: string }) | undefined) ?? {};
  if (!singular || !pluralForm) {
    throw new Error("pt_verb requires both singular and pluralForm options");
  }
  return isPortuguesePlural(String(value), options, true) ? pluralForm : singular;
}

function withPortuguesePossessive(noun: string, options?: FormatterOptions): string {
  const { gender, plural } = inferPortugueseNounInfo(noun, options);
  return `${selectPortugueseArticle(gender === "feminine", plural, "seu", "sua", "seus", "suas")} ${noun}`;
}

function withPortugueseDemonstrative(noun: string, options?: FormatterOptions): string {
  const { gender, plural } = inferPortugueseNounInfo(noun, options);
  const form = (options as (FormatterOptions & { form?: string }) | undefined)?.form ?? "este";
  let demonstrative: string;
  switch (form) {
    case "este":
      demonstrative = selectPortugueseArticle(gender === "feminine", plural, "este", "esta", "estes", "estas");
      break;
    case "esse":
      demonstrative = selectPortugueseArticle(gender === "feminine", plural, "esse", "essa", "esses", "essas");
      break;
    case "aquele":
      demonstrative = selectPortugueseArticle(gender === "feminine", plural, "aquele", "aquela", "aqueles", "aquelas");
      break;
    default:
      throw new Error(`pt_demonstrative does not support form: ${form}`);
  }
  return `${demonstrative} ${noun}`;
}

export const GRAMMAR: GrammarModule = {
  postProcessors: [new PortugueseContractionProcessor()],
  formatters: {
    pt_definite: createPortugueseArticleFormatter("definite"),
    pt_indefinite: createPortugueseArticleFormatter("indefinite"),
    pt_de: createPortugueseArticleFormatter("de"),
    pt_a: createPortugueseArticleFormatter("a"),
    pt_em: createPortugueseArticleFormatter("em"),
    pt_por: createPortugueseArticleFormatter("por"),
    pt_possessive: withCapitalizeOption((value, options) => withPortuguesePossessive(String(value), options)),
    pt_demonstrative: withCapitalizeOption((value, options) => withPortugueseDemonstrative(String(value), options)),
    pt_plural: withCapitalizeOption(pluralizePortugueseName),
    pt_agree: withCapitalizeOption(agreePortugueseWords),
    pt_verb: withCapitalizeOption(agreePortugueseVerb),
  },
};
