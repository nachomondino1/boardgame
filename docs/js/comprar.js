let GAMES = [];

const TIPOS = ["Competitivo", "Cooperativo", "Equipos", "Cooperativo y competitivo"];

// Renderizar hasta ~1000 tarjetas completas (con toda su data-viz interna)
// en cada cambio de filtro es lo que hacía sentir lento el filtrado,
// sobre todo en mobile — no el cálculo del filtro en sí (eso es rapidísimo
// incluso con 1000 juegos), sino construir y pintar cientos de nodos DOM.
// Solución: paginar (mostrar PAGE_SIZE de entrada, "Mostrar más" para el
// resto) en vez de todo de una.
const PAGE_SIZE = 60;

const state = {
  query: "",
  tipos: new Set(),
  tamanos: new Set(), // ids de BUCKETS_TAMANO; vacío = todos (con alguno elegido, los juegos sin medidas quedan afuera)
  duraciones: new Set(), // ids de BUCKETS_DURACION; vacío = todas
  complejidades: new Set(), // ids de BUCKETS_COMPLEJIDAD; vacío = todas
  precios: new Set(), // ids de BUCKETS_PRECIO (sobre el precio estimado en pesos); vacío = todos. Con alguno elegido, solo entran juegos con precio de referencia
  decadas: new Set(), // ids de BUCKETS_DECADA; vacío = todas
  reviews: new Set(), // ids de BUCKETS_REVIEWS; vacío = todas
  mecanicas: new Set(), // posiciones en MECANICAS_VOCAB; el juego tiene que tener todas las elegidas
  mecanicasNo: new Set(), // mecánicas que NO quiero: se descartan los juegos que tengan alguna
  jugadores: new Set(), // cantidades de jugadores elegidas (como texto); el juego tiene que tolerar todas. Vacío = cualquiera
  puntajeMin: null, // puntaje mínimo en BGG; null = cualquiera (con mínimo, los juegos sin puntaje quedan afuera)
  jugadoresIdeal: new Set(), // subconjunto de `jugadores` que tiene que ser además la cantidad ideal según BGG
  estados: new Set(), // "buy" / "play" / "own"; vacío = todos (también los que ya tenés y los que solo están en seguimiento)
  estadosNo: new Set(), // estados que NO quiero ver (doble clic en la ficha)
  sort: "ranking_bgg_asc",
  visibleCount: PAGE_SIZE,
};

const ESTADOS_COMPRA = new Set(["Watchlist", "Want to buy", "Want to play"]);

function matchesFilters(g) {
  const es = (e) => (e === "buy" ? g.estado === "Want to buy" : e === "play" ? g.quiere_probar : g.estado === "Own");
  if (g.estado !== "Own" && !ESTADOS_COMPRA.has(g.estado)) return false;
  for (const e of state.estadosNo) if (es(e)) return false;
  if (state.estados.size > 0 && ![...state.estados].some(es)) return false;
  if (state.query) {
    if (!matchesNombre(g, state.query)) return false;
  }
  if (state.tipos.size > 0 && !state.tipos.has(g.modo)) return false;
  if (state.tamanos.size > 0 && !state.tamanos.has(String(g.tamano))) return false;
  if (state.duraciones.size > 0) {
    if (g.duracion == null || !BUCKETS_DURACION.some((b) => state.duraciones.has(b.id) && b.match(g.duracion))) return false;
  }
  if (state.complejidades.size > 0) {
    if (g.complejidad == null || !BUCKETS_COMPLEJIDAD.some((b) => state.complejidades.has(b.id) && b.match(g.complejidad))) return false;
  }
  if (state.precios.size > 0) {
    const precio = precioDe(g);
    if (!precio) return false;
    if (!BUCKETS_PRECIO.some((b) => state.precios.has(b.id) && b.match(precio.valor))) return false;
  }
  if (state.mecanicasNo.size > 0) {
    const tiene = g.mecs || [];
    for (const id of state.mecanicasNo) if (tiene.includes(Number(id))) return false;
  }
  if (state.mecanicas.size > 0) {
    const tiene = g.mecs || [];
    for (const id of state.mecanicas) if (!tiene.includes(Number(id))) return false;
  }
  if (state.reviews.size > 0) {
    if (g.reviews_bgg == null || !BUCKETS_REVIEWS.some((b) => state.reviews.has(b.id) && b.match(g.reviews_bgg))) return false;
  }
  if (state.decadas.size > 0) {
    if (g.anio == null || !BUCKETS_DECADA.some((b) => state.decadas.has(b.id) && b.match(g.anio))) return false;
  }
  if (state.puntajeMin != null && (g.puntaje_bgg == null || g.puntaje_bgg < state.puntajeMin)) return false;
  for (const j of state.jugadores) {
    const n = Number(j);
    if (g.jug_min == null || g.jug_max == null || n < g.jug_min || n > g.jug_max) return false;
    if (state.jugadoresIdeal.has(j) && !matchesJugBest(g, n)) return false;
  }
  return true;
}

function render() {
  const porPrecio = state.sort === "precio_asc";
  const matched = GAMES.filter(matchesFilters);
  // Por precio: el más barato primero y los que no tienen dato siempre al final (no son "baratos", son desconocidos).
  const filtered = porPrecio
    ? [...matched].sort((a, b) => {
        const pa = precioDe(a), pb = precioDe(b);
        if (!pa && !pb) return 0;
        if (!pa) return 1;
        if (!pb) return -1;
        return pa.valor - pb.valor;
      })
    : sortGames(matched, state.sort);
  const grouped = collapseGrupos(exactFirst(filtered, state.query), GAMES);
  const grid = document.getElementById("grid");
  const count = document.getElementById("result-count");
  const loadMoreRow = document.getElementById("load-more-row");
  const visible = grouped.slice(0, state.visibleCount);

  count.textContent = grouped.length
    ? (visible.length === grouped.length
      ? `${grouped.length} juego${grouped.length === 1 ? "" : "s"}`
      : `Mostrando ${visible.length} de ${grouped.length} juegos`)
    : "0 juegos";
  const nota = document.getElementById("orden-nota");
  if (porPrecio && grouped.length) {
    const conPrecio = grouped.filter((e) => precioDe(e.game)).length;
    nota.textContent = `Ordenado por precio: ${conPrecio.toLocaleString("es-AR")} de ${grouped.length.toLocaleString("es-AR")} con dato; el resto va al final.`;
    nota.hidden = false;
  } else {
    nota.hidden = true;
  }

  grid.innerHTML = visible.length
    ? visible
        .map((entry) =>
          cardTemplate(entry.game, {
            jugadores: [...(state.jugadoresIdeal.size ? state.jugadoresIdeal : state.jugadores)].map(Number),
            variantes: entry.variantes,
            grupoNombre: entry.grupoNombre,
            showCazagangas: true,
            showPrecioRef: true,
            marcarSinPrecio: porPrecio,
            showComparar: true,
          })
        )
        .join("")
    : `<div class="empty-state">No encontré juegos con estos filtros.</div>`;

  syncCompareButtons();
  hydrate(visible.map((entry) => entry.game)).then((n) => { if (n) render(); });

  const restantes = grouped.length - visible.length;
  loadMoreRow.innerHTML = restantes > 0
    ? `<button type="button" class="load-more-btn" id="load-more-btn">Mostrar ${Math.min(PAGE_SIZE, restantes)} más (quedan ${restantes})</button>`
    : "";
  if (restantes > 0) {
    document.getElementById("load-more-btn").addEventListener("click", () => {
      state.visibleCount += PAGE_SIZE;
      render();
    });
  }
}

// Cualquier cambio de filtro vuelve a mostrar desde la primera página
// (si no, "quedan 300 más" de un filtro viejo no tiene sentido con el
// filtro nuevo aplicado).
function onFilterChange() {
  state.visibleCount = PAGE_SIZE;
  render();
}

// Un slider dispara un evento "input" por cada pixel arrastrado, y
// escribir ~1000 juegos filtrados + construir el HTML de hasta PAGE_SIZE
// tarjetas en cada uno se siente trabado en mobile. En vez de renderizar
// en cada evento (ni siquiera agrupando por frame con rAF alcanza: arrastrar
// rápido sigue generando un render por frame), se espera a que el usuario
// deje de mover el slider (debounce) — la etiqueta del valor sí se
// actualiza al instante, solo el filtrado/render de la grilla se demora.
let filterChangeTimer = null;
function scheduleFilterChange(delayMs = 150) {
  clearTimeout(filterChangeTimer);
  filterChangeTimer = setTimeout(onFilterChange, delayMs);
}

// --- Filtros: píldoras con menú (js/filter-pills.js) -------------------------------

const MAX_JUGADORES_FILTRO = 8;

const FILTROS = [
  { id: "estados", titulo: "Estado", icono: "📌", multiple: true,
    excluir: "estadosNo",
    nota: "Tocá una vez para ver solo ese estado y dos veces para sacarlo. Sin elegir ninguno se ven todos.",
    opciones: [{ id: "buy", label: "Want to buy" }, { id: "play", label: "Want to play" }, { id: "own", label: "Own" }] },
  { id: "jugadores", titulo: "Jugadores", icono: "👥", multiple: true,
    ideal: "jugadoresIdeal",
    nota: "Tocá un número para pedir juegos que se puedan jugar con esa cantidad; podés elegir varios (2 y 3: tienen que servir para ambos). Tocalo de nuevo y se pinta de verde 🎯: además tiene que ser la cantidad ideal según BGG. Una tercera vez lo saca.",
    resumen: (ns, ideales) => {
      const t = (n) => (ideales.includes(n) ? `${n}🎯` : n);
      return `${ns.length === 1 ? t(ns[0]) : `${ns.slice(0, -1).map(t).join(", ")} y ${t(ns[ns.length - 1])}`} jugador${ns.length === 1 && ns[0] === "1" ? "" : "es"}`;
    },
    opciones: Array.from({ length: MAX_JUGADORES_FILTRO }, (_, i) => ({ id: String(i + 1), label: String(i + 1) })) },
  { id: "puntajeMin", titulo: "Puntaje BGG", icono: "⭐", multiple: false,
    minimo: { atajos: [7, 7.5, 8], paso: 0.1, min: 1, max: 10 },
    unidad: (n) => `BGG ${String(n).replace(".", ",")}+`,
    nota: "Tocá un atajo o escribí tu mínimo (ej: 7,4). Los juegos sin puntaje quedan afuera.",
    opciones: [] },
  { id: "tamanos", titulo: "Tamaño", icono: "📦", multiple: true, opciones: BUCKETS_TAMANO,
    nota: "Mini: menos de 0,5 L · Chico: 0,5 a 2,2 L · Mediano: 2,2 a 4 L · Grande: 4 a 8 L · Muy grande: más de 8 L. Los juegos sin medidas en BGG quedan afuera." },
  { id: "duraciones", titulo: "Duración", icono: "⏱", multiple: true, opciones: BUCKETS_DURACION },
  { id: "complejidades", titulo: "Complejidad", icono: "⚙️", multiple: true,
    opciones: BUCKETS_COMPLEJIDAD.map((b) => ({ ...b, hint: `Peso en BGG: ${b.hint}` })) },
  { id: "precios", titulo: "Precio", icono: "💵", multiple: true,
    nota: "Con precio de Cazagangas es el real (el más barato). Sin él es una estimación (con ~: precio de BGG × dólar × 2,1, no de tienda). Algunos juegos no tienen ni una cosa ni la otra: al elegir un rango, esos desaparecen.",
    opciones: BUCKETS_PRECIO.map((b) => ({ ...b, hint: "Precio en pesos (real o estimado)" })) },
  { id: "reviews", titulo: "Reviews", icono: "💬", multiple: true, opciones: BUCKETS_REVIEWS },
  { id: "decadas", titulo: "Década", icono: "📅", multiple: true, opciones: BUCKETS_DECADA },
  { id: "tipos", titulo: "Tipo", icono: "🎲", multiple: true, opciones: TIPOS.map((t) => ({ id: t, label: modoLabel(t) })) },
];

function setupControls() {
  const mediana = medianaReviews(GAMES);
  if (mediana != null) {
    FILTROS.find((f) => f.id === "reviews").nota =
      `Cuánta gente puntuó el juego en BGG: con pocas reviews el puntaje es menos confiable. La mediana de toda la base es de ${Math.round(mediana).toLocaleString("es-AR")} reviews (la mitad de los ${GAMES.length.toLocaleString("es-AR")} juegos tiene menos).`;
  }
  FILTROS.push({
    id: "mecanicas", titulo: "Mecánicas", icono: "🧩", multiple: true,
    excluir: "mecanicasNo",
    nota: "Tocá una mecánica para pedirla (queda marcada). Tocala de nuevo para excluirla (🚫): no te muestra ningún juego que la tenga, por ejemplo Take That. Una tercera vez la saca.",
    opciones: (() => {
      const orden = MECANICAS_GRUPOS_ORDEN;
      return MECANICAS_VOCAB.map((label, i) => ({ id: String(i), label, grupo: MECANICAS_GRUPOS[i], hint: MECANICAS_HINT[label] }))
        .sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo));
    })(),
    ayudaTitulo: "ℹ️ ¿Qué es cada una?",
    ayuda: MECANICAS_VOCAB.filter((l) => MECANICAS_HINT[l]).map((l) => [l, MECANICAS_HINT[l]]),
  });
  document.getElementById("search").addEventListener("input", (e) => {
    state.query = e.target.value;
    scheduleFilterChange(200);
    ensureAltNames().then(() => { if (state.query) scheduleFilterChange(0); });
  });

  mountFilterPills(document.getElementById("filter-pills"), {
    filters: FILTROS,
    state,
    clearButton: document.getElementById("clear-filters"),
    onChange: onFilterChange,
  });

  document.getElementById("sort-select").addEventListener("change", (e) => {
    state.sort = e.target.value;
    onFilterChange();
  });
}

// --- Comparar dos juegos (sección colapsable, reusa el GAMES ya cargado
// arriba — no vuelve a pedir data.json). Antes era comparar.html/comparar.js,
// una página aparte; se fusionó acá porque se usa siempre junto con "¿Cuál
// comprar?" (comparar candidatos antes de decidir cuál comprar).

const MAX_COMPARE = 4;
const COMPARE_LISTA_MAX = 5; // mecánicas y categorías que se muestran por juego
const compareState = { games: [] };

// Cada fila de la tabla: cómo sacar el valor, cómo mostrarlo, y si aplica
// (y en qué sentido) resaltar cuál de los dos juegos "gana" esa fila.
const COMPARE_ROWS = [
  { label: "Estado", desc: "Cómo figura el juego en tu colección (en seguimiento, quiero comprar, lo tengo).", emoji: "📌", get: (g) => g.estado },
  { label: "Modo", desc: "Si se juega compitiendo, en cooperativo o por equipos.", emoji: "🎲", get: (g) => (g.modo ? modoLabel(g.modo) : null) },
  { label: "Año", desc: "Año de publicación.", emoji: "📅", get: (g) => g.anio },
  {
    label: "Jugadores", desc: "Cantidad de jugadores que indica la caja.", emoji: "👥",
    get: (g) => (g.jug_min != null && g.jug_max != null
      ? (g.jug_min === g.jug_max ? `${g.jug_min}` : `${g.jug_min}–${g.jug_max}`)
      : null),
  },
  {
    label: "Mejor con", desc: "Cantidad ideal de jugadores según la comunidad de BGG, que no siempre coincide con la caja.", emoji: "🎯",
    get: (g) => {
      const range = jugBestRange(g);
      if (!range) return null;
      return range[0] === range[1] ? `${range[0]}` : `${range[0]}–${range[1]}`;
    },
  },
  { label: "Duración", desc: "Minutos de una partida. En color, el más corto.", emoji: "⏱", get: (g) => g.duracion, format: (v, g) => `${v} min${g.duracion_min != null && g.duracion_max != null && g.duracion_min !== g.duracion_max ? ` (${g.duracion_min}–${g.duracion_max})` : ""}`, better: "lower" },
  { label: "Caja", desc: "Tamaño de la caja: medidas y litros (mediana de las ediciones cargadas en BGG).", emoji: "📦",
    get: (g) => {
      if (!g.caja_cm) return null;
      const tam = BUCKETS_TAMANO.find((b) => b.id === String(g.tamano));
      return `${tam ? tam.label + " · " : ""}${medidasCaja(g)} · ${numEs(g.volumen_l)} L`;
    } },
  { label: "Peso de la caja", desc: "Cuánto pesa la caja, en kilos. En color, la más liviana.", emoji: "⚖️", get: (g) => g.peso_kg, format: (v) => `${numEs(v)} kg`, better: "lower" },
  { label: "Complejidad", desc: "Peso del juego en BGG, de 1 (liviano) a 5 (pesado). En color, el más simple.", emoji: "⚙️", get: (g) => g.complejidad, format: (v) => v.toFixed(1), better: "lower" },
  { label: "Puntaje BGG", desc: "Promedio de las notas de la comunidad de BGG, sobre 10. En color, el más alto.", emoji: "⭐", get: (g) => g.puntaje_bgg, format: (v) => v.toFixed(2), better: "higher" },
  { label: "Reviews BGG", desc: "Cuánta gente lo puntuó: con más reviews, el puntaje es más confiable.", emoji: "💬", get: (g) => g.reviews_bgg, format: (v) => v.toLocaleString("es-AR") },
  { label: "Ranking BGG", desc: "Posición en el ranking general de BGG (#1 es el mejor). En color, el mejor ubicado.", emoji: "🏆", get: (g) => g.ranking_bgg, format: (v) => `#${Number(v).toLocaleString("es-AR")}`, better: "lower" },
  { label: "Mi puntaje", desc: "Tu propia nota, si la cargaste.", emoji: "🙋", get: (g) => g.mi_puntaje, format: (v) => `${v}/10`, better: "higher" },
  { label: "Precio (ARS)", desc: "Precio en pesos: el más barato hoy en Cazagangas si lo tiene; si no, una estimación (con ~) a partir de las ofertas de BGG × dólar oficial × 2,1, que puede errar ±35% o más.", emoji: "💵", get: (g) => { const p = precioDe(g); return p ? p.valor : null; }, format: (v, g) => formatPrecio(precioDe(g)), better: "lower" },
  {
    label: "Ficha BGG", desc: "Link a la página del juego en BoardGameGeek.", emoji: "🔗",
    html: true,
    get: (g) => (g.bgg_url ? `<a href="${escapeHtml(g.bgg_url)}" target="_blank" rel="noopener">Ver en BGG ↗</a>` : null),
  },
  {
    label: "Precio en Argentina", desc: "Link para ver el precio en Argentina: Cazagangas y búsquedas en Mercado Libre y Amazon EE.UU.", emoji: "💰",
    html: true,
    get: (g) => {
      const links = [];
      if (g.cazagangas_status === "200" && g.link_cazagangas) {
        links.push(`<a href="${escapeHtml(g.link_cazagangas)}" target="_blank" rel="noopener">Cazagangas ↗</a>`);
      }
      if (g.nombre) links.push(`<a href="${escapeHtml(mercadoLibreUrl(g.nombre))}" target="_blank" rel="noopener">Mercado Libre ↗</a>`);
      if (g.nombre) links.push(`<a href="${escapeHtml(amazonUrl(g.nombre))}" target="_blank" rel="noopener">Amazon ↗</a>`);
      return links.length ? links.join(" · ") : null;
    },
  },
  { label: "Diseñador", desc: "Quién lo diseñó.", emoji: "✍️", get: (g) => g.disenador },
  { label: "Mecánicas", desc: "Tipos de reglas que usa (en chico: solo las primeras cinco; la lista completa al pasar el mouse).", emoji: "🧩", lista: true, get: (g) => (g.mecanicas && g.mecanicas.length ? g.mecanicas.join(" · ") : null) },
  { label: "Categorías", desc: "Temas o géneros del juego.", emoji: "🏷️", lista: true, get: (g) => (g.categorias && g.categorias.length ? g.categorias.join(" · ") : null) },
];

function findGame(name) {
  if (!name) return null;
  const norm = normalize(name);
  return GAMES.find((g) => normalize(g.nombre) === norm) || null;
}

function compareCellHtml(game, row, winner) {
  const raw = row.get(game);
  if (raw == null || raw === "") return `<td class="compare-cell compare-cell--empty">?</td>`;
  const cls = winner ? "compare-cell compare-cell--winner" : "compare-cell";
  if (row.lista) {
    // Listas largas (mecánicas, categorías): chicas, solo las primeras y "+N"; la lista completa va en el title.
    const items = String(raw).split(" · ");
    const resto = items.length - COMPARE_LISTA_MAX;
    const texto = items.slice(0, COMPARE_LISTA_MAX).join(" · ") + (resto > 0 ? ` · +${resto}` : "");
    return `<td class="compare-cell compare-cell--lista" title="${escapeHtml(String(raw))}">${escapeHtml(texto)}</td>`;
  }
  if (row.html) return `<td class="${cls}">${raw}</td>`;  // raw ya viene con su propio escapeHtml en el valor dinámico (ver get())
  const text = row.format ? row.format(typeof raw === "string" ? Number(raw) : raw, game) : raw;
  return `<td class="${cls}">${escapeHtml(String(text))}</td>`;
}

// Posiciones (en `games`) que "ganan" la fila: el mejor valor, si hay al menos dos con dato y no empatan todos.
function compareRowWinners(row, games) {
  if (!row.better) return new Set();
  const vals = games.map((g) => {
    const v = row.get(g);
    return v == null || v === "" ? null : Number(v);
  });
  const conDato = vals.filter((v) => v != null && !Number.isNaN(v));
  if (conDato.length < 2) return new Set();
  const mejor = row.better === "higher" ? Math.max(...conDato) : Math.min(...conDato);
  if (conDato.every((v) => v === mejor)) return new Set();
  return new Set(vals.map((v, i) => (v === mejor ? i : -1)).filter((i) => i >= 0));
}

function renderCompare() {
  const games = compareState.games;
  const container = document.getElementById("compare-result");
  if (!container) return;

  if (!games.length) {
    container.innerHTML = `<div class="empty-state">Elegí juegos con el botón ⚔️ de cada card para compararlos.</div>`;
    return;
  }

  // Una fila sin dato en ninguno de los juegos no aporta nada: no se muestra.
  // Excepto Caja y Peso de la caja: van siempre (con "?" si falta), porque son clave para decidir si se lleva.
  const SIEMPRE = new Set(["Caja", "Peso de la caja"]);
  const filasConDato = COMPARE_ROWS.filter((row) => SIEMPRE.has(row.label) || games.some((g) => {
    const v = row.get(g);
    return v != null && v !== "";
  }));
  const rowsHtml = filasConDato.map((row) => {
    const winners = compareRowWinners(row, games);
    return `
      <tr>
        <th scope="row" title="${escapeHtml(row.label)}"><span class="cmp-emoji" aria-hidden="true">${row.emoji}</span><span class="cmp-label">${escapeHtml(row.label)}</span></th>
        ${games.map((g, i) => compareCellHtml(g, row, winners.has(i))).join("")}
      </tr>
    `;
  }).join("");

  container.innerHTML = `
    <div class="compare-scroll">
      <table class="compare-table" style="--n:${games.length}">
        <thead>
          <tr>
            <th scope="col"></th>
            ${games.map((g) => `<th scope="col"><div class="compare-name">${escapeHtml(g.nombre)}</div></th>`).join("")}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <details class="compare-legend">
      <summary>ℹ️ ¿Qué significa cada fila?</summary>
      <dl>
        ${filasConDato.map((row) => `<dt>${row.emoji} ${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.desc)}</dd>`).join("")}
      </dl>
    </details>
  `;
}

// Los juegos elegidos viajan en la URL (?g=Brass&g=Ark+Nova...), así un link compartido abre la misma comparación.
function syncCompareUrl() {
  const params = new URLSearchParams(location.search);
  params.delete("a");
  params.delete("b");
  params.delete("g");
  compareState.games.forEach((g) => params.append("g", g.nombre));
  const qs = params.toString();
  history.replaceState(null, "", qs ? `?${qs}` : location.pathname);
}

// Botón ⚔️ en cada card + barra fija abajo (card-compare-btn / compare-bar).
function syncCompareButtons() {
  const sel = compareState.games;
  const ids = sel.map((g) => String(g.bgg_id));
  const primero = sel[0];
  const corto = primero && primero.nombre.length > 16 ? primero.nombre.slice(0, 15) + "…" : primero && primero.nombre;
  document.querySelectorAll("[data-compare]").forEach((btn) => {
    const on = ids.includes(btn.dataset.compare);
    btn.classList.toggle("selected", on);
    btn.textContent = on ? "✓" : "⚔️";
    btn.title = on ? "En comparación (tocá para quitar)" : ids.length === 1 ? `Comparar con ${corto}` : ids.length ? "Sumar a la comparación" : "Comparar";
  });
  const tip = document.getElementById("compare-tip");
  if (tip) tip.hidden = ids.length > 0;
  let bar = document.getElementById("compare-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "compare-bar";
    bar.className = "compare-bar";
    document.body.appendChild(bar);
    bar.addEventListener("click", (e) => {
      if (e.target.closest("[data-bar-clear]")) {
        compareState.games = [];
        syncCompareUrl();
        renderCompare();
        syncCompareButtons();
      } else if (e.target.closest("[data-bar-open]")) {
        document.getElementById("compare-body").hidden = false;
      }
    });
  }
  bar.hidden = sel.length === 0;
  const nombres = sel.length === 1
    ? `<b>${escapeHtml(sel[0].nombre)}</b> · elegí otro juego para compararlo`
    : `${sel.map((g) => escapeHtml(g.nombre)).join(", ")}${sel.length < MAX_COMPARE ? ` <i>(podés sumar hasta ${MAX_COMPARE})</i>` : ""}`;
  bar.innerHTML = `
    <span class="compare-bar__names">${nombres}</span>
    ${sel.length >= 2 ? `<button type="button" class="compare-bar__go" data-bar-open>Ver comparación (${sel.length}) →</button>` : ""}
    <button type="button" class="compare-bar__clear" data-bar-clear aria-label="Limpiar comparación">✕</button>`;
}

function toggleCompare(id) {
  const game = GAMES.find((g) => String(g.bgg_id) === id);
  if (!game) return;
  const actual = compareState.games;
  compareState.games = actual.includes(game)
    ? actual.filter((g) => g !== game)
    : [...actual, game].slice(-MAX_COMPARE);
  syncCompareUrl();
  renderCompare();
  syncCompareButtons();
  hydrate(compareState.games).then(renderCompare);
}

function setupCompareControls() {
  const cerrar = () => { document.getElementById("compare-body").hidden = true; };
  document.getElementById("compare-close").addEventListener("click", cerrar);
  document.getElementById("compare-body").addEventListener("click", (e) => { if (e.target.id === "compare-body") cerrar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") cerrar(); });
  document.getElementById("grid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-compare]");
    if (btn) toggleCompare(btn.dataset.compare);
  });

  // Links compartidos: ?g=Nombre (varios) o los viejos ?a= y ?b=.
  const params = new URLSearchParams(location.search);
  const nombres = [...params.getAll("g"), params.get("a"), params.get("b")].filter(Boolean);
  const games = [...new Set(nombres.map(findGame).filter(Boolean))].slice(0, MAX_COMPARE);
  if (games.length) {
    compareState.games = games;
    hydrate(games).then(renderCompare);
    document.getElementById("compare-body").hidden = false;
  }
  syncCompareButtons();
}

// Aviso de que los precios en pesos son estimados, con las fechas de los dos datos que los forman:
// el dólar (de hoy) y los avisos del marketplace de BGG (de la última actualización de los datos).
let datosBggFecha = null;

function fechaLarga(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
}

function renderAvisoPrecios() {
  const el = document.getElementById("precio-aviso");
  const fecha = fechaPreciosCazagangas || dolarFecha;
  if (!fecha) return;
  const link = `<a class="price-link" href="https://www.cazagangas.com.ar" target="_blank" rel="noopener">Cazagangas ↗</a>`;
  el.innerHTML = `<strong>Precios actualizados el ${fechaLarga(fecha)}.</strong><br>Los más baratos en ${link}; los que dicen "últ." no tienen stock hoy (es el último precio visto, de hasta 6 meses); los que llevan ~ son estimados (±35% o más).`;
  el.hidden = false;
}

// El dólar guardado se lee ya (antes del primer render); si hay que pedir uno nuevo, se redibuja al llegar.
const dolarListo = loadDolar();
fetch("data/meta.json").then((r) => (r.ok ? r.json() : null)).then((m) => { if (m && m.actualizado) { datosBggFecha = m.actualizado; fechaPreciosCazagangas = m.precios_cazagangas || null; renderAvisoPrecios(); if (GAMES.length) render(); } }).catch(() => {});

loadGames()
  .then((data) => {
    GAMES = data;
    mountPreguntarIA(document.getElementById("ia-btn"), () => GAMES, () => GAMES.filter(matchesFilters));
    setupControls();
    render();
    setupCompareControls();
    renderCompare();
    renderAvisoPrecios();
    dolarListo.then((cambio) => { if (cambio) { render(); renderCompare(); renderAvisoPrecios(); } });
  })
  .catch((err) => {
    document.getElementById("grid").innerHTML =
      `<div class="empty-state">No pude cargar los datos: ${escapeHtml(err.message)}</div>`;
  });
