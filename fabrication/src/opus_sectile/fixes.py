"""Stage 7 auto-fixes: deterministic repairs applied before the user reviews a layout.

A piece with a narrow part, or one too small or too thin, is merged into a
touching piece of the same glaze when the merged piece still meets every size,
ratio and no-hole limit (the longest shared seam first). Pieces with no such
neighbor are left as they are and reported, for the maker to fix in the design.
A fix is never kept if it makes the layout worse.
"""

from __future__ import annotations

import shapely

from .check import CheckContext, check_layout, slenderness
from .determinism import id_sort_key
from .models.config import FabricationRules
from .models.pieces import PieceFile
from .segment import _Graph, _mrr, merge_faces, to_piece_file

MAX_MERGE_OPTIONS = 3
AUTO_FIXABLE = {"min_feature_width", "min_area", "min_piece_width"}


def merge_options(pf: PieceFile, piece_id: str, rules: FabricationRules) -> list[str]:
    """Touching pieces of the same glaze this piece could merge with and still meet every limit, as
    "merge:P-xxx", longest shared seam first."""
    G = _Graph(pf, rules.chord_tolerance_mm)
    me = G.faces[piece_id]
    poly = G.polygon(me)
    edges_me = {eid for loop in [me.boundary, *me.holes] for eid, _ in loop}
    out = []
    for nb in sorted(G.faces):
        f = G.faces[nb]
        if nb == piece_id or f.glaze != me.glaze:
            continue
        shared = edges_me & {eid for loop in [f.boundary, *f.holes] for eid, _ in loop}
        if not shared:
            continue
        other = G.polygon(f)
        merged = shapely.union_all([poly, other])
        if merged.geom_type != "Polygon" or len(merged.interiors) > len(poly.interiors) + len(other.interiors):
            continue  # one piece only, and never a new hole
        L, W = _mrr(merged)
        if L > rules.max_piece_size_mm or (W > 0 and L / W > rules.max_aspect_ratio) or slenderness(merged) > rules.max_aspect_ratio:
            continue
        length = sum(shapely.LineString(G.edge_pts(e)).length for e in shared)
        out.append((-length, nb))
    return [f"merge:{nb}" for _, nb in sorted(out)[:MAX_MERGE_OPTIONS]]


def auto_fix(pf: PieceFile, ctx: CheckContext, panel_size_mm: float) -> tuple[PieceFile, list[tuple[str, str]]]:
    before = check_layout(pf, ctx)
    todo = sorted({v.face for v in before.violations if v.rule in AUTO_FIXABLE}, key=id_sort_key)
    if not todo:
        return pf, []
    G = _Graph(pf, ctx.rules.chord_tolerance_mm)
    alias: dict[str, str] = {}
    applied: list[tuple[str, str]] = []

    def live(x):
        while x in alias:
            x = alias[x]
        return x

    for p in todo:
        for opt in merge_options(pf, p, ctx.rules):
            a, b = live(p), live(opt.split(":", 1)[1])
            if a == b:
                continue
            try:
                nid = merge_faces(G, a, b)
            except ValueError:
                continue
            alias[a] = alias[b] = nid
            applied.append((p, opt))
            break
    if not applied:
        return pf, []
    fixed = to_piece_file(G, pf.generator, pf.joint_clearance_mm, panel_size_mm)
    if len(check_layout(fixed, ctx).violations) > len(before.violations):
        return pf, []  # never make it worse
    return fixed, applied
