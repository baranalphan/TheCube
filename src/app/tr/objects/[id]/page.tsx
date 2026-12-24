import type { Metadata } from "next";
import { objectMetadata } from "@/components/sites/cube-objects/metadata";
import { OBJECTS } from "@/components/sites/cube-objects/objects";
import { Showroom } from "@/components/sites/cube-objects/showroom";

export const dynamicParams = false;

export const generateStaticParams = () => OBJECTS.map(({ id }) => ({ id }));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return objectMetadata("tr", (await params).id);
}

/** The piece comes from the address, see showroom.tsx. */
export default function ObjectPage() {
  return <Showroom lang="tr" />;
}
