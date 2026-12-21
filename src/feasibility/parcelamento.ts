// Estudo de parcelamento e rendimento da gleba — módulo puro.
//
// Gera um traçado preliminar dentro do perímetro da gleba: ruas paralelas a uma direção (a do
// lado mais longo, ou a escolhida), quadras com duas fileiras de lotes de costas uma para a outra,
// ruas transversais a cada comprimento máximo de quadra e lotes retangulares com a testada e a
// profundidade informadas. Só ficam os lotes inteiramente dentro do perímetro e fora das áreas a
// preservar (mata, APP, edificações). A área que sobra é comparada com o percentual mínimo de áreas
// públicas e, quando falta, lotes viram área pública até atender.
//
// É um estudo de massa para a viabilidade (alimenta área bruta, cedências e lote médio), não
// projeto: o desenho final depende de topografia, drenagem, diretrizes municipais e do projeto
// urbanístico.

export interface Vertice {
  lat: number;
  lon: number;
}

const RAIO_TERRA = 6_378_137;
const rad = (g: number) => (g * Math.PI) / 180;

function raios(lat: number) {
  const meridiano = RAIO_TERRA;
  return { meridiano, paralelo: RAIO_TERRA * Math.cos(rad(lat)) };
}

export function deslocarMetros(origem: Vertice, leste: number, norte: number): Vertice {
  const r = raios(origem.lat);
  return {
    lat: origem.lat + (norte / r.meridiano) * (180 / Math.PI),
    lon: origem.lon + (leste / r.paralelo) * (180 / Math.PI),
  };
}

export function emMetrosDe(origem: Vertice, p: Vertice): { x: number; y: number } {
  const r = raios(origem.lat);
  return { x: rad(p.lon - origem.lon) * r.paralelo, y: rad(p.lat - origem.lat) * r.meridiano };
}

export function centroide(vertices: Vertice[]): Vertice {
  const n = Math.max(1, vertices.length);
  return {
    lat: vertices.reduce((s, v) => s + v.lat, 0) / n,
    lon: vertices.reduce((s, v) => s + v.lon, 0) / n,
  };
}

/** Área do polígono em m² (projeção local). */
export function areaPoligonoM2(vertices: Vertice[]): number {
  if (vertices.length < 3) return 0;
  const o = centroide(vertices);
  const p = vertices.map((v) => emMetrosDe(o, v));
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Quadrado com a área dada, centrado no ponto (gleba sem perímetro desenhado). */
export function quadradoPelaArea(centro: Vertice, m2: number): Vertice[] {
  const l = Math.sqrt(Math.max(0, m2)) / 2;
  return [
    deslocarMetros(centro, -l, -l),
    deslocarMetros(centro, l, -l),
    deslocarMetros(centro, l, l),
    deslocarMetros(centro, -l, l),
  ];
}

export interface ParametrosParcelamento {
  /** Frente do lote (m). */
  testadaM: number;
  /** Fundo do lote (m). */
  profundidadeM: number;
  /** Largura total da via, com calçadas (m). */
  larguraViaM: number;
  /** Comprimento máximo da quadra antes de uma rua transversal (m). */
  comprimentoQuadraM: number;
  /** Percentual mínimo da gleba para áreas verdes e institucionais. */
  areasPublicasPct: number;
  /** Direção das ruas em graus (0 = leste); null = lado mais longo do perímetro. */
  direcaoGraus: number | null;
}

export const PARCELAMENTO_PADRAO: ParametrosParcelamento = {
  testadaM: 10,
  profundidadeM: 25,
  larguraViaM: 12,
  comprimentoQuadraM: 150,
  areasPublicasPct: 15,
  direcaoGraus: null,
};

export interface LoteEstudo {
  id: string;
  vertices: Vertice[];
  areaM2: number;
  /** Convertido em área pública para atender o percentual mínimo. */
  publico: boolean;
}

export interface ResultadoParcelamento {
  direcaoGraus: number;
  areaGlebaM2: number;
  lotes: LoteEstudo[];
  vias: Vertice[][];
  /** Lotes vendáveis (já descontados os convertidos em área pública). */
  lotesVendaveis: number;
  areaVendavelM2: number;
  areaViasM2: number;
  /** Área pública: sobra da gleba + lotes convertidos. */
  areaPublicaM2: number;
  areaPublicaPct: number;
  aproveitamentoPct: number;
  /** Lotes perdidos por cair em área a preservar. */
  lotesBloqueados: number;
}

type P = { x: number; y: number };

const dentro = (p: P, poly: P[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

const areaPoly = (p: P[]) => {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!;
    const b = p[(i + 1) % p.length]!;
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
};

/** Direção (graus) do lado mais longo do polígono, em metros locais. */
export function direcaoDoLadoMaisLongo(poly: P[]): number {
  let melhor = 0;
  let ang = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d > melhor) {
      melhor = d;
      ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    }
  }
  return ((ang % 180) + 180) % 180;
}

const girarP = (p: P, graus: number): P => {
  const g = (graus * Math.PI) / 180;
  return { x: p.x * Math.cos(g) - p.y * Math.sin(g), y: p.x * Math.sin(g) + p.y * Math.cos(g) };
};

/** Retângulo inteiro dentro do polígono: cantos, meio dos lados e centro. */
function retanguloDentro(r: P[], poly: P[]) {
  const pts = [...r];
  for (let i = 0; i < 4; i++) {
    const a = r[i]!;
    const b = r[(i + 1) % 4]!;
    pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  pts.push({ x: (r[0]!.x + r[2]!.x) / 2, y: (r[0]!.y + r[2]!.y) / 2 });
  return pts.every((p) => dentro(p, poly));
}

function sobrepoe(r: P[], area: P[]) {
  return r.some((p) => dentro(p, area)) || area.some((p) => dentro(p, r));
}

export function estudarParcelamento(
  perimetro: Vertice[],
  preservar: Vertice[][],
  params: ParametrosParcelamento = PARCELAMENTO_PADRAO,
): ResultadoParcelamento {
  if (perimetro.length < 3) throw new Error("Desenhe o perímetro do terreno antes do estudo.");
  const { testadaM: t, profundidadeM: prof, larguraViaM: via, comprimentoQuadraM: quadra } = params;
  if (!(t > 0 && prof > 0 && via > 0 && quadra >= t))
    throw new Error("Informe testada, profundidade, via e quadra maiores que zero.");

  const origem = centroide(perimetro);
  const local = perimetro.map((v) => emMetrosDe(origem, v));
  const direcao = params.direcaoGraus ?? direcaoDoLadoMaisLongo(local);
  // Trabalha num sistema em que as ruas correm ao longo de x.
  const poly = local.map((p) => girarP(p, -direcao));
  const zonas = preservar
    .filter((z) => z.length >= 3)
    .map((z) => z.map((v) => girarP(emMetrosDe(origem, v), -direcao)));
  const areaGleba = areaPoly(local);

  const minX = Math.min(...poly.map((p) => p.x));
  const maxX = Math.max(...poly.map((p) => p.x));
  const minY = Math.min(...poly.map((p) => p.y));
  const maxY = Math.max(...poly.map((p) => p.y));

  const porQuadra = Math.max(1, Math.floor(quadra / t));
  const lotesLocais: { r: P[] }[] = [];
  const viasLocais: P[][] = [];
  let bloqueados = 0;

  // Ciclo vertical: via, fileira de lotes (frente para baixo), fileira (frente para cima).
  for (let y = minY; y + via < maxY; y += via + 2 * prof) {
    const yVia = y;
    let usada = false;
    const vaos = new Set<number>();
    for (const [y0, y1] of [
      [yVia + via, yVia + via + prof],
      [yVia + via + prof, yVia + via + 2 * prof],
    ] as const) {
      // Ruas transversais: a cada `porQuadra` lotes, um vão do tamanho da via.
      let x = minX;
      let contados = 0;
      while (x + t <= maxX) {
        if (contados === porQuadra) {
          contados = 0;
          vaos.add(Math.round(x * 100) / 100);
          x += via;
          continue;
        }
        const r = [
          { x, y: y0 },
          { x: x + t, y: y0 },
          { x: x + t, y: y1 },
          { x, y: y1 },
        ];
        if (retanguloDentro(r, poly)) {
          if (zonas.some((z) => sobrepoe(r, z))) bloqueados++;
          else {
            lotesLocais.push({ r });
            if (y0 === yVia + via) usada = true;
          }
        }
        contados++;
        x += t;
      }
    }
    // A via longitudinal só entra no desenho onde serve a algum lote.
    const daFaixa = lotesLocais.filter(
      (l) => l.r[0]!.y === yVia + via || l.r[0]!.y === yVia + via + prof,
    );
    // Ruas transversais: o vão entre quadras, nas duas fileiras, quando há lote dos dois lados.
    for (const xv of vaos) {
      const yA = yVia + via;
      const yB = yVia + via + 2 * prof;
      const temAntes = daFaixa.some((l) => Math.abs(l.r[1]!.x - xv) < 0.01);
      const temDepois = daFaixa.some((l) => Math.abs(l.r[0]!.x - (xv + via)) < 0.01);
      if (temAntes && temDepois)
        viasLocais.push([
          { x: xv, y: yA },
          { x: xv + via, y: yA },
          { x: xv + via, y: yB },
          { x: xv, y: yB },
        ]);
    }
    if (daFaixa.length) {
      const xs = daFaixa.flatMap((l) => [l.r[0]!.x, l.r[1]!.x]);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      // A fileira de cima (frente para cima) é servida pela via do próximo ciclo; a de baixo,
      // por esta.
      if (usada)
        viasLocais.push([
          { x: x0, y: yVia },
          { x: x1, y: yVia },
          { x: x1, y: yVia + via },
          { x: x0, y: yVia + via },
        ]);
      const topo = yVia + via + 2 * prof;
      if (daFaixa.some((l) => l.r[0]!.y === yVia + via + prof) && topo + via <= maxY + via)
        viasLocais.push([
          { x: x0, y: topo },
          { x: x1, y: topo },
          { x: x1, y: topo + via },
          { x: x0, y: topo + via },
        ]);
    }
  }

  // Áreas de via sem repetição (a via do topo de um ciclo é a base do seguinte).
  const vistas = new Set<string>();
  const vias = viasLocais.filter((v) => {
    const k = v.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(";");
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
  const areaVias = vias.reduce((s, v) => s + areaPoly(v), 0);

  const paraVertices = (r: P[]) =>
    r.map((p) => {
      const q = girarP(p, direcao);
      return deslocarMetros(origem, q.x, q.y);
    });
  const areaLote = t * prof;
  const sobra = Math.max(0, areaGleba - lotesLocais.length * areaLote - areaVias);
  const minimoPublico = (params.areasPublicasPct / 100) * areaGleba;
  const converter = Math.min(
    lotesLocais.length,
    Math.max(0, Math.ceil((minimoPublico - sobra) / areaLote)),
  );
  // Converte os lotes da última fileira (topo do desenho), que formam um bloco contínuo.
  const ordem = lotesLocais
    .map((l, i) => ({ i, y: l.r[0]!.y, x: l.r[0]!.x }))
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .slice(0, converter)
    .map((o) => o.i);
  const publicos = new Set(ordem);

  const lotes: LoteEstudo[] = lotesLocais.map((l, i) => ({
    id: `lote-${i + 1}`,
    vertices: paraVertices(l.r),
    areaM2: areaLote,
    publico: publicos.has(i),
  }));
  const vendaveis = lotes.length - converter;
  const areaPublica = sobra + converter * areaLote;
  return {
    direcaoGraus: Math.round(direcao * 10) / 10,
    areaGlebaM2: areaGleba,
    lotes,
    vias: vias.map(paraVertices),
    lotesVendaveis: vendaveis,
    areaVendavelM2: vendaveis * areaLote,
    areaViasM2: areaVias,
    areaPublicaM2: areaPublica,
    areaPublicaPct: areaGleba ? Math.round((areaPublica / areaGleba) * 1000) / 10 : 0,
    aproveitamentoPct: areaGleba ? Math.round(((vendaveis * areaLote) / areaGleba) * 1000) / 10 : 0,
    lotesBloqueados: bloqueados,
  };
}

/** Premissas da viabilidade que saem do estudo: área bruta, cedências e lote médio. */
export interface PremissasDoParcelamento {
  /** Área bruta da gleba (m²). */
  grossArea: number;
  /** Fração cedida (vias + áreas públicas), 0..1. */
  cessionRate: number;
  /** Lote médio vendável (m²). */
  avgLotSize: number;
  lotes: number;
}

export function premissasDoParcelamento(r: ResultadoParcelamento): PremissasDoParcelamento | null {
  if (r.areaGlebaM2 <= 0 || r.lotesVendaveis <= 0) return null;
  const cessao = 1 - r.areaVendavelM2 / r.areaGlebaM2;
  return {
    grossArea: Math.round(r.areaGlebaM2),
    cessionRate: Math.min(0.99, Math.max(0, Math.round(cessao * 1000) / 1000)),
    avgLotSize: Math.round((r.areaVendavelM2 / r.lotesVendaveis) * 10) / 10,
    lotes: r.lotesVendaveis,
  };
}

/** Confere se o lote do estudo atende o lote mínimo da lei de zoneamento (Lei 6.766: 125 m² e 5 m de frente). */
export function conferirLoteMinimo(
  p: Pick<ParametrosParcelamento, "testadaM" | "profundidadeM">,
  loteMinimoM2 = 125,
  testadaMinimaM = 5,
): { ok: boolean; areaM2: number; motivos: string[] } {
  const areaM2 = p.testadaM * p.profundidadeM;
  const motivos: string[] = [];
  if (areaM2 < loteMinimoM2) motivos.push(`lote de ${areaM2} m² abaixo do mínimo de ${loteMinimoM2} m²`);
  if (p.testadaM < testadaMinimaM) motivos.push(`testada de ${p.testadaM} m abaixo do mínimo de ${testadaMinimaM} m`);
  return { ok: motivos.length === 0, areaM2, motivos };
}
