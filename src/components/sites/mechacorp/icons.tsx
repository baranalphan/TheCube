/* eslint-disable @next/next/no-img-element */
/** Site identity in one place: rename the studio here and in public/sites/mechacorp/data/scene.json. */
export const SITE = {
  name: "Studio Name",
  collection: "Objects in Steel",
  logo: "/sites/mechacorp/brand/mark.svg",
};

export function Mark() {
  return <img className="hs-mark" src={SITE.logo} alt="" width={55.5807} height={48.126} />;
}

export function Die({ rolling }: { rolling: boolean }) {
  return (
    <svg className="hs-die" data-rolling={rolling} width="22" height="22" viewBox="0 0 22 22" aria-hidden>
      <rect x="1.5" y="1.5" width="19" height="19" rx="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      {[
        [7, 7],
        [15, 7],
        [11, 11],
        [7, 15],
        [15, 15],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="1.6" fill="currentColor" />
      ))}
    </svg>
  );
}

export function Loader({ ratio, done, failed }: { ratio: number; done: boolean; failed?: boolean }) {
  const pct = Math.round(ratio * 100);
  return (
    <div className="hs-loader" data-state={failed ? "failed" : done ? "complete" : "loading"} data-done={done} aria-hidden={done}>
      <Mark />
      {failed ? (
        <div className="hs-loader-meter" role="status">
          <p className="hs-loader-message">
            The scene couldn’t start.
            <br />
            Please reload the page.
          </p>
        </div>
      ) : (
        <div
          className="hs-loader-meter"
          role="progressbar"
          aria-label={`Loading ${SITE.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div className="hs-loader-bar">
            <div style={{ transform: `scaleX(${ratio})` }} />
          </div>
          <span>{pct}%</span>
        </div>
      )}
    </div>
  );
}
