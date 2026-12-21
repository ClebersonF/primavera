import { describe, expect, it } from "vitest";
import {
  BIBLIOTECA_CASAS,
  REGRAS_EDIFICACAO_PADRAO,
  casasQueCabem,
  implantarCasa,
  type ModeloCasa,
} from "../src";

const casa = (id: string): ModeloCasa => BIBLIOTECA_CASAS.find((c) => c.id === id)!;

describe("lote-tipo com casa", () => {
  it("implanta a térrea no lote 10 × 25 dentro dos recuos", () => {
    const r = implantarCasa({ testadaM: 10, profundidadeM: 25 }, casa("terrea-2d"), REGRAS_EDIFICACAO_PADRAO);
    expect(r.areaLoteM2).toBe(250);
    // envelope: 10 − 1,5 (um lado) = 8,5 m de largura; 25 − 5 − 3 = 17 m de fundo
    expect(r.envelope).toEqual({ x: 1.5, y: 5, larguraM: 8.5, profundidadeM: 17 });
    expect(r.casa.x).toBeCloseTo(1.5);
    expect(r.casa.y).toBe(5);
    expect(r.projecaoM2).toBe(56);
    expect(r.construidaM2).toBe(56);
    expect(r.taxaOcupacao).toBeCloseTo(0.224);
    expect(r.coeficiente).toBeCloseTo(0.224);
    expect(r.vaga).not.toBeNull();
    expect(r.permeavelM2).toBeCloseTo(250 - 56 - 12.5);
    expect(r.cabe).toBe(true);
  });

  it("recusa casa mais larga que o envelope e informa o motivo", () => {
    const r = implantarCasa({ testadaM: 6, profundidadeM: 25 }, casa("terrea-3d"), REGRAS_EDIFICACAO_PADRAO);
    expect(r.cabe).toBe(false);
    expect(r.motivos.join(" ")).toMatch(/largura/);
  });

  it("sobrado conta dois pavimentos no coeficiente", () => {
    const r = implantarCasa({ testadaM: 6, profundidadeM: 25 }, casa("sobrado-3d"), {
      ...REGRAS_EDIFICACAO_PADRAO,
      recuos: { ...REGRAS_EDIFICACAO_PADRAO.recuos, lateralEsqM: 0 },
    });
    expect(r.cabe).toBe(true);
    expect(r.construidaM2).toBe(2 * r.projecaoM2);
    expect(r.coeficiente).toBeCloseTo(r.construidaM2 / 150);
  });

  it("edícula vai encostada nos fundos e soma na projeção", () => {
    const r = implantarCasa({ testadaM: 12, profundidadeM: 30 }, casa("casa-edicula"), REGRAS_EDIFICACAO_PADRAO);
    expect(r.edicula).not.toBeNull();
    expect(r.edicula!.y + r.edicula!.profundidadeM).toBeCloseTo(30 - 3);
    expect(r.projecaoM2).toBe(56 + 20);
    expect(r.cabe).toBe(true);
  });

  it("taxa de ocupação acima do limite reprova", () => {
    const r = implantarCasa({ testadaM: 10, profundidadeM: 25 }, casa("terrea-3d"), {
      ...REGRAS_EDIFICACAO_PADRAO,
      taxaOcupacaoMax: 0.3,
    });
    expect(r.cabe).toBe(false);
    expect(r.motivos.join(" ")).toMatch(/ocupação/);
  });

  it("lista os modelos que cabem no lote", () => {
    const ok = casasQueCabem({ testadaM: 6, profundidadeM: 25 }, REGRAS_EDIFICACAO_PADRAO);
    expect(ok.map((c) => c.id)).not.toContain("terrea-3d");
    expect(ok.length).toBeGreaterThan(0);
  });
});
