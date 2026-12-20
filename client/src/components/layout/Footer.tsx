import { Link } from "react-router-dom";
import { profile, RESUME_ANALYZER_URL } from "../../data/profile";
import { TelephoneBadge } from "../contact/Telephone";
import { Icon } from "../ui/primitives";

export function Footer() {
  return (
    <footer className="no-print relative border-t border-white/5">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 text-sm text-titanium sm:px-8 md:flex-row md:items-center md:justify-between">
        <p>
          © {new Date().getFullYear()} {profile.name} · {profile.location}
        </p>
        <div className="flex flex-wrap items-center gap-5">
          <TelephoneBadge />
          <a className="inline-flex items-center gap-2 hover:text-platinum" href={`mailto:${profile.contact.email}`}>
            <Icon name="mail" /> Email
          </a>
          <a className="inline-flex items-center gap-2 hover:text-platinum" href={profile.contact.linkedin} target="_blank" rel="noopener noreferrer">
            <Icon name="linkedin" /> LinkedIn
          </a>
          <Link className="hover:text-platinum" to="/resume">
            Resume
          </Link>
          <a className="hover:text-platinum" href={RESUME_ANALYZER_URL} target="_blank" rel="noopener noreferrer">
            AI Resume Analyzer
          </a>
        </div>
      </div>
    </footer>
  );
}
