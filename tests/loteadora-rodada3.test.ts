import { describe, expect, it } from "vitest";
import {
  EMPTY_LOTEADORA,
  MODELOS_PLANILHA,
  PAPEIS,
  importEquipeCsv,
  importFornecedoresCsv,
  importLotesCsv,
  importTrechosCsv,
  prontidaoGoLive,
  telefoneComDdi,
  dataPlanilha,
  type LoteadoraState,
  type Membro,
} from "../src/loteadora";

const genericos: Membro[] = [
  { id: "M-001", nome: "Presidência (perfil genérico)", papel: "presidente", email: "presidencia@perfil.solmaior" },
  { id: "M-002", nome: "Jurídico (perfil genérico)", papel: "juridico", email: "juridico@perfil.solmaior" },
];

describe("Rodada 3 — importação da Equipe", () => {
  it("substitui o titular genérico do papel, aceita o nome do papel e põe DDI no telefone", () => {
    const csv = "nome;papel;email;telefone\nJosé Benedito;Presidência;jose@solmaior.com.br;(11) 98888-7777\nAna Lima;Comercial / corretores;ana@solmaior.com.br;11977776666\n";
    const r = importEquipeCsv(csv, genericos);
    expect(r.erros).toEqual([]);
    expect(r.atualizados).toBe(1);
    expect(r.novos).toBe(1);
    const jose = r.equipe.find((m) => m.papel === "presidente")!;
    expect(jose).toMatchObject({ id: "M-001", nome: "José Benedito", email: "jose@solmaior.com.br", telefone: "5511988887777" });
    expect(r.equipe.find((m) => m.papel === "comercial")?.id).toBe("M-003");
    expect(r.equipe.find((m) => m.papel === "juridico")?.email).toBe("juridico@perfil.solmaior");
  });

  it("aponta papel desconhecido, e-mail e telefone inválidos sem perder as outras linhas", () => {
    const csv = "nome;papel;email;telefone\nX;Astronauta;x@x.com;\nY;juridico;email-ruim;\nZ;canteiro;;123\nW;canteiro;w@solmaior.com.br;\n";
    const r = importEquipeCsv(csv, []);
    expect(r.erros.map((e) => e.linha)).toEqual([2, 3, 4]);
    expect(r.equipe).toHaveLength(1);
  });

  it("modelo da Equipe traz uma linha por papel e é importável", () => {
    const r = importEquipeCsv(MODELOS_PLANILHA.equipe.conteudo, []);
    expect(r.erros).toEqual([]);
    expect(new Set(r.equipe.map((m) => m.papel)).size).toBe(PAPEIS.length);
  });
});

describe("Rodada 3 — importação de fornecedores", () => {
  it("importa o modelo, converte datas e frentes e atualiza pelo CNPJ", () => {
    const r1 = importFornecedoresCsv(MODELOS_PLANILHA.fornecedores.conteudo, []);
    expect(r1.erros).toEqual([]);
    const f = r1.fornecedores[0]!;
    expect(f).toMatchObject({ id: "F-001", cnpj: "11222333000181", garantiaAnos: 5, abnt: true, sstIntegracaoEm: "2026-12-15" });
    expect(f.frentes).toEqual(["terraplenagem", "drenagem"]);
    expect(f.certidoes.fgts).toBe("2027-06-30");
    const r2 = importFornecedoresCsv("nome;cnpj;garantia_anos\nOutro nome;11.222.333/0001-81;10\n", r1.fornecedores);
    expect(r2.atualizados).toBe(1);
    expect(r2.fornecedores[0]!.garantiaAnos).toBe(10);
    expect(r2.fornecedores[0]!.frentes).toEqual(["terraplenagem", "drenagem"]);
  });

  it("recusa CNPJ inválido", () => {
    const r = importFornecedoresCsv("nome;cnpj\nA;39.847.702/0001-07\n", []);
    expect(r.erros[0]?.mensagem).toMatch(/CNPJ inválido/);
  });
});

describe("Rodada 3 — modelos e utilitários", () => {
  it("modelos de lotes e trechos são aceitos pelas importações existentes", () => {
    expect(importLotesCsv(MODELOS_PLANILHA.lotes.conteudo).erros).toEqual([]);
    expect(importLotesCsv(MODELOS_PLANILHA.lotes.conteudo).itens[0]?.comercial).toBe("caucionado");
    expect(importTrechosCsv(MODELOS_PLANILHA.trechos.conteudo).erros).toEqual([]);
  });
  it("telefone e data de planilha", () => {
    expect(telefoneComDdi("11 98888-7777")).toBe("5511988887777");
    expect(telefoneComDdi("123")).toBeUndefined();
    expect(dataPlanilha("5/1/2027")).toBe("2027-01-05");
    expect(dataPlanilha("2027-02-30")).toBeUndefined();
  });
});

describe("Rodada 3 — prontidão do go-live", () => {
  it("aponta o que falta e quem resolve; extras do servidor entram quando informados", () => {
    const s = { ...EMPTY_LOTEADORA, ficha: { cnpjSpe: "39847702000107" }, equipe: genericos } as LoteadoraState;
    const itens = prontidaoGoLive(s, { obraReal: false, email: false, whatsapp: true, modeloWhatsApp: false, enviosLiberados: false, lotesEsperados: 295 });
    const por = Object.fromEntries(itens.map((i) => [i.id, i]));
    expect(por.cnpj).toMatchObject({ ok: false, responsavel: "Sol Maior" });
    expect(por.lotes?.detalhe).toBe("0 de 295 lotes carregados.");
    expect(por.equipe?.ok).toBe(false);
    expect(por.equipe?.detalhe).toMatch(/2 com e-mail genérico/);
    expect(por.obra_real?.ok).toBe(false);
    expect(por.empresa).toBeUndefined(); // só depois de a obra ser real
    expect(por.whatsapp?.detalhe).toMatch(/provisório/);
    expect(por.envios?.detalhe).toMatch(/Liberar só depois/);
  });
  it("sem extras, só os itens do estado da obra", () => {
    const ids = prontidaoGoLive(EMPTY_LOTEADORA).map((i) => i.id);
    expect(ids).not.toContain("email");
    expect(ids).toContain("cnpj");
  });
});
