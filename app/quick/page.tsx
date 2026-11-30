import type { Metadata } from "next";
import QuickCalc from "@/components/quick/QuickCalc";
import "./quick.css";

export const metadata: Metadata = {
  title: "PATHITZ — Calcul rapide de longueurs / Quick length estimator",
  description: "Quick, indicative cable length estimator for PV and electrical projects: zones, reserve, DC round trip, routes. Free, no account.",
};

export default function QuickPage() {
  return <QuickCalc />;
}
