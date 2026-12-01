import type { Metadata } from "next";
import { EstimateBuilder } from "./EstimateBuilder";

export const metadata: Metadata = { title: "Estimate E-1049 · TradeFast OS" };

export default function Page() {
  return <EstimateBuilder />;
}
