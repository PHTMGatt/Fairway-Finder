// client/src/components/Footer/Footer.tsx
// Footer: the wordmark, the main places, and the copyright line.
import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import './Footer.css';

const FOOTER_LINKS = [
  { to: '/courses', label: 'Play' },
  { to: '/saved-trips', label: 'My Rounds' },
  { to: '/weather', label: 'Weather' },
  { to: '/handicap', label: 'Handicap' },
];

const Footer: React.FC = memo(() => (
  <footer className="footer">
    <div className="footer__inner">
      <p className="footer__brand">Fairway Finder</p>
      <nav className="footer__links" aria-label="Footer">
        {FOOTER_LINKS.map((link) => (
          <Link key={link.to} to={link.to} className="footer__link">
            {link.label}
          </Link>
        ))}
      </nav>
    </div>
    <p className="footer__copy">&copy; {new Date().getFullYear()} Fairway Finder Golf Co.</p>
  </footer>
));

export default Footer;
