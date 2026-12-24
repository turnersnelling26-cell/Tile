"""The hand-drawn design flow as steps, shared by the CLI and the web UI.

1. Palette: the maker chooses the project's glazes (only glazes with a measured
   fired color on the clay body).
2. Template: `drawing/<project>.template.svg` at the design area's exact size,
   and `drawing/<project>.palette.gpl` with the glaze colors.
3. The maker draws the tiles by hand (each closed shape one tile).
4. Check: every rule applied to the drawing, problems listed by shape id and
   circled on `runs/<project>/design/<name>.check.svg`.
5. Use design (gate 1): the drawing is copied to `designs/` and recorded in the
   project file.
6. Layout: planar map (each shape its own tile), the cutter only for tiles too
   big or too long, stage-7 auto-fixes, check, risk and spares, previews.
7. Approve (gate 2): the piece file becomes `layout/<project>.pieces.json`.
"""

from __future__ import annotations

import json
import shutil
from dataclasses import dataclass, field
from pathlib import Path

from . import canonical
from .check import CheckContext, check_layout
from .determinism import file_digest
from .drawing import annotated_preview, check_design, make_template, palette_gpl
from .fixes import auto_fix
from .frame import build_frame
from .io import load, load_configs
from .issues import Issue, error, has_errors
from .models.common import BACKEND_FORMING
from .models.pieces import PieceFile, Risk
from .models.project import Project
from .planar_map import PlanarOptions, build_planar_map
from .render import render_layout
from .segment import segment
from .svg_import import load_svg
from .validate import Configs, check_pieces


@dataclass
class Workspace:
    project_path: Path
    config_dir: Path

    @property
    def project(self) -> Project:
        return load(self.project_path, Project)

    @property
    def cfg(self) -> Configs:
        return load_configs(self.config_dir)

    @property
    def base(self) -> Path:
        return self.project_path.parent

    @property
    def runs(self) -> Path:
        return self.base / "runs" / self.project.project_id

    def save_project(self, project: Project) -> None:
        canonical.write(self.project_path, project)

    def colors(self) -> dict[str, str]:
        p, cfg = self.project, self.cfg
        out = {}
        for gid in list(p.palette) + list(p.border.glazes):
            g = cfg.glazes.get(gid) if cfg.glazes else None
            fc = g.fired_color_for(p.clay_body) if g else None
            out[gid] = fc.hex if fc else "#999999"
        return out


# ---------------------------------------------------------------- 1. palette


def measured_glazes(ws: Workspace) -> list[dict]:
    """Glazes with a measured fired color on the project's clay body (the only ones a design may use)."""
    p, cfg = ws.project, ws.cfg
    cone = next((e.cone for e in cfg.clay.entries if e.clay_body == p.clay_body), None) if cfg.clay else None
    out = []
    for g in cfg.glazes.glazes if cfg.glazes else []:
        fc = g.fired_color_for(p.clay_body)
        if fc is None or (cone is not None and not g.fires_at(cone)):
            continue
        out.append({"id": g.id, "name": f"{g.brand} {g.product_name or g.product_code}", "code": g.product_code,
                    "hex": fc.hex, "lab": list(fc.lab), "finish": g.finish, "risk_flags": g.risk_flags})
    return out


def set_palette(ws: Workspace, glazes: list[str]) -> Project:
    if not isinstance(glazes, list) or not all(isinstance(g, str) for g in glazes):
        raise ValueError("glazes must be a list of glaze ids")
    available = {g["id"] for g in measured_glazes(ws)}
    unknown = [g for g in glazes if g not in available]
    if unknown:
        raise ValueError(f"not a measured glaze on this clay body: {', '.join(unknown)}")
    if len(set(glazes)) != len(glazes):
        raise ValueError("a glaze is listed twice")
    data = ws.project.model_dump(by_alias=True)
    data.update(palette=list(glazes), n_colors=len(glazes))
    p = Project.model_validate(data)
    ws.save_project(p)
    return p


# ---------------------------------------------------------------- 2. template


def write_template(ws: Workspace) -> tuple[Path, Path]:
    p, cfg = ws.project, ws.cfg
    out = ws.base / "drawing"
    out.mkdir(parents=True, exist_ok=True)
    svg = out / f"{p.project_id}.template.svg"
    gpl = out / f"{p.project_id}.palette.gpl"
    svg.write_bytes(make_template(p, cfg.rules, cfg.glazes, ws.base).encode("utf-8"))
    gpl.write_bytes(palette_gpl(p, cfg.glazes).encode("utf-8"))
    return svg, gpl


# ---------------------------------------------------------------- 4-5. check and use the drawing


def check_drawing(ws: Workspace, svg_path: Path) -> dict:
    p, cfg = ws.project, ws.cfg
    res = check_design(Path(svg_path), p, cfg, ws.base)
    out = ws.runs / "design"
    out.mkdir(parents=True, exist_ok=True)
    stem = Path(svg_path).stem
    summary = {
        "design": str(svg_path),
        "ok": res.ok,
        "tiles": res.tiles,
        "issues": [str(i) for i in res.issues],
        "problems": [{"shape": x.shape, "rule": x.rule, "message": x.message, "point": list(x.point) if x.point else None} for x in res.problems],
        "will_be_cut": sorted(set(res.will_be_cut)),
        "preview": None,
    }
    if res.planar is not None:
        colors = ws.colors()
        prev = out / f"{stem}.check.svg"
        prev.write_bytes(annotated_preview(res, colors, f"{stem}: {len(res.problems)} problems").encode("utf-8"))
        render_layout(res.planar, colors, px_per_mm=2.0, max_px=1600, marks=[x.point for x in res.problems if x.point]).save(out / f"{stem}.check.png")
        summary["preview"] = (out / f"{stem}.check.png").relative_to(ws.base).as_posix()
    canonical.write(out / f"{stem}.check.json", summary)
    return summary


def use_design(ws: Workspace, svg_path: Path) -> Project:
    """Gate 1: the maker's drawing becomes the project's design. It must load; rule problems that remain are
    reported again by the layout step, and gate 2 refuses a layout that still has them."""
    p, cfg = ws.project, ws.cfg
    res = check_design(Path(svg_path), p, cfg, ws.base)
    if res.planar is None or has_errors(res.issues):
        raise ValueError("the drawing cannot be read: " + "; ".join(i.message for i in res.issues if i.level == "error"))
    dest = ws.base / "designs" / f"{p.project_id}{Path(svg_path).suffix}"
    dest.parent.mkdir(parents=True, exist_ok=True)
    if Path(svg_path).resolve() != dest.resolve():
        shutil.copyfile(svg_path, dest)
    p.approved_design = dest.relative_to(ws.base).as_posix()
    p.approved_layout = None
    ws.save_project(p)
    return p


# ---------------------------------------------------------------- 6. layout


@dataclass
class LayoutResult:
    pieces: PieceFile | None
    issues: list[Issue] = field(default_factory=list)
    summary: dict = field(default_factory=dict)


def build_layout(ws: Workspace) -> LayoutResult:
    """Approved drawing -> planar map (each shape its own tile) -> cut only what is too big -> auto-fixes ->
    check with risk and spares; writes runs/<id>/layout/."""
    p, cfg = ws.project, ws.cfg
    rules = cfg.rules
    if not p.approved_design:
        return LayoutResult(None, [error("design", "no design yet: check a drawing and use it first")])
    out = ws.runs / "layout"
    out.mkdir(parents=True, exist_ok=True)
    frame = build_frame(p, rules, ws.base)
    design = load_svg(ws.base / p.approved_design, rules.chord_tolerance_mm)
    fired = {}
    for gid in p.palette:
        g = cfg.glazes.get(gid) if cfg.glazes else None
        fc = g.fired_color_for(p.clay_body) if g else None
        if fc:
            fired[gid] = fc.lab
    opts = PlanarOptions(rules.min_piece_area_mm2, rules.min_feature_width_mm, rules.min_corner_radius_mm, rules.chord_tolerance_mm,
                         seed=p.seed, pieces_from_shapes=True)
    pm, rep = build_planar_map(design, p.palette, fired, opts, frame if p.border.width_mm > 0 else None)
    if pm is None or has_errors(rep.issues):
        return LayoutResult(None, rep.issues)
    canonical.write(out / "planar.json", pm)
    pf, srep = segment(pm, rules, p.seam_style, rules.joint_clearance_mm, rules.panel_size_mm)
    issues = list(rep.issues) + srep.issues
    backend = p.forming_method
    machine = cfg.machines.get(p.machine) if cfg.machines else None
    clay = cfg.clay.get(p.clay_body, BACKEND_FORMING[backend]) if cfg.clay else None
    ctx = CheckContext(rules=rules, backend=backend, machine=machine, clay=clay, glazes=cfg.glazes)
    pf, auto_applied = auto_fix(pf, ctx, rules.panel_size_mm)
    structural = check_pieces(pf, Configs(), "pieces")
    issues += structural
    res = check_layout(pf, ctx)
    for piece in pf.pieces:
        r = res.risks[piece.id]
        piece.risk = Risk(score=r.score, level=r.level, factors=r.factors)
        piece.spares = [f"{piece.id}-S{i}" for i in range(1, r.spares + 1)]
    pf = pf.canonical()
    canonical.write(out / "pieces.json", pf)
    from .preview import RISK_COLORS

    colors = ws.colors()
    render_layout(pf, colors, px_per_mm=2.0, labels=True, max_px=1800).save(out / "pieces.preview.png")
    fills = {fid: RISK_COLORS[r.level] for fid, r in res.risks.items()}
    marks = [v.point for v in res.violations if v.point]
    render_layout(pf, colors, px_per_mm=2.0, labels=True, fills=fills, marks=marks, max_px=1800).save(out / "pieces.risk.png")
    region_of = {x.id: x.region for x in pf.pieces}
    summary = {
        "design": p.approved_design,
        "design_sha256": file_digest(ws.base / p.approved_design),
        "structural_errors": [str(i) for i in structural if i.level == "error"],
        "tiles_drawn": sum(r.part == "design" for r in pm.regions),
        "regions": len(pm.regions),
        "pieces": len(pf.pieces),
        "spares": sum(len(x.spares) for x in pf.pieces),
        "cuts": srep.cuts,
        "panels": [x.id for x in pf.panels],
        "violations": [{"piece": v.face, "shape": region_of.get(v.face), "rule": v.rule, "message": v.message} for v in res.violations],
        "risk": {lvl: sum(r.level == lvl for r in res.risks.values()) for lvl in ("low", "medium", "high")},
        "backend": backend,
        "tool_radius_mm": res.tool_radius_mm,
        "auto_fixed": [{"piece": a, "choice": c} for a, c in auto_applied],
        "notes": [str(i) for i in res.notes] + [str(i) for i in srep.issues],
    }
    canonical.write(out / "layout.json", summary)
    return LayoutResult(pf, issues, summary)


# ---------------------------------------------------------------- 7. approve


def approve_layout(ws: Workspace) -> Project:
    """Gate 2: the checked piece file becomes the project's single source of truth."""
    p = ws.project
    src = ws.runs / "layout" / "pieces.json"
    if not src.exists():
        raise FileNotFoundError("no layout yet; build it first")
    summary = json.loads((ws.runs / "layout" / "layout.json").read_text(encoding="utf-8"))
    if not p.approved_design or summary.get("design") != p.approved_design or summary.get("design_sha256") != file_digest(ws.base / p.approved_design):
        raise ValueError("the layout was built from a different design; build it again")
    if summary.get("structural_errors"):
        raise ValueError(f"the piece file is invalid ({summary['structural_errors'][0]}); build it again")
    if summary["violations"]:
        raise ValueError(f"the layout has {len(summary['violations'])} hard violations; fix them in the drawing before approving")
    pf = load(src, PieceFile)
    dest = ws.base / "layout" / f"{p.project_id}.pieces.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    canonical.write(dest, pf)
    p.approved_layout = dest.relative_to(ws.base).as_posix()
    ws.save_project(p)
    return p
