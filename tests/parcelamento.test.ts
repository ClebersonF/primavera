import { describe, expect, it } from "vitest";
import {
  areaPoligonoM2,
  conferirLoteMinimo,
  deslocarMetros,
  emMetrosDe,
  estudarParcelamento,
  premissasDoParcelamento,
  quadradoPelaArea,
  type Vertice,
} from "../src";

const ORIG: Vertice = { lat: -23.3, lon: -46.8 };
const retangulo = (l: number, a: number) => [
  ORIG,
  deslocarMetros(ORIG, l, 0),
  deslocarMetros(ORIG, l, a),
  deslocarMetros(ORIG, 0, a),
];

describe("estudo de parcelamento da gleba", () => {
  it("lotes dentro da gleba, áreas fecham e área pública mínima atendida", () => {
    const gleba = retangulo(300.5, 250.5);
    const r = estudarParcelamento(gleba, []);
    expect(r.lotes.length).toBeGreaterThan(50);
    expect(r.direcaoGraus).toBe(0);
    for (const l of r.lotes) {
      expect(Math.abs(l.areaM2 - 250)).toBeLessThan(1);
      for (const v of l.vertices) {
        const m = emMetrosDe(ORIG, v);
        expect(m.x).toBeGreaterThan(-0.5);
        expect(m.y).toBeGreaterThan(-0.5);
        expect(m.x).toBeLessThan(301);
        expect(m.y).toBeLessThan(251);
      }
    }
    const soma = r.areaVendavelM2 + r.areaViasM2 + r.areaPublicaM2;
    expect(Math.abs(soma - r.areaGlebaM2) / r.areaGlebaM2).toBeLessThan(0.02);
    expect(r.areaPublicaPct).toBeGreaterThanOrEqual(15 - 0.01);
  });

  it("área a preservar bloqueia lotes e a direção acompanha o lado maior", () => {
    const gleba = retangulo(300.5, 250.5);
    const livre = estudarParcelamento(gleba, []);
    const mata = [
      deslocarMetros(ORIG, 20, 20),
      deslocarMetros(ORIG, 120, 20),
      deslocarMetros(ORIG, 120, 120),
      deslocarMetros(ORIG, 20, 120),
    ];
    const comMata = estudarParcelamento(gleba, [mata]);
    expect(comMata.lotesBloqueados).toBeGreaterThan(0);
    expect(comMata.lotes.length).toBeLessThan(livre.lotes.length);
    expect(estudarParcelamento(retangulo(120.5, 400.5), []).direcaoGraus).toBe(90);
  });

  it("gera as premissas da viabilidade (área bruta, cedências, lote médio)", () => {
    const r = estudarParcelamento(quadradoPelaArea(ORIG, 100_000), []);
    const p = premissasDoParcelamento(r);
    expect(p).not.toBeNull();
    expect(Math.abs(p!.grossArea - 100_000)).toBeLessThan(200);
    expect(p!.cessionRate).toBeGreaterThan(0.3);
    expect(p!.cessionRate).toBeLessThan(0.6);
    expect(Math.abs(p!.avgLotSize - 250)).toBeLessThan(1);
    expect(p!.lotes).toBe(r.lotesVendaveis);
    expect(Math.abs(areaPoligonoM2(quadradoPelaArea(ORIG, 100_000)) - 100_000)).toBeLessThan(50);
  });

  it("sem lotes não há premissas; lote mínimo confere área e testada", () => {
    const r = estudarParcelamento(retangulo(20, 20), []);
    expect(premissasDoParcelamento(r)).toBeNull();
    expect(conferirLoteMinimo({ testadaM: 10, profundidadeM: 25 }).ok).toBe(true);
    const ruim = conferirLoteMinimo({ testadaM: 4, profundidadeM: 25 });
    expect(ruim.ok).toBe(false);
    expect(ruim.motivos).toHaveLength(2);
    expect(conferirLoteMinimo({ testadaM: 12, profundidadeM: 30 }, 360).ok).toBe(true);
  });
});
