// client/src/components/Footer/Footer.tsx
// Simple footer: the wordmark, the copyright line and the privacy page (navigation lives in the sidebar / tabs).
import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import './Footer.css';

const Footer: React.FC = memo(() => (
  <footer className="footer">
    <p className="footer__brand">Fairway Finder</p>
    <p className="footer__copy">&copy; {new Date().getFullYear()} Fairway Finder Golf Co.</p>
    <Link to="/privacy" className="footer__link">Privacy</Link>
  </footer>
));

export default Footer;
