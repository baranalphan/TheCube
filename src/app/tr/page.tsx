import { homeMetadata } from "@/components/sites/cube-objects/metadata";
import { Showroom } from "@/components/sites/cube-objects/showroom";
import { StudioData } from "@/components/sites/cube-objects/structured-data";

export const metadata = homeMetadata("tr");

export default function Home() {
  return (
    <>
      <StudioData lang="tr" />
      <Showroom lang="tr" />
    </>
  );
}
