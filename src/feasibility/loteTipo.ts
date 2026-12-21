// Lote-tipo com a casa implantada: recuos, envelope edificável, taxa de ocupação, coeficiente de
// aproveitamento e área permeável, com uma biblioteca de modelos de casa (térrea, sobrado, casa com
// edícula). Coordenadas em metros: x ao longo da testada (0 = divisa esquerda), y da frente (0)
// para os fundos.

export interface RecuosLote {
  /** Recuo frontal (m); a vaga descoberta fica nele. */
  frontalM: number;
  /** Recuo da divisa esquerda (m). */
  lateralEsqM: number;
  /** Recuo da divisa direita (m); 0 = casa encostada na divisa. */
  lateralDirM: number;
  /** Recuo de fundos (m). */
  fundosM: number;
}

export interface RegrasEdificacao {
  recuos: RecuosLote;
  /** Taxa de ocupação máxima (projeção ÷ lote), 0 a 1. */
  taxaOcupacaoMax: number;
  /** Coeficiente de aproveitamento máximo (área construída ÷ lote). */
  coeficienteMax: number;
  /** Taxa de permeabilidade mínima, 0 a 1. */
  permeabilidadeMin: number;
}

/** Parâmetros usuais de loteamento residencial; confirmar na lei de uso do solo do município. */
export const REGRAS_EDIFICACAO_PADRAO: RegrasEdificacao = Object.freeze({
  recuos: Object.freeze({ frontalM: 5, lateralEsqM: 1.5, lateralDirM: 0, fundosM: 3 }),
  taxaOcupacaoMax: 0.6,
  coeficienteMax: 1.2,
  permeabilidadeMin: 0.15,
}) as RegrasEdificacao;

export interface ModeloCasa {
  id: string;
  rotulo: string;
  /** Frente da casa (m). */
  larguraM: number;
  /** Fundo da casa (m). */
  profundidadeM: number;
  pavimentos: number;
  dormitorios: number;
  /** Vaga descoberta de 2,5 × 5 m no recuo frontal. */
  vaga: boolean;
  /** Edícula (ADU) nos fundos. */
  edicula?: { larguraM: number; profundidadeM: number };
}

export const BIBLIOTECA_CASAS: readonly ModeloCasa[] = Object.freeze([
  {
    id: "sobrado-geminado",
    rotulo: "Sobrado estreito 2 dorm.",
    larguraM: 4.5,
    profundidadeM: 10,
    pavimentos: 2,
    dormitorios: 2,
    vaga: true,
  },
  {
    id: "terrea-2d",
    rotulo: "Térrea 2 dorm.",
    larguraM: 7,
    profundidadeM: 8,
    pavimentos: 1,
    dormitorios: 2,
    vaga: true,
  },
  {
    id: "terrea-3d",
    rotulo: "Térrea 3 dorm.",
    larguraM: 8,
    profundidadeM: 10,
    pavimentos: 1,
    dormitorios: 3,
    vaga: true,
  },
  {
    id: "sobrado-3d",
    rotulo: "Sobrado 3 dorm.",
    larguraM: 6,
    profundidadeM: 9,
    pavimentos: 2,
    dormitorios: 3,
    vaga: true,
  },
  {
    id: "casa-edicula",
    rotulo: "Térrea 2 dorm. + edícula",
    larguraM: 7,
    profundidadeM: 8,
    pavimentos: 1,
    dormitorios: 2,
    vaga: true,
    edicula: { larguraM: 5, profundidadeM: 4 },
  },
]);

export interface Retangulo {
  x: number;
  y: number;
  larguraM: number;
  profundidadeM: number;
}

export interface ImplantacaoCasa {
  areaLoteM2: number;
  /** Área edificável dentro dos recuos. */
  envelope: Retangulo;
  casa: Retangulo;
  edicula: Retangulo | null;
  vaga: Retangulo | null;
  projecaoM2: number;
  construidaM2: number;
  taxaOcupacao: number;
  coeficiente: number;
  permeavelM2: number;
  permeabilidade: number;
  cabe: boolean;
  motivos: string[];
}

const VAGA = { larguraM: 2.5, profundidadeM: 5 };
/** Afastamento mínimo entre a casa e a edícula (m). */
const AFASTAMENTO_EDICULA_M = 1.5;
const r2 = (v: number) => Math.round(v * 100) / 100;
const fmt = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function implantarCasa(
  lote: { testadaM: number; profundidadeM: number },
  modelo: ModeloCasa,
  regras: RegrasEdificacao = REGRAS_EDIFICACAO_PADRAO,
): ImplantacaoCasa {
  const { recuos } = regras;
  const areaLoteM2 = r2(lote.testadaM * lote.profundidadeM);
  const envelope: Retangulo = {
    x: recuos.lateralEsqM,
    y: recuos.frontalM,
    larguraM: r2(Math.max(0, lote.testadaM - recuos.lateralEsqM - recuos.lateralDirM)),
    profundidadeM: r2(Math.max(0, lote.profundidadeM - recuos.frontalM - recuos.fundosM)),
  };
  const motivos: string[] = [];
  const casa: Retangulo = {
    x: envelope.x,
    y: envelope.y,
    larguraM: modelo.larguraM,
    profundidadeM: modelo.profundidadeM,
  };
  if (modelo.larguraM > envelope.larguraM + 1e-9)
    motivos.push(
      `largura da casa (${fmt(modelo.larguraM)} m) maior que a frente livre (${fmt(envelope.larguraM)} m)`,
    );
  let usado = modelo.profundidadeM;
  let edicula: Retangulo | null = null;
  if (modelo.edicula) {
    edicula = {
      x: envelope.x,
      y: r2(envelope.y + envelope.profundidadeM - modelo.edicula.profundidadeM),
      larguraM: modelo.edicula.larguraM,
      profundidadeM: modelo.edicula.profundidadeM,
    };
    usado += AFASTAMENTO_EDICULA_M + modelo.edicula.profundidadeM;
    if (modelo.edicula.larguraM > envelope.larguraM + 1e-9)
      motivos.push(`edícula mais larga que a frente livre (${fmt(envelope.larguraM)} m)`);
  }
  if (usado > envelope.profundidadeM + 1e-9)
    motivos.push(
      `profundidade necessária (${fmt(usado)} m) maior que o fundo livre (${fmt(envelope.profundidadeM)} m)`,
    );

  // Vaga no recuo frontal, do lado oposto ao recuo lateral (ou à direita da casa).
  const vaga: Retangulo | null =
    modelo.vaga && lote.testadaM >= VAGA.larguraM
      ? {
          x: r2(Math.max(0, lote.testadaM - recuos.lateralDirM - VAGA.larguraM)),
          y: 0,
          larguraM: VAGA.larguraM,
          profundidadeM: Math.min(VAGA.profundidadeM, lote.profundidadeM),
        }
      : null;
  if (modelo.vaga && recuos.frontalM < VAGA.profundidadeM)
    motivos.push(`recuo frontal de ${fmt(recuos.frontalM)} m não comporta a vaga de 5 m`);

  const projecaoM2 = r2(
    modelo.larguraM * modelo.profundidadeM +
      (edicula ? edicula.larguraM * edicula.profundidadeM : 0),
  );
  const construidaM2 = r2(
    modelo.larguraM * modelo.profundidadeM * modelo.pavimentos +
      (edicula ? edicula.larguraM * edicula.profundidadeM : 0),
  );
  const pavimentadoM2 = vaga ? vaga.larguraM * vaga.profundidadeM : 0;
  const permeavelM2 = r2(Math.max(0, areaLoteM2 - projecaoM2 - pavimentadoM2));
  const taxaOcupacao = areaLoteM2 > 0 ? projecaoM2 / areaLoteM2 : 0;
  const coeficiente = areaLoteM2 > 0 ? construidaM2 / areaLoteM2 : 0;
  const permeabilidade = areaLoteM2 > 0 ? permeavelM2 / areaLoteM2 : 0;
  if (taxaOcupacao > regras.taxaOcupacaoMax + 1e-9)
    motivos.push(
      `taxa de ocupação de ${Math.round(taxaOcupacao * 100)}% acima de ${Math.round(regras.taxaOcupacaoMax * 100)}%`,
    );
  if (coeficiente > regras.coeficienteMax + 1e-9)
    motivos.push(`coeficiente ${fmt(coeficiente)} acima de ${fmt(regras.coeficienteMax)}`);
  if (permeabilidade < regras.permeabilidadeMin - 1e-9)
    motivos.push(
      `permeabilidade de ${Math.round(permeabilidade * 100)}% abaixo de ${Math.round(regras.permeabilidadeMin * 100)}%`,
    );

  return {
    areaLoteM2,
    envelope,
    casa,
    edicula,
    vaga,
    projecaoM2,
    construidaM2,
    taxaOcupacao,
    coeficiente,
    permeavelM2,
    permeabilidade,
    cabe: motivos.length === 0,
    motivos,
  };
}

/** Modelos da biblioteca que cabem no lote, do maior para o menor em área construída. */
export function casasQueCabem(
  lote: { testadaM: number; profundidadeM: number },
  regras: RegrasEdificacao = REGRAS_EDIFICACAO_PADRAO,
  biblioteca: readonly ModeloCasa[] = BIBLIOTECA_CASAS,
): ModeloCasa[] {
  return biblioteca
    .map((m) => ({ m, r: implantarCasa(lote, m, regras) }))
    .filter((x) => x.r.cabe)
    .sort((a, b) => b.r.construidaM2 - a.r.construidaM2)
    .map((x) => x.m);
}
