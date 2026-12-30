import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { getSession, saveSession } from '../db/db';
import type { PracticeSession } from '../db/types';

interface YesNoProps {
  question: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}

function YesNo({ question, value, onChange }: YesNoProps) {
  return (
    <div className="yesno-question">
      <p className="yesno-text">{question}</p>
      <div className="yesno-buttons" role="group" aria-label={question}>
        <button
          type="button"
          className={`yesno-button${value === true ? ' selected' : ''}`}
          aria-pressed={value === true}
          onClick={() => onChange(true)}
        >
          Yes
        </button>
        <button
          type="button"
          className={`yesno-button${value === false ? ' selected' : ''}`}
          aria-pressed={value === false}
          onClick={() => onChange(false)}
        >
          No
        </button>
      </div>
    </div>
  );
}

interface ScaleProps {
  question: string;
  voice: 'target' | 'inefficient';
  value: number | null;
  onChange: (value: number) => void;
}

function ZeroToTen({ question, voice, value, onChange }: ScaleProps) {
  return (
    <div className="yesno-question">
      <p className="yesno-text">{question}</p>
      <div className="scale-buttons" role="group" aria-label={question}>
        {Array.from({ length: 11 }, (_, n) => (
          <button
            key={n}
            type="button"
            className={`scale-button voice-${voice}${value === n ? ' selected' : ''}`}
            aria-pressed={value === n}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="scale-hint">0 = not at all confident · 10 = completely confident</p>
    </div>
  );
}

export default function AwarenessPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<PracticeSession | null | undefined>(undefined);
  const [heardDifference, setHeardDifference] = useState<boolean | null>(null);
  const [feltDifference, setFeltDifference] = useState<boolean | null>(null);
  const [targetRating, setTargetRating] = useState<number | null>(null);
  const [inefficientRating, setInefficientRating] = useState<number | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    getSession(sessionId).then((s) => {
      setSession(s ?? null);
      if (s?.discrimination) {
        setHeardDifference(s.discrimination.heardDifference);
        setFeltDifference(s.discrimination.feltDifference);
      }
      if (s?.finalRatings) {
        setTargetRating(s.finalRatings.target);
        setInefficientRating(s.finalRatings.inefficient);
      }
    });
  }, [sessionId]);

  if (session === undefined) {
    return null;
  }
  if (session === null) {
    return <Navigate to="/practice" replace />;
  }

  async function handleContinue() {
    if (!session) return;
    if (heardDifference === null || feltDifference === null) return;
    if (targetRating === null || inefficientRating === null) return;
    await saveSession({
      ...session,
      discrimination: { heardDifference, feltDifference },
      finalRatings: { target: targetRating, inefficient: inefficientRating },
    });
    navigate(`/listen/${session.id}`);
  }

  const both = `${session.targetLabel} and ${session.inefficientLabel}`;
  const answeredAll =
    heardDifference !== null && feltDifference !== null && targetRating !== null && inefficientRating !== null;

  return (
    <div className="page">
      <div className="card wide">
        <h1>Sound and Feel Changes</h1>
        <p className="subtitle">Answer all four questions to continue.</p>

        <ZeroToTen
          question={`How confident were you in your ${session.targetLabel}?`}
          voice="target"
          value={targetRating}
          onChange={setTargetRating}
        />
        <ZeroToTen
          question={`How confident were you in your ${session.inefficientLabel}?`}
          voice="inefficient"
          value={inefficientRating}
          onChange={setInefficientRating}
        />
        <YesNo
          question={`Did you hear a difference between ${both}?`}
          value={heardDifference}
          onChange={setHeardDifference}
        />
        <YesNo
          question={`Did you feel a difference between ${both}?`}
          value={feltDifference}
          onChange={setFeltDifference}
        />

        <button type="button" className="start-another-button" onClick={handleContinue} disabled={!answeredAll}>
          Continue
        </button>
      </div>
    </div>
  );
}
