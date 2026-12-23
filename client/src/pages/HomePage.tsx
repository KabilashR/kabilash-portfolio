import { useEffect } from "react";
import { TelephoneSection } from "../components/contact/Telephone";
import { Hero } from "../components/hero/Hero";
import { EndStage } from "../components/layout/EndStage";
import { useProgressiveMount } from "../lib/progressiveMount";
import { About, Disciplines, Experience } from "../sections/About";
import { Certifications, Education } from "../sections/Credentials";
import { Cinematic } from "../sections/Cinematic";
import { Projects } from "../sections/Projects";
import { AnalyzerTeaser, Contact, ResumeSection } from "../sections/ResumeAndContact";
import { Skills } from "../sections/Skills";
import { Timeline } from "../sections/Timeline";

/** Mount steps: the first screens, then the rest of the page in roughly equal parts (see useProgressiveMount). */
const GROUPS = 5;

export default function HomePage() {
  const mounted = useProgressiveMount(GROUPS);
  useEffect(() => {
    document.title = "Kabilash R — QA Engineer · AI Software Developer · Full Stack Developer";
  }, []);
  return (
    <>
      <Cinematic />
      <Hero />
      <div className="relative">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_40%_at_50%_0%,rgba(61,139,255,0.06),transparent)]" />
        {mounted > 1 && (
          <>
            <About />
            <Education />
            <Skills />
          </>
        )}
        {mounted > 2 && (
          <>
            <Experience />
            <Disciplines />
            <Projects />
          </>
        )}
        {mounted > 3 && (
          <>
            <Certifications />
            <Timeline />
            <ResumeSection />
          </>
        )}
        {mounted > 4 && (
          <>
            <AnalyzerTeaser />
            <TelephoneSection />
            <Contact />
          </>
        )}
      </div>
      {mounted > 4 && <EndStage />}
    </>
  );
}
