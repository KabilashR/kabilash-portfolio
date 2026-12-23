import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { navSections, profile, RESUME_ANALYZER_URL } from "../../data/profile";
import { SECTIONS_MOUNTED_EVENT } from "../../lib/progressiveMount";
import { cx, Icon } from "../ui/primitives";

function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState<string>("");
  useEffect(() => {
    if (!enabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: [0, 0.25, 0.5] },
    );
    const attach = () => navSections.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    attach();
    const t = setTimeout(attach, 1200); // sections rendered after lazy chunks resolve
    window.addEventListener(SECTIONS_MOUNTED_EVENT, attach); // and after progressive mounting completes
    return () => {
      clearTimeout(t);
      window.removeEventListener(SECTIONS_MOUNTED_EVENT, attach);
      observer.disconnect();
    };
  }, [enabled]);
  return active;
}

export function Navbar() {
  const { pathname } = useLocation();
  const onHome = pathname === "/";
  const active = useActiveSection(onHome);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="no-print fixed inset-x-0 top-0 z-50">
      <nav
        aria-label="Primary"
        className={cx(
          "mx-auto mt-3 flex max-w-7xl items-center justify-between gap-4 rounded-full px-4 py-2.5 transition-all duration-500 sm:mx-4 lg:mx-auto",
          scrolled || !onHome ? "glass-strong shadow-[0_20px_50px_-25px_rgba(0,0,0,0.9)]" : "border border-transparent",
        )}
      >
        <Link to="/" className="group flex items-center gap-3 pl-1" aria-label={`${profile.name}, home`}>
          <span aria-hidden="true" className="grid h-9 w-9 place-items-center rounded-full border border-gold/40 font-display text-sm font-semibold text-gold-soft transition-colors group-hover:border-gold">
            {profile.initials}
          </span>
          <span className="hidden whitespace-nowrap font-display text-sm font-medium tracking-wide text-platinum sm:block lg:hidden xl:block">{profile.name}</span>
        </Link>

        <ul className="hidden items-center gap-1 lg:flex">
          {navSections.map((s) => (
            <li key={s.id}>
              <Link
                to={{ pathname: "/", hash: s.id }}
                className={cx(
                  "relative rounded-full px-2.5 py-2 text-[13px] transition-colors xl:px-3.5",
                  active === s.id ? "text-platinum" : "text-titanium hover:text-silver",
                )}
                aria-current={active === s.id ? "location" : undefined}
              >
                {active === s.id && (
                  <motion.span layoutId="nav-pill" className="absolute inset-0 -z-10 rounded-full bg-white/[0.07]" transition={{ type: "spring", stiffness: 380, damping: 32 }} />
                )}
                {s.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <a
            href={RESUME_ANALYZER_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="AI Resume Analyzer project (opens in a new tab)"
            className="hidden items-center gap-2 whitespace-nowrap rounded-full border border-electric/35 px-4 py-2 text-[13px] font-medium text-electric-soft transition-all hover:border-electric hover:bg-electric/10 sm:inline-flex"
          >
            <Icon name="sparkles" className="h-3.5 w-3.5" /> AI Resume Analyzer
          </a>
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-silver lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "x" : "menu"} className="h-5 w-5" />
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="glass-strong mx-3 mt-2 rounded-3xl p-3 lg:hidden"
          >
            <ul className="grid gap-1">
              {navSections.map((s) => (
                <li key={s.id}>
                  <Link to={{ pathname: "/", hash: s.id }} onClick={() => setOpen(false)} className="block rounded-2xl px-4 py-3 text-silver hover:bg-white/5">
                    {s.label}
                  </Link>
                </li>
              ))}
              <li>
                <a
                  href={RESUME_ANALYZER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 flex items-center gap-2 rounded-2xl bg-electric/15 px-4 py-3 text-white"
                >
                  <Icon name="sparkles" /> AI Resume Analyzer <Icon name="arrowUpRight" className="ml-auto h-4 w-4" />
                </a>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
