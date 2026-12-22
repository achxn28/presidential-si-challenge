/** A row of choices where exactly one is on. */
export function Segmented<T extends string | number>(props: {
  name: string;
  legend: string;
  hideLegend?: boolean;
  className?: string;
  value: T;
  options: { value: T; label: string }[];
  change: (value: T) => void;
}) {
  const { name, legend, hideLegend, className = "", value, options, change } = props;
  return (
    <fieldset className={`segmented ${className}`}>
      <legend className={hideLegend ? "hidden" : ""}>{legend}</legend>
      <div>
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => change(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
