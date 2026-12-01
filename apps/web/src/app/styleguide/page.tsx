import type { Metadata } from "next";
import { StyleGuide } from "./StyleGuide";

export const metadata: Metadata = { title: "Style guide · TradeFast OS" };

export default function Page() {
  return <StyleGuide />;
}
