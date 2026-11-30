import type { CableFamily, CableType } from "../engine/types";

// Outer diameters from the achat-electrique.com guide "Correspondance entre le diamètre de votre câble et sa section".
// The page gives diameters only (no linear mass). Values stay flagged unverified: check the manufacturer datasheet.
// Rows skipped because the source is ambiguous: "3G1 R2V" (diameter printed as "X") and "G35 AR2V" (no conductor count).
export const AE_SOURCE = "achat-electrique.com — guide correspondance diamètre/section (consulté le 2026-10-15)";
export const AE_URL =
  "https://www.achat-electrique.com/fr/blog/post/correspondance-entre-le-diametre-de-votre-cable-et-sa-section-tout-savoir-dans-notre-guide-complet.html";

// "section|R2V|H07RNF|H05VVF|AR2V" — empty field = not listed for that type
const ROWS = `
3G0.5|||7|
3G0.75|||7|
3G1||8.7|7.5|
3G1.5|10|9.6|8.5|
3G2.5|10.9|11.3|10.5|
3G4|11.9|13.1|11.4|
3G6|13.5|14.7||
3G10|16.2|19.8||
3G16|18.4|22||
3G25|22.1|25.9||22.1
3G35|24.9|29||
3G50||33.6||
3G70||38.1||
3x1.5|10|||
3x2.5|10.9|||
3x4|11.9|13.1||
3x6|13.5|||
3x10|16.2|||
3x16|18.4|||
3x25|22.1|||
3x35|24.9|||
3x50|27.9|||27.9
3x70|30.7|||30.7
3x95|34.6|||34.6
3x120|39.2|||39.1
3x150|43.1|||43.1
3x185|48.7|||48.7
3x240|54.5|||54.5
4G0.75|||7.5|
4G1||9.6|8.5|
4G1.5|10.8|10.6|9.5|
4G2.5|11.7|12.5|11.5|
4G4|12.9|14.4|12.5|
4G6|14.6|16.4||
4G10|17.6|21.6||
4G16|20.1|24||20.1
4G25|24.2|28.7||24.2
4G35|27.3|32.1||27.3
4G50|30.9|37.2||30.9
4G70|34|42.4||34
4G95|38.3|48||38.3
4G120||52.1||
4G150||59||
4G185||65||
4x1.5|10.8|||
4x2.5|11.7|||
4x4|12.9|||
4x6|14.6|||
4x10|17.6|||
4x16|20.1|24||20.1
4x25|24.2|28.7||24.2
4x35|27.3|32.1||27.3
4x50|30.9|37.2||30.9
4x70|34|||34
4x95|38.3|||38.3
4x120|43.5|||43.5
4x150|47.8|||47.8
4x185|53.9|||53.9
4x240|59.9|||59.9
5G0.5|||8.6|
5G0.75|||8.5|
5G1||10.7|9|
5G1.5|11.6|11.7|10.6|
5G2.5|12.6|13.8|13|
5G4|13.9|16.1|14.1|
5G6|16.6|18.3||
5G10|19.1|23.9||
5G16|22|26.8||22
5G25|26.5|32||28
5G35|29.9|35.9||29.9
5G50|36.5|41.6||36.5
5G70|44.1|47.6||37.8
5G95|49.2|53.5||
12G0.75|||13.7|
12G1|||14.6|
12G1.5|15.6||17|
12G2.5|17.3|||
18G1.5|||20.3|
19G1|||17|
19G1.5|18||19.5|
19G2.5|20|||
27G1|||21|
27G1.5|21.2||24.9|
27G2.5|23.9|||
37G1|||23|
37G1.5|23.6||27|
37G2.5|26.4|||
7G0.75|||11.3|
7G1|||11.8|
7G1.5|12.4||14.1|
7G2.5|13.6||16.8|
1x1.5|5.4|5.9||
1x2.5|5.8|6.6||
1x4|6.3|7.5||
1x6|6.8|8.3||
1x10|8.1|10||
1x16|9.1|11.1||
1x25|10.8|12.9||10.8
1x35|11.9|14.5||11.9
1x50|13.3|16.8||13.1
1x70|14.5|19.1||14.5
1x95|16.4|21.3||16.4
1x120|18.2|23.4||18.2
1x150|19.9|25.7||19.9
1x185|22.2|28.1||22.2
1x240|25|31.2||25
1x300|27.5|33.8||27.5
1x400|30.4|38||30.4
1x500|32.5|52||33.5
1x630|39.3|||40
2x0.75|||6.5|
2x1||7.9|7|
2x1.5|9.6|8.8|8|
2x2.5|10.4|10.4|9.2|
2x4|11.3|12|10.6|
2x6|12.8|13.5||
2x10|15.3|18.1||
2x16|17.4|20.2||
2x25|20.8|23.7||20.8
2x35|23.4|||23.4
2x50|24|||24.6
2x70|28|||28.4
2x95|34|||
`;

const TYPES: [string, string][] = [
  ["R2V", "U1000 R2V"],
  ["H07RNF", "H07RN-F"],
  ["H05VVF", "H05VV-F"],
  ["AR2V", "U1000 AR2V"],
];

export const AE_CABLES: CableType[] = ROWS.trim()
  .split("\n")
  .flatMap((line) => {
    const [sec, ...ds] = line.split("|");
    const m = sec.match(/^(\d+)([Gx])([\d.]+)$/)!;
    const cores = Number(m[1]);
    const section = Number(m[3]);
    const label = `${cores}${m[2]}${String(section).replace(".", ",")}`;
    const family: CableFamily = cores >= 7 ? "control" : "power";
    return TYPES.flatMap(([code, prefix], i) => {
      const d = ds[i]?.trim();
      if (!d) return [];
      const name = `${prefix} ${label}`;
      return [
        {
          id: "ae-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name,
          family,
          cores,
          sectionMm2: section,
          outerDiameterMm: Number(d),
          massKgPerM: null,
          source: AE_SOURCE,
          verified: false,
        } satisfies CableType,
      ];
      void code;
    });
  });
