"""Hand-drawn designs: template, palette file, guide layers, the design check, the two gates, the CLI and the web UI."""

import json
import threading
import urllib.error
import urllib.parse
import urllib.request

import pytest

from opus_sectile import canonical
from opus_sectile.cli import main
from opus_sectile.svg_import import load_svg

from .conftest import EXAMPLES

GLAZES = ["glaze:amaco-po-20", "glaze:mayco-sw-101", "glaze:example-a", "glaze:example-b"]


@pytest.fixture
def workspace(tmp_path, measured_configs):
    """The example project, 600 x 400 mm with no border, made with printed cutters, every glaze measured."""
    from opus_sectile.workflow import Workspace

    cfgdir = tmp_path / "config"
    cfgdir.mkdir()
    canonical.write(cfgdir / "glazes.json", measured_configs.glazes)
    canonical.write(cfgdir / "clay.json", measured_configs.clay)
    canonical.write(cfgdir / "fabrication.json", measured_configs.rules)
    canonical.write(cfgdir / "machines.json", measured_configs.machines)
    proj = json.loads((EXAMPLES / "project.json").read_text())
    proj.update(palette=[], forming_method="print_cutters")
    proj["border"].update(width_mm=0, style="solid", corners=None, glazes=[])
    (tmp_path / "project.json").write_text(json.dumps(proj))
    return Workspace(tmp_path / "project.json", cfgdir)


def bricks(colors, extra="", ids=True):
    """Rows of 100 x 80 mm tiles, every other row offset by half a tile: a design that meets every rule."""
    shapes, k = [], 0
    for row in range(5):
        x = 0 if row % 2 == 0 else -50
        while x < 600:
            x0, x1 = max(0, x), min(600, x + 100)
            fill = colors[GLAZES[k % 4]]
            shapes.append(f'<rect {f"id=\"t{k}\" " if ids else ""}x="{x0}" y="{row * 80}" width="{x1 - x0}" height="80" fill="{fill}"/>')
            k += 1
            x += 100
    return "".join(shapes) + extra


def drawing(ws, name, tiles):
    ws_dir = ws.base / "drawing"
    ws_dir.mkdir(exist_ok=True)
    path = ws_dir / name
    path.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="400mm" viewBox="0 0 600 400">' + tiles + "</svg>\n")
    return path


# ---------------------------------------------------------------- palette, template and palette file


def test_set_palette_validates(workspace):
    from opus_sectile.workflow import measured_glazes, set_palette

    assert [g["id"] for g in measured_glazes(workspace)] == GLAZES
    with pytest.raises(ValueError):
        set_palette(workspace, "glaze:amaco-po-20")
    with pytest.raises(ValueError, match="not a measured glaze"):
        set_palette(workspace, ["glaze:amaco-po-20", "glaze:nope"])
    with pytest.raises(ValueError, match="twice"):
        set_palette(workspace, ["glaze:amaco-po-20", "glaze:amaco-po-20"])
    p = set_palette(workspace, GLAZES)
    assert p.palette == GLAZES and p.n_colors == 4 and workspace.project.palette == GLAZES


def test_template_has_the_design_size_guides_and_an_empty_tiles_layer(workspace):
    from opus_sectile.workflow import set_palette, write_template

    set_palette(workspace, GLAZES)
    svg, gpl = write_template(workspace)
    text = svg.read_text()
    assert 'width="600mm" height="400mm" viewBox="0 0 600 400"' in text
    assert 'inkscape:label="Guides (not tiles)"' in text and 'sodipodi:insensitive="true"' in text
    assert 'inkscape:label="Tiles"' in text
    colors = workspace.colors()
    assert all(colors[g] in text for g in GLAZES)  # swatches beside the page
    # the guides are not tiles: the template reads as an empty design
    assert load_svg(svg, 0.01).shapes == []
    lines = gpl.read_text().splitlines()
    assert lines[0] == "GIMP Palette" and len([x for x in lines if "[glaze:" in x]) == 4
    r, g, b = (int(colors["glaze:amaco-po-20"][i : i + 2], 16) for i in (1, 3, 5))
    assert any(x.startswith(f"{r:3d} {g:3d} {b:3d}\t") and x.endswith("[glaze:amaco-po-20]") for x in lines)
    # deterministic
    again, _ = write_template(workspace)
    assert again.read_text() == text


def test_a_drawing_made_in_the_template_passes(workspace):
    """The real path: draw on the Tiles layer of the template, keep the guides, check."""
    from opus_sectile.workflow import check_drawing, set_palette, write_template

    set_palette(workspace, GLAZES)
    svg, _ = write_template(workspace)
    text = svg.read_text().replace('<g inkscape:groupmode="layer" inkscape:label="Tiles">', '<g inkscape:groupmode="layer" inkscape:label="Tiles">' + bricks(workspace.colors()))
    path = workspace.base / "drawing" / "mine.svg"
    path.write_text(text)
    s = check_drawing(workspace, path)
    assert s["ok"] and s["tiles"] == 32 and s["problems"] == [] and s["will_be_cut"] == [], s
    out = workspace.runs / "design"
    assert (out / "mine.check.png").exists() and (out / "mine.check.svg").exists() and (out / "mine.check.json").exists()


def test_guide_layers_are_skipped(tmp_path):
    from opus_sectile.svg_import import is_guide

    assert is_guide({"data-opus-guide": "1"}) and is_guide({"{http://www.inkscape.org/namespaces/inkscape}label": "Guides (not tiles)"})
    assert not is_guide({"{http://www.inkscape.org/namespaces/inkscape}label": "Tiles"})
    (tmp_path / "g.svg").write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="100mm" height="100mm" viewBox="0 0 100 100">'
        '<g inkscape:groupmode="layer" inkscape:label="guide sketch"><rect width="50" height="50" fill="#000"/></g>'
        '<g inkscape:groupmode="layer" inkscape:label="Tiles"><rect id="a" width="100" height="100" fill="#2f5f8f"/></g></svg>\n'
    )
    shapes = load_svg(tmp_path / "g.svg", 0.01).shapes
    assert len(shapes) == 1


# ---------------------------------------------------------------- the design check


def test_check_reports_problems_by_shape_id(workspace):
    from opus_sectile.workflow import check_drawing, set_palette

    set_palette(workspace, GLAZES)
    c = workspace.colors()
    extra = (
        f'<rect id="thin" x="210" y="20" width="5" height="40" fill="{c["glaze:example-b"]}"/>'  # 5 mm wide: under the 8 mm floor
        f'<rect id="inner" x="430" y="180" width="40" height="40" fill="{c["glaze:example-a"]}"/>'  # leaves its tile with a hole
        f'<rect id="long" x="20" y="330" width="320" height="40" fill="{c["glaze:mayco-sw-101"]}"/>'  # too long: will be cut
    )
    s = check_drawing(workspace, drawing(workspace, "bad.svg", bricks(c, extra)))
    assert not s["ok"]
    rules = {(x["shape"], x["rule"]) for x in s["problems"]}
    assert ("thin", "min_piece_width") in rules
    holed = [x for x in s["problems"] if x["rule"] == "hole"]
    assert holed and all(x["shape"] != "inner" for x in holed)  # the tile around it is the one to split
    assert "long" in s["will_be_cut"] and all(x["shape"] != "long" for x in s["problems"])
    assert all(x["point"] for x in s["problems"])


def test_shapes_without_ids_are_still_named(workspace):
    from opus_sectile.workflow import check_drawing, set_palette

    set_palette(workspace, GLAZES)
    c = workspace.colors()
    s = check_drawing(workspace, drawing(workspace, "noid.svg", bricks(c, f'<rect x="210" y="20" width="5" height="40" fill="{c["glaze:example-b"]}"/>', ids=False)))
    assert s["problems"] and all(x["shape"] for x in s["problems"])


# ---------------------------------------------------------------- gates


def test_use_build_and_approve(workspace):
    from opus_sectile.workflow import approve_layout, build_layout, set_palette, use_design

    set_palette(workspace, GLAZES)
    path = drawing(workspace, "bricks.svg", bricks(workspace.colors()))
    p = use_design(workspace, path)
    assert p.approved_design == "designs/heron-panel-01.svg" and p.approved_layout is None
    assert (workspace.base / p.approved_design).read_bytes() == path.read_bytes()
    res = build_layout(workspace)
    s = res.summary
    assert res.pieces is not None and s["tiles_drawn"] == 32 and s["pieces"] == 32 and s["cuts"] == 0, s
    assert s["violations"] == [] and s["structural_errors"] == [] and s["panels"] == ["A1", "A2", "B1", "B2"]
    assert {x.region for x in res.pieces.pieces} == {f"t{k}" for k in range(32)}  # pieces keep the shape ids
    for name in ("planar.json", "pieces.json", "pieces.preview.png", "pieces.risk.png", "layout.json"):
        assert (workspace.runs / "layout" / name).exists()
    p = approve_layout(workspace)
    assert p.approved_layout == "layout/heron-panel-01.pieces.json" and (workspace.base / p.approved_layout).exists()
    # deterministic
    first = (workspace.runs / "layout" / "pieces.json").read_bytes()
    build_layout(workspace)
    assert (workspace.runs / "layout" / "pieces.json").read_bytes() == first


def test_oversized_tiles_are_cut_and_violations_block_gate_two(workspace):
    from opus_sectile.workflow import approve_layout, build_layout, set_palette, use_design

    set_palette(workspace, GLAZES)
    c = workspace.colors()
    use_design(workspace, drawing(workspace, "long.svg", bricks(c, f'<rect id="long" x="20" y="330" width="320" height="40" fill="{c["glaze:mayco-sw-101"]}"/>')))
    s = build_layout(workspace).summary
    assert s["cuts"] >= 2 and s["pieces"] > s["regions"]
    use_design(workspace, drawing(workspace, "thin.svg", bricks(c, f'<rect id="thin" x="210" y="20" width="5" height="40" fill="{c["glaze:example-b"]}"/>')))
    s = build_layout(workspace).summary
    assert any(v["shape"] == "thin" for v in s["violations"])
    with pytest.raises(ValueError, match="hard violations"):
        approve_layout(workspace)


def test_gate_two_refuses_a_layout_built_from_another_design(workspace):
    from opus_sectile.workflow import approve_layout, build_layout, set_palette, use_design

    set_palette(workspace, GLAZES)
    c = workspace.colors()
    use_design(workspace, drawing(workspace, "a.svg", bricks(c)))
    build_layout(workspace)
    use_design(workspace, drawing(workspace, "b.svg", bricks(c, f'<rect id="x" x="20" y="20" width="40" height="40" fill="{c["glaze:example-b"]}"/>')))
    with pytest.raises(ValueError, match="different design"):
        approve_layout(workspace)


def test_use_design_refuses_an_unreadable_drawing(workspace):
    from opus_sectile.workflow import set_palette, use_design

    set_palette(workspace, GLAZES)
    path = workspace.base / "empty.svg"
    path.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="400mm" viewBox="0 0 600 400"></svg>\n')
    with pytest.raises(ValueError, match="cannot be read"):
        use_design(workspace, path)
    assert workspace.project.approved_design is None


# ---------------------------------------------------------------- CLI


def test_cli_hand_drawn_flow(workspace, capsys):
    proj, cfg = str(workspace.project_path), str(workspace.config_dir)
    assert main(["glazes", proj, "--config", cfg]) == 0
    assert "glaze:example-b" in capsys.readouterr().out
    assert main(["glazes", proj, "--config", cfg, "--set", "glaze:nope"]) == 1
    assert main(["glazes", proj, "--config", cfg, "--set", *GLAZES]) == 0
    assert main(["template", proj, "--config", cfg]) == 0
    assert (workspace.base / "drawing" / "heron-panel-01.template.svg").exists()
    c = workspace.colors()
    bad = drawing(workspace, "bad.svg", bricks(c, f'<rect id="thin" x="210" y="20" width="5" height="40" fill="{c["glaze:example-b"]}"/>'))
    capsys.readouterr()
    assert main(["check-design", str(bad), "--project", proj, "--config", cfg]) == 1
    assert "FIX thin:" in capsys.readouterr().out
    good = drawing(workspace, "good.svg", bricks(c))
    assert main(["check-design", str(good), "--project", proj, "--config", cfg]) == 0
    assert main(["use-design", str(good), "--project", proj, "--config", cfg]) == 0
    assert main(["layout", proj, "--config", cfg]) == 0
    assert main(["approve-pieces", proj, "--config", cfg]) == 0
    assert workspace.project.approved_layout == "layout/heron-panel-01.pieces.json"


# ---------------------------------------------------------------- web UI


@pytest.fixture
def server(workspace):
    from http.server import ThreadingHTTPServer

    from opus_sectile.webui.server import App, make_handler

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(App(workspace)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}", httpd.server_address[1]
    httpd.shutdown()


def post(url, body, **headers):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method="POST", headers={"Content-Type": "application/json", **headers})
    return json.loads(urllib.request.urlopen(req).read())


def status_of(fn):
    with pytest.raises(urllib.error.HTTPError) as e:
        fn()
    return e.value.code


def test_web_ui_flow(workspace, server):
    base, _ = server
    page = urllib.request.urlopen(base + "/").read().decode()
    assert "<title>Opus Sectile Studio</title>" in page and "Claude" not in page
    state = json.loads(urllib.request.urlopen(base + "/api/state").read())
    assert state["project"]["project_id"] == "heron-panel-01" and state["drawings"] == [] and len(state["glazes"]) == 4
    assert post(base + "/api/palette", {"glazes": GLAZES}) == {"ok": True}
    t = post(base + "/api/template", {})
    assert t["template"] == "drawing/heron-panel-01.template.svg"
    svg = urllib.request.urlopen(base + "/files/" + t["template"] + "?download=1")
    assert "attachment" in svg.headers["Content-Disposition"] and b"Tiles" in svg.read()
    text = '<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="400mm" viewBox="0 0 600 400">' + bricks(workspace.colors()) + "</svg>\n"
    assert post(base + "/api/drawing/upload", {"name": "Bricks 1.svg", "svg": text}) == {"name": "Bricks 1.svg"}
    chk = post(base + "/api/drawing/check", {"name": "Bricks 1.svg"})["check"]
    assert chk["ok"] and chk["tiles"] == 32
    state = json.loads(urllib.request.urlopen(base + "/api/state").read())
    assert [d["name"] for d in state["drawings"]] == ["Bricks 1.svg"] and state["drawings"][0]["check"]["ok"]
    assert urllib.request.urlopen(base + "/files/" + urllib.parse.quote(chk["preview"])).status == 200
    assert post(base + "/api/drawing/use", {"name": "Bricks 1.svg"}) == {"design": "designs/heron-panel-01.svg"}
    s = post(base + "/api/layout/build", {})["summary"]
    assert s["pieces"] == 32 and s["violations"] == []
    assert post(base + "/api/layout/approve", {}) == {"ok": True}
    assert workspace.project.approved_layout == "layout/heron-panel-01.pieces.json"


def test_web_ui_guards(workspace, server):
    base, port = server
    (workspace.base / "drawing").mkdir()
    assert status_of(lambda: urllib.request.urlopen(base + "/files/runs/../project.json")) == 404
    assert status_of(lambda: urllib.request.urlopen(base + "/files/drawing/..%2Fproject.json")) == 404
    assert status_of(lambda: post(base + "/api/palette", {"glazes": GLAZES}, Origin="http://evil.example")) == 403
    # drawings are named, never given as paths
    for name in ("../project.json", "..\\x.svg", "/etc/x.svg", "C:/x.svg", "x.txt", "a/../../b.svg", ".hidden.svg"):
        assert status_of(lambda: post(base + "/api/drawing/check", {"name": name})) == 400, name
        assert status_of(lambda: post(base + "/api/drawing/upload", {"name": name, "svg": "<svg/>"})) == 400, name
    assert status_of(lambda: post(base + "/api/drawing/upload", {"name": "x.svg", "svg": "hello"})) == 400
    assert status_of(lambda: post(base + "/api/drawing/upload", {"name": "heron-panel-01.template.svg", "svg": "<svg/>"})) == 400
    assert status_of(lambda: post(base + "/api/nope", {})) == 404
    assert status_of(lambda: post(base + "/api/drawing/check", {})) == 400  # missing field
    assert status_of(lambda: post(base + "/api/palette", [1, 2])) == 400
    assert sorted(p.name for p in (workspace.base / "drawing").iterdir()) == []


def test_web_ui_refuses_other_host_names(server):
    base, port = server
    for path, data in (("/api/state", None), ("/api/palette", b"{}")):
        req = urllib.request.Request(base + path, data=data, method="POST" if data else "GET",
                                     headers={"Host": f"evil.example:{port}", "Origin": f"http://evil.example:{port}"})
        assert status_of(lambda: urllib.request.urlopen(req)) == 403
