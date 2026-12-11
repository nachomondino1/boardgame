"""Medidas y peso de la caja de cada juego, crudos, desde BGG (xmlapi2/thing con `versions=1`).

BGG guarda `width`, `length`, `depth` (pulgadas) y `weight` (libras) por EDICIÓN, cargados por la comunidad;
un mismo juego puede tener decenas de ediciones con cajas distintas. Acá se guardan todas las que traen algún
dato, tal cual (en esas unidades y con esos nombres); elegir qué valor usar (mediana) y pasar a cm/kg es de
construct_data.py.

Va aparte de refresh_bgg_data.py porque el dato casi no cambia (una caja no cambia de tamaño) y el pedido es
pesado: alcanza con traer cada juego una vez. Por defecto trae los `--top` mejor rankeados más todos los de tu
colección de BGG, y salta los que ya están en el archivo; `--refresh` los vuelve a pedir. Corta y retoma sin
perder lo hecho (agrega al archivo cada lote).

Uso:
    python3 01_data_understanding/collect_initial_data/bgg/collect_bgg_cajas.py [--top 5000 | --todos] [--refresh] [--limit N]

Salida: data/01_data_understanding/bgg_cajas.jsonl, una fila por juego:
    {"bgg_id", "fecha_actualizacion", "versiones": [{"width", "length", "depth", "weight"}, ...]}
(`versiones` vacío si BGG no tiene ninguna edición con medidas; así no se vuelve a pedir en cada corrida.)
"""
import argparse
import json
import time
import xml.etree.ElementTree as ET
from datetime import date

import bgg_common as c

CAJAS_PATH = c.ROOT / "data" / "01_data_understanding" / "bgg_cajas.jsonl"
LOTE = 10  # ids por pedido: con versiones cada juego pesa mucho más que en el pedido normal
CAMPOS = ("width", "length", "depth", "weight")


def cargar():
    if not CAJAS_PATH.exists():
        return {}
    with CAJAS_PATH.open(encoding="utf-8") as f:
        return {r["bgg_id"]: r for r in (json.loads(l) for l in f if l.strip())}


def ids_a_traer(top):
    """Los `top` mejor rankeados + tu colección; con top=None, todos los juegos de bgg_data.jsonl (también sin ranking)."""
    por_ranking = []
    with c.BGG_DATA_PATH.open(encoding="utf-8") as f:
        for linea in f:
            r = json.loads(linea)
            try:
                por_ranking.append((int(r.get("Board Game Rank")), r["bgg_id"]))
            except (TypeError, ValueError):
                por_ranking.append((10**9, r["bgg_id"]))  # sin ranking: al final
    ids = [i for _, i in sorted(por_ranking)[:top]]
    ids += [r["bgg_id"] for r in c.load_collection()]
    return list(dict.fromkeys(ids))


def versiones_de(item):
    out = []
    for v in item.findall("versions/item"):
        fila = {}
        for campo in CAMPOS:
            el = v.find(campo)
            try:
                n = float(el.get("value")) if el is not None else 0
            except (TypeError, ValueError):
                n = 0
            fila[campo] = n
        if any(fila.values()):
            out.append(fila)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--top", type=int, default=5000)
    ap.add_argument("--todos", action="store_true", help="todo el catálogo, no solo el top (unas 3 horas la primera vez)")
    ap.add_argument("--refresh", action="store_true", help="volver a pedir también los que ya están")
    ap.add_argument("--limit", type=int, help="máximo de juegos a pedir en esta corrida")
    args = ap.parse_args()

    hechos = cargar()
    pendientes = [i for i in ids_a_traer(None if args.todos else args.top) if args.refresh or i not in hechos]
    if args.limit:
        pendientes = pendientes[: args.limit]
    print(f"{len(pendientes)} juegos para pedir ({len(hechos)} ya estaban)")
    CAJAS_PATH.parent.mkdir(parents=True, exist_ok=True)
    hoy = date.today().isoformat()
    inicio = time.time()
    for s in range(0, len(pendientes), LOTE):
        if s:
            time.sleep(c.CRAWL_DELAY_SECONDS)
        lote = pendientes[s:s + LOTE]
        xml = c.http_get(f"{c.API_URL}?id={','.join(lote)}&versions=1", authorized=True)
        items = {it.get("id"): it for it in ET.fromstring(xml).findall("item")}
        for i in lote:
            if i in items:  # un id que BGG no devuelve no se anota: se vuelve a intentar la próxima
                hechos[i] = {"bgg_id": i, "fecha_actualizacion": hoy, "versiones": versiones_de(items[i])}
        CAJAS_PATH.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in hechos.values()) + "\n", encoding="utf-8")
        print(f"  {min(s + LOTE, len(pendientes))}/{len(pendientes)} ({int(time.time() - inicio)} s)", flush=True)
    con = sum(1 for r in hechos.values() if r["versiones"])
    print(f"OK: {len(hechos)} juegos en {CAJAS_PATH}, {con} con medidas o peso")


if __name__ == "__main__":
    main()
