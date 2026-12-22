import { Component, useEffect, useState, type ReactNode } from "react";
import { VIEWS, address, readAddress, type Settings, type View } from "./lib/address";
import { clock } from "./lib/clock";
import { findSource, loadMeta } from "./lib/data";
import { useLoaded } from "./lib/loaded";
import { Problem } from "./ui/Page";
import { Company } from "./views/Company";
import { ControlRoom } from "./views/ControlRoom";
import { Findings } from "./views/Findings";
import { Plan } from "./views/Plan";
import { RoomForAI } from "./views/RoomForAI";

/** A failure in one view shows a message instead of a blank page. */
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main>
        <Problem>This view hit an error. Reload the page, or open another view from the bar above.</Problem>
      </main>
    );
  }
}

export function App() {
  const [{ view, settings, hour }, set] = useState(readAddress);
  const meta = useLoaded(loadMeta, "meta");
  const source = useLoaded(findSource, "source");
  const change = (next: Partial<Settings>) =>
    set((s) => ({ ...s, hour: null, settings: { ...s.settings, ...next } }));

  useEffect(() => {
    const follow = () => {
      set(readAddress());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  // Keep the address current, including the hour whenever playback rests on one.
  useEffect(() => {
    history.replaceState(null, "", address(view, settings, view === "room" ? hour : null));
    if (view !== "room") return;
    let timer = 0;
    const stop = clock.subscribe(() => {
      window.clearTimeout(timer);
      if (clock.playing || clock.now === 0) return; // 0 means no week has opened yet
      timer = window.setTimeout(
        () => history.replaceState(null, "", address(view, settings, clock.now)),
        400,
      );
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [view, settings, hour]);

  return (
    <>
      <nav className="bar" aria-label="Main">
        <a className="mark" href={address("room", settings)}>
          CarbonMesh
        </a>
        <div className="views">
          {(Object.keys(VIEWS) as View[]).map((v) => (
            <a key={v} href={address(v, settings)} aria-current={v === view ? "page" : undefined}>
              {VIEWS[v]}
            </a>
          ))}
        </div>
      </nav>
      {meta.error && (
        <main>
          <Problem>
            The data did not load ({meta.error}). Check your connection and reload the page.
          </Problem>
        </main>
      )}
      {meta.value && (
        <Guard key={view}>
          {view === "room" && (
            <ControlRoom
              meta={meta.value}
              source={source.value ?? "checking"}
              settings={settings}
              openAt={hour}
              change={change}
            />
          )}
          {view === "plan" && (
            <Plan meta={meta.value} source={source.value ?? "checking"} scenario={settings.scenario} />
          )}
          {view === "growth" && <RoomForAI meta={meta.value} />}
          {view === "findings" && <Findings meta={meta.value} />}
          {view === "company" && <Company meta={meta.value} scenario={settings.scenario} />}
        </Guard>
      )}
      <footer>
        <p>
          Demand, forecasts and generation come from the U.S. Energy Information Administration, Form
          EIA-930, July 2024 to June 2026. The AI companies are simulated.
        </p>
      </footer>
    </>
  );
}
