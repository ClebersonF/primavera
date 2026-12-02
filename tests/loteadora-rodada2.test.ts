import { describe, expect, it } from "vitest";
import {
  COLECOES_PESSOAIS,
  docMascarado,
  montar,
  ocultarComprador,
  ocultarPessoais,
  ocultarPessoaisEstado,
  papelDoEmail,
  particionar,
  temDadoOculto,
  EMPTY_LOTEADORA,
  cleanLoteadora,
  type LoteadoraState,
} from "../src/loteadora";

const CPF = "52998224725"; // CPF válido de teste
const comprador = { doc: CPF, nome: "Maria Teste", contato: "maria@exemplo.com" };

function estadoComVenda(): LoteadoraState {
  const bruto = {
    ...EMPTY_LOTEADORA,
    comercial: {
      reservas: [{ id: "RS-001", loteId: "Q1-L1", comprador, criadaEm: "2026-12-01T10:00:00Z", expiraEm: "2026-12-03T10:00:00Z", corretor: "Corretor" }],
      propostas: [],
      vendas: [],
    },
  };
  return (cleanLoteadora(bruto) ?? EMPTY_LOTEADORA) as LoteadoraState;
}

describe("Rodada 2 — dados pessoais de compradores", () => {
  it("oculta CPF e contato sem perder o registro na limpeza", () => {
    const c = ocultarComprador(comprador);
    expect(c).toEqual({ doc: "***982247**", nome: "Maria Teste", oculto: true });
    expect(docMascarado(c.doc)).toBe("***.982.247-**");
  });

  it("a leitura sem permissão devolve as reservas com comprador oculto", () => {
    const s = estadoComVenda();
    const regs = particionar(s);
    const reservas = regs.filter((r) => r.colecao === "comercial.reservas");
    expect(reservas).toHaveLength(1);
    const ocultos = ocultarPessoais(regs);
    expect(temDadoOculto(regs)).toBe(false);
    expect(temDadoOculto(ocultos)).toBe(true);
    const m = montar(ocultos);
    expect(m.comercial?.reservas[0]?.comprador.doc).toBe("***982247**");
    expect(m.comercial?.reservas[0]?.comprador.contato).toBeUndefined();
    // demais coleções intactas
    expect(ocultos.filter((r) => !COLECOES_PESSOAIS.has(r.colecao))).toEqual(regs.filter((r) => !COLECOES_PESSOAIS.has(r.colecao)));
    expect(ocultarPessoaisEstado(s).comercial?.reservas.length).toBe(s.comercial?.reservas.length);
  });

  it("papel na Equipe pelo e-mail do login, sem diferenciar maiúsculas", () => {
    const equipe = [{ email: "Juridico@SolMaior.com.br", papel: "juridico" as const }, { papel: "canteiro" as const }];
    expect(papelDoEmail(equipe, "juridico@solmaior.com.br")).toBe("juridico");
    expect(papelDoEmail(equipe, "outro@x.com")).toBeUndefined();
    expect(papelDoEmail(equipe, undefined)).toBeUndefined();
  });
});
