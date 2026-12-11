// Análisis de la ludoteca: números y gráficos de barras sobre los juegos Own, calculados
// en el navegador. Vive en Mi ludoteca, al pie, pero no depende de esa página: recibe el
// contenedor y la lista de juegos (con estado y mi_puntaje ya aplicados), así que se puede
// mover a otra página sin tocar nada de acá.
// Necesita shared.js (escapeHtml, jugBestRange, hydrate).

const ANALISIS_JUGADORES_MAX = 7; // la última barra agrupa "7 o más"

const ANALISIS_COMPLEJIDAD = BUCKETS_COMPLEJIDAD.map((b) => ({ label: `${b.label} (${b.hint})`, match: b.match }));
const ANALISIS_DURACION = BUCKETS_DURACION;

// Promedios de un grupo de juegos: tu nota (solo los que puntuaste; prom y n) y el puntaje de BGG (bgg). Si puntuaste alguno,
// el BGG se promedia sobre esos mismos juegos, así Tu nota, BGG y Dif. son comparables (dif = tu nota menos BGG); si no, sobre todos.
function notaDe(juegos) {
  const mios = juegos.filter((g) => g.mi_puntaje != null).map((g) => g.mi_puntaje);
  const bgg = juegos.filter((g) => g.puntaje_bgg != null).map((g) => g.puntaje_bgg);
  if (!mios.length && !bgg.length) return null;
  const prom = (v) => (v.length ? v.reduce((a, x) => a + x, 0) / v.length : null);
  // dif: tu nota menos la de BGG, comparando los mismos juegos (los que puntuaste), en puntos.
  const puntuados = juegos.filter((g) => g.mi_puntaje != null && g.puntaje_bgg != null);
  const dif = puntuados.length ? prom(puntuados.map((g) => g.mi_puntaje - g.puntaje_bgg)) : null;
  return { prom: prom(mios), n: mios.length, bgg: puntuados.length ? prom(puntuados.map((g) => g.puntaje_bgg)) : prom(bgg), dif };
}

function pluralJuegos(n) {
  return `${n} juego${n === 1 ? "" : "s"}`;
}

// Una barra por fila: etiqueta, barra proporcional al máximo y el valor al final.
// Una sola serie, así que no lleva leyenda: el título dice qué se está contando.
const BAR_CARDS = new Map();
let barCardSeq = 0;
const ORDEN_COLS = {
  label: { get: (f) => f.label, asc: true },
  valor: { get: (f) => f.valor },
  tu: { get: (f) => f.nota && f.nota.prom },
  bgg: { get: (f) => f.nota && f.nota.bgg },
  dif: { get: (f) => f.nota && f.nota.dif },
};
function ordenarFilas(filas, orden) {
  const col = ORDEN_COLS[orden.col];
  const dir = orden.asc ? 1 : -1;
  return [...filas].sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (typeof x === "string" ? x.localeCompare(y, "es") : x - y) * dir;
  });
}

function barChartHtml(opts) {
  if (!opts.id) { opts.id = `bc${++barCardSeq}`; BAR_CARDS.set(opts.id, opts); }
  const { titulo, subtitulo, nota, ayuda, leyenda, visibles, escala, orden } = opts;
  // Al ordenar por una columna se pierde el agrupado por categoría.
  const filas = orden ? ordenarFilas(opts.filas, orden).map((f) => ({ ...f, grupo: null })) : opts.filas;
  const th = (col, txt) => `<button type="button" class="bar-sort${orden && orden.col === col ? " bar-sort--on" : ""}" data-col="${col}">${txt}${orden && orden.col === col ? (orden.asc ? " ▲" : " ▼") : ""}</button>`;
  const max = escala || Math.max(1, ...filas.map((f) => f.valor));
  // Columnas opcionales: "Tu nota" (promedio de lo que puntuaste en esa fila) y "BGG" (promedio del puntaje de BGG).
  const conTu = filas.some((f) => f.nota && f.nota.prom != null);
  const conBgg = filas.some((f) => f.nota && f.nota.bgg != null);
  const conDif = filas.some((f) => f.nota && f.nota.dif != null);
  const conNotas = conTu || conBgg;
  const colsExtra = ["6ch", conTu ? "8ch" : "", conBgg ? "4.5ch" : "", conDif ? "5ch" : ""].filter(Boolean).join(" ");
  let grupoActual = null;
  const rowHtml = (filas, previo = null) => (grupoActual = previo, filas)
    .map((f) => {
      const cab = f.grupo && f.grupo !== grupoActual ? (grupoActual = f.grupo, `<li class="bar-group">${escapeHtml(f.grupo)}</li>`) : "";
      const title = escapeHtml(f.hint ? `${f.label}: ${f.hint}` : `${f.label}: ${pluralJuegos(f.valor)}`);
      const cero = f.valor ? "" : " bar-row--cero";
      const fila = `
        <span class="bar-label">${escapeHtml(f.label)}</span>
        <span class="bar-track${f.ideal != null ? " bar-track--doble" : ""}"><span class="bar-fill" style="width:${(f.valor / max) * 100}%"></span>${f.ideal != null ? `<span class="bar-fill bar-fill--ideal" style="width:${(f.ideal / max) * 100}%"></span>` : ""}</span>
        <span class="bar-value">${f.valorTxt != null ? f.valorTxt : f.ideal != null ? `<strong>${f.ideal}</strong> / ${f.valor}` : f.valor}</span>${conTu ? `<span class="bar-nota">${f.nota && f.nota.prom != null ? `<strong>${f.nota.prom.toFixed(1)}</strong> <small>(${f.nota.n})</small>` : "–"}</span>` : ""}${conBgg ? `<span class="bar-nota bar-nota--bgg">${f.nota && f.nota.bgg != null ? f.nota.bgg.toFixed(1) : "–"}</span>` : ""}${conDif ? `<span class="bar-nota bar-dif${f.nota && f.nota.dif != null ? (f.nota.dif > 0.05 ? " bar-dif--up" : f.nota.dif < -0.05 ? " bar-dif--down" : "") : ""}">${f.nota && f.nota.dif != null ? (f.nota.dif > 0 ? "+" : f.nota.dif < 0 ? "−" : "") + Math.abs(f.nota.dif).toFixed(1) : "–"}</span>` : ""}`;
      // Con juegos, la fila se despliega para ver cuáles son; sin juegos queda fija.
      if (f.juegos && f.juegos.length) {
        const ordenar = (arr) => [...arr].sort((a, b) => a.localeCompare(b, "es"));
        const ideales = new Set(f.idealJuegos || []);
        const lista = [...ordenar(f.juegos.filter((n) => ideales.has(n))).map((n) => `<li class="bar-game--ideal">${escapeHtml(n)}</li>`),
          ...ordenar(f.juegos.filter((n) => !ideales.has(n))).map((n) => `<li>${escapeHtml(n)}</li>`)].join("");
        return `${cab}<li class="bar-item"><details class="bar-details"><summary class="bar-row${cero}" title="${title}">${fila}</summary><ul class="bar-games">${lista}</ul>${f.enlace ? `<a class="bar-games__link" href="${escapeHtml(f.enlace.href)}" target="_blank" rel="noopener">${escapeHtml(f.enlace.texto)}</a>` : ""}</details></li>`;
      }
      return `${cab}<li class="bar-item"><div class="bar-row${cero}" title="${title}">${fila}</div></li>`;
    })
    .join("");
  const rows = rowHtml(filas.slice(0, visibles || filas.length));
  // La columna de etiquetas se ajusta a la más larga de la card (con tope), así las barras no quedan lejos de textos cortos.
  const labelW = Math.min(26, Math.max(4, ...filas.map((f) => String(f.label).length))) + 1;
  const resto = visibles && filas.length > visibles ? filas.slice(visibles) : [];
  return `
    <article class="analisis-card" data-bc="${opts.id}">
      <h3 class="analisis-card__title">${escapeHtml(titulo)}</h3>
      ${subtitulo ? `<p class="analisis-card__sub">${escapeHtml(subtitulo)}</p>` : ""}
      ${leyenda ? `<p class="bar-legend"><span class="bar-legend__item"><i class="bar-legend__dot"></i>Se puede jugar</span><span class="bar-legend__item"><i class="bar-legend__dot bar-legend__dot--ideal"></i>Ideal</span></p>` : ""}
      <ul class="bar-list${conNotas ? " bar-list--notas" : ""}" style="--label-w:${labelW}ch;--cols-extra:${colsExtra}">${conNotas ? `<li class="bar-head">${th("label", "Nombre")}<span></span>${th("valor", "Juegos")}${conTu ? th("tu", "Tu nota") : ""}${conBgg ? th("bgg", "BGG") : ""}${conDif ? th("dif", "Dif.") : ""}</li>` : ""}${rows}</ul>
      ${resto.length ? `<details class="bar-more"><summary>Ver ${resto.length} más</summary><ul class="bar-list${conNotas ? " bar-list--notas" : ""}" style="--label-w:${labelW}ch;--cols-extra:${colsExtra}">${rowHtml(resto, filas[visibles - 1].grupo)}</ul><button type="button" class="bar-more__menos">Ver menos</button></details>` : ""}
      ${nota ? `<p class="analisis-card__note">${nota}</p>` : ""}
      ${ayuda ? `<details class="analisis-card__help"><summary>ℹ️ ¿Qué es cada una?</summary><dl>${ayuda.map(([t, d]) => `<dt>${escapeHtml(t)}</dt><dd>${escapeHtml(d)}</dd>`).join("")}</dl></details>` : ""}
    </article>`;
}

// "Ver menos" va al pie de la lista desplegada: cierra el bloque y deja la card a la vista.
// Orden por columna: 1er clic mayor→menor (A→Z en nombre), 2º clic invierte, 3º vuelve al orden original.
document.addEventListener("click", (e) => {
  const btn = e.target.closest(".bar-sort");
  if (!btn) return;
  const card = btn.closest("[data-bc]");
  const opts = card && BAR_CARDS.get(card.dataset.bc);
  if (!opts) return;
  const col = btn.dataset.col;
  const o = opts.orden;
  if (!o || o.col !== col) opts.orden = { col, asc: !!ORDEN_COLS[col].asc };
  else if (o.asc === !!ORDEN_COLS[col].asc) opts.orden = { col, asc: !o.asc };
  else opts.orden = null;
  card.outerHTML = barChartHtml(opts);
});

document.addEventListener("click", (e) => {
  const btn = e.target.closest && e.target.closest(".bar-more__menos");
  if (!btn) return;
  const det = btn.closest(".bar-more");
  det.open = false;
  const card = det.closest(".analisis-card");
  if (card) card.scrollIntoView({ block: "nearest" });
});

function statTileHtml(num, label, { icon, sub, hero } = {}) {
  return `<div class="analisis-stat${hero ? " analisis-stat--hero" : ""}">${icon ? `<span class="analisis-stat__icon" aria-hidden="true">${icon}</span>` : ""}<span class="analisis-stat__num">${num}</span><span class="analisis-stat__label">${escapeHtml(label)}</span>${sub ? `<span class="analisis-stat__sub">${sub}</span>` : ""}</div>`;
}

// Tablero del resumen: números clave de la colección (arriba) y de tus gustos (abajo).
function dashboardHtml(games, own, want) {
  const propios = games.filter((g) => g.estado === "Own" || g.estado === "Prev. owned");
  const tuve = games.filter((g) => g.estado === "Prev. owned").length;
  const nums = (arr, f) => arr.map(f).filter((v) => v != null);
  const prom = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const usd = (n) => `US$ ${Math.round(n).toLocaleString("es-AR")}`;
  const valor = (arr) => { const v = nums(arr, (g) => g.precio_ref_usd); return v.length ? { total: v.reduce((x, y) => x + y, 0), n: v.length } : null; };
  const vOwn = valor(own), vWant = valor(want);
  const puntuados = propios.filter((g) => g.mi_puntaje != null);
  const miProm = prom(puntuados.map((g) => g.mi_puntaje));
  const mejor = [...puntuados].sort((a, b) => b.mi_puntaje - a.mi_puntaje || (a.ranking_bgg ?? 1e9) - (b.ranking_bgg ?? 1e9))[0];
  const ranks = nums(own, (g) => g.ranking_bgg);
  const bgg = prom(nums(own, (g) => g.puntaje_bgg));
  const comp = prom(nums(own, (g) => g.complejidad));
  const dur = nums(own, (g) => g.duracion).sort((a, b) => a - b);
  const anios = nums(own, (g) => (g.anio > 0 ? g.anio : null));
  const fila = (titulo, tiles) => `<div class="analisis-dash__fila"><p class="analisis-dash__titulo">${titulo}</p><div class="analisis-stats">${tiles.filter(Boolean).join("")}</div></div>`;
  return `<div class="analisis-dash">
    ${fila("Tu colección", [
      statTileHtml(own.length, "juegos en casa", { icon: "🏠", hero: true, sub: tuve ? `y ${tuve} que tuviste` : "" }),
      statTileHtml(want.length, "para comprar", { icon: "🛒", sub: vWant ? `≈ ${usd(vWant.total)}${vWant.n < want.length ? ` (${vWant.n} con precio)` : ""}` : "" }),
      vOwn ? statTileHtml(usd(vOwn.total), "valor de lo que tenés", { icon: "💰", sub: vOwn.n < own.length ? `precio de ${vOwn.n} de ${own.length}` : "precio de referencia" }) : "",
      anios.length ? statTileHtml(`${Math.min(...anios)}–${Math.max(...anios)}`, "épocas que cubrís", { icon: "📅" }) : "",
    ])}
    ${fila("Cómo son y cómo los puntuás", [
      statTileHtml(puntuados.length, "con tu puntaje", { icon: "⭐", sub: miProm != null ? `promedio ${miProm.toFixed(1)}` : "" }),
      mejor ? statTileHtml(escapeHtml(mejor.nombre), "tu favorito", { icon: "❤️", sub: `le pusiste ${mejor.mi_puntaje}`, hero: false }) : "",
      ranks.length ? statTileHtml(`#${Math.min(...ranks).toLocaleString("es-AR")}`, "mejor ranking BGG", { icon: "🏆", sub: bgg != null ? `puntaje BGG medio ${bgg.toFixed(1)}` : "" }) : "",
      comp != null ? statTileHtml(comp.toFixed(1), "complejidad media", { icon: "⚙️", sub: dur.length ? `duración típica ${dur[Math.floor(dur.length / 2)]} min` : "de 1 a 5" }) : "",
    ])}
  </div>`;
}

function bucketCounts(games, buckets, getValue) {
  const conDato = games.filter((g) => getValue(g) != null);
  return {
    filas: buckets.map((b) => {
      const en = conDato.filter((g) => b.match(getValue(g)));
      return { label: b.label, valor: en.length, juegos: en.map((g) => g.nombre), nota: notaDe(en) };
    }),
    sinDato: games.length - conDato.length,
  };
}

function notaSinDato(n) {
  return n ? `${pluralJuegos(n)} sin este dato en BGG.` : "";
}

// Rango "posible": mínimo y máximo de la caja. El "ideal" (mejor con, según BGG) es jugBestRange.
function rangoPosible(g) {
  return g.jug_min != null && g.jug_max != null ? [g.jug_min, g.jug_max] : null;
}

// Para cada cantidad de jugadores (1 a ANALISIS_JUGADORES_MAX o más): los juegos que la comunidad de BGG recomienda
// para esa cantidad (rango jug_min–jug_max, no solo la ideal) y el
// promedio de puntaje BGG de esos juegos (null si no hay ninguno con puntaje).
function calidadPorJugadores(own) {
  return Array.from({ length: ANALISIS_JUGADORES_MAX }, (_, i) => {
    const n = i + 1;
    const ultimo = n === ANALISIS_JUGADORES_MAX;
    const juegos = own.filter((g) => g.jug_min != null && g.jug_max != null && (ultimo ? g.jug_max >= n : n >= g.jug_min && n <= g.jug_max));
    const conPuntaje = juegos.filter((g) => g.puntaje_bgg != null);
    const promedio = conPuntaje.length ? conPuntaje.reduce((a, g) => a + g.puntaje_bgg, 0) / conPuntaje.length : null;
    return { n, label: ultimo ? `${n} o más` : `${n}`, juegos, promedio };
  });
}

function jugadoresCard(own) {
  const filas = [];
  const enRango = (r, n, ultimo) => r && (ultimo ? r[1] >= n : n >= r[0] && n <= r[1]);
  for (let n = 1; n <= ANALISIS_JUGADORES_MAX; n++) {
    const ultimo = n === ANALISIS_JUGADORES_MAX;
    const posibles = own.filter((g) => enRango(rangoPosible(g), n, ultimo));
    const ideales = posibles.filter((g) => enRango(jugBestRange(g), n, ultimo));
    filas.push({
      label: ultimo ? `${n} o más` : `${n}`,
      valor: posibles.length,
      ideal: ideales.length,
      juegos: posibles.map((g) => g.nombre),
      idealJuegos: ideales.map((g) => g.nombre),
      nota: notaDe(posibles),
    });
  }
  const sinPosible = own.filter((g) => !rangoPosible(g)).length;
  const sinIdeal = own.filter((g) => !jugBestRange(g)).length;
  // El hueco más claro: la cantidad (de 2 a 6) con menos juegos ideales, solo si hay con qué comparar.
  const candidatas = filas.slice(1, 6);
  const minimo = Math.min(...candidatas.map((f) => f.ideal));
  const huecos = candidatas.filter((f) => f.ideal === minimo).map((f) => f.label);
  const insight = own.length >= 5 && Math.max(...candidatas.map((f) => f.ideal)) > minimo
    ? `Donde menos juegos ideales tenés: <strong>${huecos.join(", ")}</strong> jugadores (${pluralJuegos(minimo)}).`
    : "";
  const notas = [
    insight,
    sinPosible ? `${pluralJuegos(sinPosible)} sin cantidad de jugadores en BGG.` : "",
    sinIdeal ? `${pluralJuegos(sinIdeal)} sin cantidad ideal en BGG.` : "",
  ];
  return barChartHtml({
    titulo: "👥 Jugadores posibles e ideales",
    subtitulo: "Cuántos de tus juegos se pueden jugar con esa cantidad de gente y, de esos, cuántos son ideales según la comunidad de BGG. Un juego puede tener más de una cantidad ideal, así que cuenta en cada una. A la derecha, tu nota promedio y el puntaje de BGG de los juegos que se pueden jugar con esa cantidad.",
    leyenda: true,
    filas,
    nota: notas.filter(Boolean).join(" "),
  });
}

// Juegos por época (lustros desde 2000; lo anterior va junto). Se muestran todos los lustros del rango, también los vacíos,
// para que se vea de cuándo son tus juegos y qué épocas no tenés.
function epocaCard(own) {
  const conAnio = own.filter((g) => g.anio != null && g.anio > 0);
  if (!conAnio.length) return "";
  const LUSTRO_DESDE = 2000;
  const clave = (a) => (a < LUSTRO_DESDE ? -1 : Math.floor((a - LUSTRO_DESDE) / 5));
  const claves = conAnio.map((g) => clave(g.anio));
  const filas = [];
  for (let k = Math.min(...claves); k <= Math.max(...claves); k++) {
    const en = conAnio.filter((g) => clave(g.anio) === k);
    const ini = LUSTRO_DESDE + k * 5;
    filas.push({ label: k < 0 ? `Antes de ${LUSTRO_DESDE}` : `${ini}–${ini + 4}`, valor: en.length, juegos: en.map((g) => g.nombre), nota: notaDe(en) });
  }
  const anios = conAnio.map((g) => g.anio);
  return barChartHtml({
    titulo: "📅 Juegos por época",
    subtitulo: `Año de publicación de tus juegos, de a cinco años. El más viejo es de ${Math.min(...anios)} y el más nuevo, de ${Math.max(...anios)}.`,
    filas, nota: notaSinDato(own.length - conAnio.length),
  });
}

// Resumen de huecos: qué no tenés, cruzando tus juegos con las categorías de las otras cards. Se calcula entero en el
// navegador con la colección cargada y el catálogo del sitio; no hace falta ninguna API.
// Juegos recomendados: una card por hueco de tu ludoteca. Los candidatos son juegos del catálogo que no tenés, con
// buen puntaje y al menos 1.000 reviews en BGG; cada card muestra los 3 mejores para ese hueco.
// El catálogo ya deja afuera las expansiones de BGG, pero se cuelan algunas que BGG lista como juego: se descartan por nombre.
const ES_EXPANSION = /\bexpansions?\b|\bfan[- ]made\b|\bpromo\b/i;
const esMio = (g) => g.estado === "Own" || g.estado === "Prev. owned";

// Un bloque: hasta 3 juegos de `items` (ya ordenados por prioridad) que no se hayan recomendado antes en otro bloque.
function bloqueRec(titulo, sub, items, usados, max = 3) {
  const juegos = items.filter(({ g }) => !usados.has(g.bgg_id)).slice(0, max);
  if (!juegos.length) return null;
  juegos.forEach(({ g }) => usados.add(g.bgg_id));
  return {
    juegos: juegos.map((j) => j.g),
    html: `
    <div class="rec-sub">
      <h5 class="rec-sub__title">${titulo}</h5>
      <p class="analisis-card__sub">${sub}</p>
      <div class="grid">${juegos.map(({ g, motivo }) => `<div class="rec-item">${cardTemplate(g)}${motivo ? `<ul class="rec-item__motivos">${motivo.split(" · ").map((m) => `<li>${m}</li>`).join("")}</ul>` : ""}</div>`).join("")}</div>
    </div>`,
  };
}

// Cuánto te gustó un juego, de la mezcla de dos cosas (en puntos de nota, 0 = indiferente): (1) tu nota contra tu promedio
// y (2) tu nota contra la de BGG, descontando tu sesgo general respecto de BGG. La segunda evita castigar una categoría
// donde simplemente hay juegos malos: un 5 en un juego que BGG puntúa 4,5 es tu nota baja, pero no es que no te guste
// ese tipo de juego. Sin puntaje de BGG, cuenta solo la primera.
function desvioGusto(puntuados) {
  const media = puntuados.reduce((a, g) => a + g.mi_puntaje, 0) / puntuados.length;
  const conBgg = puntuados.filter((g) => g.puntaje_bgg != null);
  const mediaDif = conBgg.length ? conBgg.reduce((a, g) => a + (g.mi_puntaje - g.puntaje_bgg), 0) / conBgg.length : 0;
  return (g) => {
    const abs = g.mi_puntaje - media;
    return g.puntaje_bgg != null ? 0.5 * abs + 0.5 * (g.mi_puntaje - g.puntaje_bgg - mediaDif) : abs;
  };
}

// Perfil de gustos a partir de TUS puntajes (juegos que tenés o tuviste y puntuaste). Cada juego puntuado "vota" con su
// desvío de gusto (tu nota contra tu promedio y contra BGG): las mecánicas, la complejidad y la duración parecidas a las de lo que puntuás alto
// suman, y las de lo que puntuás bajo restan. Devuelve una función afinidad(g) en puntos de puntaje (cerca de 0 si
// no hay datos), o null si puntuaste menos de 6 juegos: ahí se recomienda solo por el puntaje de BGG.
function perfilGustos(games) {
  const pts = games.filter((g) => esMio(g) && g.mi_puntaje != null);
  if (pts.length < 6) return null;
  const w = desvioGusto(pts);
  const kernel = (d, ancho) => Math.exp(-((d / ancho) ** 2));
  // Promedio ponderado con un "voto neutro" extra, para que pocos datos no den afinidades exageradas.
  const suavizado = (num, den) => num / (den + 1);
  const mecs = new Map();
  pts.forEach((g) => (g.mecs || []).forEach((i) => { const m = mecs.get(i) || { num: 0, den: 0 }; m.num += w(g); m.den += 1; mecs.set(i, m); }));
  const modos = new Map();
  pts.forEach((g) => { if (g.modo) { const m = modos.get(g.modo) || { num: 0, den: 0 }; m.num += w(g); m.den += 1; modos.set(g.modo, m); } });
  const porEscala = (get, ancho) => (g) => {
    const v = get(g);
    if (v == null) return 0;
    let num = 0, den = 0;
    pts.forEach((x) => { const xv = get(x); if (xv != null) { const k = kernel(v - xv, ancho); num += w(x) * k; den += k; } });
    return suavizado(num, den);
  };
  const porCompl = porEscala((g) => g.complejidad, 0.6);
  const porDur = porEscala((g) => (g.duracion > 0 ? Math.log(g.duracion) : null), 0.5);
  const f = (g) => {
    const ms = (g.mecs || []).map((i) => { const m = mecs.get(i); return m ? suavizado(m.num, m.den) : 0; });
    const porMec = ms.length ? ms.reduce((a, v) => a + v, 0) / ms.length : 0;
    return porMec + porCompl(g) + porDur(g);
  };
  // Las mecánicas del juego que puntuás alto (para decir cuáles son, en vez de un "te va a gustar" genérico).
  f.mecFavoritas = (g) => (g.mecs || []).map((i) => { const m = mecs.get(i); return { i, a: m ? suavizado(m.num, m.den) : 0 }; })
    .filter((m) => m.a > 0.3).sort((a, b) => b.a - a.a).slice(0, 2).map((m) => MECANICAS_VOCAB[m.i]);
  // Si el modo de juego (cooperativo, competitivo...) es de los que puntuás alto: devuelve su nombre.
  f.modoFavorito = (g) => { const m = g.modo && modos.get(g.modo); return m && m.den >= 2 && suavizado(m.num, m.den) > 0.3 ? g.modo : null; };
  // Mecánicas que te gustan menos que el resto: al menos 2 juegos con esa mecánica y, en promedio, 1 punto o más por
  // debajo de tu puntaje medio. Los juegos que las tienen no se recomiendan.
  f.evitadas = new Set([...mecs].filter(([, m]) => m.den >= 2 && m.num / m.den <= -1).map(([i]) => i));
  return f;
}

// Cuánto se parecen dos juegos (0 a 1): mecánicas en común, complejidad y duración. Se usa para ajustar el rating con tus
// puntajes y para medir si un candidato es "más de lo mismo" que lo que ya tenés.
function similitud(a, b) {
  const k = (d, ancho) => Math.exp(-((d / ancho) ** 2));
  let v = 0, w = 0;
  if (a.mecs && a.mecs.length && b.mecs && b.mecs.length) {
    const comunes = a.mecs.filter((i) => b.mecs.includes(i)).length;
    v += 0.5 * comunes / new Set([...a.mecs, ...b.mecs]).size; w += 0.5;
  }
  if (a.complejidad != null && b.complejidad != null) { v += 0.3 * k(a.complejidad - b.complejidad, 0.7); w += 0.3; }
  if (a.duracion > 0 && b.duracion > 0) { v += 0.2 * k(Math.log(a.duracion / b.duracion), 0.6); w += 0.2; }
  if (a.modo && b.modo) { v += 0.25 * (a.modo === b.modo ? 1 : 0); w += 0.25; }
  return w ? v / w : 0;
}

// Cuánto es "más de lo mismo" (0 a 1): las mecánicas que comparten dos juegos (Jaccard). A propósito no cuenta la complejidad,
// la duración ni el modo de juego: si tu colección es toda liviana y corta, o si te gusta lo cooperativo, un juego
// liviano, corto o cooperativo con otras mecánicas no es repetido.
function redundancia(a, b) {
  const ma = a.mecs || [], mb = b.mecs || [];
  return ma.length && mb.length ? ma.filter((i) => mb.includes(i)).length / new Set([...ma, ...mb]).size : 0;
}

// Calidad según BGG: el promedio de la comunidad corregido por cantidad de votos (como el "geek rating" de BGG: suma
// 100 votos de 5,5), para que un 8,0 con 1.200 votos no valga lo mismo que un 8,0 con 60.000.
const calidadBgg = (g) => (g.reviews_bgg * g.puntaje_bgg + 100 * 5.5) / (g.reviews_bgg + 100);

// BGG pesa mucho, pero no todo: las diferencias de calidad por encima de 7,5 se achican un 30% para que tus gustos puedan
// pesar frente a un juego mejor puntuado en BGG pero que no es lo tuyo. Por debajo de 7,5 no se toca.
const pesoBgg = (c) => (c > 7.5 ? 7.5 + 0.7 * (c - 7.5) : c);

// Rating que se espera que le pongas a un juego: parte del puntaje de BGG (lo único que hay si no puntuaste nada) y lo
// corrige con tus puntajes. Cada juego que puntuaste "vota" según cuánto se parece (mecánicas, complejidad, duración)
// y cuánto te gustó respecto de tu promedio; el voto pesa más cuanto más parecido es y cuantos más
// parecidos hay (con pocos datos el ajuste es chico). Devuelve { p, adj, vecino }: rating esperado, ajuste personal
// y el juego tuyo más parecido que puntuaste bien.
function prediccionRating(games) {
  const sin = (g) => ({ p: pesoBgg(calidadBgg(g)), adj: 0, vecino: null });
  const puntuados = games.filter((g) => esMio(g) && g.mi_puntaje != null && g.puntaje_bgg != null);
  if (puntuados.length < 3) return sin;
  // Cuánto te gustó cada juego (ver desvioGusto): tu nota contra tu promedio y contra BGG, las dos cosas.
  const desvio = desvioGusto(puntuados);
  const res = new Map(puntuados.map((g) => [g.bgg_id, desvio(g)]));
  return (g) => {
    const vecinos = puntuados.filter((h) => h.bgg_id !== g.bgg_id).map((h) => ({ h, s: similitud(g, h) }))
      .filter((x) => x.s >= 0.2).sort((a, b) => b.s - a.s).slice(0, 6);
    const S = vecinos.reduce((a, x) => a + x.s, 0);
    const adj = vecinos.reduce((a, x) => a + x.s * res.get(x.h.bgg_id), 0) / (S + 0.8);
    const mejor = vecinos.filter((x) => x.s >= 0.35 && res.get(x.h.bgg_id) >= 0.5).sort((a, b) => b.s * res.get(b.h.bgg_id) - a.s * res.get(a.h.bgg_id))[0];
    return { p: pesoBgg(calidadBgg(g)) + adj, adj, vecino: mejor ? { nombre: mejor.h.nombre, rating: mejor.h.mi_puntaje } : null };
  };
}

// Recomendaciones: pocas y buenas. Cada juego tiene que (1) ser bueno según BGG ajustado por tus puntajes, (2) encajar con
// tu complejidad, duración y cantidad de gente, (3) no ser más de lo mismo que ya tenés (cubrir un hueco suma), y (4) no repetir
// lo que ya se eligió. Una mecánica que te gusta suma un poco; una que puntuás bajo (Take That, por ejemplo) resta mucho.
function recomendacionesCards(own, games) {
  if (own.length < 3) return [];
  const MAX = 10;
  const propios = games.filter(esMio);
  const gruposPropios = new Set(propios.map((g) => g.grupo).filter(Boolean));
  const gustos = perfilGustos(games); // mecánicas favoritas y evitadas (con 6 o más puntajes)
  const prediccion = prediccionRating(games);
  const conPuntajes = games.filter((g) => esMio(g) && g.mi_puntaje != null).length >= 3;
  const tenidas = new Set(own.filter((g) => g.mecs && g.mecs.length).flatMap((g) => g.mecs));
  const faltanMec = MECANICAS_VOCAB.map((label, i) => ({ label, i })).filter((m) => !tenidas.has(m.i));

  // Huecos y rangos de tu ludoteca.
  const idealDe = (g, n) => { const r = jugBestRange(g); return r && n >= r[0] && n <= r[1]; };
  const sinIdeal = [1, 2, 3, 4, 5, 6].filter((n) => !own.some((g) => idealDe(g, n)));
  const sinCoop = (() => { const m = new Set(own.map((g) => g.modo).filter(Boolean)); return m.size > 0 && ![...m].some((x) => /^Cooperativo/.test(x)); })();
  const rango = (getValue, margen) => {
    const v = own.map(getValue).filter((x) => x != null);
    return v.length >= 3 ? { min: margen.menos(Math.min(...v)), max: margen.mas(Math.max(...v)), v } : null;
  };
  const rCompl = rango((g) => g.complejidad, { menos: (lo) => lo - 0.7, mas: (hi) => hi + 0.7 });
  const rDur = rango((g) => g.duracion, { menos: (lo) => lo * 0.5, mas: (hi) => hi * 1.5 });
  const huecoEn = (buckets, r, getValue, g) => {
    const x = getValue(g);
    if (!r || x == null) return null;
    const b = buckets.find((k) => k.match(x));
    return b && !r.v.some((y) => b.match(y)) ? b : null;
  };
  // Lo que es típico en tu ludoteca (mediana): los juegos cerca de eso suman un poco, aunque no cubran ningún hueco.
  const mediana = (arr) => { const a = arr.filter((x) => x != null && x > 0).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
  const medCompl = mediana(own.map((g) => g.complejidad));
  const medDur = mediana(own.map((g) => g.duracion));
  const cerca = (d, ancho) => Math.exp(-((d / ancho) ** 2));
  const fueraDeRango = (g) => (rCompl && g.complejidad != null && (g.complejidad < rCompl.min || g.complejidad > rCompl.max))
    || (rDur && g.duracion != null && (g.duracion < rDur.min || g.duracion > rDur.max));
  const tipicos = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => own.filter((g) => g.jug_min != null && g.jug_max != null && n >= g.jug_min && n <= g.jug_max).length >= own.length * 0.5);
  const sirvePara = (g) => !tipicos.length || g.jug_min == null || g.jug_max == null || tipicos.some((n) => n >= g.jug_min && n <= g.jug_max);

  // Lo que ya marcaste para comprar o jugar suma un empujoncito (ya lo investigaste) y puede entrar con menos reviews.
  const enLista = (g) => g.estado === "Want to buy" || g.estado === "Want to play";

  // Candidatos: del catálogo, que no tenés ni son expansión o variante de algo que tenés, con rating esperado alto y que
  // encajan con tu ludoteca. Se descarta lo casi idéntico a algo que ya tenés.
  const candidatos = games.filter((g) => !esMio(g) && !ES_EXPANSION.test(g.nombre) && (g.reviews_bgg >= 1000 || (enLista(g) && g.reviews_bgg >= 200)) && g.puntaje_bgg != null
    && !(g.grupo && gruposPropios.has(g.grupo)) && !fueraDeRango(g) && sirvePara(g))
    .map((g) => ({ g, pr: prediccion(g) })).filter((c) => c.pr.p >= 7.2 && c.pr.adj >= -0.15)
    .map((c) => ({ ...c, parecido: propios.reduce((m, o) => { const s = redundancia(c.g, o); return s > m.s ? { s, o } : m; }, { s: 0, o: null }) }))
    .filter((c) => c.parecido.s < 0.7);

  // (Un juego no necesita cubrir un hueco para entrar: si encaja muy bien con tus gustos y no repite lo que tenés, alcanza.)
  // Cada candidato tiene un puntaje base (rating esperado + novedad + gustos) y una lista de huecos que cubre, cada uno
  // con su bono. Un hueco se premia una sola vez: una vez elegido un juego que lo cubre, el siguiente que lo cubra no
  // recibe ese bono ni lo menciona, así no salen tres cooperativos ni tres juegos para 5 jugadores.
  const preparar = ({ g, pr, parecido }) => {
    let base = pr.p + 0.8 * (1 - parecido.s);
    if (medCompl != null && g.complejidad != null) base += 0.3 * cerca(g.complejidad - medCompl, 0.8);
    if (medDur != null && g.duracion > 0) base += 0.3 * cerca(Math.log(g.duracion / medDur), 0.9);
    const huecos = [];
    sinIdeal.filter((n) => idealDe(g, n)).forEach((n) => huecos.push({ key: `jug:${n}`, bono: 0.3, tipo: "jug", n }));
    if (sinCoop && /^Cooperativo/.test(g.modo || "")) huecos.push({ key: "coop", bono: 0.4, tipo: "coop" });
    faltanMec.filter((m) => g.mecs && g.mecs.includes(m.i)).forEach((m) => huecos.push({ key: `mec:${m.i}`, bono: 0.2, tipo: "mec", label: m.label }));
    const bc = huecoEn(BUCKETS_COMPLEJIDAD, rCompl, (x) => x.complejidad, g);
    if (bc) huecos.push({ key: `compl:${bc.id}`, bono: 0.3, tipo: "compl", label: bc.label.toLowerCase() });
    const bd = huecoEn(BUCKETS_DURACION, rDur, (x) => x.duracion, g);
    if (bd) huecos.push({ key: `dur:${bd.id}`, bono: 0.3, tipo: "dur", label: bd.label.toLowerCase() });
    const otros = [];
    if (g.estado === "Want to buy") { base += 0.4; otros.push("ya está en tu lista para comprar"); }
    else if (g.estado === "Want to play") { base += 0.3; otros.push("ya está en tu lista para jugar"); }
    if (gustos) {
      const modo = gustos.modoFavorito(g);
      if (modo) { base += 0.3; otros.push(`tipo de juego que te gusta: ${modo.toLowerCase()}`); }
      const fav = gustos.mecFavoritas(g);
      if (fav.length) { base += 0.3 * fav.length; otros.push(`mecánicas que te gustan: ${fav.join(", ")}`); }
      base -= 1.0 * (g.mecs || []).filter((i) => gustos.evitadas.has(i)).length;
    }
    if (pr.vecino) otros.push(`parecido a ${pr.vecino.nombre}, que puntuaste ${pr.vecino.rating}`);
    return { g, base, huecos, otros };
  };
  // Texto de los huecos que quedan libres (las mecánicas nuevas se juntan en una sola línea).
  const textoHuecos = (libres) => {
    const t = [];
    const ns = libres.filter((h) => h.tipo === "jug").map((h) => h.n);
    if (ns.length) t.push(`ideal para ${ns.join(", ")} ${ns.length === 1 && ns[0] === 1 ? "jugador" : "jugadores"}, que no cubrís`);
    if (libres.some((h) => h.tipo === "coop")) t.push("cooperativo, que no tenés");
    const ms = libres.filter((h) => h.tipo === "mec").slice(0, 2).map((h) => h.label);
    if (ms.length) t.push(`mecánicas nuevas: ${ms.join(", ")}`);
    libres.filter((h) => h.tipo === "compl").forEach((h) => t.push(`franja de complejidad que no tenés (${h.label})`));
    libres.filter((h) => h.tipo === "dur").forEach((h) => t.push(`franja de duración que no tenés (${h.label})`));
    return t;
  };

  // Selección de a uno: cada elegido reclama los huecos que cubre y la lista no se llena de un solo tipo de juego. Dos juegos
  // parecidos entre sí pueden entrar los dos: son alternativas para evaluar.
  const pool = candidatos.map(preparar);
  const elegidos = [];
  const reclamados = new Set();
  while (elegidos.length < MAX && pool.length) {
    pool.forEach((c) => {
      c.libres = c.huecos.filter((h) => !reclamados.has(h.key));
      const bono = Math.min(0.8, c.libres.reduce((a, h) => a + h.bono, 0));
      const mismoModo = c.g.modo ? elegidos.filter((e) => e.g.modo === c.g.modo).length : 0; // que no sean todos del mismo tipo
      c.ajustado = c.base + bono - Math.min(0.5, 0.1 * mismoModo);
    });
    pool.sort((a, b) => b.ajustado - a.ajustado);
    if (pool[0].ajustado < 7.5) break; // pocas y buenas: si lo que queda no es bueno, se corta
    const mejor = pool.shift();
    mejor.libres.forEach((h) => reclamados.add(h.key));
    mejor.motivo = [...textoHuecos(mejor.libres), ...mejor.otros].map(escapeHtml).join(" · ") || "muy bien puntuado en BGG y distinto de lo que ya tenés";
    elegidos.push(mejor);
  }

  const bloque = bloqueRec("⭐ Lo que te recomendamos", conPuntajes
    ? "Hasta 10 juegos, bien puntuados en BGG y ajustados a tus gustos: no son más de lo mismo que ya tenés (si cubren un hueco, mejor) y no se repite el mismo tipo de juego una y otra vez. Si no hay buenos, ves menos."
    : "Hasta 10 juegos, bien puntuados en BGG: no son más de lo mismo que ya tenés (si cubren un hueco, mejor). Si puntuás tus juegos (al menos 3), se ajustan a tus gustos. Si no hay buenos, ves menos.", elegidos, new Set(), MAX);
  const res = bloque ? [{ juegos: bloque.juegos, html: `<section class="rec-bloque">${bloque.html}</section>` }] : [];
  res.porPuntajes = conPuntajes;
  return res;
}

function faltaCard(own) {
  if (own.length < 3) return "";
  const items = [];
  const sinIdeal = [];
  for (let n = 1; n <= 6; n++) {
    if (!own.some((g) => { const r = jugBestRange(g); return r && n >= r[0] && n <= r[1]; })) sinIdeal.push(n);
  }
  if (sinIdeal.length && sinIdeal.length < 6) items.push(`👥 Ningún juego tiene como cantidad ideal <strong>${sinIdeal.join(", ")}</strong> jugadores.`);
  const vacios = (buckets, getValue) => buckets.filter((b) => !own.some((g) => getValue(g) != null && b.match(getValue(g)))).map((b) => b.label.toLowerCase());
  const sinComplejidad = vacios(BUCKETS_COMPLEJIDAD, (g) => g.complejidad);
  if (sinComplejidad.length) items.push(`⚙️ Nada de complejidad: <strong>${sinComplejidad.join(", ")}</strong>.`);
  const sinDuracion = vacios(BUCKETS_DURACION, (g) => g.duracion);
  if (sinDuracion.length) items.push(`⏱ Nada de duración: <strong>${sinDuracion.join(", ")}</strong>.`);
  const conMecanicas = own.filter((g) => g.mecs && g.mecs.length);
  if (conMecanicas.length) {
    const tenidas = new Set(conMecanicas.flatMap((g) => g.mecs));
    const grupos = MECANICAS_GRUPOS_ORDEN.filter((gr) => MECANICAS_VOCAB.every((_, i) => MECANICAS_GRUPOS[i] !== gr || !tenidas.has(i)));
    if (grupos.length) items.push(`🧩 Ninguna mecánica de: <strong>${grupos.join(", ")}</strong>.`);
    const faltan = MECANICAS_VOCAB.filter((_, i) => !tenidas.has(i));
    if (faltan.length && !grupos.length) items.push(`🧩 Mecánicas que no tenés: <strong>${faltan.slice(0, 5).join(", ")}</strong>${faltan.length > 5 ? ` y ${faltan.length - 5} más` : ""}.`);
  }
  const modos = new Set(own.map((g) => g.modo).filter(Boolean));
  if (modos.size && ![...modos].some((m) => /^Cooperativo/.test(m))) items.push("🤝 Ningún juego cooperativo.");
  return `
    <article class="analisis-card">
      <h3 class="analisis-card__title">🔭 Qué te falta</h3>
      <p class="analisis-card__sub">Huecos de tu ludoteca según las demás cards. Abajo, juegos para cubrirlos.</p>
      ${items.length ? `<ul class="falta-list">${items.map((t) => `<li>${t}</li>`).join("")}</ul>` : `<p class="analisis-card__note">No se te escapa nada: tenés juegos de todas las categorías.</p>`}
    </article>`;
}

// Resumen en prosa de la ludoteca, para leer antes de los gráficos.
function resumenCard(own) {
  if (own.length < 3) return "";
  const prom = (arr) => (arr.length ? arr.reduce((a, v) => a + v, 0) / arr.length : null);
  const frases = [`Tenés <strong>${pluralJuegos(own.length)}</strong> en casa.`];
  const comp = prom(own.map((g) => g.complejidad).filter((v) => v != null));
  const dur = own.map((g) => g.duracion).filter((v) => v != null).sort((a, b) => a - b);
  if (comp != null) frases.push(`Su complejidad media es de <strong>${comp.toFixed(1)}</strong> sobre 5` + (dur.length ? ` y duran típicamente <strong>${dur[Math.floor(dur.length / 2)]} minutos</strong>.` : "."));
  const modos = new Map();
  own.forEach((g) => { if (g.modo) modos.set(modoLabel(g.modo), (modos.get(modoLabel(g.modo)) || 0) + 1); });
  const modo = [...modos].sort((a, b) => b[1] - a[1])[0];
  if (modo) frases.push(`Predominan los juegos de tipo <strong>${escapeHtml(modo[0].toLowerCase())}</strong> (${modo[1]}).`);
  const conMec = own.filter((g) => g.mecs && g.mecs.length);
  if (conMec.length) {
    const top = MECANICAS_VOCAB.map((label, i) => ({ label, n: conMec.filter((g) => g.mecs.includes(i)).length })).filter((m) => m.n).sort((a, b) => b.n - a.n).slice(0, 3);
    if (top.length) frases.push(`Las mecánicas que más se repiten son ${top.map((m) => `<strong>${escapeHtml(m.label)}</strong>`).join(", ")}.`);
  }
  return `<article class="analisis-card analisis-card--resumen"><p class="analisis-resumen">${frases.join(" ")}</p></article>`;
}

// Cierre del análisis: qué te falta y, por cada hueco, los juegos del catálogo que lo cubren (con su card).
// Las tres partes del análisis van en pestañas (resumen, análisis, recomendaciones): se ve una por vez.
// La pestaña elegida se recuerda mientras la página siga abierta, porque el análisis se vuelve a dibujar al llegar las fichas.
let analisisTab = 0;

function parteHtml(i, titulo, desc, contenido) {
  if (!contenido.trim()) return null;
  return {
    titulo,
    html: `<div class="analisis-parte" role="tabpanel" id="analisis-panel-${i}" aria-labelledby="analisis-tab-${i}" data-parte="${i}"><p class="analisis-parte__desc">${escapeHtml(desc)}</p>${contenido}</div>`,
  };
}

function tabsHtml(partes) {
  const hay = partes.filter(Boolean);
  const activa = Math.min(analisisTab, hay.length - 1);
  return `<div class="analisis-tabs" role="tablist">${hay.map((p, i) => `<button type="button" role="tab" class="analisis-tab" id="analisis-tab-${i}" aria-controls="analisis-panel-${i}" aria-selected="${i === activa}" data-tab="${i}">${escapeHtml(p.titulo)}</button>`).join("")}</div>`
    + hay.map((p, i) => p.html.replace('<div class="analisis-parte"', `<div class="analisis-parte"${i === activa ? "" : " hidden"}`)).join("");
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest && e.target.closest(".analisis-tab");
  if (!btn) return;
  analisisTab = Number(btn.dataset.tab);
  const cont = btn.closest(".analisis-tabs").parentElement;
  cont.querySelectorAll(".analisis-tab").forEach((t) => t.setAttribute("aria-selected", String(t === btn)));
  cont.querySelectorAll(".analisis-parte").forEach((p) => { p.hidden = Number(p.dataset.parte) !== analisisTab; });
});

function recomendacionesSeccion(own, recs) {
  const falta = faltaCard(own);
  if (!falta && !recs.length) return "";
  return `<section class="analisis-seccion">
    <div class="analisis-grid">${falta}</div>
    <p class="analisis-card__note">${recs.porPuntajes ? "El orden parte del puntaje de BGG y se ajusta con tus puntajes: suben los juegos parecidos a los que puntuaste alto y bajan los parecidos a los que puntuaste bajo." : "Estos van ordenados por el puntaje de BGG. Si puntuás tus juegos en BGG (al menos 3), las recomendaciones se ajustan a tus gustos."}</p>${recs.map((r) => r.html).join("")}</section>`;
}

const ANALISIS_RANKING = [
  { label: "Top 100", match: (r) => r <= 100 },
  { label: "101 a 500", match: (r) => r > 100 && r <= 500 },
  { label: "501 a 1.000", match: (r) => r > 500 && r <= 1000 },
  { label: "1.001 a 5.000", match: (r) => r > 1000 && r <= 5000 },
  { label: "Más de 5.000", match: (r) => r > 5000 },
];

// Tamaño de la caja de tus juegos (mini a muy grande, por volumen) y cuánto ocupan en total.
function tamanoCard(own) {
  const c = bucketCounts(own, BUCKETS_TAMANO.map((b) => ({ ...b, match: (t) => String(t) === b.id })), (g) => g.tamano);
  if (c.filas.every((f) => !f.valor)) return "";
  const litros = own.reduce((a, g) => a + (g.volumen_l || 0), 0);
  const nota = [
    litros ? `Tus juegos con medidas ocupan unos ${Math.round(litros).toLocaleString("es-AR")} litros en total.` : "",
    notaSinDato(c.sinDato).replace("en BGG", "de caja en BGG"),
  ].filter(Boolean).join(" ");
  return barChartHtml({ titulo: "📦 Tamaño de la caja", subtitulo: "De mazos de bolsillo (mini) a cajas enormes (muy grande): qué tan fácil es llevarlos.", filas: c.filas, nota });
}

function rankingCard(own) {
  const c = bucketCounts(own, ANALISIS_RANKING, (g) => g.ranking_bgg);
  if (c.filas.every((f) => !f.valor)) return "";
  return barChartHtml({ titulo: "🏆 Ranking en BGG", subtitulo: "En qué puesto del ranking general de BGG están tus juegos: clásicos muy conocidos o más de nicho.", filas: c.filas, nota: notaSinDato(c.sinDato) });
}

function reviewsCard(own, todos) {
  const c = bucketCounts(own, BUCKETS_REVIEWS, (g) => g.reviews_bgg);
  if (c.filas.every((f) => !f.valor)) return "";
  const mediana = todos ? medianaReviews(todos) : null;
  const propia = medianaReviews(own);
  const nota = [
    mediana != null && propia != null ? `La mediana de tus juegos es de ${Math.round(propia).toLocaleString("es-AR")} reviews; la de todo el catálogo, ${Math.round(mediana).toLocaleString("es-AR")}.` : "",
    notaSinDato(c.sinDato),
  ].filter(Boolean).join(" ");
  return barChartHtml({ titulo: "💬 Cantidad de reviews", subtitulo: "Cuánta gente puntuó cada uno de tus juegos en BGG. Más reviews, más conocido.", filas: c.filas, nota });
}

// Editoriales o diseñadores de tus juegos: todos, con los que se repiten primero. Al tocar uno se ven sus juegos.
function personasCard(own, titulo, subtitulo, getNombres, enlace) {
  const conDato = own.filter((g) => getNombres(g).length);
  if (!conDato.length) return "";
  const mapa = new Map();
  conDato.forEach((g) => getNombres(g).forEach((n) => mapa.set(n, [...(mapa.get(n) || []), g])));
  const filas = [...mapa].map(([label, gs]) => ({ label, valor: gs.length, juegos: gs.map((g) => g.nombre), nota: notaDe(gs), enlace: enlace ? enlace(label) : null }))
    .sort((a, b) => b.valor - a.valor || a.label.localeCompare(b.label, "es"));
  return barChartHtml({
    titulo, subtitulo, visibles: 8,
    filas,
    nota: [filas.some((f) => f.valor >= 2) ? "" : "Ninguno se repite.", notaSinDato(own.length - conDato.length)].filter(Boolean).join(" "),
  });
}

const SIN_CREDITO = /uncredited|public domain|various|\(n\/a\)/i;
const nombresDisenadores = (g) => (g.disenador ? g.disenador.split(",").map((n) => n.trim()).filter((n) => n && !SIN_CREDITO.test(n)) : []);
const nombresEditorial = (g) => (g.publisher_principal ? [g.publisher_principal] : []);

function modoCard(own) {
  const conteo = new Map();
  own.forEach((g) => { if (g.modo) conteo.set(g.modo, (conteo.get(g.modo) || 0) + 1); });
  const filas = [...conteo].map(([label, valor]) => { const en = own.filter((g) => g.modo === label); return { label: modoLabel(label), valor, juegos: en.map((g) => g.nombre), nota: notaDe(en) }; }).sort((a, b) => b.valor - a.valor);
  if (!filas.length) return "";
  return barChartHtml({ titulo: "🎲 Tipo de juego", filas, nota: notaSinDato(own.filter((g) => !g.modo).length) });
}

// Mecánicas curadas: la columna `mecs` del índice (MECANICAS_CLAVE en build_catalog.py) deja afuera las que ya
// dice la card (cooperativo, equipos) y las técnicas. Se muestran todas, también las que no tenés (en cero),
// para ver qué tipo de juego te falta.
function mecanicasCard(own) {
  const conMecanicas = own.filter((g) => g.mecs && g.mecs.length);
  if (!conMecanicas.length) return "";
  const orden = MECANICAS_GRUPOS_ORDEN;
  const filas = MECANICAS_VOCAB.map((label, i) => {
    const en = conMecanicas.filter((g) => g.mecs.includes(i));
    return { label, grupo: MECANICAS_GRUPOS[i], valor: en.length, hint: MECANICAS_HINT[label], juegos: en.map((g) => g.nombre), nota: notaDe(en) };
  }).sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || b.valor - a.valor || a.label.localeCompare(b.label, "es"));
  // Todas las mecánicas, agrupadas por categoría; las que no tenés quedan en cero.
  return barChartHtml({
    visibles: 12,
    titulo: "🧩 Mecánicas",
    subtitulo: `Sobre ${pluralJuegos(conMecanicas.length)} con mecánicas cargadas en BGG. A la derecha: cuántos juegos tenés, tu nota promedio (entre paréntesis, cuántos puntuaste) el puntaje promedio de BGG y la diferencia (tu nota menos BGG en los juegos que puntuaste).`,
    filas,
    ayuda: filas.filter((f) => f.hint).map((f) => [f.label, f.hint]),
  });
}

// Una subsección del análisis: título y su grilla de cards. Si ninguna card tiene contenido, no se dibuja.
function seccionHtml(titulo, cards) {
  const con = cards.filter(Boolean);
  if (!con.length) return "";
  return `<section class="analisis-seccion"><h4 class="analisis-seccion__title">${escapeHtml(titulo)}</h4><div class="analisis-grid">${con.join("")}</div></section>`;
}

function renderAnalisis(container, games) {
  const own = games.filter((g) => g.estado === "Own");
  const want = games.filter((g) => g.estado === "Want to buy");
  container.hidden = own.length + want.length === 0;
  const link = document.getElementById("analisis-link");
  if (link) link.hidden = container.hidden;
  if (container.hidden) return;

  const puntuados = games.filter((g) => (g.estado === "Own" || g.estado === "Prev. owned") && g.mi_puntaje != null).length;
  const ranks = own.filter((g) => g.ranking_bgg != null).map((g) => g.ranking_bgg);
  const complejidad = bucketCounts(own, ANALISIS_COMPLEJIDAD, (g) => g.complejidad);
  const duracion = bucketCounts(own, ANALISIS_DURACION, (g) => g.duracion);

  const recs = recomendacionesCards(own, games);
  container.innerHTML = `
    <h2 class="analisis__title">📊 Análisis de tu ludoteca</h2>
    <p class="analisis__lead">Calculado en este navegador con los juegos que marcaste como "Lo tengo".</p>
    ${tabsHtml([
    parteHtml(0, "Resumen", "Los números clave y una descripción en pocas líneas.", `${dashboardHtml(games, own, want)}${resumenCard(own)}`),
    parteHtml(1, "Análisis", "Cómo es tu colección, tema por tema.", `
    ${seccionHtml("👥 Cantidad de jugadores", [own.length ? jugadoresCard(own) : ""])}
    ${seccionHtml("🧩 Mecánicas y tipo de juego", [own.length ? modoCard(own) : "", own.length ? mecanicasCard(own) : ""])}
    ${seccionHtml("⚙️ Complejidad y duración", [
      own.length ? barChartHtml({ titulo: "⚙️ Complejidad", subtitulo: "Peso del juego según BGG, de 1 a 5", filas: complejidad.filas, nota: notaSinDato(complejidad.sinDato) }) : "",
      own.length ? barChartHtml({ titulo: "⏱ Duración", filas: duracion.filas, nota: notaSinDato(duracion.sinDato) }) : "",
    ])}
    ${seccionHtml("📦 Tamaño", [own.length ? tamanoCard(own) : ""])}
    ${seccionHtml("📈 Popularidad", [rankingCard(own), reviewsCard(own, games)])}
    ${seccionHtml("✍️ Editoriales y diseñadores", [
      personasCard(own, "🏢 Editoriales", "Quién publica tus juegos, con las que se repiten primero. Tocá una para ver cuáles son.", nombresEditorial,
        (n) => ({ href: `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgamepublisher&q=${encodeURIComponent(n)}`, texto: `Más juegos de ${n} en BGG ↗` })),
      personasCard(own, "🎨 Diseñadores", "Quién ideó tus juegos (no el arte), con los que se repiten primero. Tocá uno para ver cuáles son.", nombresDisenadores,
        (n) => ({ href: `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgamedesigner&q=${encodeURIComponent(n)}`, texto: `Más juegos de ${n} en BGG ↗` })),
    ])}
    ${seccionHtml("📅 Época", [own.length ? epocaCard(own) : ""])}`),
    parteHtml(2, "Recomendaciones", "Qué te falta y juegos del catálogo para cubrirlo.", recomendacionesSeccion(own, recs)),
    ])}
  `;

  // Las mecánicas salen de la ficha: se piden una vez y se vuelve a dibujar.
  hydrate([...games.filter((g) => g.estado === "Own" || g.estado === "Prev. owned"), ...recs.flatMap((r) => r.juegos)]).then((n) => { if (n) renderAnalisis(container, games); });
}
