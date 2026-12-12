import { useEffect, useRef, useState } from 'react';
import { StartHouseModal } from '../components/StartHouseModal';
import { albumStatus, districtFor, districts } from '../lib/album';
import { type HousePlan } from '../lib/housePlans';
import { PlanPreview } from '../three/plans/PlanPreview';
import '../styles/plans.css';

export function PlansPage({ onCreate }: {
  onCreate: (nickname: string, title: string, plan: HousePlan) => Promise<void>;
}) {
  const [entries, setEntries] = useState(albumStatus);
  const [selected, setSelected] = useState(() => {
    const requested = new URLSearchParams(location.search).get('plans');
    const index = entries.findIndex(({ plan }) => plan.id === requested);
    return index >= 0 ? index : Math.max(0, entries.findIndex(entry => entry.open && !entry.finished));
  });
  const [starting, setStarting] = useState(false);
  const selection = useRef<HTMLButtonElement>(null);
  const { plan, open } = entries[selected]!;
  const area = districtFor(plan);
  const level = districts.indexOf(area) + 1;
  const previous = districts[level - 2];
  useEffect(() => {
    const old = document.title;
    document.title = 'House plans | Gingerbread Village';
    const refresh = () => setEntries(albumStatus());
    window.addEventListener('storage', refresh);
    window.addEventListener('pageshow', refresh);
    selection.current?.scrollIntoView({ block: 'nearest' });
    return () => {
      document.title = old;
      window.removeEventListener('storage', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  return (
    <main className="album">
      <nav aria-label="Village">
        <a href="/">Gingerbread Village</a>
        <a href="/village?town">Our town</a>
      </nav>
      <div className="album-spread">
        <section className="album-scene" aria-labelledby="house-name">
          <PlanPreview plan={plan} />
          <div className="album-copy" aria-live="polite" aria-atomic="true">
            <span>Level {level} / {plan.style}</span>
            <h2 id="house-name">{plan.name}</h2>
            <p>{plan.detail}</p>
            <div className="plan-action">
              {open
                ? <button className="brick-button" onClick={() => setStarting(true)}>Build together</button>
                : <strong>{level === 2 ? 'Finish Hearth Cottage to open this plan.' :
                    'Finish ' + previous?.name + ' to open this plan.'}</strong>}
            </div>
          </div>
        </section>
        <section className="album-leaf" aria-labelledby="plans-title">
          <header>
            <h1 id="plans-title">House plans</h1>
            <span>{entries.filter(entry => entry.open).length} of {entries.length} open</span>
          </header>
          <div className="album-index">
            {entries.map(({ plan: item, open, finished }, index) => (
              <button key={item.id} aria-pressed={selected === index}
                ref={index === selected ? selection : undefined}
                onClick={() => {
                  setSelected(index);
                  history.replaceState(history.state, '', '/village?plans=' + item.id);
                }}>
                <small>{finished ? 'Built' : open ? 'Open' : String(index + 1).padStart(2, '0')}</small>
                <img
                  sizes="(max-width: 740px) and (orientation: portrait) 33vw, (max-height: 540px) 25vw, min(17vw, 234px)"
                  srcSet={`/plans/330/${item.id}.webp 330w, /plans/${item.id}.webp 660w`}
                  src={`/plans/${item.id}.webp`}
                  width="660"
                  height="540"
                  alt=""
                />
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
      {starting && open && <StartHouseModal onClose={() => setStarting(false)} planName={plan.name}
        onCreate={(name, title) => onCreate(name, title ?? plan.name, plan)} />}
    </main>
  );
}
