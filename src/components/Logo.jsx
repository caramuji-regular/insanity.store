import { Link } from 'react-router-dom';

export default function Logo({ to = '/', small }) {
  return (
    <Link to={to} className={`logo ${small ? 'small' : ''}`} aria-label="Insanity Store — início">
      <svg viewBox="0 0 40 40" className="logo-mark" aria-hidden="true">
        <circle cx="20" cy="20" r="17" fill="none" stroke="currentColor" strokeWidth="3" />
        <ellipse cx="20" cy="20" rx="7.5" ry="17" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <path d="M4 20h32" stroke="currentColor" strokeWidth="2.4" />
        <circle cx="33" cy="8" r="5" fill="var(--orange)" />
      </svg>
      <span className="logo-text">
        <b>INSANITY</b>
        <i>STORE</i>
      </span>
    </Link>
  );
}
