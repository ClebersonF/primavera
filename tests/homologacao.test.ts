import { describe, expect, it } from "vitest";
import {
  avaliarProposta,
  CHECKLIST_HOMOLOGACAO,
  PROPOSTA_ITARIRI,
  proximosDocumentos,
  REGRAS_PADRAO,
  type PropostaLoteamento,
} from "../src";

describe("homologação de proposta de loteamento — Itariri (Bracco)", () => {
  const a = avaliarProposta(PROPOSTA_ITARIRI);

  it("reproduz os números do parecer", () => {
    expect(a.areaLotesCalculadaM2).toBe(94_950);
    expect(a.diferencaAreaUtilM2).toBe(2_792);
    expect(a.areasPublicasM2).toBe(7_951);
    expect(a.areasPublicasPct).toBeCloseTo(5.01, 2);
    expect(a.areaReservasM2).toBe(235_009);
    expect(a.residualM2).toBe(58_438);
    expect(Math.round(a.loteMedioRealM2 * 10) / 10).toBe(145.6);
  });

  it("não homologa e aponta os bloqueios e riscos esperados", () => {
    expect(a.homologavel).toBe(false);
    expect(a.bloqueios.join(" | ")).toMatch(/2\.792/);
    expect(a.bloqueios.some((b) => /Subestação CESP/.test(b))).toBe(true);
    expect(a.bloqueios).toContain("Sistema viário sem área");
    const ids = a.riscos.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["areas_publicas", "reserva_legal", "mata_atlantica", "esgoto", "area_excluida"]));
    expect(ids).not.toContain("lote_minimo");
    const pub = a.riscos.find((r) => r.id === "areas_publicas")!;
    expect(pub.lotesEmRisco).toBe(106);
    expect(a.riscos.find((r) => r.id === "reserva_legal")!.porque).toMatch(/4\.771/);
  });

  it("lote de 150 m² atende ao mínimo federal sem precisar de interesse social", () => {
    const lote = a.enquadramento.find((e) => e.ponto === "Lote mínimo")!;
    expect(lote.texto).toMatch(/atendem ao mínimo federal/);
    expect(lote.situacao).toBe("atencao"); // regras municipais ainda não conferidas
    const zeis = a.enquadramento.find((e) => e.ponto.startsWith("Interesse social"))!;
    expect(zeis.texto).toMatch(/não precisa da exceção/);
  });

  it("homologa uma proposta completa e coerente", () => {
    const boa: PropostaLoteamento = {
      ...PROPOSTA_ITARIRI,
      reservasLegais: [{ nome: "própria", areaM2: 50_000, baseLegal: "Lei 12.651/2012" }],
      areaExcluidaM2: 2_000,
      areaUtilLotesM2: 94_950,
      areasVerdesM2: [16_000],
      areasInstitucionaisM2: [8_000],
      sistemaViarioM2: 158_547 - 94_950 - 24_000,
      zonaUrbanaConfirmada: true,
      esgoto: "rede",
      laudoVegetacao: true,
    };
    const r = avaliarProposta(boa, { ...REGRAS_PADRAO, fonte: "Lei municipal X" });
    expect(r.bloqueios).toEqual([]);
    expect(r.homologavel).toBe(true);
    expect(r.riscos).toEqual([]);
  });

  it("checklist libera itens pelas dependências", () => {
    const inicio = proximosDocumentos({}).map((i) => i.id);
    expect(inicio).toEqual(expect.arrayContaining(["matricula", "car", "uso_solo", "sabesp", "planialtimetrico", "area_excluida"]));
    expect(inicio).not.toContain("graprohab");
    expect(inicio).not.toContain("revisao_publicas");
    const depois = proximosDocumentos({ uso_solo: "recebido" }).map((i) => i.id);
    expect(depois).toContain("revisao_publicas");
    expect(CHECKLIST_HOMOLOGACAO.filter((i) => i.imediato)).toHaveLength(5);
  });

  it("rejeita área livre zerada", () => {
    expect(() => avaliarProposta({ ...PROPOSTA_ITARIRI, areaLivreM2: 0 })).toThrow();
  });
});
