import { useEffect } from "react";
import { ButtonLink } from "../components/ui/primitives";

export default function NotFoundPage() {
  useEffect(() => {
    document.title = "Page not found — Kabilash R";
  }, []);
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-xl flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="text-4xl font-semibold">This page doesn't exist</h1>
      <p className="text-titanium">A defect worth reporting? The link may be outdated.</p>
      <ButtonLink to="/">Return home</ButtonLink>
    </div>
  );
}
