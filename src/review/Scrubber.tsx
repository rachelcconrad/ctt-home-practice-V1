import { useRef } from 'react';

export interface ScrubberSegment {
  startMs: number;
  endMs: number;
  label: string;
  tone: 'first' | 'middle' | 'last';
}

interface ScrubberProps {
  segments: ScrubberSegment[];
  totalMs: number;
  recordedMs: number;
  positionMs: number;
  onSeek: (ms: number) => void;
}

const KEY_STEP_MS = 5000;

// A draggable bar split into the three practice parts. The part under the
// playhead is highlighted and named above the bar.
export default function Scrubber({ segments, totalMs, recordedMs, positionMs, onSeek }: ScrubberProps) {
  const barRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  let current = 0;
  segments.forEach((s, i) => {
    if (positionMs >= s.startMs && s.startMs < recordedMs) current = i;
  });
  const percent = (ms: number) => `${(ms / totalMs) * 100}%`;

  function seekTo(e: React.PointerEvent) {
    const rect = barRef.current!.getBoundingClientRect();
    onSeek(((e.clientX - rect.left) / rect.width) * totalMs);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onSeek(positionMs + KEY_STEP_MS);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onSeek(positionMs - KEY_STEP_MS);
    else return;
    e.preventDefault();
  }

  return (
    <div className="scrubber">
      <div className={`scrubber-now tone-${segments[current].tone}`} aria-live="polite">
        <strong>{segments[current].label}</strong>
        <span>
          Part {current + 1} of {segments.length}
        </span>
      </div>

      <div
        ref={barRef}
        className="scrubber-bar"
        role="slider"
        tabIndex={0}
        aria-label="Position in recording"
        aria-valuemin={0}
        aria-valuemax={Math.round(totalMs / 1000)}
        aria-valuenow={Math.round(positionMs / 1000)}
        aria-valuetext={`${segments[current].label}, part ${current + 1} of ${segments.length}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          seekTo(e);
        }}
        onPointerMove={(e) => dragging.current && seekTo(e)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onKeyDown={handleKeyDown}
      >
        {segments.map((s, i) => (
          <div
            key={s.startMs}
            className={`scrubber-segment tone-${s.tone}${i === current ? ' current' : ''}`}
            style={{ width: percent(s.endMs - s.startMs) }}
          />
        ))}
        {recordedMs < totalMs - 1000 && <div className="scrubber-missing" style={{ left: percent(recordedMs) }} />}
        <div className="scrubber-head" style={{ left: percent(positionMs) }} />
      </div>

      <div className="scrubber-labels" aria-hidden="true">
        {segments.map((s, i) => (
          <span key={s.startMs} className={i === current ? 'current' : ''} style={{ width: percent(s.endMs - s.startMs) }}>
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
