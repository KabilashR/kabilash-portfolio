import type { Project } from "../../data/profile";
import { cx } from "../ui/primitives";

/** Company, designation and category of a company project (the work is the employer's, not personal). */
export function CompanyFacts({ company, className }: { company: NonNullable<Project["company"]>; className?: string }) {
  const facts = [
    ["Company", company.name],
    ["Designation", company.designation],
    ["Category", company.category],
  ] as const;
  return (
    <dl className={cx("mt-4 grid gap-3 rounded-2xl border border-white/8 bg-white/[0.025] p-4 sm:grid-cols-3", className)}>
      {facts.map(([k, v]) => (
        <div key={k}>
          <dt className="font-mono text-[10px] uppercase tracking-[0.22em] text-titanium">{k}</dt>
          <dd className="mt-1 text-sm text-platinum">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
