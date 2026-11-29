// client/src/components/ui/Notice.tsx
// Inline status message. Replaces react-bootstrap's Alert so pages use one styled, token-based notice.

import React from 'react';
import './Notice.css';

export type NoticeTone = 'danger' | 'success' | 'info';

interface NoticeProps {
  tone?: NoticeTone;
  onClose?: () => void;
  className?: string;
  /** Optional aria-live override; omit to keep the role's default announcement. */
  live?: 'polite' | 'assertive' | 'off';
  children: React.ReactNode;
}

const Notice: React.FC<NoticeProps> = ({ tone = 'info', onClose, className, live, children }) => (
  <div
    className={['ff-notice', `ff-notice--${tone}`, className].filter(Boolean).join(' ')}
    role={tone === 'danger' ? 'alert' : 'status'}
    aria-live={live}
  >
    <div className="ff-notice__body">{children}</div>
    {onClose && (
      <button type="button" className="ff-notice__close" onClick={onClose} aria-label="Dismiss">
        <span aria-hidden="true">×</span>
      </button>
    )}
  </div>
);

export default Notice;
