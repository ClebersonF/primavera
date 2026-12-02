/**
 * Rodada 3 — prontidão do go-live e entrada de dados da Sol Maior.
 *
 * - Importação da Equipe e papéis e dos fornecedores por planilha (CSV com ; ou ,), no mesmo padrão
 *   das importações de lotes, trechos, etapas e processos.
 * - Modelos de planilha para cada dado que a Sol Maior precisa enviar.
 * - Conferência automática da prontidão: cada pendência do go-live verificada no estado da obra
 *   (e, no app, no servidor), com o responsável e o que falta.
 */
import { isValidCnpj } from "../tax/cnpj";
import { PAPEIS, PAPEL_LABEL, cleanMembro, type Membro, type Papel } from "./alcadas";
import { csvColuna, csvFold, csvNum, csvTabela } from "./cadastro";
import { FRENTES_OBRA, FRENTE_OBRA_LABEL, type FrenteObra } from "./campo";
import { PmoError } from "../errors";
import { ETAPA_AJUSTE_ID } from "./seed-nova-marina";
import { CERTIDOES, CERTIDAO_LABEL, MAX_FORNECEDORES, cleanFornecedor, type Fornecedor } from "./suprimentos";
import type { LoteadoraState } from "./state";

/** E-mail de perfil genérico de demonstração (ex.: engenharia@perfil.solmaior). */
export const emailGenerico = (email: string | undefined) => !email || /@perfil\./i.test(email);

const papelDe = (v: string): Papel | undefined => {
  const f = csvFold(v);
  return PAPEIS.find((p) => csvFold(p) === f || csvFold(PAPEL_LABEL[p]) === f || csvFold(PAPEL_LABEL[p]).startsWith(f));
};

/** Celular só com dígitos; com 10 ou 11 dígitos (DDD + número), acrescenta o DDI 55. */
export function telefoneComDdi(v: string): string | undefined {
  const d = v.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) return `55${d}`;
  return d.length >= 12 && d.length <= 15 ? d : undefined;
}

/**
 * Equipe por planilha: nome; papel (código ou nome do papel); email; telefone.
 * Atualiza quem já está na Equipe com o mesmo e-mail; senão, o titular genérico do mesmo papel
 * (e-mail @perfil. ou sem e-mail) é substituído; senão, entra como novo. Ninguém é apagado.
 */
export function importEquipeCsv(
  csv: string,
  atuais: readonly Membro[],
): { equipe: Membro[]; novos: number; atualizados: number; erros: { linha: number; mensagem: string }[] } {
  const { header, rows } = csvTabela(csv);
  const inome = csvColuna(header, "nome", "titular"), ipapel = csvColuna(header, "papel", "funcao", "cargo");
  if (inome < 0 || ipapel < 0) throw new PmoError("A planilha precisa das colunas nome e papel.");
  const iemail = csvColuna(header, "email", "e-mail", "emaillogin"), itel = csvColuna(header, "telefone", "whatsapp", "celular");
  const equipe = atuais.map((m) => ({ ...m }));
  const erros: { linha: number; mensagem: string }[] = [];
  let novos = 0, atualizados = 0;
  let seq = equipe.reduce((n, m) => Math.max(n, Number(/(\d+)$/.exec(m.id)?.[1] ?? 0)), 0);
  for (const r of rows) {
    const nome = (r.cells[inome] ?? "").trim();
    const papel = papelDe(r.cells[ipapel] ?? "");
    const email = iemail >= 0 ? (r.cells[iemail] ?? "").trim().toLowerCase() : "";
    const telBruto = itel >= 0 ? (r.cells[itel] ?? "").trim() : "";
    const telefone = telBruto ? telefoneComDdi(telBruto) : undefined;
    if (!nome) { erros.push({ linha: r.linha, mensagem: "Nome em branco." }); continue; }
    if (!papel) { erros.push({ linha: r.linha, mensagem: `Papel "${r.cells[ipapel] ?? ""}" não reconhecido.` }); continue; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { erros.push({ linha: r.linha, mensagem: `E-mail inválido: ${email}.` }); continue; }
    if (telBruto && !telefone) { erros.push({ linha: r.linha, mensagem: `Telefone inválido: ${telBruto} (use DDD + número).` }); continue; }
    let i = email ? equipe.findIndex((m) => (m.email ?? "").toLowerCase() === email) : -1;
    if (i < 0) i = equipe.findIndex((m) => m.papel === papel && emailGenerico(m.email));
    const candidato = cleanMembro({
      id: i >= 0 ? equipe[i]!.id : `M-${String(++seq).padStart(3, "0")}`,
      nome,
      papel,
      ...(email ? { email } : i >= 0 && equipe[i]!.email && !emailGenerico(equipe[i]!.email) ? { email: equipe[i]!.email } : {}),
      ...(telefone ? { telefone } : i >= 0 && equipe[i]!.telefone ? { telefone: equipe[i]!.telefone } : {}),
    });
    if (!candidato) { erros.push({ linha: r.linha, mensagem: "Linha inválida." }); continue; }
    if (i >= 0) { equipe[i] = candidato; atualizados++; }
    else { equipe.push(candidato); novos++; }
  }
  return { equipe, novos, atualizados, erros };
}

const frentesDe = (v: string): FrenteObra[] =>
  v.split(/[|/,+]/).map((x) => csvFold(x)).filter(Boolean).flatMap((f) => {
    const hit = FRENTES_OBRA.find((k) => csvFold(k) === f || csvFold(FRENTE_OBRA_LABEL[k].slice(4)).startsWith(f) || csvFold(FRENTE_OBRA_LABEL[k]).includes(f));
    return hit ? [hit] : [];
  });

/** Data AAAA-MM-DD a partir de "DD/MM/AAAA" ou ISO; vazia/ inválida = undefined. */
export function dataPlanilha(v: string): string | undefined {
  const s = v.trim();
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  const iso = br ? `${br[3]}-${br[2]!.padStart(2, "0")}-${br[1]!.padStart(2, "0")}` : /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  if (!iso) return undefined;
  const d = new Date(`${iso}T12:00:00Z`);
  // Data que existe no calendário (30/02 não vira 02/03).
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : undefined;
}

/**
 * Fornecedores por planilha: nome; cnpj; frentes (separadas por |); garantia_anos; abnt (sim/não);
 * uma coluna de validade por certidão (cnd_federal, fgts, trabalhista, estadual, municipal);
 * sst (data da integração); contato; experiencia_m3, experiencia_m2, experiencia_m.
 * Fornecedor com o mesmo CNPJ (ou nome) é atualizado; os demais entram como novos.
 */
export function importFornecedoresCsv(
  csv: string,
  atuais: readonly Fornecedor[],
): { fornecedores: Fornecedor[]; novos: number; atualizados: number; erros: { linha: number; mensagem: string }[] } {
  const { header, rows } = csvTabela(csv);
  const inome = csvColuna(header, "nome", "fornecedor", "razaosocial");
  if (inome < 0) throw new PmoError("A planilha precisa da coluna nome.");
  const col = (...n: string[]) => csvColuna(header, ...n);
  const icnpj = col("cnpj"), ifr = col("frentes", "frente", "servicos"), igar = col("garantiaanos", "garantia"), iabnt = col("abnt", "normasabnt");
  const isst = col("sst", "integracaosst", "sstintegracao"), icont = col("contato", "email", "telefone");
  const im3 = col("experienciam3", "m3"), im2 = col("experienciam2", "m2"), im = col("experienciam", "metros");
  const icert = Object.fromEntries(CERTIDOES.map((c) => [c, col(csvFold(c), csvFold(CERTIDAO_LABEL[c]))])) as Record<(typeof CERTIDOES)[number], number>;
  const lista = atuais.map((f) => ({ ...f }));
  const erros: { linha: number; mensagem: string }[] = [];
  let novos = 0, atualizados = 0;
  let seq = lista.reduce((n, f) => Math.max(n, Number(/(\d+)$/.exec(f.id)?.[1] ?? 0)), 0);
  for (const r of rows) {
    const cel = (i: number) => (i >= 0 ? (r.cells[i] ?? "").trim() : "");
    const nome = cel(inome);
    if (!nome) { erros.push({ linha: r.linha, mensagem: "Nome em branco." }); continue; }
    const cnpj = cel(icnpj).replace(/\D/g, "");
    if (cnpj && !isValidCnpj(cnpj)) { erros.push({ linha: r.linha, mensagem: `CNPJ inválido: ${cel(icnpj)}.` }); continue; }
    if (lista.length >= MAX_FORNECEDORES && !lista.some((f) => (cnpj && f.cnpj === cnpj) || csvFold(f.nome) === csvFold(nome))) {
      erros.push({ linha: r.linha, mensagem: `Limite de ${MAX_FORNECEDORES} fornecedores atingido.` });
      break;
    }
    const i = lista.findIndex((f) => (cnpj && f.cnpj === cnpj) || csvFold(f.nome) === csvFold(nome));
    const certidoes: Partial<Record<(typeof CERTIDOES)[number], string>> = { ...(i >= 0 ? lista[i]!.certidoes : {}) };
    for (const c of CERTIDOES) { const d = dataPlanilha(cel(icert[c])); if (d) certidoes[c] = d; }
    const abntTxt = csvFold(cel(iabnt));
    const num = (k: number) => (cel(k) ? csvNum(cel(k)) : undefined);
    const base = i >= 0 ? lista[i]! : undefined;
    const f = cleanFornecedor({
      id: base?.id ?? `F-${String(++seq).padStart(3, "0")}`,
      nome,
      ...(cnpj ? { cnpj } : base?.cnpj ? { cnpj: base.cnpj } : {}),
      frentes: cel(ifr) ? frentesDe(cel(ifr)) : base?.frentes ?? [],
      experienciaSp: { ...(base?.experienciaSp ?? {}), ...(num(im3) !== undefined ? { m3: num(im3) } : {}), ...(num(im2) !== undefined ? { m2: num(im2) } : {}), ...(num(im) !== undefined ? { m: num(im) } : {}) },
      garantiaAnos: cel(igar) ? csvNum(cel(igar)) : base?.garantiaAnos ?? 0,
      abnt: abntTxt ? ["sim", "s", "yes", "x", "1", "true"].includes(abntTxt) : base?.abnt ?? false,
      certidoes,
      ...(dataPlanilha(cel(isst)) ? { sstIntegracaoEm: dataPlanilha(cel(isst)) } : base?.sstIntegracaoEm ? { sstIntegracaoEm: base.sstIntegracaoEm } : {}),
      ...(cel(icont) ? { contato: cel(icont) } : base?.contato ? { contato: base.contato } : {}),
    });
    if (!f) { erros.push({ linha: r.linha, mensagem: "Linha inválida (garantia, ABNT ou frentes)." }); continue; }
    if (i >= 0) { lista[i] = f; atualizados++; }
    else { lista.push(f); novos++; }
  }
  return { fornecedores: lista, novos, atualizados, erros };
}

/* ------------------------------ modelos de planilha ------------------------------ */

export interface ModeloPlanilha {
  arquivo: string;
  titulo: string;
  /** Onde importar no sistema. */
  onde: string;
  conteudo: string;
}

/** Modelos (CSV com ";", cabeçalho + 1 linha de exemplo) para os dados que a Sol Maior envia. */
export const MODELOS_PLANILHA: Record<"lotes" | "trechos" | "equipe" | "fornecedores" | "etapas" | "processos", ModeloPlanilha> = {
  lotes: {
    arquivo: "modelo-lotes.csv",
    titulo: "Espelho de lotes",
    onde: "Loteadora 360º → Cadastro → Importar lotes",
    conteudo: "quadra;lote;area;matricula;trecho;fisico;comercial\nA;01;250,00;12.345;T001;a_executar;caucionado\n",
  },
  trechos: {
    arquivo: "modelo-trechos.csv",
    titulo: "Ruas e trechos",
    onde: "Loteadora 360º → Cadastro → Importar trechos",
    conteudo: "id;rua;trecho;largura;passeio;pavimento\nT001;Rua 1;Estaca 0 a 10;7,00;2,50;1.400,00\n",
  },
  equipe: {
    arquivo: "modelo-equipe.csv",
    titulo: "Equipe e papéis (9 titulares)",
    onde: "Loteadora 360º → Alçadas → Equipe e papéis → Importar planilha",
    conteudo:
      "nome;papel;email;telefone\n" +
      PAPEIS.map((p) => `Nome do titular;${PAPEL_LABEL[p]};${p.replace(/_/g, ".")}@solmaior.com.br;11 99999-0000`).join("\n") +
      "\n",
  },
  fornecedores: {
    arquivo: "modelo-fornecedores.csv",
    titulo: "Fornecedores homologados",
    onde: "Loteadora 360º → Suprimentos → Importar fornecedores",
    conteudo:
      "nome;cnpj;frentes;garantia_anos;abnt;cnd_federal;fgts;trabalhista;estadual;municipal;sst;contato;experiencia_m3;experiencia_m2;experiencia_m\n" +
      "Empreiteira Exemplo Ltda;11.222.333/0001-81;terraplenagem|drenagem;5;sim;30/06/2027;30/06/2027;30/06/2027;30/06/2027;30/06/2027;15/12/2026;contato@exemplo.com;50.000;;\n",
  },
  etapas: {
    arquivo: "modelo-orcamento-por-disciplina.csv",
    titulo: "Orçamento por disciplina (rateio do ajuste)",
    onde: "Loteadora 360º → Custos → Importar orçamento",
    conteudo: "etapa;orcado;atividades\nTerraplenagem;2.500.000,00;Terraplenagem geral|Bacias de retenção\n",
  },
  processos: {
    arquivo: "modelo-processos.csv",
    titulo: "Processos e protocolos",
    onde: "Loteadora 360º → Radar regulatório → Importar Planilha Própria",
    conteudo: "frente;orgao;assunto;protocolo;situacao\nAmbiental;CETESB;Licença de instalação;123456/2026;em análise\n",
  },
};

/* --------------------------------- prontidão --------------------------------- */

export type Responsavel = "Sol Maior" | "TI" | "Diretoria" | "Vocare";

export interface ItemProntidao {
  id: string;
  titulo: string;
  ok: boolean;
  /** O que está (ok) ou o que falta (pendente), em uma frase. */
  detalhe: string;
  responsavel: Responsavel;
  /** Modelo de planilha para resolver, quando houver. */
  modelo?: keyof typeof MODELOS_PLANILHA;
}

/** Sinais que só o app/servidor conhece (sem eles, o item correspondente fica de fora). */
export interface ExtrasProntidao {
  obraReal?: boolean;
  empresaVinculada?: boolean;
  porRegistro?: boolean;
  email?: boolean;
  whatsapp?: boolean;
  modeloWhatsApp?: boolean;
  enviosLiberados?: boolean;
  /** Quantidade de lotes esperada (espelho completo). */
  lotesEsperados?: number;
}

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** Conferência do go-live de uma obra: o que já está pronto e o que falta, com o responsável. */
export function prontidaoGoLive(s: LoteadoraState, x: ExtrasProntidao = {}): ItemProntidao[] {
  const out: ItemProntidao[] = [];
  const add = (i: ItemProntidao) => out.push(i);

  if (x.obraReal !== undefined)
    add({ id: "obra_real", titulo: "Obra real (fora da demonstração)", ok: x.obraReal, responsavel: "Diretoria", detalhe: x.obraReal ? "Só contas com perfil leem e gravam." : "Acessos e contas → Tornar obra real." });
  if (x.empresaVinculada !== undefined && x.obraReal)
    add({ id: "empresa", titulo: "Obra ligada à empresa", ok: x.empresaVinculada, responsavel: "Diretoria", detalhe: x.empresaVinculada ? "Contas de outras empresas não a veem." : "Acessos e contas → Vincular à minha empresa." });
  if (x.porRegistro !== undefined)
    add({ id: "registros", titulo: "Gravação por registro (Onda 3)", ok: x.porRegistro, responsavel: "Diretoria", detalhe: x.porRegistro ? "Edição simultânea e CPF protegido." : "Acessos e contas → Migrar para registros." });

  const cnpj = s.ficha.cnpjSpe ?? "";
  add({ id: "cnpj", titulo: "CNPJ da SPE", ok: isValidCnpj(cnpj), responsavel: "Sol Maior", detalhe: isValidCnpj(cnpj) ? "Válido e gravado na Ficha Técnica." : cnpj ? "O CNPJ gravado não passa na verificação dos dígitos." : "Não informado na Ficha Técnica." });

  const esperados = x.lotesEsperados ?? s.ficha.lotesPrevistos ?? 0;
  const lotes = s.lotes.length;
  const lotesOk = esperados ? lotes >= esperados : lotes > 0;
  add({ id: "lotes", titulo: "Espelho de lotes", ok: lotesOk, responsavel: "Sol Maior", modelo: "lotes", detalhe: lotesOk ? `${lotes} lotes carregados.` : `${lotes}${esperados ? ` de ${esperados}` : ""} lotes carregados.` });

  const papeisSem = PAPEIS.filter((p) => !s.equipe.some((m) => m.papel === p));
  const genericos = s.equipe.filter((m) => emailGenerico(m.email)).length;
  const semTel = s.equipe.filter((m) => !m.telefone).length;
  const equipeOk = !papeisSem.length && !genericos && !semTel;
  add({
    id: "equipe", titulo: "Equipe e papéis com contatos reais", ok: equipeOk, responsavel: "Sol Maior", modelo: "equipe",
    detalhe: equipeOk
      ? `${s.equipe.length} titulares com e-mail e WhatsApp.`
      : [papeisSem.length ? `sem titular: ${papeisSem.map((p) => PAPEL_LABEL[p]).join(", ")}` : "", genericos ? `${genericos} com e-mail genérico` : "", semTel ? `${semTel} sem WhatsApp` : ""].filter(Boolean).join("; ") + ".",
  });

  const ajuste = s.etapas.find((e) => e.id === ETAPA_AJUSTE_ID);
  if (ajuste) {
    const orc = ajuste.orcado, real = ajuste.realizadoAnterior ?? 0;
    const pend = [orc > 0.005 ? `${brl(orc)} de orçado` : "", real > 0.005 ? `${brl(real)} de realizado anterior` : ""].filter(Boolean);
    add({ id: "rateio", titulo: "Rateio do ajuste por disciplina", ok: !pend.length, responsavel: "Sol Maior", modelo: "etapas", detalhe: !pend.length ? "Ajuste distribuído entre as disciplinas." : `${pend.join(" e ")} ainda na etapa "a distribuir".` });
  }

  const pd = s.ficha.planoDiretor;
  const pdOk = Boolean(pd?.analisadoEm && pd.loteMinimoM2);
  add({ id: "plano_diretor", titulo: "Análise do Plano Diretor", ok: pdOk, responsavel: "Sol Maior", detalhe: pdOk ? `Analisado por ${pd!.analisadoPor ?? "—"}.` : "Lei, zona e parâmetros (lote mínimo, TO, CA) na Ficha Técnica." });

  add({ id: "caucao", titulo: "Termo de caução municipal", ok: Boolean(s.caucao), responsavel: "Sol Maior", detalhe: s.caucao ? `Termo ${s.caucao.termo}.` : "Radar regulatório → Caução Prefeitura." });
  add({ id: "garantias", titulo: "Garantias dos empreiteiros", ok: s.garantias.length > 0, responsavel: "Sol Maior", detalhe: s.garantias.length ? `${s.garantias.length} garantia(s) cadastrada(s).` : "Suprimentos → Garantias de terceiros." });
  add({ id: "fornecedores", titulo: "Fornecedores homologados", ok: s.fornecedores.length > 0, responsavel: "Sol Maior", modelo: "fornecedores", detalhe: s.fornecedores.length ? `${s.fornecedores.length} fornecedor(es).` : "Nenhum fornecedor cadastrado." });
  const tabela = s.comercial?.tabela;
  add({ id: "tabela", titulo: "Tabela de vendas publicada", ok: Boolean(tabela), responsavel: "Sol Maior", detalhe: tabela ? `Publicada em ${tabela.publicadaEm.slice(0, 10).split("-").reverse().join("/")}.` : "Comercial → Tabela de vendas." });

  if (x.email !== undefined) add({ id: "email", titulo: "Canal de e-mail", ok: x.email, responsavel: "TI", detalhe: x.email ? "Configurado." : "Faltam RESEND_API_KEY e LOTEADORA_EMAIL_FROM no servidor." });
  if (x.whatsapp !== undefined) add({ id: "whatsapp", titulo: "WhatsApp e modelo aprovado", ok: Boolean(x.whatsapp && x.modeloWhatsApp), responsavel: "TI", detalhe: !x.whatsapp ? "WhatsApp não configurado." : x.modeloWhatsApp ? "Configurado, com modelo aprovado." : "WHATSAPP_TEMPLATE_NAME com valor provisório." });
  if (x.enviosLiberados !== undefined) {
    const prontos = out.filter((i) => ["equipe", "email", "whatsapp"].includes(i.id)).every((i) => i.ok);
    add({ id: "envios", titulo: "Envios aos usuários liberados", ok: x.enviosLiberados, responsavel: "TI", detalhe: x.enviosLiberados ? "Liberados." : prontos ? "Pronto para liberar: ENVIOS_LIBERADOS=sim no servidor." : "Liberar só depois da Equipe, do e-mail e do WhatsApp." });
  }
  return out;
}
