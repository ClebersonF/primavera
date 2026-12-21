import { describe, expect, it } from "vitest";
import {
  areaPoligonoM2,
  cenariosDeParcelamento,
  PARCELAMENTO_PADRAO,
  conferirLoteMinimo,
  deslocarMetros,
  emMetrosDe,
  estudarParcelamento,
  estudarPorEixos,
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

describe("quadras e cenários", () => {
  it("numera quadras e lotes", () => {
    const r = estudarParcelamento(quadradoPelaArea(ORIG, 100_000), []);
    const quadras = new Set(r.lotes.map((l) => l.quadra));
    expect(quadras.size).toBeGreaterThan(3);
    expect(r.lotes[0]!.quadra).toBe("Q1");
    expect(r.lotes[0]!.numero).toBe(1);
    for (const q of quadras) {
      const nums = r.lotes.filter((l) => l.quadra === q).map((l) => l.numero);
      expect(nums).toEqual(nums.map((_, i) => i + 1));
    }
  });

  it("gera cenários ordenados pelo VGV e respeita o lote mínimo", () => {
    const g = quadradoPelaArea(ORIG, 120_000);
    const cs = cenariosDeParcelamento(g, [], { ...PARCELAMENTO_PADRAO }, 900);
    expect(cs.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < cs.length; i++) expect(cs[i - 1]!.vgv).toBeGreaterThanOrEqual(cs[i]!.vgv);
    expect(cs[0]!.vgv).toBeCloseTo(cs[0]!.resultado.areaVendavelM2 * 900, 0);
    const grandes = cenariosDeParcelamento(g, [], { ...PARCELAMENTO_PADRAO }, 0, { loteMinimoM2: 300 });
    expect(grandes.every((c) => c.parametros.testadaM * c.parametros.profundidadeM >= 300)).toBe(true);
  });
});

describe("lotes de borda e tipos de área", () => {
  const hexagono = () =>
    [
      [0, 0],
      [380, -60],
      [560, 120],
      [520, 380],
      [180, 420],
      [-40, 240],
    ].map(([x, y]) => deslocarMetros(ORIG, x!, y!));

  it("aproveita o recorte da gleba com lotes de borda dentro dos mínimos", () => {
    const g = hexagono();
    const livre = { ...PARCELAMENTO_PADRAO, areasPublicasPct: 0 };
    const sem = estudarParcelamento(g, [], livre);
    const comLivre = estudarParcelamento(g, [], { ...livre, lotesBorda: true });
    expect(sem.lotesBorda).toBe(0);
    expect(comLivre.lotesBorda).toBeGreaterThan(5);
    // Sem mínimo de áreas públicas, o recorte vira área vendável.
    expect(comLivre.areaVendavelM2).toBeGreaterThan(sem.areaVendavelM2);
    const com = estudarParcelamento(g, [], { ...PARCELAMENTO_PADRAO, lotesBorda: true });
    for (const l of com.lotes.filter((x) => x.borda)) {
      expect(l.areaM2).toBeGreaterThanOrEqual(125);
      expect(l.areaM2).toBeGreaterThanOrEqual(0.4 * 250 - 0.01);
      expect(l.areaM2).toBeLessThanOrEqual(250.01);
    }
    const soma = com.areaVendavelM2 + com.areaViasM2 + com.areaPublicaM2 + com.areaPreservadaM2;
    expect(Math.abs(soma - com.areaGlebaM2) / com.areaGlebaM2).toBeLessThan(0.02);
    expect(com.areaPublicaPct).toBeGreaterThanOrEqual(15 - 0.01);
  });

  it("APP, mata e lago não contam como área pública; praça conta", () => {
    const g = quadradoPelaArea(ORIG, 120_000);
    const mata = quadradoPelaArea(deslocarMetros(ORIG, 60, 60), 8_000);
    const semTipo = estudarParcelamento(g, [mata], { ...PARCELAMENTO_PADRAO });
    const comoMata = estudarParcelamento(g, [mata], { ...PARCELAMENTO_PADRAO }, ["mata"]);
    const comoPraca = estudarParcelamento(g, [mata], { ...PARCELAMENTO_PADRAO }, ["praca"]);
    expect(semTipo.areaPreservadaM2).toBe(0);
    expect(comoPraca.areaPreservadaM2).toBe(0);
    expect(comoMata.areaPreservadaM2).toBeGreaterThan(7_000);
    expect(comoMata.areaPublicaPct).toBeGreaterThanOrEqual(15 - 0.01);
    expect(comoMata.areaVendavelM2).toBeLessThanOrEqual(comoPraca.areaVendavelM2);
    expect(comoPraca.areaVendavelM2).toBe(semTipo.areaVendavelM2);
  });
});

describe("traçado por eixos desenhados", () => {
  const dentroP = (p: { x: number; y: number }, poly: { x: number; y: number }[]) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]!;
      const b = poly[j]!;
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const gleba = () => quadradoPelaArea(ORIG, 120_000);
  const m = (x: number, y: number) => deslocarMetros(ORIG, x, y);
  const semSobreposicao = (r: ReturnType<typeof estudarPorEixos>) => {
    const lotes = r.lotes.map((l) => l.vertices.map((v) => emMetrosDe(ORIG, v)));
    for (let x = -170; x <= 170; x += 3)
      for (let y = -170; y <= 170; y += 3) {
        const n = lotes.filter((l) => dentroP({ x, y }, l)).length;
        expect(n).toBeLessThanOrEqual(1);
      }
  };

  it("loteia os dois lados de uma rua reta, sem sobreposição", () => {
    const r = estudarPorEixos(gleba(), [], [{ vertices: [m(-160, 0), m(160, 0)] }], {
      ...PARCELAMENTO_PADRAO,
      areasPublicasPct: 0,
    });
    // 320 m / 10 m = 32 lotes por lado.
    expect(r.lotes.length).toBe(64);
    expect(new Set(r.lotes.map((l) => l.quadra))).toEqual(new Set(["R1A", "R1B"]));
    expect(Math.abs(r.areaViasM2 - 320 * 12) / (320 * 12)).toBeLessThan(0.05);
    semSobreposicao(r);
  });

  it("rua em L com balão: sem lotes na dobra sobrepostos e balão no sistema viário", () => {
    const eixo = { vertices: [m(-150, -120), m(-150, 100), m(120, 100)] };
    const sem = estudarPorEixos(gleba(), [], [eixo], { ...PARCELAMENTO_PADRAO, areasPublicasPct: 0 });
    const com = estudarPorEixos(gleba(), [], [{ ...eixo, balao: true }], {
      ...PARCELAMENTO_PADRAO,
      areasPublicasPct: 0,
    });
    semSobreposicao(sem);
    semSobreposicao(com);
    expect(com.areaViasM2).toBeGreaterThan(sem.areaViasM2);
    // Em volta do balão entram lotes em leque.
    expect(com.lotes.some((l) => l.quadra === "R1C")).toBe(true);
    const soma = com.areaVendavelM2 + com.areaViasM2 + com.areaPublicaM2 + com.areaPreservadaM2;
    expect(Math.abs(soma - com.areaGlebaM2) / com.areaGlebaM2).toBeLessThan(0.02);
  });

  it("balão de retorno recebe lotes em leque com área e frente mínimas", () => {
    const r = estudarPorEixos(gleba(), [], [{ vertices: [m(-160, 0), m(0, 0)], balao: true }], {
      ...PARCELAMENTO_PADRAO,
      areasPublicasPct: 0,
    });
    const leque = r.lotes.filter((l) => l.quadra === "R1C");
    expect(leque.length).toBeGreaterThanOrEqual(5);
    for (const l of leque) {
      expect(l.areaM2).toBeGreaterThanOrEqual(125);
      const [f0, f1] = l.vertices.map((v) => emMetrosDe(ORIG, v));
      expect(Math.hypot(f1!.x - f0!.x, f1!.y - f0!.y)).toBeGreaterThanOrEqual(5 - 1e-6);
    }
    // Nenhum lote em leque do lado da rua de chegada (oeste).
    for (const l of leque) {
      const cx = l.vertices.map((v) => emMetrosDe(ORIG, v)).reduce((s, p) => s + p.x, 0) / 4;
      expect(cx).toBeGreaterThan(-12);
    }
    semSobreposicao(r);
  });

  it("respeita áreas marcadas e o mínimo de áreas públicas; exige uma rua", () => {
    const ruas = [
      { vertices: [m(-160, -80), m(160, -80)] },
      { vertices: [m(-160, 80), m(160, 80)] },
    ];
    const lago = quadradoPelaArea(m(0, -50), 900);
    const r = estudarPorEixos(gleba(), [lago], ruas, { ...PARCELAMENTO_PADRAO }, ["lago"]);
    expect(r.lotesBloqueados).toBeGreaterThan(0);
    expect(r.areaPreservadaM2).toBeGreaterThan(800);
    expect(r.areaPublicaPct).toBeGreaterThanOrEqual(15 - 0.01);
    expect(() => estudarPorEixos(gleba(), [], [], { ...PARCELAMENTO_PADRAO })).toThrow();
  });
});
