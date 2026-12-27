import type { Metadata } from "next";
import { objectMetadata } from "@/components/sites/cube-objects/metadata";
import { OBJECTS, objectSlug } from "@/components/sites/cube-objects/objects";
import { Showroom } from "@/components/sites/cube-objects/showroom";
import { ObjectData } from "@/components/sites/cube-objects/structured-data";

export const dynamicParams = false;

export const generateStaticParams = () => OBJECTS.map((o) => ({ slug: objectSlug(o) }));

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  return objectMetadata("en", (await params).slug);
}

/** The piece comes from the address, see showroom.tsx. */
export default async function ObjectPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <>
      <ObjectData lang="en" slug={(await params).slug} />
      <Showroom lang="en" />
    </>
  );
}
