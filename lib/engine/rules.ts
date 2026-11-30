import type { SizingRules } from "./types";

export interface StandardRef {
  code: string;
  edition: string;
  country: string;
  scope: string;
  rule: string;
  limits: string;
}

export interface StandardsProfile {
  id: string;
  name: string;
  country: string;
  references: StandardRef[];
  rules: SizingRules;
}

const BASE: SizingRules = {
  reservePct: 20,
  conduitReservePct: 0,
  maxLayers: 1,
  spacingMm: 0,
  trayFillLimitPct: null,
  trunkingFillLimitPct: 45,
  conduitFill: { one: 40, two: 40, more: 40 },
  supportSpacingM: 1.5,
  mechanicalCheck: true,
};

// Values below are default, user-editable criteria. Each reference must be checked against
// the official publication before critical use: PATHITZ records them, it does not certify them.
export const PROFILES: StandardsProfile[] = [
  {
    id: "generic",
    name: "IEC — critères définis par l'utilisateur / user-defined criteria",
    country: "INT",
    references: [
      { code: "IEC 61537", edition: "—", country: "INT", scope: "Cable trays & ladders", rule: "Product standard (SWL test). Load capacity taken from manufacturer data.", limits: "Does not define a fill ratio." },
      { code: "IEC 61386", edition: "—", country: "INT", scope: "Conduit systems", rule: "Product standard. Conduit fill per user/national rules.", limits: "Does not define a fill ratio." },
      { code: "IEC 60364", edition: "—", country: "INT", scope: "LV installations", rule: "Installation rules; national adoption applies.", limits: "Electrical sizing out of PATHITZ scope." },
    ],
    rules: { ...BASE },
  },
  {
    id: "fr-nfc15100",
    name: "France — NF C 15-100",
    country: "FR",
    references: [
      { code: "NF C 15-100", edition: "(à renseigner)", country: "FR", scope: "Conduits", rule: "Section occupée par les câbles ≤ 1/3 de la section intérieure du conduit (règle couramment citée — à vérifier).", limits: "Vérifier l'édition et l'article applicables." },
      { code: "IEC 61537", edition: "—", country: "INT", scope: "Chemins de câbles", rule: "Charges selon données fabricant.", limits: "Pas de taux de remplissage normatif." },
    ],
    rules: { ...BASE, conduitFill: { one: 33.3, two: 33.3, more: 33.3 } },
  },
  {
    id: "us-nec",
    name: "USA — NFPA 70 (NEC)",
    country: "US",
    references: [
      { code: "NFPA 70 Ch. 9 Table 1", edition: "(to be entered)", country: "US", scope: "Conduit fill", rule: "53 % (1 cable), 31 % (2 cables), 40 % (over 2).", limits: "Verify edition. Tray fill (Art. 392) not modelled: geometric layout used." },
    ],
    rules: { ...BASE, conduitFill: { one: 53, two: 31, more: 40 } },
  },
];

export const getProfile = (id: string) => PROFILES.find((p) => p.id === id) ?? PROFILES[0];
export const defaultRules = (profileId = "generic"): SizingRules => structuredClone(getProfile(profileId).rules);
