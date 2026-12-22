import { clock, usePlaying } from "../lib/clock";

export function PlayButton() {
  const playing = usePlaying();
  return (
    <button type="button" className="play" onClick={clock.toggle}>
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={playing ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2.5v15l12-7.5z"} />
      </svg>
      {playing ? "Pause" : "Play"}
    </button>
  );
}
