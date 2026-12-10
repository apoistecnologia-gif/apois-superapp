#!/usr/bin/env python3
"""BHO300: checked, single insertion of reviewed Motorista overlays before typecheck."""
import json
import pathlib
import sys

def transform(source, workspace):
    root = pathlib.Path(workspace)
    def invocation(name):
        return "node " + json.dumps(str(root / "scripts" / name)) + ' "$MOTORISTA"'
    base = invocation("apply-driver-video-20261207.candidate.mjs")
    nav = invocation("apply-driver-refinement-bho295.candidate.mjs")
    ux = invocation("apply-driver-ux-bho300.candidate.mjs")
    menu = invocation("apply-driver-menu-bho381.candidate.mjs")
    tracking = invocation("apply-driver-camera-bho402.candidate.mjs")
    polish = invocation("apply-driver-video-polish-bho419.candidate.mjs")
    history = invocation("apply-driver-history-address-bho420.candidate.mjs")
    watchdog = invocation("apply-driver-watchdog-bho421.candidate.mjs")
    idle_zoom = invocation("apply-driver-idle-zoom-bho423.candidate.mjs")
    photo_preview = invocation("apply-driver-photo-preview-bho423.candidate.mjs")
    if source.count(base) != 1 or nav in source or ux in source or menu in source or tracking in source or polish in source or history in source or watchdog in source or idle_zoom in source or photo_preview in source:
        raise ValueError("BHO300_OVERLAY_INPUT_REJECTED")
    block = "\n".join((base, "echo BHO300_STEP_NAVIGATION", nav,
                       "echo BHO300_STEP_UX", ux, "echo BHO381_STEP_MENU", menu, "echo BHO402_STEP_TRACKING", tracking, "echo BHO419_STEP_POLISH", polish, "echo BHO420_STEP_HISTORY", history, "echo BHO422_STEP_WATCHDOG", watchdog, "echo BHO423_STEP_IDLE_ZOOM", idle_zoom, "echo BHO423_STEP_PHOTO", photo_preview))
    result = source.replace(base, block)
    for token, marker in (
        ("cd \"$MOTORISTA\"\nbun install --lockfile-only", "BHO300_STEP_DEPENDENCIES"),
        ("bun run typecheck", "BHO300_STEP_TYPECHECK"),
        ("npm run build:motorista", "BHO300_STEP_WEB_BUILD"),
    ):
        if token in result:
            result = result.replace(token, "echo " + marker + "\n" + token)
    for call in (base, nav, ux, menu, tracking, polish, history, watchdog, idle_zoom, photo_preview):
        if result.count(call) != 1:
            raise ValueError("BHO300_OVERLAY_DUPLICATE")
    if not result.index(base) < result.index(nav) < result.index(ux) < result.index(menu) < result.index(tracking) < result.index(polish) < result.index(history) < result.index(watchdog) < result.index(idle_zoom) < result.index(photo_preview):
        raise ValueError("BHO300_OVERLAY_ORDER_REJECTED")
    return result

def self_test():
    root = "/tmp/qa workspace"
    base = "node " + json.dumps(root + "/scripts/apply-driver-video-20261207.candidate.mjs") + ' "$MOTORISTA"'
    source = "#!/bin/bash\n" + base + "\nbun run typecheck\nnpm run build:motorista\n"
    output = transform(source, root)
    assert output.index(base) < output.index("apply-driver-refinement-bho295.candidate.mjs") < output.index("apply-driver-ux-bho300.candidate.mjs") < output.index("apply-driver-menu-bho381.candidate.mjs") < output.index("apply-driver-camera-bho402.candidate.mjs") < output.index("apply-driver-video-polish-bho419.candidate.mjs") < output.index("apply-driver-history-address-bho420.candidate.mjs") < output.index("apply-driver-watchdog-bho421.candidate.mjs") < output.index("apply-driver-idle-zoom-bho423.candidate.mjs") < output.index("apply-driver-photo-preview-bho423.candidate.mjs") < output.index("bun run typecheck")
    assert 'node "' + root + '/scripts/apply-driver-refinement-bho295.candidate.mjs" "$MOTORISTA"' in output
    assert "BHO300_STEP_TYPECHECK" in output and "BHO300_STEP_WEB_BUILD" in output
    for bad in ("", source + base, output):
        try:
            transform(bad, root)
        except ValueError:
            pass
        else:
            raise AssertionError("duplicate or missing anchor accepted")
    print("BHO300_OVERLAY_WIRING_SELF_TEST_OK")

if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        if len(sys.argv) != 3:
            raise SystemExit("BHO300_ARGUMENTS_REJECTED")
        path = pathlib.Path(sys.argv[1])
        if path.is_symlink() or not path.is_file() or path.stat().st_size > 1024 * 1024:
            raise SystemExit("BHO300_INPUT_REJECTED")
        if path.name != ".apois-qa307-vps-web.sh" or path.parent.name != "apois-qa307-official":
            raise SystemExit("BHO300_WORKSPACE_REJECTED")
        path.write_text(transform(path.read_text(), sys.argv[2]))
        print("BHO300_OVERLAY_WIRING_APPLIED")
