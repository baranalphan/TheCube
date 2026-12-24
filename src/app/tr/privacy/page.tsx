import { Privacy } from "@/components/sites/cube-objects/privacy";
import { articleMetadata } from "@/components/sites/cube-objects/metadata";

export const metadata = articleMetadata("tr", "privacy");

export default function PrivacyPage() {
  return <Privacy lang="tr" />;
}
