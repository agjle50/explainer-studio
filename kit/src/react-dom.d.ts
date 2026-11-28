// Minimal types for the one react-dom function the kit uses (createPortal, in foley.tsx), so studios don't need
// @types/react-dom. react-dom itself is always installed with Remotion.
declare module "react-dom" {
  import type { ReactNode, ReactPortal } from "react";
  export function createPortal(children: ReactNode, container: Element | DocumentFragment, key?: string | null): ReactPortal;
}

// CSS imports (KaTeX's stylesheet in styles/flatInfo.tsx); Remotion's bundler handles them.
declare module "*.css";
