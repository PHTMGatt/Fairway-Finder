// client/src/components/Footer/Footer.tsx
// Simple footer: the wordmark and the copyright line (navigation lives in the sidebar / tabs).
import React, { memo } from 'react';
import './Footer.css';

const Footer: React.FC = memo(() => (
  <footer className="footer">
    <p className="footer__brand">Fairway Finder</p>
    <p className="footer__copy">&copy; {new Date().getFullYear()} Fairway Finder Golf Co.</p>
  </footer>
));

export default Footer;
