import { useEffect } from "react";
import { TelephoneSection } from "../components/contact/Telephone";
import { Hero } from "../components/hero/Hero";
import { EndStage } from "../components/layout/EndStage";
import { About, Disciplines, Experience } from "../sections/About";
import { Certifications, Education } from "../sections/Credentials";
import { Cinematic } from "../sections/Cinematic";
import { Projects } from "../sections/Projects";
import { AnalyzerTeaser, Contact, ResumeSection } from "../sections/ResumeAndContact";
import { Skills } from "../sections/Skills";
import { Timeline } from "../sections/Timeline";

export default function HomePage() {
  useEffect(() => {
    document.title = "Kabilash R — QA Engineer · AI Software Developer · Full Stack Developer";
  }, []);
  return (
    <>
      <Hero />
      <Cinematic />
      <div className="relative">
        <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_40%_at_50%_0%,rgba(61,139,255,0.06),transparent)]" />
        <About />
        <Education />
        <Skills />
        <Experience />
        <Disciplines />
        <Projects />
        <Certifications />
        <Timeline />
        <ResumeSection />
        <AnalyzerTeaser />
        <TelephoneSection />
        <Contact />
      </div>
      <EndStage />
    </>
  );
}
