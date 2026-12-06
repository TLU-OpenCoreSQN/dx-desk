# API dependency notices

`npm run build` generates `dist/THIRD-PARTY-LICENSES.txt` offline. It enumerates installed production
packages from `package-lock.json`, including runtime peer dependencies and present optional packages.
It preserves each package's LICENSE/NOTICE/COPYING files, or a README containing the complete MIT notice.
Dev dependencies are excluded. A missing notice or a version/checksum mismatch fails the build and removes
the stale output. The runtime Docker image includes the generated file in `dist/`.

## Reviewed supplements

The npm archives of `fontkit@2.0.4`, `dfa@1.2.0` and `brotli@1.3.3` declare MIT but their READMEs only say
"MIT"; they do not ship the complete permission text. Their exact npm versions identify Devon Govett as
author. `supplements.json` records the registry integrity, pinned upstream package/README sources and
SHA-256 of each supplemental file. These exceptions apply only to those versions and archive integrities.

- `devon-govett-MIT.txt` supplies the standard MIT permission text with the upstream author's attribution.
  This is a supplemental distribution notice, not an upstream LICENSE file claimed to have been present
  in those archives. No copyright year is invented because these upstream declarations provide none.
- `brotli-Apache-2.0.txt` additionally preserves the **verbatim Google 2013 copyright and Apache notice**
  from `brotli/dec/decode.js`, followed by the complete Apache-2.0 text. The other Google decoder files keep
  their original identical notices in `node_modules`; the package-level MIT declaration does not replace them.
- `adobe-core14-AFM.txt` preserves the complete, unmodified Adobe Postscript AFM permission (`APAFML`) for
  the 14 Core14 metric files shipped by PDFKit 0.20.2. It is included in this inventory and copied alongside
  the AFM files in the runtime image as `ADOBE-AFM-LICENSE.txt`. Original Adobe copyrights, notices and
  trademark statements remain in the unmodified AFMs. The metrics are font data, not font outlines or
  team code; they are not relicensed as MIT/Apache-2.0 and `APAFML` is not described as OSI-approved.

When a dependency changes, review its shipped files and the relevant upstream revision before changing
this manifest. Do not copy these exceptions to another package or substitute the team's copyright.
Installed dependency code and AFM data are not modified. The accompanying permission notice is added at
packaging time. This inventory does not certify unrelated services. Evidence for the resolved Core14/CVD
distribution questions is in [data licensing](../../../docs/legal/data-licensing.md).
