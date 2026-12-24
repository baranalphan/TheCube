import { About } from "@/components/sites/cube-objects/about";
import { articleMetadata } from "@/components/sites/cube-objects/metadata";

export const metadata = articleMetadata("tr", "about");

export default function AboutPage() {
  return <About lang="tr" />;
}
