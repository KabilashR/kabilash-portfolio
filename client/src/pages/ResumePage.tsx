import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { ResumeDocument } from "../components/resume/ResumeDocument";
import { Button, ButtonLink, Icon } from "../components/ui/primitives";
import { useResumeActions } from "../sections/ResumeAndContact";

export default function ResumePage() {
  const [params, setParams] = useSearchParams();
  const { download, busy, error } = useResumeActions();

  useEffect(() => {
    document.title = "Resume — Kabilash R";
    if (params.get("print") === "1") {
      setParams({}, { replace: true });
      // Let fonts and layout settle before opening the print dialog.
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [params, setParams]);

  return (
    <div className="mx-auto max-w-5xl px-5 pb-24 pt-28 sm:px-8 print:p-0">
      <div className="no-print mb-8 flex flex-wrap items-center gap-3">
        <ButtonLink to="/#resume" variant="ghost">
          ← Back to portfolio
        </ButtonLink>
        <Button variant="primary" onClick={download} disabled={busy}>
          <Icon name="download" /> {busy ? "Preparing PDF…" : "Download PDF"}
        </Button>
        <Button variant="ghost" onClick={() => window.print()}>
          <Icon name="print" /> Print
        </Button>
        {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      </div>
      <ResumeDocument standalone />
    </div>
  );
}
