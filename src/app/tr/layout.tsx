import type { ReactNode } from "react";
import { siteMetadata } from "@/components/sites/cube-objects/metadata";
import { Shell } from "@/components/sites/cube-objects/shell";

export { viewport } from "@/components/sites/cube-objects/metadata";

export const metadata = siteMetadata;

export default function RootLayout({ children }: { children: ReactNode }) {
  return <Shell lang="tr">{children}</Shell>;
}
