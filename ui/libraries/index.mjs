// Recorded instruments, one file per library group, so groups can be edited independently.
// ui/catalog.mjs merges them into CATALOG, LIBRARIES and PAD_LABELS. Static relative imports
// only: this module also runs in the browser (studio/public/engine/ui/).
//
// Each group exports
//   libraries  { [libId]: Library }   free sample libraries
//   instruments { [instrumentId]: catalog entry with `library: libId` }   (title, category, desc, ring, maxSeconds, ...)
//   padLabels  { [padId]: 'Label' }
//
// Library:
//   name, author, url          title, author as the source names them, project page
//   repo: 'owner/name'         GitHub source (partial clone), or instead
//   source: { type: 'url', url | urls, sha256, licenseUrl | repo, licenseSha256?, unpack?: 'zip' | 'tar' }
//                              download pinned by SHA-256 (of the joined file when `urls` lists parts
//                              such as Audio.zip.001, .002); the license text comes from licenseUrl or,
//                              for GitHub release assets, from licenseFile in `repo: 'owner/name'`
//   source: { type: 'files', files: [{ path, url, sha256, page? }], licenseUrl, licenseSha256? }
//                              single files from a sound archive (Freesound), each pinned by SHA-256;
//                              `page` is the recording's public page, whose license link must be the
//                              library's license and no other (checked on every build)
//   license                    SPDX id from ui/licenses.mjs: CC0-1.0, Unlicense, MIT, CC-BY-3.0, CC-BY-4.0
//   licenseFile                path of the license text in the repository (default 'LICENSE'); when it is
//                              not at the root, GitHub's license detection of the repository is ignored
//   licenseEvidence            RegExp (or string) that must match the license file when it is not a
//                              plain license text, e.g. a README that states the license
//   copyright                  copyright line exactly as the source writes it
//   attribution                attribution text the source asks for, kept verbatim
//   note                       anything else worth knowing (shown in SOURCES.md and the apps)
import * as freepats from './freepats.mjs';
import * as vcsl from './vcsl.mjs';
import * as vsco2 from './vsco2.mjs';
import * as karoryfer from './karoryfer.mjs';
import * as sfzMisc from './sfz-misc.mjs';
import * as ccby from './ccby.mjs';
import * as musescore from './musescore.mjs';
import * as techno from './techno.mjs';
import * as pop from './pop.mjs';

export default { freepats, vcsl, vsco2, karoryfer, 'sfz-misc': sfzMisc, ccby, musescore, techno, pop };
