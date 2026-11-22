"""Tools for drawing a design by hand in a vector editor (Inkscape, Illustrator, Affinity).

Opus sectile is designed by drawing the tiles themselves: every closed shape in
the design SVG is one tile in one glaze, and every edge between two shapes is a
seam placed by the maker. This module helps with that:

- `make_template`: an SVG at the exact size of the design area (1 user unit =
  1 mm), with a locked guide layer (the inner outline for shaped panels, a size
  reference for the tile rules, the palette as swatches outside the page) and an
  empty "Tiles" layer to draw on.
- `palette_gpl`: the project's glazes as a GIMP/Inkscape palette file, so the
  maker paints with the exact glaze colors (Inkscape: Swatches panel).
- `check_design`: reads a drawn design the way the pipeline will (each shape its
  own tile), applies every rule, and reports problems by shape id with marks on
  an annotated preview, so they can be found and fixed in the editor.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from xml.sax.saxutils import escape

import shapely

from .check import CheckContext, check_layout
from .frame import build_frame
from .issues import Issue, warning
from .models.common import BACKEND_FORMING
from .models.config import FabricationRules, GlazeLibrary
from .models.planar import PlanarMap
from .models.project import Project
from .planar_map import PlanarOptions, build_planar_map
from .svg_import import load_svg
from .validate import Configs

INK = 'xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"'
GUIDE_STROKE = "#d0007a"


@dataclass
class PaletteEntry:
    glaze: str
    name: str
    hex: str


def palette_entries(project: Project, glazes: GlazeLibrary | None) -> list[PaletteEntry]:
    """The project's palette and border glazes with their measured fired colors (gray if not measured yet)."""
    out, seen = [], set()
    for gid in list(project.palette) + list(project.border.glazes):
        if gid in seen:
            continue
        seen.add(gid)
        g = glazes.get(gid) if glazes else None
        fc = g.fired_color_for(project.clay_body) if g else None
        name = f"{g.brand} {g.product_name or g.product_code} ({g.product_code})" if g else gid
        out.append(PaletteEntry(gid, name, fc.hex if fc else "#999999"))
    return out


def design_area(project: Project, rules: FabricationRules, base: Path | None = None):
    """(width_mm, height_mm, inner outline in design coordinates: mm, y down, origin top-left)."""
    frame = build_frame(project, rules, base)
    x0, y0, x1, y1 = frame.inner.bounds
    w, h = x1 - x0, y1 - y0
    inner = shapely.affinity.affine_transform(frame.inner, [1, 0, 0, -1, -x0, y1])  # y up -> y down
    return w, h, inner, frame


def _svg_path(poly) -> str:
    rings = [poly.exterior, *poly.interiors]
    return " ".join("M " + " L ".join(f"{x:.2f} {y:.2f}" for x, y in list(r.coords)[:-1]) + " Z" for r in rings)


def make_template(project: Project, rules: FabricationRules, glazes: GlazeLibrary | None, base: Path | None = None) -> str:
    w, h, inner, frame = design_area(project, rules, base)
    pal = palette_entries(project, glazes)
    lo, ratio, big, feat = rules.min_piece_width_mm, rules.max_aspect_ratio, rules.max_piece_size_mm, rules.min_feature_width_mm
    sw = max(0.3, w / 1500)  # guide stroke width
    font = max(4.0, min(w, h) / 60)
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" {INK} width="{w:g}mm" height="{h:g}mm" viewBox="0 0 {w:g} {h:g}">',
        f"<title>{escape(project.project_id)} design ({w:g} x {h:g} mm)</title>",
        f'<sodipodi:namedview inkscape:document-units="mm" units="mm" showgrid="false"/>',
        "<!--",
        "  Draw one closed, filled shape per tile on the Tiles layer. Every edge between two shapes is a seam.",
        f"  1 unit = 1 mm. Tiles: at least {lo:g} mm wide, at most {big:g} mm long, never more than {ratio:g} times as long as",
        f"  they are wide (narrow tiles are fine when short). Thin tips down to {feat:g} mm only at the ends of tiles.",
        "  No tile may enclose another (no holes). Fill with the palette colors (palette.gpl, or the swatches right of",
        "  the page); strokes, transparency and anything on the Guides layer are ignored. Shapes later in the file paint",
        "  over earlier ones, and every part of the page must be covered.",
        "-->",
        '<g inkscape:groupmode="layer" inkscape:label="Guides (not tiles)" sodipodi:insensitive="true" data-opus-guide="1">',
    ]
    if project.border.width_mm > 0 or project.border.outer_shape not in ("rectangle", "square"):
        out.append(f'<path d="{_svg_path(inner)}" fill="none" stroke="{GUIDE_STROKE}" stroke-width="{sw:.2f}" stroke-dasharray="{4 * sw:.2f} {2 * sw:.2f}"/>')
        out.append(f'<text x="{2 * sw:.1f}" y="{font * 1.2:.1f}" font-size="{font:.1f}" fill="{GUIDE_STROKE}">design area: shapes outside the dashed outline are clipped</text>')
    # size reference, bottom left inside the page
    x, y = 3 * font, h - 3 * font
    out.append(f'<circle cx="{x + lo / 2:.2f}" cy="{y - lo / 2:.2f}" r="{lo / 2:.2f}" fill="none" stroke="{GUIDE_STROKE}" stroke-width="{sw:.2f}"/>')
    out.append(f'<text x="{x:.1f}" y="{y + font * 1.1:.1f}" font-size="{font * 0.8:.1f}" fill="{GUIDE_STROKE}">min width {lo:g} mm</text>')
    x2 = x + lo + 2 * font
    out.append(f'<rect x="{x2:.2f}" y="{y - lo:.2f}" width="{ratio * lo:.2f}" height="{lo:.2f}" fill="none" stroke="{GUIDE_STROKE}" stroke-width="{sw:.2f}"/>')
    out.append(f'<text x="{x2:.1f}" y="{y + font * 1.1:.1f}" font-size="{font * 0.8:.1f}" fill="{GUIDE_STROKE}">longest narrow tile {ratio * lo:g} x {lo:g} mm</text>')
    x3 = x2 + ratio * lo + 2 * font
    if x3 + big < w and big < h - font * 4:
        out.append(f'<rect x="{x3:.2f}" y="{y - big:.2f}" width="{big:.2f}" height="{big:.2f}" fill="none" stroke="{GUIDE_STROKE}" stroke-width="{sw:.2f}" stroke-dasharray="{3 * sw:.2f} {2 * sw:.2f}"/>')
        out.append(f'<text x="{x3:.1f}" y="{y + font * 1.1:.1f}" font-size="{font * 0.8:.1f}" fill="{GUIDE_STROKE}">largest tile {big:g} mm</text>')
    # palette swatches outside the page, right side (eyedropper source)
    s = max(10.0, min(30.0, h / max(1, len(pal)) * 0.7))
    for i, p in enumerate(pal):
        sy = i * (s + font * 1.8)
        out.append(f'<rect x="{w + 10:.1f}" y="{sy:.1f}" width="{s:.1f}" height="{s:.1f}" fill="{p.hex}" stroke="#333" stroke-width="{sw:.2f}"><title>{escape(p.glaze)}</title></rect>')
        out.append(f'<text x="{w + 14 + s:.1f}" y="{sy + s * 0.6:.1f}" font-size="{font * 0.8:.1f}" fill="#333">{escape(p.name)} {p.hex}</text>')
    out.append("</g>")
    out.append('<g inkscape:groupmode="layer" inkscape:label="Tiles">')
    out.append("</g>")
    out.append("</svg>")
    return "\n".join(out) + "\n"


def palette_gpl(project: Project, glazes: GlazeLibrary | None) -> str:
    """GIMP palette (also read by Inkscape and Krita): one line per glaze with its fired color."""
    lines = ["GIMP Palette", f"Name: {project.project_id} glazes", "Columns: 4", "#"]
    for p in palette_entries(project, glazes):
        r, g, b = (int(p.hex[i : i + 2], 16) for i in (1, 3, 5))
        lines.append(f"{r:3d} {g:3d} {b:3d}\t{p.name} [{p.glaze}]")
    return "\n".join(lines) + "\n"


# --------------------------------------------------------------------------
# Checking a drawn design
# --------------------------------------------------------------------------


@dataclass
class DesignProblem:
    shape: str  # the SVG element id (or the region id when the shape has none)
    rule: str
    message: str
    point: tuple[float, float] | None


@dataclass
class DesignCheck:
    planar: PlanarMap | None
    issues: list[Issue] = field(default_factory=list)
    problems: list[DesignProblem] = field(default_factory=list)
    will_be_cut: list[str] = field(default_factory=list)  # too big or too long: stage 6 cuts these
    tiles: int = 0

    @property
    def ok(self) -> bool:
        return self.planar is not None and not any(i.level == "error" for i in self.issues) and not self.problems


CUT_RULES = {"max_size", "max_aspect"}  # the cutter divides these; the maker may prefer to draw the seams


def check_design(svg_path: Path, project: Project, cfg: Configs, base: Path | None = None) -> DesignCheck:
    """Read a hand-drawn design as tiles (each shape its own tile) and apply every rule."""
    rules = cfg.rules
    frame = build_frame(project, rules, base)
    design = load_svg(svg_path, rules.chord_tolerance_mm)
    fired = {}
    if cfg.glazes is not None:
        for gid in project.palette:
            g = cfg.glazes.get(gid)
            fc = g.fired_color_for(project.clay_body) if g else None
            if fc:
                fired[gid] = fc.lab
    opts = PlanarOptions(rules.min_piece_area_mm2, rules.min_feature_width_mm, rules.min_corner_radius_mm,
                         rules.chord_tolerance_mm, seed=project.seed, pieces_from_shapes=True)
    pm, rep = build_planar_map(design, project.palette, fired, opts, frame if project.border.width_mm > 0 else None)
    res = DesignCheck(pm, list(rep.issues))
    if pm is None:
        return res
    backend = project.forming_method
    machine = cfg.machines.get(project.machine) if cfg.machines else None
    clay = cfg.clay.get(project.clay_body, BACKEND_FORMING[backend]) if cfg.clay else None
    chk = check_layout(pm, CheckContext(rules=rules, backend=backend, machine=machine, clay=clay, glazes=cfg.glazes))
    label = {r.id: (r.label or r.id) for r in pm.regions}
    part = {r.id: r.part for r in pm.regions}
    res.tiles = sum(r.part == "design" for r in pm.regions)
    for v in chk.violations:
        if part.get(v.face) == "border":
            continue  # the border is generated, not drawn
        if v.rule in CUT_RULES:
            res.will_be_cut.append(label[v.face])
            continue
        res.problems.append(DesignProblem(label[v.face], v.rule, v.message, v.point))
    if rep.specks_merged:
        res.issues.append(warning("design", f"{rep.specks_merged} pieces under the minimum area were merged into a neighbor; enlarge them if they matter"))
    return res


def annotated_preview(res: DesignCheck, colors: dict[str, str], title: str) -> str:
    """The design as tiles in glaze colors, problems circled and numbered (an SVG to open next to the drawing)."""
    from .preview import layout_preview

    pm = res.planar
    fills = {r.id: colors.get(r.glaze, "#bbbbbb") for r in pm.regions}
    marks = [p.point for p in res.problems if p.point]
    return layout_preview(pm, title, fills, marks)
