import "./SupportCard.css";

export default function SupportCard({ t }) {
  return (
    <details className="advisor-support">
      <summary className="advisor-support-summary">
        <svg
          className="advisor-support-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
         <path d="M19.414 14.414C21 12.828 22 11.5 22 9.5a5.5 5.5 0 0 0-9.5-3.8.7.7 0 0 1-1 0A5.5 5.5 0 0 0 2 9.5c0 2.3 1.5 4 3 5.5l5.535 5.362a2 2 0 0 0 2.879.052 2.12 2.12 0 0 0-.004-3 2.124 2.124 0 1 0 3-3 2.124 2.124 0 0 0 3.004 0 2 2 0 0 0 0-2.828l-3.764-3.765a2.41 2.41 0 0 0-3.408 0l-3.422 3.423a2 2 0 0 1-2.828 0 2 2 0 0 1 0-2.828L11.5 5.7" />
<path d="m12 15 2.414 2.414" />
<path d="m15 12 2.414 2.414" />
        </svg>

        <span>{t.supportTitle}</span>

        <svg
          className="advisor-support-chevron"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>

      <div className="advisor-support-content">
        <h3>{t.supportHeading}</h3>

        <p>{t.supportText}</p>

        <a
          className="advisor-support-link"
          href="https://www.gov.il/he/departments/units/105_call_center"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span className="advisor-support-number">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7l.7 3.1a2 2 0 0 1-.5 2.1L8 10.2a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5l3.1.7a2 2 0 0 1 1.5 1.8z" />
            </svg>

            {t.supportNumber}
          </span>

          <span className="advisor-support-link-caption">
            {t.supportLink}
          </span>
        </a>
      </div>
    </details>
  );
}