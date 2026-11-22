"""Outputs common to all backends (spec stage 10): assembly map, glaze map, bill of materials.

- Assembly map at 1:1 scale, mirrored by default because tiles are laid
  face-down on it. A multi-page PDF tiles the map across sheets with overlap,
  alignment crosses every 50 mm and a 100 mm scale bar on each page; page 1
  is an overview with the page grid. A single-sheet SVG is written too.
- Glaze map: piece → glaze as CSV, plus a front-view color SVG.
- Bill of materials: pieces, spares, tiles and area per glaze; wet clay; and,
  if a cutter set is given, cutters, plates, plastic and a rough print time.
"""

from __future__ import annotations

import csv
import io
import math
from dataclasses import dataclass
from html import escape
from pathlib import Path

import numpy as np
import shapely
import shapely.affinity
from shapely.ops import polylabel

from . import __version__, canonical
from .cutters import piece_polygon
from .issues import Issue, warning
from .models.config import ClayCalibration, GlazeLibrary, PrinterProfile
from .models.pieces import PieceFile
from .models.project import Project
from .preview import fallback_color

PAPER_MM = {"letter": (215.9, 279.4), "a4": (210.0, 297.0)}
PAGE_MARGIN_MM = 10.0
HEADER_MM = 12.0
OVERLAP_MM = 10.0
CROSS_STEP_MM = 50.0
PLA_G_PER_CM3 = 1.24
PRINT_OVERHEAD = 1.3  # travel, retraction, first layers


# --------------------------------------------------------------------------
# Glazes
# --------------------------------------------------------------------------


@dataclass
class GlazeInfo:
    id: str
    name: str
    code: str
    hex: str | None


def glaze_info(glazes: GlazeLibrary | None, glaze_id: str, clay_body: str) -> GlazeInfo:
    g = glazes.get(glaze_id) if glazes else None
    if g is None:
        return GlazeInfo(glaze_id, glaze_id.removeprefix("glaze:"), glaze_id.removeprefix("glaze:"), None)
    fc = g.fired_color_for(clay_body)
    name = " ".join(x for x in (g.brand, g.product_name or g.product_code) if x)
    return GlazeInfo(glaze_id, name, g.product_code, fc.hex if fc else None)


def _tint(hex_color: str, amount: float = 0.65) -> tuple[float, float, float]:
    r, g, b = (int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(c + (1 - c) * amount for c in (r, g, b))


# --------------------------------------------------------------------------
# Bill of materials
# --------------------------------------------------------------------------


def _stl_volume(path: Path) -> float:
    from .mesh import read_stl

    v = read_stl(path).astype(np.float64)
    return float(np.einsum("ij,ij->i", v[:, 0], np.cross(v[:, 1], v[:, 2])).sum() / 6)


def bill_of_materials(
    pf: PieceFile,
    project: Project,
    glazes: GlazeLibrary | None,
    clay: ClayCalibration | None,
    cutter_manifest: dict | None = None,
    cutter_dir: Path | None = None,
    printer: PrinterProfile | None = None,
) -> tuple[dict, list[Issue]]:
    issues: list[Issue] = []
    if all(p.risk is None for p in pf.pieces):
        issues.append(warning("bom", "no risk scores in the piece file, so no spares are counted; run `opus check --write` first"))
    by: dict[str, dict] = {}
    for p in pf.pieces:
        info = glaze_info(glazes, p.glaze, project.clay_body)
        row = by.setdefault(p.glaze, {"glaze": p.glaze, "name": info.name, "code": info.code, "pieces": 0, "spares": 0, "area_mm2": 0.0})
        row["pieces"] += 1
        row["spares"] += len(p.spares)
        row["area_mm2"] += p.area_mm2 * (1 + len(p.spares))
    rows = []
    for gid in sorted(by):
        r = by[gid]
        r["tiles"] = r["pieces"] + r["spares"]
        r["area_m2"] = r["area_mm2"] / 1e6
        rows.append(r)
    pieces = len(pf.pieces)
    spares = sum(len(p.spares) for p in pf.pieces)
    bom = {
        "kind": "bill_of_materials",
        "generator": {"version": __version__},
        "project": project.project_id,
        "pieces": pieces,
        "spares": spares,
        "tiles": pieces + spares,
        "mosaic_area_mm2": sum(p.area_mm2 for p in pf.pieces),
        "glazes": rows,
    }
    if clay is not None:
        kx, ky = clay.scale_factors()
        s_mean = ((clay.shrinkage_x or 0) + (clay.shrinkage_y or 0)) / 2
        wet_t = project.tile_thickness_mm / (1 - s_mean)
        wet_area = sum(p.area_mm2 * (1 + len(p.spares)) for p in pf.pieces) * kx * ky
        bom["clay"] = {
            "body": clay.clay_body,
            "forming": clay.forming,
            "status": clay.status,
            "wet_thickness_mm": wet_t,
            "wet_area_mm2": wet_area,
            "wet_volume_cm3": wet_area * wet_t / 1000,
            "note": "tiles only; add offcut waste for rolled or cut slabs",
        }
        if clay.status == "placeholder":
            issues.append(warning("bom", "clay figures use placeholder shrinkage"))
    if cutter_manifest is not None and cutter_manifest.get("kind") == "cnc_set":
        m = cutter_manifest
        plaster = m["backend"] == "cnc_plaster_mold"
        bom["tooling"] = {
            "backend": m["backend"],
            "machine": m["machine"],
            "unit": "pockets" if plaster else "cut outlines",
            "outlines": len(m["outlines"]),
            "slabs": len(m["slabs"]),
            "slab_mm": m["slab_mm"],
            "depth_mm": m["depth_mm"],
            "bit_mm": m["bit_mm"],
            "cut_length_mm": sum(o["perimeter_mm"] for o in m["outlines"]),
            "machine_minutes_estimate": m["machine_minutes_estimate"],
            "note": ("one pocket per piece, cast once per tile (spares included)" if plaster else "one outline per tile, spares included")
            + ("" if m["machine_minutes_estimate"] is not None else "; no machine time until cut settings are measured"),
        }
        if plaster:
            bom["tooling"]["plaster_removed_cm3"] = sum(o["area_mm2"] for o in m["outlines"]) * m["depth_mm"] / 1000
            bom["tooling"]["casts"] = sum(o["casts"] for o in m["outlines"])
        for ph in m["placeholders"]:
            issues.append(warning("bom", f"tooling: {ph}"))
    elif cutter_manifest is not None:
        vol = 0.0
        if cutter_dir is not None:
            for c in cutter_manifest["cutters"]:
                vol += _stl_volume(cutter_dir / c["file"])
        speed = printer.volumetric_speed_mm3_s if printer else 8.0
        bom["tooling"] = {
            "backend": "print_cutters",
            "printer": cutter_manifest["printer"],
            "cutters": len(cutter_manifest["cutters"]),
            "plates": len(cutter_manifest["plates"]),
            "plastic_cm3": vol / 1000,
            "plastic_g_pla": vol / 1000 * PLA_G_PER_CM3,
            "print_hours_estimate": vol / speed * PRINT_OVERHEAD / 3600,
            "note": "rough: plastic volume / average flow x 1.3; slicer time is the real number",
        }
    return bom, issues


def bom_markdown(bom: dict) -> str:
    out = [f"# Bill of materials — {bom['project']}", ""]
    out.append(f"{bom['pieces']} pieces + {bom['spares']} spares = **{bom['tiles']} tiles**; mosaic area {bom['mosaic_area_mm2'] / 100:.0f} cm².")
    out += ["", "## Glazes (tiles include spares)", "", "| Glaze | Code | Pieces | Spares | Tiles | Area to glaze (cm²) |", "| --- | --- | ---: | ---: | ---: | ---: |"]
    for r in bom["glazes"]:
        out.append(f"| {r['name']} | {r['code']} | {r['pieces']} | {r['spares']} | {r['tiles']} | {r['area_mm2'] / 100:.1f} |")
    if "clay" in bom:
        c = bom["clay"]
        out += ["", "## Clay", "", f"- {c['body']} ({c['forming']}{', placeholder shrinkage' if c['status'] == 'placeholder' else ''})",
                f"- Wet slab {c['wet_thickness_mm']:.2f} mm thick; {c['wet_area_mm2'] / 100:.0f} cm² of tiles, {c['wet_volume_cm3']:.0f} cm³ of clay ({c['note']})"]
    if "tooling" in bom and bom["tooling"]["backend"] != "print_cutters":
        t = bom["tooling"]
        out += ["", "## Tooling", "", f"- {t['outlines']} {t['unit']} on {t['slabs']} slab(s) of {t['slab_mm'][0]:g}×{t['slab_mm'][1]:g} mm for {t['machine']}, {t['depth_mm']:.1f} mm deep with the {t['bit_mm']:g} mm bit",
                f"- {t['cut_length_mm'] / 1000:.2f} m of outline ({t['note']})"]
        if "casts" in t:
            out.append(f"- {t['casts']} casts; about {t['plaster_removed_cm3']:.0f} cm³ of plaster routed out")
        if t["machine_minutes_estimate"] is not None:
            out.append(f"- Roughly {t['machine_minutes_estimate']:.0f} min of machining")
    elif "tooling" in bom:
        t = bom["tooling"]
        out += ["", "## Tooling", "", f"- {t['cutters']} cutters on {t['plates']} plate(s) for {t['printer']}",
                f"- About {t['plastic_cm3']:.0f} cm³ of plastic ({t['plastic_g_pla']:.0f} g PLA), roughly {t['print_hours_estimate']:.1f} h of printing ({t['note']})"]
    return "\n".join(out) + "\n"


# --------------------------------------------------------------------------
# Glaze map
# --------------------------------------------------------------------------


def glaze_map_csv(pf: PieceFile, project: Project, glazes: GlazeLibrary | None) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["piece", "glaze", "name", "code", "fired_hex", "area_mm2", "spares", "risk", "panel", "region"])
    for p in pf.pieces:
        info = glaze_info(glazes, p.glaze, project.clay_body)
        w.writerow([p.id, p.glaze, info.name, info.code, info.hex or "", f"{p.area_mm2:.1f}", " ".join(p.spares),
                    p.risk.level if p.risk else "", p.panel or "", p.region])
    return buf.getvalue()


@dataclass
class _Drawn:
    id: str
    poly: shapely.Polygon
    label_at: tuple[float, float]
    fill: str
    code: str
    room: float  # radius of the largest circle around label_at that stays inside the piece

    def label_size(self, largest: float) -> float:
        """Biggest font size (≤ largest) whose ID fits inside the piece around label_at."""
        width_per_size = 0.62 * len(self.id)  # Helvetica Bold, roughly
        return max(0.8, min(largest, 1.8 * self.room / width_per_size, 0.9 * self.room))


def _drawn(pf: PieceFile, project: Project, glazes, mirror: bool) -> tuple[list[_Drawn], tuple[float, float]]:
    polys = {p.id: piece_polygon(pf, p, 0.05) for p in pf.pieces}
    x0, y0, x1, y1 = shapely.union_all(list(polys.values())).bounds
    W, H = x1 - x0, y1 - y0
    out = []
    for p in pf.pieces:
        g = shapely.affinity.translate(polys[p.id], -x0, -y0)
        if mirror:
            g = shapely.affinity.scale(g, -1, 1, origin=(W / 2, 0))
        info = glaze_info(glazes, p.glaze, project.clay_body)
        rp = polylabel(g, tolerance=0.5) if g.geom_type == "Polygon" else g.representative_point()
        room = g.boundary.distance(rp)
        out.append(_Drawn(p.id, g, (rp.x, rp.y), info.hex or fallback_color(p.glaze), info.code, room))
    return out, (W, H)


def _svg_paths(drawn: list[_Drawn], H: float, tint: bool) -> list[str]:
    out = []
    for d in drawn:
        rings = [d.poly.exterior, *d.poly.interiors]
        path = " ".join("M " + " L ".join(f"{x:.2f} {H - y:.2f}" for x, y in r.coords) + " Z" for r in rings)
        fill = d.fill
        if tint:
            r, g, b = _tint(d.fill)
            fill = f"#{int(r * 255):02x}{int(g * 255):02x}{int(b * 255):02x}"
        out.append(f'<path d="{path}" fill="{fill}" fill-rule="evenodd" stroke="#111" stroke-width="0.3"><title>{d.id}</title></path>')
    return out


def glaze_map_svg(pf: PieceFile, project: Project, glazes) -> str:
    drawn, (W, H) = _drawn(pf, project, glazes, mirror=False)
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:g}mm" height="{H:g}mm" viewBox="0 0 {W:g} {H:g}">',
           f"<title>{escape(project.project_id)} — glaze map (front view)</title>"]
    out += _svg_paths(drawn, H, tint=False)
    out.append('<g font-family="sans-serif" text-anchor="middle" fill="#111" stroke="#fff" stroke-width="0.5" paint-order="stroke">')
    for d in drawn:
        out.append(f'<text x="{d.label_at[0]:.1f}" y="{H - d.label_at[1]:.1f}" font-size="4">{d.id}</text>')
        out.append(f'<text x="{d.label_at[0]:.1f}" y="{H - d.label_at[1] + 4:.1f}" font-size="2.8">{escape(d.code)}</text>')
    out.append("</g></svg>")
    return "\n".join(out) + "\n"


# --------------------------------------------------------------------------
# Assembly map
# --------------------------------------------------------------------------


@dataclass
class TileGrid:
    page_w: float
    page_h: float
    area_w: float  # map area per page
    area_h: float
    cols: int
    rows: int

    @property
    def pages(self) -> int:
        return self.cols * self.rows

    def tile(self, row: int, col: int, H: float) -> tuple[float, float, float, float]:
        """Map rectangle (x0, y0, x1, y1) shown on page (row, col); row 0 is the top of the map."""
        sx, sy = self.area_w - OVERLAP_MM, self.area_h - OVERLAP_MM
        x0 = col * sx
        y1 = H - row * sy
        return (x0, y1 - self.area_h, x0 + self.area_w, y1)


def tile_grid(W: float, H: float, paper: str = "letter") -> TileGrid:
    pw, ph = PAPER_MM[paper]
    best = None
    for page_w, page_h in ((pw, ph), (ph, pw)):
        aw = page_w - 2 * PAGE_MARGIN_MM
        ah = page_h - 2 * PAGE_MARGIN_MM - HEADER_MM
        cols = 1 if W <= aw else math.ceil((W - OVERLAP_MM) / (aw - OVERLAP_MM))
        rows = 1 if H <= ah else math.ceil((H - OVERLAP_MM) / (ah - OVERLAP_MM))
        grid = TileGrid(page_w, page_h, aw, ah, cols, rows)
        if best is None or grid.pages < best.pages:
            best = grid
    return best


def assembly_svg(pf: PieceFile, project: Project, glazes, face_down: bool = True) -> str:
    drawn, (W, H) = _drawn(pf, project, glazes, mirror=face_down)
    view = "face-down (mirrored)" if face_down else "front view"
    out = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:g}mm" height="{H:g}mm" viewBox="0 0 {W:g} {H:g}">',
           f"<title>{escape(project.project_id)} — assembly map, 1:1, {view}</title>"]
    out += _svg_paths(drawn, H, tint=True)
    out.append('<g font-family="sans-serif" text-anchor="middle" fill="#111">')
    for d in drawn:
        out.append(f'<text x="{d.label_at[0]:.1f}" y="{H - d.label_at[1]:.1f}" font-size="3.5">{d.id}</text>')
        out.append(f'<text x="{d.label_at[0]:.1f}" y="{H - d.label_at[1] + 3.5:.1f}" font-size="2.5">{escape(d.code)}</text>')
    out.append("</g></svg>")
    return "\n".join(out) + "\n"


def assembly_pdf(pf: PieceFile, project: Project, glazes, paper: str = "letter", face_down: bool = True) -> tuple[bytes, TileGrid]:
    from reportlab.lib.units import mm
    from reportlab.pdfgen import canvas

    drawn, (W, H) = _drawn(pf, project, glazes, mirror=face_down)
    grid = tile_grid(W, H, paper)
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(grid.page_w * mm, grid.page_h * mm), invariant=1)
    c.setTitle(f"{project.project_id} assembly map")
    c.setAuthor(f"opus-sectile {__version__}")
    view = "FACE-DOWN (mirrored): lay tiles glazed side down" if face_down else "front view"

    def draw_pieces(scale_k: float):
        for d in drawn:
            p = c.beginPath()
            for ring in (d.poly.exterior, *d.poly.interiors):
                cs = list(ring.coords)
                p.moveTo(cs[0][0], cs[0][1])
                for x, y in cs[1:]:
                    p.lineTo(x, y)
                p.close()
            c.setFillColorRGB(*_tint(d.fill))
            c.setStrokeColorRGB(0.07, 0.07, 0.07)
            c.setLineWidth(0.3 / scale_k)
            c.drawPath(p, stroke=1, fill=1, fillMode=1)  # even-odd

    def labels(size: float):
        c.setFillColorRGB(0.05, 0.05, 0.05)
        for d in drawn:
            sz = d.label_size(size)
            c.setFont("Helvetica-Bold", sz)
            c.drawCentredString(d.label_at[0], d.label_at[1], d.id)
            c.setFont("Helvetica", sz * 0.7)
            c.drawCentredString(d.label_at[0], d.label_at[1] - sz, d.code)

    # Page 1: overview with the page grid
    c.saveState()
    c.scale(mm, mm)
    c.setFont("Helvetica-Bold", 5)
    c.drawString(PAGE_MARGIN_MM, grid.page_h - PAGE_MARGIN_MM - 4, f"{project.project_id} — assembly map overview")
    c.setFont("Helvetica", 3.2)
    c.drawString(PAGE_MARGIN_MM, grid.page_h - PAGE_MARGIN_MM - 9,
                 f"{len(drawn)} pieces, {W:.0f} x {H:.0f} mm, {view}. Print pages 2-{grid.pages + 1} at 100% (check the 100 mm bar).")
    avail_w = grid.page_w - 2 * PAGE_MARGIN_MM
    avail_h = grid.page_h - 2 * PAGE_MARGIN_MM - HEADER_MM - 20
    k = min(avail_w / W, avail_h / H)
    c.translate(PAGE_MARGIN_MM + (avail_w - W * k) / 2, PAGE_MARGIN_MM + 20 + (avail_h - H * k) / 2)
    c.scale(k, k)
    draw_pieces(k)
    labels(3.5 / k)
    c.setStrokeColorRGB(0.85, 0.1, 0.1)
    c.setLineWidth(0.4 / k)
    c.setFillColorRGB(0.85, 0.1, 0.1)
    for r in range(grid.rows):
        for col in range(grid.cols):
            x0, y0, x1, y1 = grid.tile(r, col, H)
            x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)  # draw only over the map
            c.rect(x0, y0, x1 - x0, y1 - y0, stroke=1, fill=0)
            c.setFont("Helvetica-Bold", 4.5 / k)
            c.drawString(x0 + 1.5 / k, y1 - 5.5 / k, f"{r + 1}-{col + 1}")
    c.restoreState()
    # legend
    c.saveState()
    c.scale(mm, mm)
    codes = {}
    for d in drawn:
        codes.setdefault(d.code, d.fill)
    x = PAGE_MARGIN_MM
    c.setFont("Helvetica", 3)
    for code, fill in sorted(codes.items()):
        c.setFillColorRGB(*_tint(fill))
        c.setStrokeColorRGB(0, 0, 0)
        c.setLineWidth(0.2)
        c.rect(x, PAGE_MARGIN_MM + 4, 6, 4, stroke=1, fill=1)
        c.setFillColorRGB(0, 0, 0)
        c.drawString(x + 7.5, PAGE_MARGIN_MM + 5, code)
        x += 9 + c.stringWidth(code, "Helvetica", 3)
    c.restoreState()
    c.showPage()

    # Tile pages at 1:1
    for r in range(grid.rows):
        for col in range(grid.cols):
            x0, y0, x1, y1 = grid.tile(r, col, H)
            c.saveState()
            c.scale(mm, mm)
            c.setFillColorRGB(0, 0, 0)
            c.setFont("Helvetica-Bold", 4.5)
            top = grid.page_h - PAGE_MARGIN_MM
            c.drawString(PAGE_MARGIN_MM, top - 4, f"{project.project_id}  page {r + 1}-{col + 1}  (row {r + 1} of {grid.rows}, column {col + 1} of {grid.cols})")
            c.setFont("Helvetica", 3)
            c.drawString(PAGE_MARGIN_MM, top - 8.5, f"1:1, {view}. Overlap {OVERLAP_MM:g} mm; align the grey crosses with the next page.")
            # 100 mm scale bar in the bottom margin, under the map
            bx, by = grid.page_w - PAGE_MARGIN_MM - 100, PAGE_MARGIN_MM / 2
            c.setLineWidth(0.4)
            c.line(bx, by, bx + 100, by)
            for t in (0, 50, 100):
                c.line(bx + t, by - 1.5, bx + t, by + 1.5)
            c.drawRightString(bx - 2, by - 1, "100 mm: measure to check the print scale")
            # map area
            ox, oy = PAGE_MARGIN_MM, PAGE_MARGIN_MM
            clip = c.beginPath()
            clip.rect(ox, oy, grid.area_w, grid.area_h)
            c.clipPath(clip, stroke=0, fill=0)
            c.translate(ox - x0, oy - y0)
            draw_pieces(1.0)
            labels(3.5)
            c.setStrokeColorRGB(0.55, 0.55, 0.55)
            c.setLineWidth(0.25)
            for gx in np.arange(0, W + 1e-6, CROSS_STEP_MM):
                for gy in np.arange(0, H + 1e-6, CROSS_STEP_MM):
                    if x0 - 3 <= gx <= x1 + 3 and y0 - 3 <= gy <= y1 + 3:
                        c.line(gx - 3, gy, gx + 3, gy)
                        c.line(gx, gy - 3, gx, gy + 3)
            c.restoreState()
            c.saveState()
            c.scale(mm, mm)
            c.setDash(1, 1)
            c.setLineWidth(0.2)
            c.setStrokeColorRGB(0.6, 0.6, 0.6)
            c.rect(PAGE_MARGIN_MM, PAGE_MARGIN_MM, grid.area_w, grid.area_h, stroke=1, fill=0)
            c.restoreState()
            c.showPage()
    c.save()
    return buf.getvalue(), grid


# --------------------------------------------------------------------------
# All together
# --------------------------------------------------------------------------


def write_outputs(
    outdir: str | Path,
    pf: PieceFile,
    project: Project,
    glazes: GlazeLibrary | None,
    clay: ClayCalibration | None,
    cutter_manifest: dict | None = None,
    cutter_dir: Path | None = None,
    printer: PrinterProfile | None = None,
    paper: str = "letter",
    face_down: bool = True,
) -> tuple[dict, TileGrid, list[Issue]]:
    outdir = Path(outdir)
    outdir.mkdir(parents=True, exist_ok=True)
    bom, issues = bill_of_materials(pf, project, glazes, clay, cutter_manifest, cutter_dir, printer)
    canonical.write(outdir / "bom.json", bom)
    (outdir / "bom.md").write_bytes(bom_markdown(bom).encode("utf-8"))
    (outdir / "glaze-map.csv").write_bytes(glaze_map_csv(pf, project, glazes).encode("utf-8"))
    (outdir / "glaze-map.svg").write_bytes(glaze_map_svg(pf, project, glazes).encode("utf-8"))
    (outdir / "assembly-map.svg").write_bytes(assembly_svg(pf, project, glazes, face_down).encode("utf-8"))
    pdf, grid = assembly_pdf(pf, project, glazes, paper, face_down)
    (outdir / "assembly-map.pdf").write_bytes(pdf)
    if not any(p.panel for p in pf.pieces):
        issues.append(warning("assembly", "no panels in the piece file yet (stage 6); the map shows pieces only"))
    return bom, grid, issues
