import { Component, useEffect, useState, type ReactNode } from "react";
import { ControlRoom, type Settings } from "./ControlRoom";
import { Findings } from "./Findings";
import { OperatorView } from "./Operator";
import { useLoaded } from "./clock";
import { findSource, loadMeta } from "./data";

const VIEWS = { room: "Control room", findings: "Findings", operator: "Inside a company" } as const;
type View = keyof typeof VIEWS;

const START: Settings = {
  scenario: "winter",
  left: "greenest",
  right: "learned",
  ai_gw: 30,
  adoption: 1,
  flexible: 0.5,
};

/** The view and settings live in the address, so any comparison can be shared as a link. */
function readAddress(): { view: View; settings: Settings } {
  const [view, query] = location.hash.slice(1).split("?");
  const settings: Record<string, string | number> = { ...START };
  for (const [key, value] of new URLSearchParams(query)) {
    if (key in START)
      settings[key] = typeof START[key as keyof Settings] === "number" ? Number(value) : value;
  }
  return {
    view: view in VIEWS ? (view as View) : "room",
    settings: settings as unknown as Settings,
  };
}

function writeAddress(view: View, settings: Settings) {
  const changed = Object.entries(settings).filter(([k, v]) => START[k as keyof Settings] !== v);
  const query = new URLSearchParams(changed.map(([k, v]) => [k, String(v)]));
  const hour = new URLSearchParams(location.hash.split("?")[1]).get("hour");
  if (hour !== null) query.set("hour", hour);
  history.replaceState(null, "", `#${view}${query.size ? `?${query}` : ""}`);
}

/** A failure in one view shows a message instead of a blank page. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main>
        <p className="problem" role="alert">
          This view hit an error. Reload the page, or open another view from the bar above.
        </p>
      </main>
    );
  }
}

export function App() {
  const [{ view, settings }, set] = useState(readAddress);
  const meta = useLoaded(loadMeta, "meta");
  const source = useLoaded(findSource, "source");

  useEffect(() => {
    const follow = () => set(readAddress());
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  useEffect(() => writeAddress(view, settings), [view, settings]);

  return (
    <>
      <nav className="bar" aria-label="Main">
        <a className="mark" href="#room">
          CarbonMesh
        </a>
        <div className="views">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <button
              key={v}
              type="button"
              aria-current={v === view ? "page" : undefined}
              onClick={() => {
                set((s) => ({ ...s, view: v }));
                window.scrollTo(0, 0);
              }}
            >
              {VIEWS[v]}
            </button>
          ))}
        </div>
      </nav>
      {meta.error && (
        <main>
          <p className="problem" role="alert">
            Nothing to show yet ({meta.error}). Start the backend, or run{" "}
            <code>python -m carbonmesh.export</code>, then reload.
          </p>
        </main>
      )}
      {meta.value && source.value && (
        <Guard key={view}>
          {view === "room" && (
            <ControlRoom
              meta={meta.value}
              source={source.value}
              settings={settings}
              change={(next) => set((s) => ({ ...s, settings: { ...s.settings, ...next } }))}
            />
          )}
          {view === "findings" && <Findings meta={meta.value} />}
          {view === "operator" && <OperatorView meta={meta.value} scenario={settings.scenario} />}
        </Guard>
      )}
      <footer>
        <p>
          Demand, forecasts and generation: U.S. Energy Information Administration, Form EIA-930,
          July 2024 to June 2026. The AI companies are simulated.
        </p>
      </footer>
    </>
  );
}
