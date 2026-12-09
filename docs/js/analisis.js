// Análisis de la ludoteca: números y gráficos de barras sobre los juegos Own, calculados
// en el navegador. Vive en Mi ludoteca, al pie, pero no depende de esa página: recibe el
// contenedor y la lista de juegos (con estado y mi_puntaje ya aplicados), así que se puede
// mover a otra página sin tocar nada de acá.
// Necesita shared.js (escapeHtml, jugBestRange, hydrate).

const ANALISIS_JUGADORES_MAX = 7; // la última barra agrupa "7 o más"

const ANALISIS_COMPLEJIDAD = BUCKETS_COMPLEJIDAD.map((b) => ({ label: `${b.label} (${b.hint})`, match: b.match }));
const ANALISIS_DURACION = BUCKETS_DURACION;

function pluralJuegos(n) {
  return `${n} juego${n === 1 ? "" : "s"}`;
}

// Una barra por fila: etiqueta, barra proporcional al máximo y el valor al final.
// Una sola serie, así que no lleva leyenda: el título dice qué se está contando.
function barChartHtml({ titulo, subtitulo, filas, nota, ayuda, leyenda, visibles, escala }) {
  const max = escala || Math.max(1, ...filas.map((f) => f.valor));
  let grupoActual = null;
  const rowHtml = (filas, previo = null) => (grupoActual = previo, filas)
    .map((f) => {
      const cab = f.grupo && f.grupo !== grupoActual ? (grupoActual = f.grupo, `<li class="bar-group">${escapeHtml(f.grupo)}</li>`) : "";
      const title = escapeHtml(f.hint ? `${f.label}: ${f.hint}` : `${f.label}: ${pluralJuegos(f.valor)}`);
      const cero = f.valor ? "" : " bar-row--cero";
      const fila = `
        <span class="bar-label">${escapeHtml(f.label)}</span>
        <span class="bar-track${f.ideal != null ? " bar-track--doble" : ""}"><span class="bar-fill" style="width:${(f.valor / max) * 100}%"></span>${f.ideal != null ? `<span class="bar-fill bar-fill--ideal" style="width:${(f.ideal / max) * 100}%"></span>` : ""}</span>
        <span class="bar-value">${f.valorTxt != null ? f.valorTxt : f.ideal != null ? `<strong>${f.ideal}</strong> / ${f.valor}` : f.valor}</span>`;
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
    <article class="analisis-card">
      <h3 class="analisis-card__title">${escapeHtml(titulo)}</h3>
      ${subtitulo ? `<p class="analisis-card__sub">${escapeHtml(subtitulo)}</p>` : ""}
      ${leyenda ? `<p class="bar-legend"><span class="bar-legend__item"><i class="bar-legend__dot"></i>Se puede jugar</span><span class="bar-legend__item"><i class="bar-legend__dot bar-legend__dot--ideal"></i>Ideal</span></p>` : ""}
      <ul class="bar-list" style="--label-w:${labelW}ch">${rows}</ul>
      ${resto.length ? `<details class="bar-more"><summary>Ver ${resto.length} más</summary><ul class="bar-list" style="--label-w:${labelW}ch">${rowHtml(resto, filas[visibles - 1].grupo)}</ul><button type="button" class="bar-more__menos">Ver menos</button></details>` : ""}
      ${nota ? `<p class="analisis-card__note">${nota}</p>` : ""}
      ${ayuda ? `<details class="analisis-card__help"><summary>ℹ️ ¿Qué es cada una?</summary><dl>${ayuda.map(([t, d]) => `<dt>${escapeHtml(t)}</dt><dd>${escapeHtml(d)}</dd>`).join("")}</dl></details>` : ""}
    </article>`;
}

// "Ver menos" va al pie de la lista desplegada: cierra el bloque y deja la card a la vista.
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
      const juegos = conDato.filter((g) => b.match(getValue(g))).map((g) => g.nombre);
      return { label: b.label, valor: juegos.length, juegos };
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

function calidadJugadoresCard(own) {
  const datos = calidadPorJugadores(own);
  if (!datos.some((d) => d.promedio != null)) return "";
  const filas = datos.map((d) => ({
    label: d.label, valor: d.promedio != null ? d.promedio : 0,
    valorTxt: d.promedio != null ? `${d.promedio.toFixed(1)} <small>(${d.juegos.length})</small>` : "–",
    juegos: d.juegos.map((g) => g.nombre),
  }));
  const conDato = datos.filter((d) => d.promedio != null);
  const mejor = conDato.reduce((a, b) => (b.promedio > a.promedio ? b : a));
  const peor = conDato.reduce((a, b) => (b.promedio < a.promedio ? b : a));
  const sin = datos.filter((d) => !d.juegos.length).map((d) => d.label);
  const notas = [
    conDato.length >= 2 && mejor.promedio - peor.promedio >= 0.3
      ? `Tus mejores juegos son para <strong>${mejor.label}</strong> (${mejor.promedio.toFixed(1)}) y los más flojos para <strong>${peor.label}</strong> (${peor.promedio.toFixed(1)}).` : "",
    sin.length ? `Sin ningún juego recomendado para: ${sin.join(", ")}.` : "",
  ];
  return barChartHtml({
    titulo: "⭐ Calidad según cantidad de jugadores",
    subtitulo: "Puntaje promedio en BGG de tus juegos que la comunidad recomienda para esa cantidad de gente (entre paréntesis, cuántos son). Un juego cuenta en cada cantidad en la que se recomienda, no solo en la ideal.",
    filas, escala: 10, nota: notas.filter(Boolean).join(" "),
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
    subtitulo: "Cuántos de tus juegos se pueden jugar con esa cantidad de gente y, de esos, cuántos son ideales según la comunidad de BGG. Un juego puede tener más de una cantidad ideal, así que cuenta en cada una.",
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
    const juegos = conAnio.filter((g) => clave(g.anio) === k).map((g) => g.nombre);
    const ini = LUSTRO_DESDE + k * 5;
    filas.push({ label: k < 0 ? `Antes de ${LUSTRO_DESDE}` : `${ini}–${ini + 4}`, valor: juegos.length, juegos });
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

// Un tema (mecánicas, jugadores...) con sus bloques; sin bloques no se dibuja.
function grupoRec(titulo, bloques) {
  const con = bloques.filter(Boolean);
  if (!con.length) return null;
  return { juegos: con.flatMap((b) => b.juegos), html: `<section class="rec-bloque"><h4 class="rec-bloque__title">${titulo}</h4>${con.map((b) => b.html).join("")}</section>` };
}

// Perfil de gustos a partir de TUS puntajes (juegos que tenés o tuviste y puntuaste). Cada juego puntuado "vota" con su
// diferencia contra tu promedio: las mecánicas, la complejidad y la duración parecidas a las de lo que puntuás alto
// suman, y las de lo que puntuás bajo restan. Devuelve una función afinidad(g) en puntos de puntaje (cerca de 0 si
// no hay datos), o null si puntuaste menos de 6 juegos: ahí se recomienda solo por el puntaje de BGG.
function perfilGustos(games) {
  const pts = games.filter((g) => esMio(g) && g.mi_puntaje != null);
  if (pts.length < 6) return null;
  const media = pts.reduce((a, g) => a + g.mi_puntaje, 0) / pts.length;
  const w = (g) => g.mi_puntaje - media;
  const kernel = (d, ancho) => Math.exp(-((d / ancho) ** 2));
  // Promedio ponderado con un "voto neutro" extra, para que pocos datos no den afinidades exageradas.
  const suavizado = (num, den) => num / (den + 1);
  const mecs = new Map();
  pts.forEach((g) => (g.mecs || []).forEach((i) => { const m = mecs.get(i) || { num: 0, den: 0 }; m.num += w(g); m.den += 1; mecs.set(i, m); }));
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
  // Mecánicas que te gustan menos que el resto: al menos 2 juegos con esa mecánica y, en promedio, 1 punto o más por
  // debajo de tu puntaje medio. Los juegos que las tienen no se recomiendan.
  f.evitadas = new Set([...mecs].filter(([, m]) => m.den >= 2 && m.num / m.den <= -1).map(([i]) => i));
  return f;
}

// Calidad según BGG: el promedio de la comunidad corregido por cantidad de votos (como el "geek rating" de BGG: suma
// 100 votos de 5,5), para que un 8,0 con 1.200 votos no valga lo mismo que un 8,0 con 60.000.
const calidadBgg = (g) => (g.reviews_bgg * g.puntaje_bgg + 100 * 5.5) / (g.reviews_bgg + 100);

// Rating que se espera que le pongas a un juego: parte del puntaje de BGG (lo único que hay si no puntuaste nada) y lo
// corrige con tus puntajes. Cada juego que puntuaste "vota" según cuánto se parece (mecánicas, complejidad, duración)
// y cuánto te gustó respecto de lo que BGG esperaría; el voto pesa más cuanto más parecido es y cuantos más
// parecidos hay (con pocos datos el ajuste es chico). Devuelve { p, adj, vecino }: rating esperado, ajuste personal
// y el juego tuyo más parecido que puntuaste bien.
function prediccionRating(games) {
  const sin = (g) => ({ p: calidadBgg(g), adj: 0, vecino: null });
  const puntuados = games.filter((g) => esMio(g) && g.mi_puntaje != null && g.puntaje_bgg != null);
  if (puntuados.length < 3) return sin;
  const difs = puntuados.map((g) => g.mi_puntaje - g.puntaje_bgg);
  const mediaDif = difs.reduce((a, d) => a + d, 0) / difs.length; // si puntuás todo más alto que BGG, eso no es "gusto"
  const res = new Map(puntuados.map((g, i) => [g.bgg_id, difs[i] - mediaDif]));
  const k = (d, ancho) => Math.exp(-((d / ancho) ** 2));
  const similitud = (a, b) => {
    let v = 0, w = 0;
    if (a.mecs && a.mecs.length && b.mecs && b.mecs.length) {
      const comunes = a.mecs.filter((i) => b.mecs.includes(i)).length;
      v += 0.5 * comunes / new Set([...a.mecs, ...b.mecs]).size; w += 0.5;
    }
    if (a.complejidad != null && b.complejidad != null) { v += 0.3 * k(a.complejidad - b.complejidad, 0.7); w += 0.3; }
    if (a.duracion > 0 && b.duracion > 0) { v += 0.2 * k(Math.log(a.duracion / b.duracion), 0.6); w += 0.2; }
    return w ? v / w : 0;
  };
  return (g) => {
    const vecinos = puntuados.filter((h) => h.bgg_id !== g.bgg_id).map((h) => ({ h, s: similitud(g, h) }))
      .filter((x) => x.s >= 0.2).sort((a, b) => b.s - a.s).slice(0, 6);
    const S = vecinos.reduce((a, x) => a + x.s, 0);
    const adj = vecinos.reduce((a, x) => a + x.s * res.get(x.h.bgg_id), 0) / (S + 1.2);
    const mejor = vecinos.filter((x) => x.s >= 0.35 && res.get(x.h.bgg_id) >= 0.5).sort((a, b) => b.s * res.get(b.h.bgg_id) - a.s * res.get(a.h.bgg_id))[0];
    return { p: calidadBgg(g) + adj, adj, vecino: mejor ? { nombre: mejor.h.nombre, rating: mejor.h.mi_puntaje } : null };
  };
}

// Cada tema separa lo que ya tenés (más de lo que te gusta o te queda cómodo) de lo que te falta. Un juego se
// recomienda una sola vez en todo el análisis: los temas más específicos eligen primero.
function recomendacionesCards(own, games) {
  if (own.length < 3) return [];
  const afinidad = perfilGustos(games);
  let cand = games.filter((g) => !esMio(g) && !ES_EXPANSION.test(g.nombre) && g.reviews_bgg >= 1000 && g.puntaje_bgg != null
    && !(afinidad && (g.mecs || []).some((i) => afinidad.evitadas.has(i))));
  // Orden de las recomendaciones: por el rating esperado (BGG ajustado con tus puntajes).
  // Rating esperado de cada juego (BGG corregido por tus puntajes; solo BGG si puntuaste menos de 3).
  const prediccion = prediccionRating(games);
  const cache = new Map();
  const P = (g) => { if (!cache.has(g.bgg_id)) cache.set(g.bgg_id, prediccion(g)); return cache.get(g.bgg_id); };
  const rank = (g) => P(g).p;
  const porPuntaje = (arr) => arr.sort((a, b) => rank(b.g) - rank(a.g));
  const usados = new Set();
  const conMec = own.filter((g) => g.mecs && g.mecs.length);
  const tenidas = new Set(conMec.flatMap((g) => g.mecs));
  const faltanMec = MECANICAS_VOCAB.map((label, i) => ({ label, i })).filter((m) => !tenidas.has(m.i));
  const aportaMec = (g) => (g.mecs ? faltanMec.filter((m) => g.mecs.includes(m.i)).length : 0);

  // Los huecos y rangos de tu ludoteca, que usa tanto el top combinado como los bloques por tema.
  const idealDe = (g, n) => { const r = jugBestRange(g); return r && n >= r[0] && n <= r[1]; };
  const sinIdeal = [1, 2, 3, 4, 5, 6].filter((n) => !own.some((g) => idealDe(g, n)));
  const sinCoop = (() => { const m = new Set(own.map((g) => g.modo).filter(Boolean)); return m.size > 0 && ![...m].some((x) => /^Cooperativo/.test(x)); })();
  const rango = (getValue, margen) => {
    const v = own.map(getValue).filter((x) => x != null);
    return v.length >= 3 ? { lo: Math.min(...v), hi: Math.max(...v), min: margen.menos(Math.min(...v)), max: margen.mas(Math.max(...v)), v } : null;
  };
  const rCompl = rango((g) => g.complejidad, { menos: (lo) => lo - 0.7, mas: (hi) => hi + 0.7 });
  const rDur = rango((g) => g.duracion, { menos: (lo) => lo * 0.5, mas: (hi) => hi * 1.5 });
  const huecoEn = (buckets, r, getValue, g) => {
    const x = getValue(g);
    if (!r || x == null) return null;
    const b = buckets.find((k) => k.match(x));
    return b && !r.v.some((y) => b.match(y)) ? b : null;
  };
  const fueraDeRango = (g) => (rCompl && g.complejidad != null && (g.complejidad < rCompl.min || g.complejidad > rCompl.max))
    || (rDur && g.duracion != null && (g.duracion < rDur.min || g.duracion > rDur.max));

  // Filtro general: antes de pensar en qué hueco cubre, un juego tiene que encajar con tu ludoteca. Se descartan los que
  // quedan lejos de tu complejidad o duración, los que no se pueden jugar con las cantidades de gente que más usás y los
  // que tienen un rating esperado menor a 7,2 (BGG ajustado por tus puntajes: lo que se parece a lo que puntuaste bajo
  // baja). Prefiero pocos y buenos.
  const tipicos = [1, 2, 3, 4, 5, 6, 7, 8].filter((n) => own.filter((g) => g.jug_min != null && g.jug_max != null && n >= g.jug_min && n <= g.jug_max).length >= own.length * 0.5);
  const sirvePara = (g) => !tipicos.length || g.jug_min == null || g.jug_max == null || tipicos.some((n) => n >= g.jug_min && n <= g.jug_max);
  const encaja = (g) => P(g).p >= 7.2 && !fueraDeRango(g) && sirvePara(g);
  cand = cand.filter(encaja);

  // Top combinado: parte del rating esperado (BGG + tus puntajes) y suma un bono chico por cada hueco que cubre, que
  // sirve para desempatar entre juegos igual de buenos, no para subir uno mediocre. Elige primero, así el resto no los repite.
  const puntuar = (g) => {
    const pr = P(g);
    const motivos = [];
    if (pr.vecino) motivos.push(`parecido a ${pr.vecino.nombre}, que puntuaste ${pr.vecino.rating}`);
    let bono = 0, huecos = 0;
    const ns = sinIdeal.filter((n) => idealDe(g, n));
    if (ns.length) { bono += Math.min(0.8, 0.4 * ns.length); huecos++; motivos.push(`ideal para ${ns.join(", ")} ${ns.length === 1 && ns[0] === 1 ? "jugador" : "jugadores"}, que no cubrís`); }
    if (sinCoop && /^Cooperativo/.test(g.modo || "")) { bono += 0.5; huecos++; motivos.push("cooperativo, que no tenés"); }
    const nuevas = faltanMec.filter((m) => g.mecs && g.mecs.includes(m.i));
    if (nuevas.length) { bono += Math.min(0.6, 0.2 * nuevas.length); huecos++; motivos.push(`mecánicas nuevas: ${nuevas.slice(0, 2).map((m) => m.label).join(", ")}`); }
    const bc = huecoEn(BUCKETS_COMPLEJIDAD, rCompl, (x) => x.complejidad, g);
    if (bc) { bono += 0.3; huecos++; motivos.push(`franja de complejidad que no tenés (${bc.label.toLowerCase()})`); }
    const bd = huecoEn(BUCKETS_DURACION, rDur, (x) => x.duracion, g);
    if (bd) { bono += 0.3; huecos++; motivos.push(`franja de duración que no tenés (${bd.label.toLowerCase()})`); }
    return { g, pts: pr.p + bono, huecos, adj: pr.adj, motivo: motivos.map(escapeHtml).join(" · ") };
  };
  // Al top solo entran los que cubren algún hueco y a los que tus puntajes no les restan.
  const mejores5 = cand.map(puntuar).filter((c) => c.huecos > 0 && c.adj >= -0.15).sort((a, b) => b.pts - a.pts);
  const conPuntajes = games.filter((g) => esMio(g) && g.mi_puntaje != null).length >= 3;
  const topCombinado = bloqueRec("⭐ Tus 5 mejores recomendaciones", conPuntajes
    ? "Juegos bien puntuados en BGG, ajustados según cuánto se parecen a lo que puntuaste alto o bajo, que encajan con tu complejidad, duración y cantidad de gente, y que además cubren algún hueco. Si no hay 5 buenos, ves menos."
    : "Juegos bien puntuados en BGG que encajan con tu complejidad, duración y cantidad de gente, y que además cubren algún hueco. Si puntuás tus juegos (al menos 3), se ajustan a tus gustos. Si no hay 5 buenos, ves menos.", mejores5, usados, 5);

  // Cooperativo y jugadores (los huecos más concretos).
  let coop = null;
  if (sinCoop) {
    coop = bloqueRec("🤝 Tu primer cooperativo", "No tenés ningún juego cooperativo.", porPuntaje(cand.filter((g) => /^Cooperativo/.test(g.modo || "")).map((g) => ({ g }))), usados);
  }
  let jug = null;
  if (sinIdeal.length && sinIdeal.length < 6) {
    const items = porPuntaje(cand.map((g) => ({ g, ns: sinIdeal.filter((n) => idealDe(g, n)) })).filter((c) => c.ns.length)
      .map((c) => ({ g: c.g, motivo: `Ideal para ${c.ns.join(", ")} ${c.ns.length === 1 && c.ns[0] === 1 ? "jugador" : "jugadores"}` })));
    jug = bloqueRec("Las cantidades que no cubrís", `Ningún juego tuyo es ideal para <strong>${sinIdeal.join(", ")}</strong> jugadores.`, items, usados);
  }

  // Mecánicas: las que te faltan (primero, son más escasas) y las que más te gustan.
  let mecFalta = null, mecGusto = null;
  if (faltanMec.length) {
    const items = cand.filter((g) => aportaMec(g)).map((g) => ({ g, n: aportaMec(g), motivo: `Trae ${faltanMec.filter((m) => g.mecs.includes(m.i)).map((m) => escapeHtml(m.label)).join(" + ")}` }))
      .sort((a, b) => b.n - a.n || rank(b.g) - rank(a.g));
    mecFalta = bloqueRec("Mecánicas que todavía no tenés", `Te faltan ${faltanMec.length} de ${MECANICAS_VOCAB.length}.`, items, usados);
  }
  const puntuados = games.filter((g) => esMio(g) && g.mi_puntaje != null && g.mecs && g.mecs.length);
  if (puntuados.length >= 6) {
    const top = MECANICAS_VOCAB.map((label, i) => {
      const j = puntuados.filter((g) => g.mecs.includes(i));
      return { i, label, prom: j.length ? j.reduce((a, g) => a + g.mi_puntaje, 0) / j.length : null, n: j.length };
    }).filter((m) => m.n >= 2).sort((a, b) => b.prom - a.prom || b.n - a.n).slice(0, 3);
    if (top.length >= 2) {
      const items = cand.filter((g) => g.mecs).map((g) => ({ g, co: top.filter((m) => g.mecs.includes(m.i)) })).filter((c) => c.co.length >= 2)
        .sort((a, b) => b.co.length - a.co.length || rank(b.g) - rank(a.g))
        .map((c) => ({ g: c.g, motivo: c.co.map((m) => escapeHtml(m.label)).join(" + ") }));
      mecGusto = bloqueRec("Más de lo que te gusta", `Tus mecánicas favoritas: <strong>${top.map((m) => escapeHtml(m.label)).join(", ")}</strong>.`, items, usados);
    }
  }

  // Complejidad y duración: una opción dentro de lo que ya tenés (la franja más común, con mecánicas nuevas) y otra
  // en una franja vacía pero cerca de tu rango, para que el salto no sea grande.
  const escala = (titulo, buckets, getValue, margen, unidad) => {
    const valores = own.map(getValue).filter((v) => v != null);
    if (valores.length < 3) return null;
    const lo = Math.min(...valores), hi = Math.max(...valores);
    const dentro = (g) => getValue(g) != null && getValue(g) >= margen.menos(lo) && getValue(g) <= margen.mas(hi);
    const cuenta = buckets.map((b) => ({ b, n: valores.filter((v) => b.match(v)).length }));
    const comun = cuenta.sort((a, b) => b.n - a.n)[0].b;
    const vacios = buckets.filter((b) => !valores.some((v) => b.match(v)));
    const tengo = bloqueRec(`En lo que ya tenés (${escapeHtml(comun.label.toLowerCase())})`, `Es la franja que más repetís; estos suman algo distinto.`,
      cand.filter((g) => getValue(g) != null && comun.match(getValue(g))).map((g) => ({ g, n: aportaMec(g) })).sort((a, b) => b.n - a.n || rank(b.g) - rank(a.g))
        .map(({ g }) => ({ g, motivo: aportaMec(g) ? `Trae ${faltanMec.filter((m) => g.mecs.includes(m.i)).slice(0, 2).map((m) => escapeHtml(m.label)).join(" + ")}` : "" })), usados);
    const falta = vacios.length ? bloqueRec(`Lo que no tenés`, `Franjas vacías: <strong>${vacios.map((b) => escapeHtml(b.label.toLowerCase())).join(", ")}</strong>. Solo cerca de tu rango (${unidad(lo)} a ${unidad(hi)}).`,
      porPuntaje(cand.filter((g) => dentro(g) && vacios.some((b) => b.match(getValue(g)))).map((g) => ({ g, motivo: escapeHtml(buckets.find((b) => b.match(getValue(g))).label) }))), usados) : null;
    return grupoRec(titulo, [tengo, falta]);
  };
  const compl = escala("⚙️ Complejidad", BUCKETS_COMPLEJIDAD, (g) => g.complejidad, { menos: (lo) => lo - 0.7, mas: (hi) => hi + 0.7 }, (v) => v.toFixed(1));
  const dur = escala("⏱ Duración", BUCKETS_DURACION, (g) => g.duracion, { menos: (lo) => lo * 0.5, mas: (hi) => hi * 1.5 }, (v) => `${Math.round(v)} min`);

  const porTema = [
    grupoRec("🧩 Mecánicas", [mecGusto, mecFalta]),
    grupoRec("👥 Jugadores y modo de juego", [jug, coop]),
    compl,
    dur,
  ].filter(Boolean);
  const res = [];
  if (topCombinado) res.push({ juegos: topCombinado.juegos, html: `<section class="rec-bloque">${topCombinado.html}</section>` });
  if (porTema.length) res.push({ juegos: porTema.flatMap((g) => g.juegos), html: `<details class="rec-mas"><summary>Ver más recomendaciones</summary>${porTema.map((g) => g.html).join("")}</details>` });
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
  conDato.forEach((g) => getNombres(g).forEach((n) => mapa.set(n, [...(mapa.get(n) || []), g.nombre])));
  const filas = [...mapa].map(([label, juegos]) => ({ label, valor: juegos.length, juegos, enlace: enlace ? enlace(label) : null }))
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
  const filas = [...conteo].map(([label, valor]) => ({ label: modoLabel(label), valor, juegos: own.filter((g) => g.modo === label).map((g) => g.nombre) })).sort((a, b) => b.valor - a.valor);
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
    const juegos = conMecanicas.filter((g) => g.mecs.includes(i)).map((g) => g.nombre);
    return { label, grupo: MECANICAS_GRUPOS[i], valor: juegos.length, hint: MECANICAS_HINT[label], juegos };
  }).sort((a, b) => orden.indexOf(a.grupo) - orden.indexOf(b.grupo) || b.valor - a.valor || a.label.localeCompare(b.label, "es"));
  // Todas las mecánicas, agrupadas por categoría; las que no tenés quedan en cero.
  return barChartHtml({
    visibles: 12,
    titulo: "🧩 Mecánicas",
    subtitulo: `Sobre ${pluralJuegos(conMecanicas.length)} con mecánicas cargadas en BGG`,
    filas,
    ayuda: filas.filter((f) => f.hint).map((f) => [f.label, f.hint]),
  });
}

// Qué te gusta más: promedio de tu puntaje por mecánica, con lo que tenés o tuviste y puntuaste.
function gustosCard(games) {
  const puntuados = games.filter((g) => (g.estado === "Own" || g.estado === "Prev. owned") && g.mi_puntaje != null && g.mecs && g.mecs.length);
  if (puntuados.length < 6) return "";
  const media = puntuados.reduce((a, g) => a + g.mi_puntaje, 0) / puntuados.length;
  const filas = MECANICAS_VOCAB.map((label, i) => {
    const juegos = puntuados.filter((g) => g.mecs.includes(i));
    const prom = juegos.length ? juegos.reduce((a, g) => a + g.mi_puntaje, 0) / juegos.length : null;
    return { label, prom, juegos };
  }).filter((f) => f.juegos.length >= 2)
    .sort((a, b) => b.prom - a.prom || b.juegos.length - a.juegos.length)
    .map((f) => ({ label: f.label, valor: f.prom, valorTxt: `${f.prom.toFixed(1)} <small>(${f.juegos.length})</small>`, hint: `${f.label}: ${f.prom.toFixed(1)} de promedio en ${pluralJuegos(f.juegos.length)}`, juegos: f.juegos.map((g) => g.nombre) }));
  if (filas.length < 3) return "";
  const visibles = Math.min(6, filas.length);
  return barChartHtml({
    titulo: "❤️ Qué mecánicas te gustan más",
    subtitulo: `Tu puntaje promedio en los juegos que tenés o tuviste con cada mecánica (entre paréntesis, cuántos; mínimo 2). Tu promedio general es ${media.toFixed(1)}.`,
    filas, visibles, escala: 10,
    nota: `Las que más puntuás: <strong>${filas.slice(0, 3).map((f) => escapeHtml(f.label)).join(", ")}</strong>.`,
  });
}

// Tu puntaje contra el promedio de BGG, solo para lo que tenés o tuviste y puntuaste.
function puntajeCard(games) {
  const puntuados = games.filter((g) => (g.estado === "Own" || g.estado === "Prev. owned") && g.mi_puntaje != null && g.puntaje_bgg != null)
    .map((g) => ({ g, diff: g.mi_puntaje - g.puntaje_bgg }));
  if (puntuados.length < 3) return "";
  const promedio = puntuados.reduce((acc, p) => acc + p.diff, 0) / puntuados.length;
  const fmtDif = (d) => `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d).toFixed(1)}`;
  const filas = (items) => items.map((p) =>
    `<tr><td class="puntaje-tabla__juego">${escapeHtml(p.g.nombre)}</td><td>${p.g.mi_puntaje}</td><td>${p.g.puntaje_bgg.toFixed(1)}</td><td class="puntaje-tabla__dif puntaje-tabla__dif--${p.diff > 0 ? "up" : "down"}">${fmtDif(p.diff)}</td></tr>`).join("");
  const grupo = (titulo, items) => items.length ? `<tbody><tr class="puntaje-tabla__grupo"><th colspan="4">${titulo}</th></tr>${filas(items)}</tbody>` : "";
  const arriba = [...puntuados].filter((p) => p.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 3);
  // Los más bajos, del menos negativo (cerca de 0) al más extremo, que queda al final de la tabla.
  const abajo = [...puntuados].filter((p) => p.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 3).reverse();
  const resumen = Math.abs(promedio) < 0.25
    ? "Puntuás parecido a BGG."
    : `Puntuás en promedio <strong>${Math.abs(promedio).toFixed(1)} puntos ${promedio > 0 ? "más alto" : "más bajo"}</strong> que BGG.`;
  return `
    <article class="analisis-card">
      <h3 class="analisis-card__title">⭐ Tu puntaje contra BGG</h3>
      <p class="analisis-card__sub">${resumen} (${pluralJuegos(puntuados.length)} puntuados)</p>
      <table class="puntaje-tabla">
        <thead><tr><th>Juego</th><th>Vos</th><th>BGG</th><th>Dif.</th></tr></thead>
        ${grupo("Los que ponés más alto", arriba)}${grupo("Los que ponés más bajo", abajo)}
      </table>
    </article>`;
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
    ${seccionHtml("👥 Cantidad de jugadores", [own.length ? jugadoresCard(own) : "", own.length ? calidadJugadoresCard(own) : ""])}
    ${seccionHtml("🧩 Mecánicas y tipo de juego", [own.length ? modoCard(own) : "", own.length ? mecanicasCard(own) : "", gustosCard(games)])}
    ${seccionHtml("⚙️ Complejidad y duración", [
      own.length ? barChartHtml({ titulo: "⚙️ Complejidad", subtitulo: "Peso del juego según BGG, de 1 a 5", filas: complejidad.filas, nota: notaSinDato(complejidad.sinDato) }) : "",
      own.length ? barChartHtml({ titulo: "⏱ Duración", filas: duracion.filas, nota: notaSinDato(duracion.sinDato) }) : "",
    ])}
    ${seccionHtml("📈 Popularidad", [rankingCard(own), reviewsCard(own, games)])}
    ${seccionHtml("✍️ Editoriales y diseñadores", [
      personasCard(own, "🏢 Editoriales", "Quién publica tus juegos, con las que se repiten primero. Tocá una para ver cuáles son.", nombresEditorial,
        (n) => ({ href: `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgamepublisher&q=${encodeURIComponent(n)}`, texto: `Más juegos de ${n} en BGG ↗` })),
      personasCard(own, "🎨 Diseñadores", "Quién ideó tus juegos (no el arte), con los que se repiten primero. Tocá uno para ver cuáles son.", nombresDisenadores,
        (n) => ({ href: `https://boardgamegeek.com/geeksearch.php?action=search&objecttype=boardgamedesigner&q=${encodeURIComponent(n)}`, texto: `Más juegos de ${n} en BGG ↗` })),
    ])}
    ${seccionHtml("📅 Época", [own.length ? epocaCard(own) : ""])}
    ${seccionHtml("⭐ Tus puntajes", [puntajeCard(games)])}`),
    parteHtml(2, "Recomendaciones", "Qué te falta y juegos del catálogo para cubrirlo.", recomendacionesSeccion(own, recs)),
    ])}
  `;

  // Las mecánicas salen de la ficha: se piden una vez y se vuelve a dibujar.
  hydrate([...games.filter((g) => g.estado === "Own" || g.estado === "Prev. owned"), ...recs.flatMap((r) => r.juegos)]).then((n) => { if (n) renderAnalisis(container, games); });
}
