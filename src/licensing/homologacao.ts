// Homologação de proposta de loteamento: confere o quadro de áreas de um projeto recebido de
// terceiros, enquadra o lote na Lei 6.766/79 e no rito de interesse social, aponta os riscos de
// viabilidade e monta o checklist de documentos. Motor puro: entra o que a proposta declara e as
// regras do município; sai o parecer estruturado.
//
// Referências conferidas em 21/12/2026: Lei 6.766/79 (arts. 3º e 4º), Decreto Estadual SP
// 66.960/2022 (GRAPROHAB, arts. 3º e 8º), Lei 12.651/2012 (art. 19; revoga a Lei 4.771/65) e
// Lei 11.428/2006 (arts. 30 e 31). Os percentuais municipais são parâmetros: cada município tem os
// seus e devem vir da certidão de uso do solo.
import { PmoError } from "../errors";

export interface ReservaLegalDeclarada {
  nome: string;
  areaM2: number;
  /** Base legal citada na proposta (ex.: "Lei 4.771/65"). */
  baseLegal?: string;
  /** Empreendimento a que a reserva está vinculada, quando não é do próprio imóvel. */
  vinculadaA?: string;
}

export type SolucaoEsgoto = "rede" | "estacao" | "individual" | "indefinida";

export interface PropostaLoteamento {
  nome: string;
  municipio: string;
  uf: string;
  matricula?: string;
  projetista?: string;
  /** Área livre, base do loteamento (m²). */
  areaLivreM2: number;
  reservasLegais: ReservaLegalDeclarada[];
  /** Área da subestação ou de outra ocupação excluída; null = a proposta não informa. */
  areaExcluidaM2: number | null;
  rotuloAreaExcluida?: string;
  lotes: number;
  quadras: number;
  testadaM: number;
  profundidadeM: number;
  /** Área útil dos lotes declarada (m²). */
  areaUtilLotesM2: number;
  areasInstitucionaisM2: number[];
  areasVerdesM2: number[];
  /** Sistema viário (m²); null = não informado. */
  sistemaViarioM2: number | null;
  vias?: { ruas: number; culDeSac: number; rotatorias: number; secaoM: number };
  /** Existe ato municipal (ZEIS/ZHIS) para o empreendimento? */
  atoInteresseSocial: boolean;
  /** Zona urbana ou de expansão confirmada por certidão? */
  zonaUrbanaConfirmada: boolean;
  esgoto: SolucaoEsgoto;
  /** Imóvel no bioma Mata Atlântica? */
  mataAtlantica: boolean;
  laudoVegetacao: boolean;
}

/** Parâmetros do município (da certidão de uso do solo). Os padrões são os mínimos federais. */
export interface RegrasMunicipais {
  loteMinimoM2: number;
  testadaMinimaM: number;
  /** Mínimo de áreas verdes + institucionais sobre a área loteável (%), sem o viário. */
  publicasMinPct: number;
  /** Fonte dos valores (lei, certidão); vazio = padrão não conferido. */
  fonte: string;
}

export const REGRAS_PADRAO: RegrasMunicipais = Object.freeze({
  loteMinimoM2: 125,
  testadaMinimaM: 5,
  publicasMinPct: 15,
  fonte: "",
});

export type SituacaoParecer = "ok" | "atencao" | "pendente" | "critico";

export interface LinhaQuadro {
  item: string;
  declarado: string;
  conferencia: string;
  situacao: SituacaoParecer;
}

export interface Risco {
  id: "areas_publicas" | "reserva_legal" | "mata_atlantica" | "esgoto" | "area_excluida" | "lote_minimo";
  nivel: "critico" | "alto" | "medio";
  titulo: string;
  porque: string;
  efeito: string;
  /** Lotes que podem sair do projeto, quando dá para estimar. */
  lotesEmRisco?: number;
}

export type DocumentoId =
  | "matricula"
  | "car"
  | "uso_solo"
  | "sabesp"
  | "planialtimetrico"
  | "quadro_revisado"
  | "area_excluida"
  | "revisao_publicas"
  | "graprohab";

export type SituacaoDocumento = "pendente" | "solicitado" | "recebido" | "conferido";

export interface ItemChecklistHomologacao {
  id: DocumentoId;
  titulo: string;
  finalidade: string;
  responsavel: string;
  imediato: boolean;
  /** Ids que precisam estar recebidos antes. */
  depende: DocumentoId[];
}

export const CHECKLIST_HOMOLOGACAO: readonly ItemChecklistHomologacao[] = [
  { id: "matricula", titulo: "Matrícula atualizada (inteiro teor e ônus)", finalidade: "Área, averbações de Reserva Legal e vínculos com outros empreendimentos", responsavel: "Proprietário", imediato: true, depende: [] },
  { id: "car", titulo: "CAR do imóvel", finalidade: "Poligonais de Reserva Legal e APP; enquadramento na Lei 12.651/2012", responsavel: "Proprietário", imediato: true, depende: [] },
  { id: "uso_solo", titulo: "Certidão de Uso do Solo e ato de ZEIS da Prefeitura", finalidade: "Zona urbana, lote mínimo, percentuais de áreas públicas e rito de interesse social", responsavel: "Prefeitura", imediato: true, depende: [] },
  { id: "sabesp", titulo: "Carta de Diretrizes da SABESP", finalidade: "Água e esgoto: rede existente, estação própria ou outra solução", responsavel: "SABESP", imediato: true, depende: [] },
  { id: "planialtimetrico", titulo: "Planialtimétrico com laudo de vegetação e sondagem", finalidade: "Declividade, estágio da vegetação (Lei 11.428/2006), lençol e infiltração", responsavel: "Empreendedor", imediato: true, depende: [] },
  { id: "quadro_revisado", titulo: "Quadro de áreas revisado pelo projetista", finalidade: "Fechar a área útil, informar viário e áreas excluídas, metragem de cada lote", responsavel: "Projetista", imediato: false, depende: ["matricula", "planialtimetrico"] },
  { id: "area_excluida", titulo: "Área e faixa não edificável da ocupação excluída", finalidade: "Fechar a gleba total e o desenho dos lotes vizinhos", responsavel: "Concessionária", imediato: false, depende: [] },
  { id: "revisao_publicas", titulo: "Revisão das áreas públicas pela lei municipal", finalidade: "Ajustar verde e institucional e recalcular os lotes", responsavel: "Projetista", imediato: false, depende: ["uso_solo"] },
  { id: "graprohab", titulo: "Protocolo no GRAPROHAB Digital", finalidade: "Análise colegiada com CETESB, SABESP e DAEE (Decreto 66.960/2022)", responsavel: "Empreendedor", imediato: false, depende: ["matricula", "car", "uso_solo", "sabesp", "planialtimetrico", "quadro_revisado", "revisao_publicas"] },
];

export interface AvaliacaoProposta {
  areaReservasM2: number;
  areaGlebaConhecidaM2: number;
  areaLotesCalculadaM2: number;
  diferencaAreaUtilM2: number;
  loteMedioRealM2: number;
  areasPublicasM2: number;
  areasPublicasPct: number;
  /** Área livre que sobra depois de lotes e áreas públicas (viário + não declarado). */
  residualM2: number;
  residualPct: number;
  quadro: LinhaQuadro[];
  enquadramento: { ponto: string; norma: string; situacao: SituacaoParecer; texto: string }[];
  riscos: Risco[];
  homologavel: boolean;
  bloqueios: string[];
}

const n0 = (v: number) => Math.round(v).toLocaleString("pt-BR");
const pct = (v: number) => `${(Math.round(v * 100) / 100).toLocaleString("pt-BR")}%`;
const soma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function validar(p: PropostaLoteamento) {
  const pos = (v: number, nome: string) => {
    if (!Number.isFinite(v) || v < 0) throw new PmoError(`Valor inválido em ${nome}: ${String(v)}`);
  };
  pos(p.areaLivreM2, "área livre");
  pos(p.lotes, "lotes");
  pos(p.testadaM, "testada");
  pos(p.profundidadeM, "profundidade");
  pos(p.areaUtilLotesM2, "área útil dos lotes");
  for (const a of [...p.areasInstitucionaisM2, ...p.areasVerdesM2]) pos(a, "área pública");
  for (const r of p.reservasLegais) pos(r.areaM2, `Reserva Legal ${r.nome}`);
  if (p.areaLivreM2 === 0) throw new PmoError("Informe a área livre do loteamento.");
}

/** Lei revogada citada como base (a 4.771/65 deu lugar à 12.651/2012). */
const baseRevogada = (b?: string) => !!b && /4[.\s]?771/.test(b);

export function avaliarProposta(
  p: PropostaLoteamento,
  regras: RegrasMunicipais = REGRAS_PADRAO,
  tolerancia = 1,
): AvaliacaoProposta {
  validar(p);
  const loteTipo = p.testadaM * p.profundidadeM;
  const areaLotes = p.lotes * loteTipo;
  const diferenca = areaLotes - p.areaUtilLotesM2;
  const inst = soma(p.areasInstitucionaisM2);
  const verdes = soma(p.areasVerdesM2);
  const publicas = inst + verdes;
  const publicasPct = (publicas / p.areaLivreM2) * 100;
  const reservas = soma(p.reservasLegais.map((r) => r.areaM2));
  const residual = p.areaLivreM2 - p.areaUtilLotesM2 - publicas - (p.sistemaViarioM2 ?? 0);
  const quadro: LinhaQuadro[] = [];
  const add = (item: string, declarado: string, conferencia: string, situacao: SituacaoParecer) =>
    quadro.push({ item, declarado, conferencia, situacao });

  add("Gleba (área livre + reservas + excluída)", "não informada", p.areaExcluidaM2 === null ? `${n0(p.areaLivreM2 + reservas)} m² sem a área excluída` : `${n0(p.areaLivreM2 + reservas + p.areaExcluidaM2)} m²`, p.areaExcluidaM2 === null ? "pendente" : "ok");
  for (const r of p.reservasLegais)
    add(`Reserva Legal — ${r.nome}`, `${n0(r.areaM2)} m²`, baseRevogada(r.baseLegal) ? `Cita ${r.baseLegal}, revogada pela Lei 12.651/2012` : r.vinculadaA ? `Vinculada a ${r.vinculadaA}: conferir averbação` : "—", baseRevogada(r.baseLegal) || r.vinculadaA ? "atencao" : "ok");
  if (p.reservasLegais.length > 1) add("Reservas legais, total", "—", `${n0(reservas)} m²`, "ok");
  add(p.rotuloAreaExcluida ?? "Área excluída", p.areaExcluidaM2 === null ? "sem metragem" : `${n0(p.areaExcluidaM2)} m²`, p.areaExcluidaM2 === null ? "Pendente: área e faixa não edificável" : "—", p.areaExcluidaM2 === null ? "pendente" : "ok");
  add("Área livre (base do loteamento)", `${n0(p.areaLivreM2)} m²`, "—", "ok");
  add("Lotes", `${p.lotes} em ${p.quadras} quadras`, "—", "ok");
  add("Lote padrão", `${p.testadaM.toLocaleString("pt-BR")} × ${p.profundidadeM.toLocaleString("pt-BR")} m = ${n0(loteTipo)} m²`, "—", "ok");
  add(
    "Área útil dos lotes",
    `${n0(p.areaUtilLotesM2)} m² (${pct((p.areaUtilLotesM2 / p.areaLivreM2) * 100)})`,
    Math.abs(diferenca) > tolerancia
      ? `${p.lotes} × ${n0(loteTipo)} m² = ${n0(areaLotes)} m²: diferença de ${n0(Math.abs(diferenca))} m² (lote médio real ${(Math.round((p.areaUtilLotesM2 / Math.max(1, p.lotes)) * 10) / 10).toLocaleString("pt-BR")} m²)`
      : "Fecha com lotes × lote padrão",
    Math.abs(diferenca) > tolerancia ? "critico" : "ok",
  );
  add("Áreas institucionais", `${n0(inst)} m²`, `${pct((inst / p.areaLivreM2) * 100)} da área livre`, "ok");
  add("Áreas verdes / recreio", p.areasVerdesM2.map(n0).join(" + ") + " m²", `${n0(verdes)} m² = ${pct((verdes / p.areaLivreM2) * 100)} da área livre`, "ok");
  add("Áreas públicas (institucional + verde)", "—", `${n0(publicas)} m² = ${pct(publicasPct)} da área livre (mínimo municipal ${pct(regras.publicasMinPct)})`, publicasPct + 1e-9 < regras.publicasMinPct ? "critico" : "ok");
  add(
    "Sistema viário",
    p.sistemaViarioM2 === null
      ? p.vias
        ? `${p.vias.ruas} ruas, ${p.vias.culDeSac} cul-de-sac, ${p.vias.rotatorias} rotatórias; seção de ${p.vias.secaoM.toLocaleString("pt-BR")} m`
        : "não informado"
      : `${n0(p.sistemaViarioM2)} m²`,
    p.sistemaViarioM2 === null ? `Área não informada; sobra da área livre: ${n0(residual)} m² (${pct((residual / p.areaLivreM2) * 100)})` : Math.abs(residual) > tolerancia ? `Sobra não declarada de ${n0(residual)} m²` : "Quadro fecha",
    p.sistemaViarioM2 === null || Math.abs(residual) > tolerancia ? "pendente" : "ok",
  );

  const loteOk = loteTipo >= regras.loteMinimoM2 && p.testadaM >= regras.testadaMinimaM;
  const federalOk = loteTipo >= 125 && p.testadaM >= 5;
  const enquadramento: AvaliacaoProposta["enquadramento"] = [
    {
      ponto: "Lote mínimo",
      norma: "Lei 6.766/79, art. 4º, II",
      situacao: loteOk ? (regras.fonte ? "ok" : "atencao") : federalOk ? "critico" : p.atoInteresseSocial ? "atencao" : "critico",
      texto: federalOk
        ? `${n0(loteTipo)} m² e ${p.testadaM.toLocaleString("pt-BR")} m de frente atendem ao mínimo federal (125 m² e 5 m)${loteOk ? "" : `, mas não ao municipal (${n0(regras.loteMinimoM2)} m² e ${regras.testadaMinimaM.toLocaleString("pt-BR")} m)`}.${regras.fonte ? "" : " Falta conferir a lei de uso do solo do município."}`
        : `Abaixo do mínimo federal: só com urbanização específica ou interesse social previamente aprovados.${p.atoInteresseSocial ? " Há ato municipal." : " Sem ato municipal."}`,
    },
    {
      ponto: "Zona urbana",
      norma: "Lei 6.766/79, art. 3º",
      situacao: p.zonaUrbanaConfirmada ? "ok" : "pendente",
      texto: p.zonaUrbanaConfirmada ? "Zona urbana ou de expansão confirmada." : "Falta a certidão de uso do solo confirmando zona urbana, de expansão ou de urbanização específica.",
    },
    {
      ponto: "Interesse social (ZEIS/ZHIS)",
      norma: "Lei 6.766/79, art. 2º, § 6º",
      situacao: p.atoInteresseSocial ? "ok" : "pendente",
      texto: p.atoInteresseSocial
        ? "Ato municipal juntado: rito e infraestrutura mínima de ZHIS."
        : federalOk
          ? "Sem ato municipal. O lote não precisa da exceção; sem o ato, valem o rito comum e a infraestrutura plena."
          : "Sem ato municipal, o lote abaixo do mínimo não pode ser aprovado.",
    },
    {
      ponto: "GRAPROHAB",
      norma: "Decreto SP 66.960/2022, art. 8º",
      situacao: "pendente",
      texto: "Loteamento habitacional: análise colegiada obrigatória (Secretaria da Habitação, CETESB, SABESP e DAEE), pelo GRAPROHAB Digital.",
    },
  ];

  const riscos: Risco[] = [];
  if (publicasPct + 1e-9 < regras.publicasMinPct) {
    const falta = (regras.publicasMinPct / 100) * p.areaLivreM2 - publicas;
    riscos.push({
      id: "areas_publicas",
      nivel: "critico",
      titulo: "Áreas públicas abaixo do mínimo",
      porque: `Institucional + verde somam ${pct(publicasPct)} da área livre; o parâmetro é ${pct(regras.publicasMinPct)}${regras.fonte ? ` (${regras.fonte})` : " (padrão, a confirmar na lei municipal)"}.`,
      efeito: `Faltam ${n0(falta)} m², cerca de ${Math.ceil(falta / loteTipo)} lotes de ${n0(loteTipo)} m².`,
      lotesEmRisco: Math.ceil(falta / loteTipo),
    });
  }
  const rlVinculada = p.reservasLegais.filter((r) => r.vinculadaA);
  const rlRevogada = p.reservasLegais.filter((r) => baseRevogada(r.baseLegal));
  if (rlVinculada.length || rlRevogada.length)
    riscos.push({
      id: "reserva_legal",
      nivel: "alto",
      titulo: "Reserva Legal a esclarecer",
      porque: [
        rlVinculada.length ? `${n0(soma(rlVinculada.map((r) => r.areaM2)))} m² vinculados a ${rlVinculada.map((r) => r.vinculadaA).join(", ")}` : "",
        rlRevogada.length ? `${n0(soma(rlRevogada.map((r) => r.areaM2)))} m² com base na Lei 4.771/65, revogada pela Lei 12.651/2012` : "",
      ]
        .filter(Boolean)
        .join("; ") + ".",
      efeito: "Pela Lei 12.651/2012, art. 19, a Reserva Legal só se extingue com o registro do parcelamento urbano aprovado; até lá não pode ser loteada nem compensar áreas públicas.",
    });
  if (p.mataAtlantica && !p.laudoVegetacao)
    riscos.push({
      id: "mata_atlantica",
      nivel: "alto",
      titulo: "Mata Atlântica sem laudo de vegetação",
      porque: "A Lei 11.428/2006 (arts. 30 e 31) limita loteamento sobre vegetação secundária em estágio médio ou avançado e exige preservar parte dela.",
      efeito: "A área livre pode encolher conforme o estágio da vegetação.",
    });
  if (p.esgoto === "individual" || p.esgoto === "indefinida")
    riscos.push({
      id: "esgoto",
      nivel: loteTipo <= 200 ? "alto" : "medio",
      titulo: p.esgoto === "individual" ? "Esgoto individual em lote pequeno" : "Solução de esgoto indefinida",
      porque: `Fossa com infiltração pede área de absorção, solo permeável e lençol baixo; em lote de ${n0(loteTipo)} m² costuma não fechar.`,
      efeito: "Sem rede ou estação de tratamento, a CETESB tende a não aprovar. A Carta de Diretrizes da SABESP define a solução e o custo.",
    });
  if (p.areaExcluidaM2 === null)
    riscos.push({
      id: "area_excluida",
      nivel: "medio",
      titulo: `${p.rotuloAreaExcluida ?? "Área excluída"} sem metragem`,
      porque: "Sem a área e a faixa não edificável não se fecha a gleba total.",
      efeito: "Lotes vizinhos podem perder profundidade.",
    });
  if (!loteOk)
    riscos.push({
      id: "lote_minimo",
      nivel: "critico",
      titulo: "Lote abaixo do mínimo",
      porque: `Lote de ${n0(loteTipo)} m² e ${p.testadaM} m de frente; mínimo de ${n0(regras.loteMinimoM2)} m² e ${regras.testadaMinimaM} m.`,
      efeito: "O desenho precisa ser refeito ou depende de enquadramento de interesse social.",
    });

  const bloqueios: string[] = [];
  if (Math.abs(diferenca) > tolerancia) bloqueios.push(`Área útil dos lotes não fecha (${n0(Math.abs(diferenca))} m²)`);
  if (p.sistemaViarioM2 === null) bloqueios.push("Sistema viário sem área");
  if (p.areaExcluidaM2 === null) bloqueios.push(`${p.rotuloAreaExcluida ?? "Área excluída"} sem metragem`);
  for (const r of riscos.filter((x) => x.nivel === "critico")) bloqueios.push(r.titulo);
  if (!p.zonaUrbanaConfirmada) bloqueios.push("Zona urbana não confirmada");

  return {
    areaReservasM2: reservas,
    areaGlebaConhecidaM2: p.areaLivreM2 + reservas + (p.areaExcluidaM2 ?? 0),
    areaLotesCalculadaM2: areaLotes,
    diferencaAreaUtilM2: diferenca,
    loteMedioRealM2: p.lotes ? p.areaUtilLotesM2 / p.lotes : 0,
    areasPublicasM2: publicas,
    areasPublicasPct: Math.round(publicasPct * 100) / 100,
    residualM2: residual,
    residualPct: Math.round((residual / p.areaLivreM2) * 1000) / 10,
    quadro,
    enquadramento,
    riscos,
    homologavel: bloqueios.length === 0,
    bloqueios,
  };
}

/** Itens do checklist que já podem ser pedidos (dependências recebidas ou conferidas). */
export function proximosDocumentos(situacao: Partial<Record<DocumentoId, SituacaoDocumento>>): ItemChecklistHomologacao[] {
  const pronto = (id: DocumentoId) => situacao[id] === "recebido" || situacao[id] === "conferido";
  return CHECKLIST_HOMOLOGACAO.filter((i) => !pronto(i.id) && i.depende.every(pronto));
}

/** Proposta da Bracco Engenharia para o loteamento da Av. Tancredo de Almeida Neves, Itariri/SP (21/12/2026). */
export const PROPOSTA_ITARIRI: PropostaLoteamento = Object.freeze({
  nome: "Loteamento Av. Tancredo de Almeida Neves",
  municipio: "Itariri",
  uf: "SP",
  matricula: "203.843",
  projetista: "Bracco Engenharia",
  areaLivreM2: 158_547,
  reservasLegais: [
    { nome: "ref. ao Loteamento Santa Izabel", areaM2: 150_234, vinculadaA: "Loteamento Santa Izabel" },
    { nome: "conf. Lei Federal 4.771/65", areaM2: 84_775, baseLegal: "Lei 4.771/65" },
  ],
  areaExcluidaM2: null,
  rotuloAreaExcluida: "Subestação CESP",
  lotes: 633,
  quadras: 17,
  testadaM: 6,
  profundidadeM: 25,
  areaUtilLotesM2: 92_158,
  areasInstitucionaisM2: [4_851],
  areasVerdesM2: [1_026, 559, 873, 642],
  sistemaViarioM2: null,
  vias: { ruas: 16, culDeSac: 6, rotatorias: 3, secaoM: 16 },
  atoInteresseSocial: false,
  zonaUrbanaConfirmada: false,
  esgoto: "indefinida",
  mataAtlantica: true,
  laudoVegetacao: false,
}) as PropostaLoteamento;
