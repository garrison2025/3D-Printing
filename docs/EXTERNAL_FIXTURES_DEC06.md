# Compatibility evidence and external release gates
Pinned public full-file fixture audit runs in GitHub Actions, not in the production browser or at runtime. The Git blob hash and size are checked before parser tests. Upstream sources remain in their original repositories; no third-party files are republished.
- PrusaSlicer real export: https://github.com/prusa3d/PrusaSlicer/blob/master/resources/test_data/test_vase.gcode ; blob 988db64d595dce165413ef33a95676728100e1e0.
- STL: https://github.com/prusa3d/PrusaSlicer/blob/master/tests/data/test_stl/ASCII/20mmbox-LF.stl ; blob 1cb892b74db0cf6dcc50b7b8e5ee2d5057dff724.
- Public bambox sliced reference archive and Cura/P1S reference: https://github.com/estampo/bambox/tree/main/tests/fixtures ; exact blobs 105f1b46413506d6363b3256e337efd709134ff1 and de816b97a7154e1b75f15413a0092aa47c5bc59d.
- Real-world Cura headers: https://github.com/Ultimaker/Cura/issues/21370 and https://github.com/Ultimaker/Cura/issues/20492. These unit cases are excerpts, not full direct Cura G-code exports.
- Plain ASCII G-code, supported sliced 3MF metadata and STL geometry only. Binary BGCODE is rejected with export guidance; no universal slicer compatibility claim.
- Public external-readiness script records alias status/Location including paths and query strings, MX and named user-agent fetches. Synthetic UA is not verified bot identity. It reports open issues without falsely changing DNS or GSC.
- Independent calculator acceptance explicitly uses the published ad opt-out and retains the no-unknown-external-requests check. Real default production Lighthouse is separate, unmodified, and retains its 95 best-practices threshold; ad-related cookie/403/inspector warnings remain real unresolved failures unless the ad vendor or serving policy changes.
