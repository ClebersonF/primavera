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
  /** Aproveita o recorte da gleba com lotes de borda irregulares. */
  lotesBorda?: boolean;
  /** Área mínima do lote de borda (m²); padrão 125 (Lei 6.766). */
  loteMinimoBordaM2?: number;
  /** Frente mínima do lote de borda (m); padrão 5. */
  testadaMinimaM?: number;
}

/** Tipo de área marcada na gleba. Praça e institucional contam como área pública; APP, mata e lago, não. */
export type TipoArea = "app" | "mata" | "lago" | "praca" | "institucional";

export const TIPOS_AREA: Record<TipoArea, { rotulo: string; computavel: boolean }> = {
  app: { rotulo: "APP", computavel: false },
  mata: { rotulo: "Mata a preservar", computavel: false },
  lago: { rotulo: "Lago / nascente", computavel: false },
  praca: { rotulo: "Praça / área verde", computavel: true },
  institucional: { rotulo: "Área institucional", computavel: true },
};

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
  /** Quadra do traçado ("Q1", "Q2"…), numerada de baixo para cima e da esquerda para a direita. */
  quadra: string;
  /** Número do lote dentro da quadra. */
  numero: number;
  /** Lote de borda: recorte irregular da gleba, com área e frente mínimas. */
  borda?: boolean;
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
  /** Lotes de borda (irregulares) entre os traçados. */
  lotesBorda: number;
  /** APP, mata e lago: preservados e fora do cômputo de áreas públicas. */
  areaPreservadaM2: number;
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

/** Recorte de Sutherland–Hodgman: `sujeito` (qualquer) dentro da janela convexa `janela` (anti-horária ou horária). */
function recortar(sujeito: P[], janela: P[]): P[] {
  let saida = sujeito;
  const orient = Math.sign(
    janela.reduce((s, a, i) => {
      const b = janela[(i + 1) % janela.length]!;
      return s + a.x * b.y - b.x * a.y;
    }, 0),
  );
  for (let i = 0; i < janela.length && saida.length; i++) {
    const a = janela[i]!;
    const b = janela[(i + 1) % janela.length]!;
    const lado = (p: P) => orient * ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
    const entrada = saida;
    saida = [];
    for (let j = 0; j < entrada.length; j++) {
      const p = entrada[j]!;
      const q = entrada[(j + 1) % entrada.length]!;
      const lp = lado(p);
      const lq = lado(q);
      if (lp >= 0) saida.push(p);
      if (lp >= 0 !== lq >= 0) {
        const t = lp / (lp - lq);
        saida.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) });
      }
    }
  }
  return saida;
}

function sobrepoe(r: P[], area: P[]) {
  return r.some((p) => dentro(p, area)) || area.some((p) => dentro(p, r));
}

export function estudarParcelamento(
  perimetro: Vertice[],
  preservar: Vertice[][],
  params: ParametrosParcelamento = PARCELAMENTO_PADRAO,
  /** Tipo de cada área de `preservar` (mesma ordem); sem tipo, a área conta como pública. */
  tipos: (TipoArea | undefined)[] = [],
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
  const bordas = params.lotesBorda === true;
  const minimoBorda = params.loteMinimoBordaM2 ?? 125;
  const frenteMinima = params.testadaMinimaM ?? 5;
  /** `r` = retângulo do traçado (para faixas e vãos); `forma` = polígono do lote (recortado na borda). */
  const lotesLocais: { r: P[]; forma: P[]; bloco: string; borda: boolean }[] = [];
  let ciclo = 0;
  const viasLocais: P[][] = [];
  // Vias longitudinais por faixa (y inicial): a via do topo de um ciclo é a base do seguinte, então
  // as extensões se unem em vez de somar duas vezes.
  const longitudinais = new Map<number, { y: number; x0: number; x1: number }>();
  const addLongitudinal = (y: number, x0: number, x1: number) => {
    const k = Math.round(y * 100);
    const cur = longitudinais.get(k);
    longitudinais.set(
      k,
      cur ? { y, x0: Math.min(cur.x0, x0), x1: Math.max(cur.x1, x1) } : { y, x0, x1 },
    );
  };
  let bloqueados = 0;

  // Ciclo vertical: via, fileira de lotes (frente para baixo), fileira (frente para cima).
  for (let y = minY; y + via < maxY; y += via + 2 * prof, ciclo++) {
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
      let bloco = 0;
      while (x + t <= maxX) {
        if (contados === porQuadra) {
          contados = 0;
          bloco++;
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
            lotesLocais.push({ r, forma: r, bloco: `${ciclo}-${bloco}`, borda: false });
            if (y0 === yVia + via) usada = true;
          }
        } else if (bordas) {
          // Lote de borda: a parte do retângulo dentro da gleba, se tiver área e frente mínimas.
          const forma = recortar(poly, r);
          const area = forma.length >= 3 ? areaPoly(forma) : 0;
          const yFrente = y0 === yVia + via ? y0 : y1;
          const naFrente = forma.filter((p) => Math.abs(p.y - yFrente) < 0.01).map((p) => p.x);
          const frente = naFrente.length >= 2 ? Math.max(...naFrente) - Math.min(...naFrente) : 0;
          if (area >= minimoBorda && area >= 0.4 * t * prof && frente >= frenteMinima) {
            if (zonas.some((z) => sobrepoe(forma, z))) bloqueados++;
            else {
              lotesLocais.push({ r, forma, bloco: `${ciclo}-${bloco}`, borda: true });
              if (y0 === yVia + via) usada = true;
            }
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
      // A via vai só até onde há frente de lote dentro da gleba.
      const xs = daFaixa.flatMap((l) => l.forma.map((p) => p.x));
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      // A fileira de cima (frente para cima) é servida pela via do próximo ciclo; a de baixo,
      // por esta.
      if (usada) addLongitudinal(yVia, x0, x1);
      const topo = yVia + via + 2 * prof;
      if (daFaixa.some((l) => l.r[0]!.y === yVia + via + prof) && topo + via <= maxY + via)
        addLongitudinal(topo, x0, x1);
    }
  }

  for (const l of longitudinais.values())
    viasLocais.push([
      { x: l.x0, y: l.y },
      { x: l.x1, y: l.y },
      { x: l.x1, y: l.y + via },
      { x: l.x0, y: l.y + via },
    ]);
  // Áreas de via sem repetição (a via do topo de um ciclo é a base do seguinte).
  const vistas = new Set<string>();
  const vias = viasLocais
    .filter((v) => {
      const k = v.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(";");
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    })
    // A via termina no perímetro: só a parte dentro da gleba entra no desenho e na conta.
    .map((v) => recortar(poly, v))
    .filter((v) => v.length >= 3 && areaPoly(v) > 1);
  const areaVias = vias.reduce((s, v) => s + areaPoly(v), 0);

  const paraVertices = (r: P[]) =>
    r.map((p) => {
      const q = girarP(p, direcao);
      return deslocarMetros(origem, q.x, q.y);
    });
  const areas = lotesLocais.map((l) => areaPoly(l.forma));
  const sobra = Math.max(0, areaGleba - areas.reduce((s, a) => s + a, 0) - areaVias);
  // APP, mata e lago ficam na sobra, mas não contam para o mínimo de áreas públicas.
  const naoComputavel = Math.min(
    sobra,
    zonas.reduce((s, z, i) => {
      const tipo = tipos[i];
      return tipo && !TIPOS_AREA[tipo].computavel ? s + areaPoly(z) : s;
    }, 0),
  );
  const minimoPublico = (params.areasPublicasPct / 100) * areaGleba;
  let falta = minimoPublico - (sobra - naoComputavel);
  // Converte os lotes da última fileira (topo do desenho), que formam um bloco contínuo.
  const publicos = new Set<number>();
  for (const o of lotesLocais
    .map((l, i) => ({ i, y: l.r[0]!.y, x: l.r[0]!.x }))
    .sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (falta <= 0) break;
    publicos.add(o.i);
    falta -= areas[o.i]!;
  }

  // Numeração das quadras e dos lotes dentro de cada quadra.
  const nomeQuadra = new Map<string, string>();
  const contagem = new Map<string, number>();
  const numeros = lotesLocais.map((l) => {
    if (!nomeQuadra.has(l.bloco)) nomeQuadra.set(l.bloco, `Q${nomeQuadra.size + 1}`);
    const n = (contagem.get(l.bloco) ?? 0) + 1;
    contagem.set(l.bloco, n);
    return n;
  });
  const lotes: LoteEstudo[] = lotesLocais.map((l, i) => ({
    id: `lote-${i + 1}`,
    vertices: paraVertices(l.forma),
    areaM2: Math.round(areas[i]! * 10) / 10,
    ...(l.borda ? { borda: true } : {}),
    quadra: nomeQuadra.get(l.bloco)!,
    numero: numeros[i]!,
    publico: publicos.has(i),
  }));
  const vendaveis = lotes.length - publicos.size;
  const areaVendavel = lotes.reduce((s, l, i) => (publicos.has(i) ? s : s + areas[i]!), 0);
  const areaPublica = sobra - naoComputavel + [...publicos].reduce((s, i) => s + areas[i]!, 0);
  return {
    direcaoGraus: Math.round(direcao * 10) / 10,
    areaGlebaM2: areaGleba,
    lotes,
    vias: vias.map(paraVertices),
    lotesVendaveis: vendaveis,
    areaVendavelM2: Math.round(areaVendavel),
    areaViasM2: areaVias,
    areaPublicaM2: areaPublica,
    areaPublicaPct: areaGleba ? Math.round((areaPublica / areaGleba) * 1000) / 10 : 0,
    aproveitamentoPct: areaGleba ? Math.round((areaVendavel / areaGleba) * 1000) / 10 : 0,
    lotesBloqueados: bloqueados,
    lotesBorda: lotes.filter((l, i) => l.borda && !publicos.has(i)).length,
    areaPreservadaM2: naoComputavel,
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

/** Cenário de parcelamento (como num gerador de layouts): parâmetros e rendimento. */
export interface CenarioParcelamento {
  id: string;
  rotulo: string;
  parametros: ParametrosParcelamento;
  resultado: ResultadoParcelamento;
  /** Área vendável × preço por m² (0 sem preço). */
  vgv: number;
}

/** Lotes-tipo testados por padrão: popular, médio e alto padrão. */
export const LOTES_TIPO: { testadaM: number; profundidadeM: number }[] = [
  { testadaM: 10, profundidadeM: 25 },
  { testadaM: 12, profundidadeM: 25 },
  { testadaM: 12, profundidadeM: 30 },
  { testadaM: 15, profundidadeM: 30 },
];

/**
 * Gera cenários combinando lotes-tipo e duas direções de ruas (a do lado maior e a perpendicular)
 * e os ordena pelo VGV (ou pela área vendável, sem preço). Lotes abaixo do lote mínimo ficam de fora.
 */
export function cenariosDeParcelamento(
  perimetro: Vertice[],
  preservar: Vertice[][],
  base: ParametrosParcelamento,
  precoM2: number,
  opcoes: {
    lotes?: { testadaM: number; profundidadeM: number }[];
    loteMinimoM2?: number;
    tipos?: (TipoArea | undefined)[];
  } = {},
): CenarioParcelamento[] {
  const tipos = opcoes.lotes ?? LOTES_TIPO;
  const minimo = opcoes.loteMinimoM2 ?? 125;
  const auto = estudarParcelamento(perimetro, preservar, { ...base, direcaoGraus: null }, opcoes.tipos).direcaoGraus;
  const direcoes = [auto, (auto + 90) % 180];
  const out: CenarioParcelamento[] = [];
  for (const tipo of tipos) {
    if (tipo.testadaM * tipo.profundidadeM < minimo) continue;
    for (const [k, dir] of direcoes.entries()) {
      const parametros = { ...base, ...tipo, direcaoGraus: dir };
      try {
        const resultado = estudarParcelamento(perimetro, preservar, parametros, opcoes.tipos);
        if (!resultado.lotesVendaveis) continue;
        out.push({
          id: `${tipo.testadaM}x${tipo.profundidadeM}-${k}`,
          rotulo: `${tipo.testadaM} × ${tipo.profundidadeM} m · ruas ${k === 0 ? "no lado maior" : "perpendiculares"}`,
          parametros,
          resultado,
          vgv: precoM2 > 0 ? resultado.areaVendavelM2 * precoM2 : 0,
        });
      } catch {
        /* parâmetros que não cabem na gleba */
      }
    }
  }
  return out.sort(
    (a, b) => b.vgv - a.vgv || b.resultado.areaVendavelM2 - a.resultado.areaVendavelM2,
  );
}

/** Eixo de rua desenhado à mão: polilinha e, opcionalmente, balão de retorno no fim. */
export interface EixoRua {
  vertices: Vertice[];
  /** Balão de retorno (cul-de-sac) no último ponto. */
  balao?: boolean;
}

/** Polígonos convexos se sobrepõem? (teorema do eixo separador). */
function convexosSobrepoem(a: P[], b: P[]): boolean {
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const nx = q.y - p.y;
      const ny = p.x - q.x;
      const proj = (s: P[]) => s.map((v) => v.x * nx + v.y * ny);
      const pa = proj(a);
      const pb = proj(b);
      // Folga de 1 cm para lotes vizinhos que só encostam.
      const folga = 0.01 * Math.hypot(nx, ny);
      if (Math.max(...pa) <= Math.min(...pb) + folga || Math.max(...pb) <= Math.min(...pa) + folga)
        return false;
    }
  }
  return true;
}

function circulo(c: P, r: number, lados = 20): P[] {
  return Array.from({ length: lados }, (_, i) => {
    const a = (i / lados) * 2 * Math.PI;
    return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
  });
}

/** Área da união de polígonos dentro da gleba, por amostragem em grade (passo em metros). */
function areaUniaoNaGleba(polys: P[][], gleba: P[], passo = 2): number {
  if (!polys.length) return 0;
  const xs = polys.flat().map((p) => p.x);
  const ys = polys.flat().map((p) => p.y);
  const caixas = polys.map((p) => ({
    p,
    x0: Math.min(...p.map((v) => v.x)),
    x1: Math.max(...p.map((v) => v.x)),
    y0: Math.min(...p.map((v) => v.y)),
    y1: Math.max(...p.map((v) => v.y)),
  }));
  let n = 0;
  for (let x = Math.min(...xs) + passo / 2; x < Math.max(...xs); x += passo)
    for (let y = Math.min(...ys) + passo / 2; y < Math.max(...ys); y += passo) {
      const pt = { x, y };
      if (!dentro(pt, gleba)) continue;
      if (caixas.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1 && dentro(pt, c.p))) n++;
    }
  return n * passo * passo;
}

/**
 * Traçado por eixos desenhados: cada rua tem a largura da via; os lotes ficam dos dois lados, com a
 * testada na rua e a profundidade para dentro, sem sobrepor outras ruas, outros lotes nem as áreas
 * marcadas. O balão de retorno é um círculo de raio igual à largura da via no fim da rua.
 */
export function estudarPorEixos(
  perimetro: Vertice[],
  preservar: Vertice[][],
  eixos: EixoRua[],
  params: ParametrosParcelamento = PARCELAMENTO_PADRAO,
  tipos: (TipoArea | undefined)[] = [],
): ResultadoParcelamento {
  if (perimetro.length < 3) throw new Error("Desenhe o perímetro do terreno antes do estudo.");
  const ruas = eixos.filter((e) => e.vertices.length >= 2);
  if (!ruas.length) throw new Error("Desenhe pelo menos uma rua com dois pontos.");
  const { testadaM: t, profundidadeM: prof, larguraViaM: via } = params;
  if (!(t > 0 && prof > 0 && via > 0)) throw new Error("Informe testada, profundidade e via maiores que zero.");

  const origem = centroide(perimetro);
  const poly = perimetro.map((v) => emMetrosDe(origem, v));
  const areaGleba = areaPoly(poly);
  const zonas = preservar
    .filter((z) => z.length >= 3)
    .map((z) => z.map((v) => emMetrosDe(origem, v)));
  const paraVertices = (ps: P[]) => ps.map((p) => deslocarMetros(origem, p.x, p.y));
  const bordas = params.lotesBorda === true;
  const minimoBorda = params.loteMinimoBordaM2 ?? 125;
  const frenteMinima = params.testadaMinimaM ?? 5;

  // Sistema viário: um retângulo por trecho, um círculo em cada dobra e o balão no fim.
  const vias: P[][] = [];
  const pontosRuas = ruas.map((e) => e.vertices.map((v) => emMetrosDe(origem, v)));
  pontosRuas.forEach((pts, i) => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k]!;
      const b = pts[k + 1]!;
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      if (L < 0.5) continue;
      const nx = (-(b.y - a.y) / L) * (via / 2);
      const ny = ((b.x - a.x) / L) * (via / 2);
      vias.push([
        { x: a.x + nx, y: a.y + ny },
        { x: b.x + nx, y: b.y + ny },
        { x: b.x - nx, y: b.y - ny },
        { x: a.x - nx, y: a.y - ny },
      ]);
      if (k > 0) vias.push(circulo(a, via / 2, 12));
    }
    if (ruas[i]!.balao) vias.push(circulo(pts[pts.length - 1]!, via));
  });

  const lotesLocais: { forma: P[]; quadra: string; borda: boolean; ordem: number }[] = [];
  let bloqueados = 0;
  let ordem = 0;
  const livre = (forma: P[]) =>
    !vias.some((v) => convexosSobrepoem(forma, v)) &&
    !lotesLocais.some((l) => convexosSobrepoem(forma, l.forma));

  pontosRuas.forEach((pts, i) => {
    for (const [lado, sinal] of [
      ["A", 1],
      ["B", -1],
    ] as const) {
      const quadra = `R${i + 1}${lado}`;
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k]!;
        const b = pts[k + 1]!;
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        if (L < t) continue;
        const ux = (b.x - a.x) / L;
        const uy = (b.y - a.y) / L;
        const nx = -uy * sinal;
        const ny = ux * sinal;
        const off = via / 2;
        const n = Math.floor(L / t);
        const inicio = (L - n * t) / 2;
        for (let j = 0; j < n; j++) {
          const s0 = inicio + j * t;
          const s1 = s0 + t;
          const f0 = { x: a.x + ux * s0 + nx * off, y: a.y + uy * s0 + ny * off };
          const f1 = { x: a.x + ux * s1 + nx * off, y: a.y + uy * s1 + ny * off };
          const rect = [f0, f1, { x: f1.x + nx * prof, y: f1.y + ny * prof }, { x: f0.x + nx * prof, y: f0.y + ny * prof }];
          let forma = rect;
          let borda = false;
          if (!retanguloDentro(rect, poly)) {
            if (!bordas) continue;
            forma = recortar(poly, rect);
            const area = forma.length >= 3 ? areaPoly(forma) : 0;
            // Frente: extensão do recorte ao longo da linha de frente (f0 → f1).
            const naFrente = forma
              .filter((p) => Math.abs((p.x - f0.x) * nx + (p.y - f0.y) * ny) < 0.01)
              .map((p) => (p.x - f0.x) * ux + (p.y - f0.y) * uy);
            const frente = naFrente.length >= 2 ? Math.max(...naFrente) - Math.min(...naFrente) : 0;
            if (area < minimoBorda || area < 0.4 * t * prof || frente < frenteMinima) continue;
            borda = true;
          }
          if (zonas.some((z) => sobrepoe(forma, z))) {
            bloqueados++;
            continue;
          }
          if (!livre(forma)) continue;
          lotesLocais.push({ forma, quadra, borda, ordem: ordem++ });
        }
      }
    }
  });

  // Lotes em leque em volta de cada balão: trapézios com a frente tangente ao balão e o fundo
  // mais largo; área próxima à do lote-tipo e frente mínima respeitada. Os que batem na rua de
  // chegada, em outros lotes ou fora da gleba ficam de fora, como nos demais.
  pontosRuas.forEach((pts, i) => {
    if (!ruas[i]!.balao || pts.length < 2) return;
    const c = pts[pts.length - 1]!;
    const ant = pts[pts.length - 2]!;
    const R = via + 0.05;
    const anel = (R + prof) ** 2 - R ** 2;
    let theta = Math.max((2 * t * prof) / anel, (2 * Math.atan(frenteMinima / 2 / R)));
    const n = Math.floor((2 * Math.PI) / theta);
    if (n < 1) return;
    theta = (2 * Math.PI) / n;
    const chegada = Math.atan2(ant.y - c.y, ant.x - c.x);
    const quadra = `R${i + 1}C`;
    const raioFrente = R / Math.cos(theta / 2);
    const raioFundo = (R + prof) / Math.cos(theta / 2);
    const ponto = (ang: number, r: number) => ({ x: c.x + r * Math.cos(ang), y: c.y + r * Math.sin(ang) });
    for (let j = 0; j < n; j++) {
      const a0 = chegada + theta / 2 + j * theta;
      const a1 = a0 + theta;
      const forma0 = [ponto(a0, raioFrente), ponto(a1, raioFrente), ponto(a1, raioFundo), ponto(a0, raioFundo)];
      let forma = forma0;
      let borda = false;
      if (!retanguloDentro(forma0, poly)) {
        if (!bordas) continue;
        forma = recortar(poly, forma0);
        const area = forma.length >= 3 ? areaPoly(forma) : 0;
        if (area < minimoBorda || area < 0.4 * t * prof) continue;
        borda = true;
      }
      if (zonas.some((z) => sobrepoe(forma, z))) {
        bloqueados++;
        continue;
      }
      if (!livre(forma)) continue;
      lotesLocais.push({ forma, quadra, borda, ordem: ordem++ });
    }
  });

  const viasNaGleba = vias.map((v) => recortar(poly, v)).filter((v) => v.length >= 3 && areaPoly(v) > 1);
  const areaVias = Math.round(areaUniaoNaGleba(vias, poly));
  const areas = lotesLocais.map((l) => areaPoly(l.forma));
  const sobra = Math.max(0, areaGleba - areas.reduce((s, a) => s + a, 0) - areaVias);
  const naoComputavel = Math.min(
    sobra,
    zonas.reduce((s, z, i) => {
      const tipo = tipos[i];
      return tipo && !TIPOS_AREA[tipo].computavel ? s + areaPoly(z) : s;
    }, 0),
  );
  const minimoPublico = (params.areasPublicasPct / 100) * areaGleba;
  let falta = minimoPublico - (sobra - naoComputavel);
  // Converte a partir do fim da última rua desenhada, um trecho contínuo.
  const publicos = new Set<number>();
  for (const o of lotesLocais.map((l, i) => ({ i, ordem: l.ordem })).sort((a, b) => b.ordem - a.ordem)) {
    if (falta <= 0) break;
    publicos.add(o.i);
    falta -= areas[o.i]!;
  }
  const contagem = new Map<string, number>();
  const lotes: LoteEstudo[] = lotesLocais.map((l, i) => {
    const numero = (contagem.get(l.quadra) ?? 0) + 1;
    contagem.set(l.quadra, numero);
    return {
      id: `lote-${i + 1}`,
      vertices: paraVertices(l.forma),
      areaM2: Math.round(areas[i]! * 10) / 10,
      ...(l.borda ? { borda: true } : {}),
      quadra: l.quadra,
      numero,
      publico: publicos.has(i),
    };
  });
  const areaVendavel = lotes.reduce((s, l, i) => (publicos.has(i) ? s : s + areas[i]!), 0);
  const areaPublica = sobra - naoComputavel + [...publicos].reduce((s, i) => s + areas[i]!, 0);
  return {
    direcaoGraus: 0,
    areaGlebaM2: areaGleba,
    lotes,
    vias: viasNaGleba.map(paraVertices),
    lotesVendaveis: lotes.length - publicos.size,
    areaVendavelM2: Math.round(areaVendavel),
    areaViasM2: areaVias,
    areaPublicaM2: areaPublica,
    areaPublicaPct: areaGleba ? Math.round((areaPublica / areaGleba) * 1000) / 10 : 0,
    aproveitamentoPct: areaGleba ? Math.round((areaVendavel / areaGleba) * 1000) / 10 : 0,
    lotesBloqueados: bloqueados,
    lotesBorda: lotes.filter((l, i) => l.borda && !publicos.has(i)).length,
    areaPreservadaM2: naoComputavel,
  };
}
