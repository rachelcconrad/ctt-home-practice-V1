import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { countSessionsToday, saveAudio, saveSession } from '../db/db';
import type { PracticeSession } from '../db/types';
import { useSettings } from '../hooks/useSettings';
import { useSessionActivity } from '../context/SessionActivityContext';
import { pickPrompt } from '../practice/prompts';
import {
  DAILY_GOAL,
  SESSION_DURATION_MS,
  SESSION_INTERVALS,
  getCurrentIntervalIndex,
} from '../practice/protocol';
import { playCue, unlockCues } from '../practice/cues';
import { useWakeLock } from '../practice/useWakeLock';

type Phase = 'ready' | 'recording' | 'finalizing';

export default function PracticePage() {
  const { settings, loading } = useSettings();
  const navigate = useNavigate();
  const { setActive } = useSessionActivity();

  const [phase, setPhase] = useState<Phase>('ready');
  const [prompt] = useState(() => pickPrompt());
  const [elapsedMs, setElapsedMs] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [todayCount, setTodayCount] = useState<number | null>(null);
  const [sessionNumber, setSessionNumber] = useState(1);

  const sessionIdRef = useRef('');
  const startTimestampRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalizingRef = useRef(false);
  const cuedIntervalRef = useRef(0);
  const [showFlash, setShowFlash] = useState(false);

  useWakeLock(phase === 'recording');

  // Chime, buzz and flash each time the voice to use changes.
  const intervalIndex = getCurrentIntervalIndex(elapsedMs);
  useEffect(() => {
    if (phase !== 'recording' || intervalIndex === cuedIntervalRef.current) return;
    cuedIntervalRef.current = intervalIndex;
    playCue(SESSION_INTERVALS[intervalIndex].voice);
    setShowFlash(true);
    const id = window.setTimeout(() => setShowFlash(false), 1600);
    return () => window.clearTimeout(id);
  }, [phase, intervalIndex]);

  useEffect(() => {
    if (phase !== 'ready') return;
    countSessionsToday().then(setTodayCount);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'recording') return;
    const id = window.setInterval(() => {
      const elapsed = Date.now() - startTimestampRef.current;
      setElapsedMs(elapsed);
      if (elapsed >= SESSION_DURATION_MS) {
        finalizeSession('completed');
      }
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => {
    if (phase !== 'recording') return;
    function handler(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [phase]);

  useEffect(() => () => setActive(false), [setActive]);

  async function handleStart() {
    if (!settings) return;
    setMicError(null);
    unlockCues();

    if (typeof MediaRecorder === 'undefined') {
      setMicError('This browser does not support audio recording, which practice sessions require.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setMicError('Microphone access is required to record this session. Please allow microphone access and try again.');
      return;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    const recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorderRef.current = recorder;

    // Re-counted at start (not reused from the ready screen) so a page left
    // open across midnight still numbers the session correctly.
    setSessionNumber((await countSessionsToday()) + 1);

    sessionIdRef.current = crypto.randomUUID();
    // Stamped together so the playback bar lines up with the recording.
    recorder.start();
    startTimestampRef.current = Date.now();
    finalizingRef.current = false;
    cuedIntervalRef.current = 0;
    setShowFlash(false);
    setElapsedMs(0);
    setActive(true);
    setPhase('recording');
  }

  function handleEndEarly() {
    if (phase !== 'recording') return;
    if (!window.confirm('End this session early? It will be saved as incomplete.')) return;
    finalizeSession('aborted');
  }

  async function finalizeSession(status: 'completed' | 'aborted') {
    if (finalizingRef.current || !settings) return;
    finalizingRef.current = true;
    setPhase('finalizing');

    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.addEventListener('stop', () => resolve(), { once: true });
        recorder.stop();
      });
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    const audioBlob = new Blob(chunksRef.current, { type: recorderRef.current?.mimeType || 'audio/webm' });

    const session: PracticeSession = {
      id: sessionIdRef.current,
      startedAt: startTimestampRef.current,
      endedAt: Date.now(),
      status,
      targetLabel: settings.targetLabel,
      inefficientLabel: settings.inefficientLabel,
      prompt,
      intervals: SESSION_INTERVALS,
      presses: [],
    };

    await saveSession(session);
    await saveAudio(session.id, audioBlob);

    setActive(false);
    navigate(`/awareness/${session.id}`);
  }

  if (loading) {
    return null;
  }
  if (!settings) {
    return <Navigate to="/setup" replace />;
  }

  if (phase === 'finalizing') {
    return (
      <div className="page">
        <div className="card">
          <h1>Saving session…</h1>
        </div>
      </div>
    );
  }

  if (phase === 'ready') {
    return (
      <div className="page">
        <div className="card wide">
          <h1>Practice session</h1>
          <p className="audience-line">For people who want to practice with structure and feedback.</p>
          <p className="subtitle">
            Session {(todayCount ?? 0) + 1} today · daily goal is {DAILY_GOAL}, more is fine
          </p>
          <div className="your-voices">
            <div className="your-voices-head">
              <span className="prompt-preview-label">Your voices</span>
              <Link to="/setup" className="rename-link">
                Change names
              </Link>
            </div>
            <span className="voice-chip voice-target">{settings.targetLabel}</span>
            <span className="voice-chip voice-inefficient">{settings.inefficientLabel}</span>
          </div>
          <div className="prompt-preview">
            <span className="prompt-preview-label">Today's prompt</span>
            <p className="prompt-text">{prompt}</p>
          </div>
          <p className="subtitle">
            Talk for 2.5 minutes, switching between <strong>{settings.targetLabel}</strong> and{' '}
            <strong>{settings.inefficientLabel}</strong>.
          </p>
          <p className="subtitle">
            Your screen shows which voice to use. If your sound is on, you'll also hear a chime. Afterward, we'll ask how
            it went.
          </p>
          {micError && (
            <p className="form-error" role="alert">
              {micError}
            </p>
          )}
          <button type="button" onClick={handleStart}>
            Start session
          </button>
          {(todayCount ?? 0) >= DAILY_GOAL && (
            <Link to="/daily" className="link-button back-link daily-link">
              See today's Daily Progress Review
            </Link>
          )}
        </div>
      </div>
    );
  }

  // phase === 'recording'
  const currentVoice = SESSION_INTERVALS[intervalIndex].voice;
  const currentVoiceLabel = currentVoice === 'target' ? settings.targetLabel : settings.inefficientLabel;

  return (
    <div className="page">
      {showFlash && (
        <div className={`switch-flash voice-${currentVoice}`} role="status">
          <span>Switch to</span>
          <strong>{currentVoiceLabel}</strong>
        </div>
      )}
      <div className="card wide">
        <h1>
          Practice Session {sessionNumber}
          {sessionNumber <= DAILY_GOAL && `/${DAILY_GOAL}`}
        </h1>

        <div className="progress-wrap">
          <div className="progress-track">
            {SESSION_INTERVALS.map((iv, i) => (
              <div
                key={i}
                className={`progress-segment voice-${iv.voice}${i === intervalIndex ? ' current' : ''}`}
                style={{ width: `${((iv.endMs - iv.startMs) / SESSION_DURATION_MS) * 100}%` }}
              />
            ))}
          </div>
          <svg
            className="progress-arrow"
            viewBox="0 0 24 44"
            aria-hidden="true"
            style={{ left: `${Math.min(100, (elapsedMs / SESSION_DURATION_MS) * 100)}%` }}
          >
            <polygon points="2,2 12,2 22,22 12,42 2,42 12,22" />
          </svg>
        </div>
        <div className="progress-labels" aria-hidden="true">
          {SESSION_INTERVALS.map((iv, i) => (
            <span
              key={i}
              className={i === intervalIndex ? 'current' : ''}
              style={{ width: `${((iv.endMs - iv.startMs) / SESSION_DURATION_MS) * 100}%` }}
            >
              {iv.voice === 'target' ? settings.targetLabel : settings.inefficientLabel}
            </span>
          ))}
        </div>

        <p className="prompt-text">{prompt}</p>

        <div className={`voice-panel voice-${currentVoice}`}>
          <span className="voice-panel-lead">Use your</span>
          <span className="voice-panel-name">{currentVoiceLabel}</span>
          <span className="voice-panel-part">
            Part {intervalIndex + 1} of {SESSION_INTERVALS.length}
          </span>
        </div>

        <button type="button" className="link-button" onClick={handleEndEarly}>
          End session early
        </button>
      </div>
    </div>
  );
}
