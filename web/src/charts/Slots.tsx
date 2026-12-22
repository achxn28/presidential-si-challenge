import { LAND, STRAIN_KEY, day, hourOfDay, isMidnight, strainColor } from "../lib/look";
import type { Advice, Meta, PlanKey } from "../lib/types";

/** Every hour and grid the job could use. Color is expected strain, blue bars are the job. */
export function Slots({ meta, advice, plan }: { meta: Meta; advice: Advice; plan: PlanKey }) {
  const { gw } = advice.plans[plan];
  const { home, sites, deadline, site_limit_gw } = advice.request;
  const rows = meta.regions
    .map((region, r) => ({ region, r }))
    .filter(({ region }) => region.key === home || sites.includes(region.key))
    .sort((a, b) => Number(b.region.key === home) - Number(a.region.key === home));
  const midnight = advice.time.findIndex(isMidnight);
  /** Every third hour gets a label, unless it would run into the name of the new day. */
  const label = (t: number, h: number) =>
    h === midnight ? day(t).split(",")[0] : h % 3 === 0 && (h > midnight + 1 || h < midnight - 1) ? hourOfDay(t).replace(" ", "") : "";
  return (
    <figure className="slots">
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <td />
              {advice.time.map((t, h) => (
                <th key={t} scope="col" className={h === midnight ? "midnight" : h % 6 || (h < midnight && h > midnight - 5) ? "minor" : ""}>
                  <span>{label(t, h)}</span>
                  <span className="hidden">{day(t)} {hourOfDay(t)}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ region, r }) => (
              <tr key={region.key}>
                <th scope="row">
                  {region.name}
                  {region.key === home && <small> home</small>}
                </th>
                {advice.time.map((t, h) => {
                  const share = advice.expected_share[h][r];
                  const load = gw[h][r];
                  const text = `${region.name}, ${day(t)} ${hourOfDay(t)}: ${load.toFixed(2)} GW of the job, grid expected at ${Math.round(100 * share)}% of its record`;
                  return (
                    <td
                      key={t}
                      title={text}
                      className={h >= deadline ? "late" : ""}
                      style={{ background: h >= deadline ? undefined : (strainColor(share) ?? LAND) }}
                    >
                      <span className="hidden">{text}</span>
                      {load > 0.01 * site_limit_gw && <i style={{ height: `${(100 * load) / site_limit_gw}%` }} />}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption>
        <span><i className="job" /> The job. A full cell is {site_limit_gw.toFixed(1)} GW</span>
        <span>Expected demand, share of record</span>
        {STRAIN_KEY.map((k) => (
          <span key={k.label}><i style={{ background: k.color }} /> {k.label}</span>
        ))}
      </figcaption>
    </figure>
  );
}
