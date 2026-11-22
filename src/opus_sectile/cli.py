"""Command line: `opus validate`, `opus normalize`, `opus schemas`, `opus planar`, `opus pieces`, `opus check`, `opus cutters`, `opus cnc`, `opus outputs`, `opus measure-glaze`,
`opus glazes`, `opus template`, `opus check-design`, `opus use-design`, `opus segment`, `opus layout`, `opus approve-pieces`, `opus ui`."""

from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

from . import canonical
from .color import measure_tile
from .io import KINDS, LoadError, load, load_configs
from .issues import Issue, has_errors
from .models.config import ClayLibrary, FabricationRules, FiredColor, GlazeLibrary, MachineProfiles
from .models.pieces import PieceFile
from .models.planar import PlanarMap
from .models.project import Project
from .validate import (
    Configs,
    check_clay,
    check_glazes,
    check_machines,
    check_pieces,
    check_planar,
    check_project,
    check_rules,
)


def _checks(obj, cfg: Configs, where: str) -> list[Issue]:
    if isinstance(obj, GlazeLibrary):
        return check_glazes(obj, where)
    if isinstance(obj, ClayLibrary):
        return check_clay(obj, where)
    if isinstance(obj, FabricationRules):
        return check_rules(obj, where)
    if isinstance(obj, MachineProfiles):
        return check_machines(obj, cfg.rules, where)
    if isinstance(obj, Project):
        return check_project(obj, cfg, where)
    if isinstance(obj, PieceFile):
        return check_pieces(obj, cfg, where)
    if isinstance(obj, PlanarMap):
        return check_planar(obj, cfg, where)
    return []


def _report(issues: list[Issue]) -> None:
    for i in issues:
        print(f"  {i}")


def _configs(arg: str | None) -> tuple[Configs, list[Issue]]:
    directory = Path(arg) if arg else Path("config")
    if not directory.is_dir():
        if arg:
            raise SystemExit(f"config directory not found: {arg}")
        return Configs(), []
    try:
        return load_configs(directory), []
    except LoadError as exc:
        return Configs(), exc.issues


def cmd_validate(args) -> int:
    cfg, cfg_issues = _configs(args.config)
    failed = False
    if cfg_issues:
        print("config: could not load")
        _report(cfg_issues)
        failed = True
    for name in args.files:
        path = Path(name)
        try:
            obj = load(path)
            issues = _checks(obj, cfg, path.name)
        except LoadError as exc:
            issues = exc.issues
        errors = sum(i.level == "error" for i in issues)
        warnings = len(issues) - errors
        status = "FAIL" if errors or (args.strict and warnings) else "ok"
        print(f"{path}: {status} ({errors} errors, {warnings} warnings)")
        _report(issues)
        failed |= status == "FAIL"
    return 1 if failed else 0


def cmd_normalize(args) -> int:
    try:
        obj = load(args.file)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    if isinstance(obj, (PieceFile, PlanarMap)):
        obj = obj.canonical()
    issues = _checks(obj, Configs(), Path(args.file).name)
    if has_errors(issues):
        _report(issues)
        return 1
    canonical.write(args.output, obj)
    return 0


def _schema_texts() -> dict[str, str]:
    return {f"{kind}.schema.json": canonical.dumps(model.model_json_schema(by_alias=True)) for kind, model in KINDS.items()}


def cmd_schemas(args) -> int:
    out = Path(args.outdir)
    texts = _schema_texts()
    if args.check:
        stale = [n for n, t in texts.items() if not (out / n).exists() or (out / n).read_text(encoding="utf-8") != t]
        for n in stale:
            print(f"out of date: {out / n}")
        return 1 if stale else 0
    out.mkdir(parents=True, exist_ok=True)
    for name, text in texts.items():
        (out / name).write_bytes(text.encode("utf-8"))
    print(f"wrote {len(texts)} schemas to {out}")
    return 0


def _box(text: str) -> tuple[int, int, int, int]:
    try:
        x, y, w, h = (int(v) for v in text.split(","))
    except ValueError:
        raise argparse.ArgumentTypeError("expected x,y,width,height in pixels") from None
    return x, y, w, h


def cmd_measure(args) -> int:
    try:
        m = measure_tile(args.photo, args.card, args.tile, card_linear=args.card_linear)
    except ValueError as exc:
        print(f"error: {exc}")
        return 1
    print(canonical.dumps(m), end="")
    if not args.library:
        return 0
    if not (args.glaze and args.clay_body):
        print("error: --library also needs --glaze and --clay-body")
        return 2
    try:
        lib = load(args.library, GlazeLibrary)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    glaze = lib.get(args.glaze)
    if glaze is None:
        print(f"error: {args.glaze} is not in {args.library}")
        return 1
    fired = FiredColor(
        clay_body=args.clay_body,
        lab=tuple(m["lab"]),
        hex=m["hex"],
        photo=Path(args.photo).as_posix(),
        measured_on=date.fromisoformat(args.date) if args.date else date.today(),
        card_linear=args.card_linear,
    )
    glaze.fired_colors = [c for c in glaze.fired_colors if c.clay_body != args.clay_body] + [fired]
    glaze.fired_colors.sort(key=lambda c: c.clay_body)
    canonical.write(args.library, lib)
    print(f"updated {args.glaze} on {args.clay_body} in {args.library}")
    return 0


def cmd_planar(args) -> int:
    from .planar_map import PlanarOptions, build_planar_map
    from .preview import planar_preview
    from .svg_import import load_svg

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues:
        _report(cfg_issues)
        return 1
    if cfg.rules is None:
        print("error: fabrication rules (fabrication.json) are needed")
        return 1
    try:
        project = load(args.project, Project)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    rules = cfg.rules
    fired = {}
    if cfg.glazes is not None:
        for gid in project.palette:
            g = cfg.glazes.get(gid)
            fc = g.fired_color_for(project.clay_body) if g else None
            if fc is not None:
                fired[gid] = fc.lab
    design = load_svg(args.design, rules.chord_tolerance_mm, args.width_mm)
    opts = PlanarOptions(
        min_area_mm2=rules.min_piece_area_mm2,
        min_feature_width_mm=rules.min_feature_width_mm,
        corner_radius_mm=rules.min_corner_radius_mm,
        chord_tol_mm=rules.chord_tolerance_mm,
        simplify_mm=args.simplify,
        background=args.background,
        max_delta_e=args.max_delta_e,
        seed=project.seed,
        pieces_from_shapes=args.pieces_from_shapes,
    )
    frame = None
    if not args.no_border:
        from .frame import build_frame

        frame = build_frame(project, rules, Path(args.project).parent)
    pm, rep = build_planar_map(design, project.palette, fired, opts, frame)
    if pm is not None and frame is not None:
        b = project.border
        n_border = sum(r.part == "border" for r in pm.regions)
        print(f"  {b.outer_shape} {pm.canvas_mm[0]:g}x{pm.canvas_mm[1]:g} mm; border {b.width_mm:g} mm {b.style}: {n_border} pieces")
    if pm is not None:
        rep.issues.extend(check_planar(pm, cfg, Path(args.output).name))

    print(f"{args.design}: {rep.shapes} shapes -> {rep.faces} faces -> {len(pm.regions) if pm else 0} regions")
    for fill, (glaze, de) in sorted(rep.color_matches.items()):
        how = "data-glaze" if de is None else f"nearest, dE {de}"
        print(f"  color {fill} -> {glaze} ({how})")
    if pm is not None:
        print(f"  specks merged: {rep.specks_merged}; corners rounded to {opts.corner_radius_mm} mm: {rep.fillets}; junctions: {rep.junctions}")
        if rep.reduced_corners:
            worst = min(r for _, r in rep.reduced_corners)
            print(f"  corners too short for the full radius: {len(rep.reduced_corners)} (smallest {worst:.2f} mm, circled in the preview)")
        if rep.tight_curve_points:
            print(f"  curve points tighter than the radius: {rep.tight_curve_points} (tightest {rep.tightest_curve_mm:.2f} mm)")
    _report(rep.issues)
    if pm is None or has_errors(rep.issues):
        return 1
    canonical.write(args.output, pm)
    print(f"wrote {args.output} ({len(pm.vertices)} vertices, {len(pm.edges)} edges)")
    if args.preview:
        colors = {}
        for fill, (glaze, _) in sorted(rep.color_matches.items()):
            colors.setdefault(glaze, fill)
        if cfg.glazes is not None:
            for r in pm.regions:
                g = cfg.glazes.get(r.glaze)
                fc = g.fired_color_for(project.clay_body) if g else None
                if fc is not None:
                    colors[r.glaze] = fc.hex
        Path(args.preview).write_bytes(planar_preview(pm, colors, [p for p, _ in rep.reduced_corners]).encode("utf-8"))
        print(f"wrote {args.preview}")
    return 0


def cmd_pieces(args) -> int:
    from .layout import pieces_from_planar

    try:
        pm = load(args.planar, PlanarMap)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    cfg, cfg_issues = _configs(args.config)
    clearance = cfg.rules.joint_clearance_mm if cfg.rules else 0.5
    pf = pieces_from_planar(pm, clearance)
    issues = check_pieces(pf, Configs(), Path(args.output).name)
    if has_errors(issues):
        _report(issues)
        return 1
    canonical.write(args.output, pf)
    print(f"wrote {args.output}: {len(pf.pieces)} pieces (one per region)")
    return 0


def cmd_check(args) -> int:
    from .check import CheckContext, check_layout
    from .models.common import BACKEND_FORMING
    from .models.pieces import Risk
    from .preview import RISK_COLORS, layout_preview

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues:
        _report(cfg_issues)
        return 1
    if cfg.rules is None:
        print("error: fabrication rules (fabrication.json) are needed")
        return 1
    try:
        layout = load(args.layout)
        project = load(args.project, Project) if args.project else None
    except LoadError as exc:
        _report(exc.issues)
        return 1
    if not isinstance(layout, (PieceFile, PlanarMap)):
        print("error: check takes a piece file or a planar map")
        return 1
    structural = _checks(layout, cfg, Path(args.layout).name)
    if has_errors(structural):
        _report(structural)
        return 1
    backend = args.backend or (project.forming_method if project else None)
    machine = clay = None
    if backend and project is not None:
        machine = cfg.machines.get(args.machine or project.machine) if cfg.machines else None
        clay = cfg.clay.get(project.clay_body, BACKEND_FORMING[backend]) if cfg.clay else None
    ctx = CheckContext(rules=cfg.rules, backend=backend, machine=machine, clay=clay, glazes=cfg.glazes)
    res = check_layout(layout, ctx)

    tool = f", tool radius {res.tool_radius_mm:.3f} mm fired" if res.tool_radius_mm else ""
    print(f"{args.layout}: {len(layout.faces)} pieces, backend {backend or 'none'}{tool}")
    _report(res.notes)
    by_rule: dict[str, int] = {}
    for v in res.violations:
        by_rule[v.rule] = by_rule.get(v.rule, 0) + 1
    if res.violations:
        print(f"  FAIL: {len(res.violations)} violations (" + ", ".join(f"{k} {n}" for k, n in sorted(by_rule.items())) + ")")
        for v in res.violations:
            print(f"    {v}")
    else:
        print("  PASS: no violations")
    print("  risk:")
    for fid, r in res.risks.items():
        print(f"    {fid}  {r.score:5.3f} {r.level:6} spares {r.spares}  {', '.join(r.factors) or '-'}")
    total_spares = sum(r.spares for r in res.risks.values())
    print(f"  spares: {total_spares}")

    if args.report:
        canonical.write(args.report, {
            "layout": Path(args.layout).name,
            "backend": backend,
            "tool_radius_mm": res.tool_radius_mm,
            "passed": res.passed,
            "violations": [{"piece": v.face, "rule": v.rule, "message": v.message, "point": list(v.point) if v.point else None} for v in res.violations],
            "risk": {fid: {"score": r.score, "level": r.level, "spares": r.spares, "factors": r.factors, "metrics": r.metrics} for fid, r in res.risks.items()},
        })
        print(f"wrote {args.report}")
    if args.write:
        if not isinstance(layout, PieceFile):
            print("error: --write needs a piece file (risk and spares are piece fields)")
            return 1
        for piece in layout.pieces:
            r = res.risks[piece.id]
            piece.risk = Risk(score=r.score, level=r.level, factors=r.factors)
            piece.spares = [f"{piece.id}-S{i}" for i in range(1, r.spares + 1)]
        canonical.write(args.write, layout.canonical())
        print(f"wrote {args.write}")
    if args.preview:
        fills = {fid: RISK_COLORS[r.level] for fid, r in res.risks.items()}
        labels = {fid: f"{fid}\n{r.score:.2f}" for fid, r in res.risks.items()}
        marks = [v.point for v in res.violations if v.point]
        Path(args.preview).write_bytes(layout_preview(layout, f"{Path(args.layout).name} — check", fills, marks, labels).encode("utf-8"))
        print(f"wrote {args.preview}")
    return 0 if res.passed else 1


def cmd_cutters(args) -> int:
    from .cutters import build_cutters, write_cutters
    from .models.config import PrinterProfile

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues:
        _report(cfg_issues)
        return 1
    if cfg.rules is None or cfg.clay is None or cfg.machines is None:
        print("error: fabrication.json, clay.json and machines.json are needed")
        return 1
    try:
        pf = load(args.pieces, PieceFile)
        project = load(args.project, Project)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    structural = check_pieces(pf, Configs(), Path(args.pieces).name)
    if has_errors(structural):
        _report(structural)
        return 1
    machine_id = args.machine or project.machine
    printer = cfg.machines.get(machine_id)
    if not isinstance(printer, PrinterProfile):
        print(f"error: {machine_id} is not a printer; pass --machine bambu-p1p or another printer profile")
        return 1
    clay_body = args.clay_body or project.clay_body
    clay = cfg.clay.get(clay_body, "rolled")
    if clay is None:
        print(f"error: no rolled-slab calibration for {clay_body} in clay.json")
        return 1
    res = build_cutters(pf, project, cfg.rules, clay, printer)
    kx, ky = res.scale
    print(f"{args.pieces}: {len(pf.pieces)} pieces -> cutters for {printer.id}")
    print(f"  shrink scale x{kx:.4f} / y{ky:.4f}; wet slab {res.wet_thickness_mm:.2f} mm")
    _report(res.issues)
    if has_errors(res.issues):
        return 1
    write_cutters(res, args.output, Path(args.pieces).name)
    for plate in res.plates:
        print(f"  plate {plate.index}: {len(plate.placements)} cutters ({', '.join(g.removeprefix('glaze:') for g in plate.glazes)})")
    print(f"wrote {len(res.cutters)} cutters and {len(res.plates)} plates to {args.output}")
    return 0


def cmd_cnc(args) -> int:
    from .cnc import build_cnc, write_cnc
    from .models.common import BACKEND_FORMING
    from .models.config import CncProfile

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues:
        _report(cfg_issues)
        return 1
    if cfg.rules is None or cfg.clay is None or cfg.machines is None:
        print("error: fabrication.json, clay.json and machines.json are needed")
        return 1
    try:
        pf = load(args.pieces, PieceFile)
        project = load(args.project, Project)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    structural = check_pieces(pf, Configs(), Path(args.pieces).name)
    if has_errors(structural):
        _report(structural)
        return 1
    backend = args.backend or project.forming_method
    if not backend.startswith("cnc_"):
        print(f"error: the project uses {backend}; pass --backend cnc_plaster_mold or cnc_direct_clay")
        return 1
    machine_id = args.machine or project.machine
    cnc = cfg.machines.get(machine_id)
    if not isinstance(cnc, CncProfile):
        print(f"error: {machine_id} is not a CNC; pass --machine shapeoko-3-xxl or another CNC profile")
        return 1
    clay_body = args.clay_body or project.clay_body
    forming = BACKEND_FORMING[backend]
    clay = cfg.clay.get(clay_body, forming)
    if clay is None:
        print(f"error: no {forming} calibration for {clay_body} in clay.json")
        return 1
    res = build_cnc(pf, project, cfg.rules, clay, cnc, backend)
    kx, ky = res.scale
    print(f"{args.pieces}: {len(pf.pieces)} pieces -> {backend} on {cnc.id}")
    print(f"  bit {res.bit_mm:g} mm; shrink scale x{kx:.4f} / y{ky:.4f}; depth {res.depth_mm:.2f} mm; slab {res.slab_mm[0]:g}x{res.slab_mm[1]:g} mm")
    _report(res.issues)
    if has_errors(res.issues):
        print("  stopped: nothing was written; fix the errors above (layout in stage 6/7, bits, or slab settings) and run again")
        return 1
    write_cnc(res, args.output, Path(args.pieces).name)
    for s in res.slabs:
        print(f"  slab {s.index}: {len(s.outlines)} {res.layer.lower()}s ({', '.join(g.removeprefix('glaze:') for g in s.glazes)})")
    print(f"wrote {len(res.outlines)} outlines on {len(res.slabs)} slab(s) to {args.output}")
    return 0


def cmd_outputs(args) -> int:
    import json

    from .models.config import PrinterProfile
    from .outputs import write_outputs

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues:
        _report(cfg_issues)
        return 1
    try:
        pf = load(args.pieces, PieceFile)
        project = load(args.project, Project)
    except LoadError as exc:
        _report(exc.issues)
        return 1
    structural = check_pieces(pf, Configs(), Path(args.pieces).name)
    if has_errors(structural):
        _report(structural)
        return 1
    manifest = cutter_dir = printer = None
    clay = None
    if args.cutters and args.cnc:
        print("error: pass --cutters or --cnc, not both")
        return 2
    if args.cnc:
        from .models.common import BACKEND_FORMING

        if not (Path(args.cnc) / "cnc.json").is_file():
            print(f"error: no cnc.json in {args.cnc}; run `opus cnc` first")
            return 1
        manifest = json.loads((Path(args.cnc) / "cnc.json").read_text(encoding="utf-8"))
        if cfg.clay:
            clay = cfg.clay.get(manifest["clay"]["body"], BACKEND_FORMING[manifest["backend"]])
    elif args.cutters:
        cutter_dir = Path(args.cutters)
        if not (cutter_dir / "cutters.json").is_file():
            print(f"error: no cutters.json in {args.cutters}; run `opus cutters` first")
            return 1
        manifest = json.loads((cutter_dir / "cutters.json").read_text(encoding="utf-8"))
        machine = cfg.machines.get(manifest["printer"]) if cfg.machines else None
        printer = machine if isinstance(machine, PrinterProfile) else None
        if cfg.clay:
            clay = cfg.clay.get(project.clay_body, "rolled")
    elif cfg.clay:
        clay = cfg.clay.get(project.clay_body, project.forming)
    bom, grid, issues = write_outputs(
        args.output, pf, project, cfg.glazes, clay, manifest, cutter_dir, printer, args.paper, not args.face_up
    )
    print(f"{args.pieces}: {bom['pieces']} pieces + {bom['spares']} spares = {bom['tiles']} tiles")
    for r in bom["glazes"]:
        print(f"  {r['name']}: {r['tiles']} tiles, {r['area_mm2'] / 100:.0f} cm²")
    if "tooling" in bom:
        t = bom["tooling"]
        if t["backend"] == "print_cutters":
            print(f"  tooling: {t['cutters']} cutters on {t['plates']} plate(s), ~{t['plastic_g_pla']:.0f} g PLA, ~{t['print_hours_estimate']:.1f} h")
        else:
            print(f"  tooling: {t['outlines']} {t['unit']} on {t['slabs']} slab(s) for {t['machine']}")
    print(f"  assembly map: {grid.pages} page(s) of {args.paper} at 1:1 ({grid.rows} x {grid.cols}) + overview")
    _report(issues)
    print(f"wrote bom.json, bom.md, glaze-map.csv, glaze-map.svg, assembly-map.svg, assembly-map.pdf to {args.output}")
    return 0


# --------------------------------------------------------------------------
# Hand-drawn designs
# --------------------------------------------------------------------------


def _workspace(args):
    from .workflow import Workspace

    return Workspace(Path(args.project), Path(args.config or "config"))


def cmd_glazes(args) -> int:
    from .workflow import measured_glazes, set_palette

    ws = _workspace(args)
    if args.set:
        try:
            p = set_palette(ws, args.set)
        except ValueError as exc:
            print(f"error: {exc}")
            return 1
        print(f"palette of {len(p.palette)} glazes written into {args.project}")
        return 0
    glazes = measured_glazes(ws)
    current = set(ws.project.palette)
    print(f"glazes measured on {ws.project.clay_body}: {len(glazes)} (* = in the palette)")
    for g in glazes:
        flags = f"  [{', '.join(g['risk_flags'])}]" if g["risk_flags"] else ""
        print(f"  {'*' if g['id'] in current else ' '} {g['id']:28s} {g['hex']}  {g['name']}{flags}")
    if not glazes:
        print("  none yet: measure fired test tiles with `opus measure-glaze`")
    return 0


def cmd_template(args) -> int:
    from .workflow import write_template

    ws = _workspace(args)
    svg, gpl = write_template(ws)
    print(f"wrote {svg} (draw one closed shape per tile on the Tiles layer)")
    print(f"wrote {gpl} (load it as a palette in Inkscape, GIMP or Krita to paint with the glaze colors)")
    return 0


def cmd_check_design(args) -> int:
    from .workflow import check_drawing

    ws = _workspace(args)
    s = check_drawing(ws, Path(args.design))
    print(f"{args.design}: {s['tiles']} tiles")
    for i in s["issues"]:
        print(f"  {i}")
    by_shape: dict[str, list] = {}
    for x in s["problems"]:
        by_shape.setdefault(x["shape"], []).append(x)
    for shape, xs in sorted(by_shape.items()):
        for x in xs:
            at = f" at ({x['point'][0]:.0f}, {x['point'][1]:.0f}) mm" if x["point"] else ""
            print(f"  FIX {shape}: {x['message']}{at}")
    if s["will_be_cut"]:
        print(f"  {len(s['will_be_cut'])} shapes are too big or too long and will be cut automatically "
              f"(draw the seams yourself to choose where): {', '.join(s['will_be_cut'][:12])}{' ...' if len(s['will_be_cut']) > 12 else ''}")
    if s["preview"]:
        print(f"  marked preview: {ws.base / s['preview']}")
    print("  OK: ready to use" if s["ok"] else f"  {len(s['problems'])} problems to fix")
    return 0 if s["ok"] else 1


def cmd_use_design(args) -> int:
    from .workflow import use_design

    ws = _workspace(args)
    try:
        p = use_design(ws, Path(args.design))
    except ValueError as exc:
        print(f"error: {exc}")
        return 1
    print(f"design: {p.approved_design}; run `opus layout` next")
    return 0


def cmd_segment(args) -> int:
    from .segment import segment

    cfg, cfg_issues = _configs(args.config)
    if cfg_issues or cfg.rules is None:
        _report(cfg_issues)
        print("error: fabrication rules are needed")
        return 1
    try:
        pm = load(args.planar, PlanarMap)
        project = load(args.project, Project) if args.project else None
    except LoadError as exc:
        _report(exc.issues)
        return 1
    style = args.seam_style or (project.seam_style if project else "follow_subject")
    pf, rep = segment(pm, cfg.rules, style, cfg.rules.joint_clearance_mm, cfg.rules.panel_size_mm)
    issues = rep.issues + check_pieces(pf, Configs(), Path(args.output).name)
    print(f"{args.planar}: {len(pm.regions)} regions -> {len(pf.pieces)} pieces ({rep.cuts} cuts, {style}); panels {', '.join(p.id for p in pf.panels)}")
    _report(issues)
    if has_errors(issues):
        return 1
    canonical.write(args.output, pf)
    print(f"wrote {args.output}; run `opus check` next")
    return 0


def cmd_layout(args) -> int:
    from .workflow import build_layout

    ws = _workspace(args)
    res = build_layout(ws)
    _report(res.issues)
    if res.pieces is None:
        return 1
    s = res.summary
    print(f"{s['tiles_drawn']} tiles drawn -> {s['pieces']} pieces + {s['spares']} spares ({s['cuts']} cuts for oversized tiles); "
          f"risk {s['risk']}; panels {', '.join(s['panels'])}")
    for a in s["auto_fixed"]:
        print(f"  auto-fix: {a['piece']} -> {a['choice']}")
    for v in s["violations"]:
        print(f"  VIOLATION {v['piece']} (shape {v['shape']}): {v['message']}")
    print(f"wrote {ws.runs / 'layout'}")
    return 1 if s["violations"] else 0


def cmd_approve_pieces(args) -> int:
    from .workflow import approve_layout

    ws = _workspace(args)
    try:
        p = approve_layout(ws)
    except (ValueError, FileNotFoundError) as exc:
        print(f"error: {exc}")
        return 1
    print(f"approved {p.approved_layout}")
    return 0


def cmd_ui(args) -> int:
    from .webui.server import serve

    serve(_workspace(args), args.port)
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="opus", description="Ceramic opus sectile workflow tools")
    sub = p.add_subparsers(dest="command", required=True)

    v = sub.add_parser("validate", help="check config, project and piece files")
    v.add_argument("files", nargs="+")
    v.add_argument("--config", help="config directory for cross-checks (default: ./config if present)")
    v.add_argument("--strict", action="store_true", help="treat warnings as failures")
    v.set_defaults(func=cmd_validate)

    n = sub.add_parser("normalize", help="rewrite a file in canonical form (fixed order and number format)")
    n.add_argument("file")
    n.add_argument("-o", "--output", required=True)
    n.set_defaults(func=cmd_normalize)

    s = sub.add_parser("schemas", help="export JSON Schemas for every file kind")
    s.add_argument("outdir", nargs="?", default="schemas")
    s.add_argument("--check", action="store_true", help="only report schemas that are out of date")
    s.set_defaults(func=cmd_schemas)

    pl = sub.add_parser("planar", help="stage 5: turn a flat-color design SVG into a planar map")
    pl.add_argument("design", help="design SVG (width/height in mm, or pass --width-mm)")
    pl.add_argument("--project", required=True)
    pl.add_argument("--config", help="config directory (default: ./config)")
    pl.add_argument("-o", "--output", required=True, help="planar map JSON to write")
    pl.add_argument("--preview", help="preview SVG to write")
    pl.add_argument("--width-mm", type=float, help="design width in mm, if the SVG has no physical size")
    pl.add_argument("--simplify", type=float, default=0.0, help="smooth edges: max deviation in mm (default 0 = off)")
    pl.add_argument("--background", help="glaze for canvas areas no shape covers")
    pl.add_argument("--pieces-from-shapes", action="store_true", help="keep every design shape as its own region (a design drawn piece by piece)")
    pl.add_argument("--no-border", action="store_true", help="ignore the project's outer shape and border; the design is the whole canvas")
    pl.add_argument("--max-delta-e", type=float, default=10.0, help="largest allowed fill-to-glaze color difference")
    pl.set_defaults(func=cmd_planar)

    pc = sub.add_parser("pieces", help="one piece per planar-map region (until AI segmentation exists)")
    pc.add_argument("planar")
    pc.add_argument("-o", "--output", required=True)
    pc.add_argument("--config", help="config directory (default: ./config)")
    pc.set_defaults(func=cmd_pieces)

    ck = sub.add_parser("check", help="stage 7: manufacturability check and risk scoring")
    ck.add_argument("layout", help="piece file or planar map")
    ck.add_argument("--project", help="project file (backend, machine, clay)")
    ck.add_argument("--config", help="config directory (default: ./config)")
    ck.add_argument("--backend", choices=["print_cutters", "print_case_molds", "cnc_plaster_mold", "cnc_direct_clay"], help="override the project's forming method")
    ck.add_argument("--machine", help="override the project's machine")
    ck.add_argument("--report", help="write the results as JSON")
    ck.add_argument("--write", help="write the piece file with risk and spares filled in")
    ck.add_argument("--preview", help="preview SVG colored by risk, violations circled")
    ck.set_defaults(func=cmd_check)

    cu = sub.add_parser("cutters", help="stage 10, print backend: STL cookie cutters and print plates")
    cu.add_argument("pieces", help="piece file")
    cu.add_argument("--project", required=True)
    cu.add_argument("--config", help="config directory (default: ./config)")
    cu.add_argument("--machine", help="printer profile (default: the project's machine)")
    cu.add_argument("--clay-body", help="clay body for the rolled-slab shrinkage (default: the project's)")
    cu.add_argument("-o", "--output", required=True, help="output folder")
    cu.set_defaults(func=cmd_cutters)

    cn = sub.add_parser("cnc", help="stage 10, CNC backends: nested pocket or cut outlines (DXF/SVG) on slabs, for CAM")
    cn.add_argument("pieces", help="piece file (run `opus check --write` first so spares are cut)")
    cn.add_argument("--project", required=True)
    cn.add_argument("--config", help="config directory (default: ./config)")
    cn.add_argument("--backend", choices=["cnc_plaster_mold", "cnc_direct_clay"], help="default: the project's forming method")
    cn.add_argument("--machine", help="CNC profile (default: the project's machine)")
    cn.add_argument("--clay-body", help="clay body for the shrinkage (default: the project's)")
    cn.add_argument("-o", "--output", required=True, help="output folder")
    cn.set_defaults(func=cmd_cnc)

    ou = sub.add_parser("outputs", help="assembly map (1:1 PDF), glaze map and bill of materials")
    ou.add_argument("pieces", help="piece file (run `opus check --write` first so spares are counted)")
    ou.add_argument("--project", required=True)
    ou.add_argument("--config", help="config directory (default: ./config)")
    ou.add_argument("--cutters", help="cutter folder from `opus cutters`, to add tooling to the bill of materials")
    ou.add_argument("--cnc", help="folder from `opus cnc`, to add slabs to the bill of materials")
    ou.add_argument("--paper", choices=["letter", "a4"], default="letter")
    ou.add_argument("--face-up", action="store_true", help="draw the assembly map as seen from the front (default: mirrored, for laying tiles face-down)")
    ou.add_argument("-o", "--output", required=True, help="output folder")
    ou.set_defaults(func=cmd_outputs)

    gl = sub.add_parser("glazes", help="list the glazes measured on the project's clay body, or set the palette")
    gl.add_argument("project")
    gl.add_argument("--config", help="config directory (default: ./config)")
    gl.add_argument("--set", nargs="+", metavar="GLAZE", help="glaze ids for the project's palette")
    gl.set_defaults(func=cmd_glazes)

    tp = sub.add_parser("template", help="write an SVG template at the design's size and a glaze palette file")
    tp.add_argument("project")
    tp.add_argument("--config", help="config directory (default: ./config)")
    tp.set_defaults(func=cmd_template)

    cd = sub.add_parser("check-design", help="check a hand-drawn design against every rule; problems by shape id")
    cd.add_argument("design", help="your SVG (one closed shape per tile)")
    cd.add_argument("--project", required=True)
    cd.add_argument("--config", help="config directory (default: ./config)")
    cd.set_defaults(func=cmd_check_design)

    ud = sub.add_parser("use-design", help="gate 1: make a drawing the project's design")
    ud.add_argument("design")
    ud.add_argument("--project", required=True)
    ud.add_argument("--config", help="config directory (default: ./config)")
    ud.set_defaults(func=cmd_use_design)

    sg = sub.add_parser("segment", help="stage 6: cut regions that are too big or too long, and group pieces into panels")
    sg.add_argument("planar")
    sg.add_argument("--project", help="project file (seam style)")
    sg.add_argument("--config", help="config directory (default: ./config)")
    sg.add_argument("--seam-style", choices=["follow_subject", "regular"])
    sg.add_argument("-o", "--output", required=True)
    sg.set_defaults(func=cmd_segment)

    ly = sub.add_parser("layout", help="stages 5-7 for the design: tiles, cuts for oversized tiles, auto-fixes, check, spares")
    ly.add_argument("project")
    ly.add_argument("--config", help="config directory (default: ./config)")
    ly.set_defaults(func=cmd_layout)

    ap = sub.add_parser("approve-pieces", help="gate 2: approve the layout; it becomes the piece file")
    ap.add_argument("project")
    ap.add_argument("--config", help="config directory (default: ./config)")
    ap.set_defaults(func=cmd_approve_pieces)

    ui = sub.add_parser("ui", help="local web UI: palette, template, design check, pieces, approval")
    ui.add_argument("project")
    ui.add_argument("--config", help="config directory (default: ./config)")
    ui.add_argument("--port", type=int, default=8765)
    ui.set_defaults(func=cmd_ui)

    m = sub.add_parser("measure-glaze", help="measure a fired test tile from a photo with a gray card")
    m.add_argument("photo")
    m.add_argument("--card", type=_box, required=True, help="gray card box: x,y,width,height")
    m.add_argument("--tile", type=_box, required=True, help="tile box: x,y,width,height")
    m.add_argument("--card-linear", type=float, default=0.18, help="gray card reflectance (default 0.18)")
    m.add_argument("--library", help="glaze library to update")
    m.add_argument("--glaze", help="glaze id, e.g. glaze:amaco-po-20")
    m.add_argument("--clay-body", help="clay body the tile was made on")
    m.add_argument("--date", help="measurement date YYYY-MM-DD (default: today)")
    m.set_defaults(func=cmd_measure)
    return p


def main(argv: list[str] | None = None) -> int:
    # Messages use mm², °, ΔE; modern Windows terminals expect UTF-8.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
