import { useEffect, useState } from "react";

/** A percentage that is only sent on release, because each new value runs a simulation. */
export function Slider(props: {
  name: string;
  value: number;
  min: number;
  max: number;
  step: number;
  commit: (value: number) => void;
}) {
  const { name, value, commit, ...range } = props;
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const done = () => draft !== value && commit(draft);
  return (
    <label className="slider">
      <span>
        {name} <b>{Math.round(100 * draft)}%</b>
      </span>
      <input
        type="range"
        {...range}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={done}
        onKeyUp={done}
        onBlur={done}
      />
    </label>
  );
}
