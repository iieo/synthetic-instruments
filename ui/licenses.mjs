// Licenses allowed for recorded instruments. scripts/build-samples.mjs refuses everything else
// (NC, ND, SA, GPL and Sampling Plus are never allowed). Plain data, loaded in Node and the browser.

export const LICENSES = {
  'CC0-1.0': { name: 'CC0 1.0 Universal', short: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/', attribution: false },
  Unlicense: { name: 'The Unlicense', short: 'Unlicense', url: 'https://unlicense.org/', attribution: false },
  MIT: { name: 'MIT License', short: 'MIT', url: 'https://opensource.org/license/mit', attribution: true },
  'CC-BY-3.0': { name: 'Creative Commons Namensnennung 3.0 Unported', short: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by/3.0/', attribution: true },
  'CC-BY-4.0': { name: 'Creative Commons Namensnennung 4.0 International', short: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/', attribution: true },
};

// What scripts/build-samples.mjs does to every recording (the change notice CC BY asks for).
export const CHANGES = 'auf wenige Stützpunkte reduziert, nach 44,1 kHz/16 Bit gewandelt, Stille am Anfang entfernt, gekürzt mit Ausblende, Pegel angeglichen, bei gehaltenen Tönen eine überblendete Schleife';

const stripDot = (s) => s.trim().replace(/[.\s]+$/, '');

/**
 * Attribution line for a library: title, author, source and license with link (TASL), plus the
 * change notice. A library's own `attribution` text is kept verbatim and gets the license appended
 * when it does not name it.
 */
export function creditLine(lib) {
  const lic = LICENSES[lib.license];
  if (!lic) throw new Error(`${lib.name}: Lizenz ${lib.license} ist nicht erlaubt`);
  const licText = `${lic.short} (${lic.url})`;
  let base;
  if (lib.attribution) base = stripDot(lib.attribution) + (lib.attribution.includes(lic.url) ? '' : `, lizenziert unter ${licText}`);
  else base = `„${lib.name}“ von ${lib.author}${lib.copyright ? `, ${stripDot(lib.copyright)}` : ''}, ${lib.url}, lizenziert unter ${licText}`;
  return `${base}. Verändert: ${CHANGES}.`;
}
