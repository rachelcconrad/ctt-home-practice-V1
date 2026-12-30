import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { getAudio, getSession, saveSession } from '../db/db';
import type { PracticeSession } from '../db/types';
import Scrubber, { type ScrubberSegment } from '../review/Scrubber';

export default function ListenPage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState<PracticeSession | null | undefined>(undefined);
  const [audioUrl, setAudioUrl] = useState<string | null | undefined>(undefined);
  const [positionMs, setPositionMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [finished, setFinished] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const positionRef = useRef(0);

  useEffect(() => {
    if (!sessionId) return;
    let url: string | null = null;
    let cancelled = false;
    getSession(sessionId).then((s) => setSession(s ?? null));
    getAudio(sessionId).then((blob) => {
      if (cancelled) return;
      if (blob && blob.size > 0) url = URL.createObjectURL(blob);
      setAudioUrl(url);
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [sessionId]);

  // Move the playhead smoothly while audio plays.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) {
        positionRef.current = audio.currentTime * 1000;
        setPositionMs(positionRef.current);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  if (session === undefined || audioUrl === undefined) {
    return null;
  }
  if (session === null) {
    return <Navigate to="/practice" replace />;
  }

  const totalMs = session.intervals[session.intervals.length - 1].endMs;
  // A session ended early has less recorded than the full bar.
  const recordedMs = Math.min(totalMs, (session.endedAt ?? session.startedAt) - session.startedAt);
  const shownMs = Math.min(positionMs, recordedMs);

  const firstTarget = session.intervals.findIndex((iv) => iv.voice === 'target');
  const segments: ScrubberSegment[] = session.intervals.map((iv, i) => ({
    startMs: iv.startMs,
    endMs: iv.endMs,
    label: iv.voice === 'target' ? session.targetLabel : session.inefficientLabel,
    tone: iv.voice === 'inefficient' ? 'middle' : i === firstTarget ? 'first' : 'last',
  }));

  function seek(ms: number) {
    const next = Math.min(recordedMs, Math.max(0, ms));
    positionRef.current = next;
    setPositionMs(next);
    setFinished(false);
    if (audioRef.current) audioRef.current.currentTime = next / 1000;
  }

  function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      return;
    }
    if (finished || positionRef.current >= recordedMs - 200) seek(0);
    void audio.play().then(() => setHasPlayed(true));
  }

  // Some browsers report a fresh recording's length as unknown, which blocks
  // seeking. Jumping far past the end makes them measure it.
  function handleMetadata() {
    const audio = audioRef.current;
    if (!audio || Number.isFinite(audio.duration)) return;
    const restore = () => {
      audio.removeEventListener('durationchange', restore);
      audio.currentTime = positionRef.current / 1000;
    };
    audio.addEventListener('durationchange', restore);
    audio.currentTime = 1e7;
  }

  async function leave() {
    if (!session) return;
    audioRef.current?.pause();
    if (audioUrl) await saveSession({ ...session, playback: hasPlayed ? 'listened' : 'skipped' });
    navigate(`/review/${session.id}`);
  }

  return (
    <div className="page">
      <div className="card wide listen-card">
        <h1>Listen back</h1>

        {audioUrl ? (
          <>
            <p className="subtitle">Tap or drag the bar to any point.</p>
            <Scrubber
              segments={segments}
              totalMs={totalMs}
              recordedMs={recordedMs}
              positionMs={shownMs}
              onSeek={seek}
            />
            <audio
              ref={audioRef}
              src={audioUrl}
              preload="auto"
              playsInline
              onLoadedMetadata={handleMetadata}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onEnded={() => {
                setPlaying(false);
                setFinished(true);
                setPositionMs(recordedMs);
                positionRef.current = recordedMs;
              }}
            />
            <button type="button" className="play-button" onClick={togglePlay}>
              {playing ? 'Pause' : 'Play'}
            </button>
          </>
        ) : (
          <p className="subtitle">No recording was saved for this session.</p>
        )}

        <div className="skip-row">
          <button type="button" className="skip-button" onClick={leave}>
            {finished || !audioUrl ? 'Continue' : 'Skip'}
          </button>
        </div>
      </div>
    </div>
  );
}
