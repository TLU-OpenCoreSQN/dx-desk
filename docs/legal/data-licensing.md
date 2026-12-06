# Font metrics and ClamAV signature data

## Adobe Core14 metrics in PDFKit 0.20.2

The 14 `.afm` files in PDFKit's `js/data/` are Adobe font **metrics**, not the font outlines used to render
DX-Desk handovers. Handovers embed Noto Sans under OFL-1.1. Adobe's permission allows use, copying and
distribution of the metrics, with or without modification, provided copyrights are retained, the files
are accompanied by the permission notice, modifications are identified and the permission paragraph is
not changed. DX-Desk leaves the metrics unchanged.

The complete paragraph is preserved verbatim in
[adobe-core14-AFM.txt](../../apps/api/legal/adobe-core14-AFM.txt), under SPDX `APAFML`. API builds include it
in `dist/THIRD-PARTY-LICENSES.txt`; Docker also copies it next to the metrics as
`node_modules/pdfkit/js/data/ADOBE-AFM-LICENSE.txt`. The source version, archive integrity, source links and
notice checksum are pinned in [supplements.json](../../apps/api/legal/supplements.json).

This closes the missing redistribution-notice question. It does not claim that Adobe font outlines are
distributed, that the AFMs are MIT, or that APAFML is OSI-approved. The project's code remains Apache-2.0.

Sources:

- [SPDX: Adobe Postscript AFM License](https://spdx.org/licenses/APAFML.html).
- [Apache PDFBox 3.0.6 redistribution notice](https://github.com/apache/pdfbox/blob/3.0.6/LICENSE.txt#L241).
- [Fedora's license review: Free and GPL-compatible](https://fedoraproject.org/wiki/Licensing/AdobePostscriptAFM).
- [PDFKit 0.20.2 metric files](https://github.com/foliojs/pdfkit/tree/v0.20.2/js/data).

## Official ClamAV databases

The license conclusion is based on **COPYING inside the actual signature archives**, not inferred from
the ClamAV engine. The observed `main.cvd` 63, `daily.cld` 28202 and `bytecode.cvd` 339 each contain the same
complete GNU GPL version 2 text. All three passed `sigtool --info` verification when inspected.

- [Observed archive versions, SHA-256, COPYING hashes and verification output](clamav-cvd-evidence.json).
- [Verbatim embedded COPYING](clamav-cvd-COPYING.txt), also available as
  [GPL-2.0-only license text](../../LICENSES/GPL-2.0-only.txt).
- [Upstream CVD format/unpacking documentation](https://docs.clamav.net/manual/Signatures.html#inspecting-signatures-inside-a-cvd-file).

These are observations of the named database snapshots, not immutable pins for all future updates.
FreshClam continues updating the isolated ClamAV volume normally. No CVD/CLD signature data is copied into
the source tarball or the four application images. Official database distribution remains upstream;
DX-Desk distributes only the license text and verification evidence. A third-party signature feed must
be reviewed separately and must not inherit this conclusion automatically.

To reproduce the check on a demo installation, identify its ClamAV container and run `sigtool --info`
on each database. The CVD header is 512 bytes followed by a compressed tar; local CLD archives may use an
uncompressed tar. Extract only `COPYING` to a temporary location and compare its SHA-256 to the recorded
license hash. Do not overwrite or unpack into the live database directory. The upstream documentation
also describes the standard `sigtool --unpack` method.
