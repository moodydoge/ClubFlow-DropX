import type { Metadata } from "next";
import { ScrollspyView } from "./view";

export const metadata: Metadata = {
  title: "Scrollspy",
};

export default function ScrollspyPage() {
  return <ScrollspyView />;
}
