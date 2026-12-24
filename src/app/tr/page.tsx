import { homeMetadata } from "@/components/sites/cube-objects/metadata";
import { Showroom } from "@/components/sites/cube-objects/showroom";

export const metadata = homeMetadata("tr");

export default function Home() {
  return <Showroom lang="tr" />;
}
