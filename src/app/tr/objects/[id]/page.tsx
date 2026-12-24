import type { Metadata } from "next";
import { objectMetadata } from "@/components/sites/cube-objects/metadata";
import { OBJECTS } from "@/components/sites/cube-objects/objects";
import { Showroom } from "@/components/sites/cube-objects/showroom";
import { ObjectData } from "@/components/sites/cube-objects/structured-data";

export const dynamicParams = false;

export const generateStaticParams = () => OBJECTS.map(({ id }) => ({ id }));

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return objectMetadata("tr", (await params).id);
}

/** The piece comes from the address, see showroom.tsx. */
export default async function ObjectPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <ObjectData lang="tr" id={(await params).id} />
      <Showroom lang="tr" />
    </>
  );
}
