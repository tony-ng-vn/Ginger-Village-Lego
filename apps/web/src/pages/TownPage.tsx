import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { StartHouseModal } from '../components/StartHouseModal';
import { deliveries, districts, townStatus } from '../lib/album';
import { cozyAudio } from '../lib/audio';
import { housePlans, type HousePlan } from '../lib/housePlans';
import { TownScene } from '../three/TownScene';
import { visitors } from '../three/WinterVisitor';
import '../styles/plans.css';
import '../styles/town.css';

const Railway = lazy(() => import('./RailwayPage'));
interface TownProps {
  onCreate: (name: string, title: string, plan: HousePlan) => Promise<void>;
  muted: boolean;
  toggleMute: () => void;
}

export function TownPage(props: TownProps) {
  if (new URLSearchParams(location.search).has('railway')) {
    return <Suspense fallback={<main className="album" role="status">Opening the railway...</main>}>
      <Railway muted={props.muted} toggleMute={props.toggleMute} />
    </Suspense>;
  }
  return <Town {...props} />;
}

function Town({ onCreate, muted, toggleMute }: TownProps) {
  const [gifts, setGifts] = useState(deliveries);
  const count = gifts.filter(Boolean).length;
  const [town, setTown] = useState(townStatus);
  const [choice, setChoice] = useState<HousePlan>();
  const [starting, setStarting] = useState<HousePlan>();
  const [beat, setBeat] = useState(-1);
  const { district, level, entries, finished } = town;
  const homes = useMemo(() => entries.flatMap((entry, i) => entry.finished ? [i] : []), [entries]);
  const selected = choice && district.plans.includes(choice) && !homes.includes(housePlans.indexOf(choice))
    ? choice : town.next;
  const playing = beat >= 0;
  const animal = visitors[level - 1];
  useEffect(() => {
    const old = document.title;
    document.title = 'Our town | Gingerbread Village';
    const reload = () => { setTown(townStatus()); setGifts(deliveries()); };
    const hide = () => { if (document.hidden) setBeat(-1); };
    window.addEventListener('storage', reload);
    window.addEventListener('pageshow', reload);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('storage', reload);
      window.removeEventListener('pageshow', reload);
      document.removeEventListener('visibilitychange', hide);
      document.title = old;
    };
  }, []);
  useEffect(() => {
    if (beat < 0) return;
    const note = homes[beat];
    if (note === undefined) return setBeat(-1);
    // The first note waits for the audio context to wake up on a phone.
    const start = window.setTimeout(() => cozyAudio.playTownNote(note), beat === 0 ? 70 : 0);
    const next = window.setTimeout(() => setBeat(beat + 1 === homes.length ? -1 : beat + 1),
      beat + 1 === homes.length ? 940 : beat % 4 === 3 ? 680 : 405);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(next);
    };
  }, [beat, homes]);

  return (
    <main className="album town">
      <nav aria-label="Village">
        <a href="/">Gingerbread Village</a>
        <a href="/village?plans">House plans</a>
      </nav>
      <div className="town-spread">
        <section className="town-map" aria-label="Our town">
          <div className="town-snow" role="img"
            aria-label={'Our Christmas tree with ' + visitors.slice(0, level).join(', ') +
              (count ? '. ' + count + (count === 1 ? ' gift delivered' : ' gifts delivered') : '') +
              (finished ? '. Built here: ' + homes.map(i => housePlans[i]!.name).join(', ') : '')}>
            <TownScene gifts={gifts} homes={homes} next={selected && housePlans.indexOf(selected)}
              level={level} playing={homes[beat]} />
          </div>
          <div className="town-song">
            <span>{finished} of {entries.length} homes</span>
            <a href="/village?town&railway" aria-label="Play railway">
              Play railway{count > 0 && ' ' + count + '/' + gifts.length}
            </a>
            {finished > 0 && <button type="button" onClick={() => {
              if (playing) setBeat(-1);
              else {
                cozyAudio.unlock();
                setBeat(0);
              }
            }}>{playing ? 'Stop tune' : 'Play our tune'}</button>}
            {finished > 0 && muted && <button type="button" onClick={toggleMute}>Unmute</button>}
          </div>
        </section>
        <section className="town-page" aria-labelledby="district">
          <header>
            <span>Level {level} of {districts.length}</span>
            {selected && <span>{town.count} of {district.plans.length} built</span>}
          </header>
          <h1 id="district">{selected ? district.name : 'Everyone is home'}</h1>
          <p>{selected ? district.story : 'All eight neighbors are here. Play the whole song together.'}</p>
          {selected ? <>
            <div className="town-options">
              {district.plans.map(plan => {
                const done = homes.includes(housePlans.indexOf(plan));
                const picture = <img src={'/plans/' + plan.id + '.webp'} alt="" width="660" height="540" />;
                return district.plans.length === 1 ? <div key={plan.id}>{picture}</div> : (
                  <button key={plan.id} type="button" disabled={done} aria-label={plan.name + (done ? ' built' : '')}
                    aria-pressed={plan === selected} onClick={() => setChoice(plan)}>
                    {picture}
                    {done && <span>Built</span>}
                  </button>
                );
              })}
            </div>
            <p className="town-clue">{district.choices === 1 ? 'Follow the book together. Each of you has a piece.' :
              district.choices === 2 ? 'Match the picture to one of two pieces.' :
              'Use the clues to pick from ' + district.choices + ' pieces. You can help each other.'}</p>
            <button type="button" className="brick-button" onClick={() => {
              setBeat(-1);
              setStarting(selected);
            }}>Build {selected.name}</button>
          </> : <a href="/village?plans" className="brick-button">Build another house</a>}
          <small>{selected ? 'Look for the ' + animal + ' by the house.' : '21 homes, 21 notes.'} Saved in this browser.</small>
        </section>
      </div>
      {starting && <StartHouseModal onClose={() => setStarting(undefined)} planName={starting.name}
        onCreate={(name, title) => onCreate(name, title ?? starting.name, starting)} />}
    </main>
  );
}
