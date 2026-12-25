// Shows what the factory does: a moving picture in a terminal, and plain lines everywhere else.
import { clean, clock, draw } from './draw.mjs';

const earlier = (a, b, stages) => stages.findIndex((s) => s.name === a) < stages.findIndex((s) => s.name === b);

// Turns the events of a run into the state that draw() shows.
export function tracker(factory, now = Date.now) {
  const state = {
    repository: `${factory.repository.owner}/${factory.repository.name}`, label: factory.watch.label, seconds: factory.watch.seconds, maxRounds: factory.maxBuilds,
    stages: [], job: null, done: false, finished: [],
  };
  const reset = () => { state.stages = Object.values(factory.stages).map((s) => ({ name: s.name, agent: !s.module, state: 'waiting' })); state.done = false; };
  reset();
  return {
    state,
    idle: () => { reset(); state.job = null; },
    start: (issue, title) => { reset(); state.job = { issue, title, started: now(), log: [] }; },
    report: (e) => {
      const stage = state.stages.find((s) => s.name === e.stage);
      if (e.title) state.job.title = e.title;
      if (e.state === 'start') {
        stage.state = 'active';
        state.job.stageStarted = now();
        if (e.round) state.job.round = e.round;
        return;
      }
      stage.state = !e.next ? 'bad' : earlier(e.next, e.stage, state.stages) && e.next !== 'end' ? 'back' : 'good';
      state.job.log.push({ stage: e.stage, state: stage.state, text: e.summary, started: state.job.stageStarted, ended: now() });
    },
    finish: (url) => {
      state.job.ended = now();
      state.done = Boolean(url);
      for (const s of state.stages) if (s.state === 'active') s.state = 'bad';
      state.finished.push({ issue: state.job.issue, url });
    },
  };
}

export function plainDisplay(factory, { write = console.log, now = Date.now } = {}) {
  let started;
  return {
    say: write,
    idle: () => write(`\nWaiting for issues with the "${factory.watch.label}" label. Looks every ${factory.watch.seconds} seconds. Press Ctrl+C to stop.`),
    start: (issue, title) => { started = now(); write(`\nIssue ${issue}${title ? `: ${clean(title)}` : ''}`); },
    report: (e) => write(e.state === 'start' ? `${clock(now() - started).padStart(5)}  ${e.stage}${e.round > 1 ? `, round ${e.round}` : ''}...` : `       ${e.result}: ${clean(e.summary)}`),
    finish: () => {},
    close: () => {},
  };
}

export function liveDisplay(factory, { out = process.stdout, colour = true } = {}) {
  const track = tracker(factory);
  let frame = 0;
  let shown = 0;
  const erase = () => { if (shown) out.write(`\u001b[${shown}A\u001b[0J`); shown = 0; };
  const paint = () => {
    const height = (out.rows ?? 40) - 1;
    const lines = draw(track.state, { width: out.columns ?? 80, height, now: Date.now(), frame, colour }).slice(0, height);
    // One write per frame, and each line is replaced instead of cleared first, so it does not flicker.
    out.write(`${shown ? `\u001b[${shown}A` : ''}${lines.map((l) => `${l}\u001b[K\n`).join('')}\u001b[0J`);
    shown = lines.length;
  };
  const resized = () => { out.write('\u001b[2J\u001b[H'); shown = 0; paint(); };
  const timer = setInterval(() => { frame++; paint(); }, 120);
  const close = () => { clearInterval(timer); out.off('resize', resized); out.write('\u001b[?25h'); };
  out.on('resize', resized);
  out.write('\u001b[?25l');
  process.once('exit', () => out.write('\u001b[?25h'));
  process.once('SIGINT', () => { close(); process.exit(130); });
  const then = (change) => (...args) => { change(...args); paint(); };
  paint();
  return {
    say: (text) => { erase(); out.write(`${text}\n`); paint(); },
    idle: then(track.idle),
    start: then(track.start),
    report: then(track.report),
    // The finished picture stays on screen, and a new one starts below it.
    finish: (url) => { track.finish(url); paint(); shown = 0; },
    close,
  };
}

export const createDisplay = (factory, { plain = false } = {}) =>
  !plain && process.stdout.isTTY && process.env.TERM !== 'dumb' ? liveDisplay(factory, { colour: !process.env.NO_COLOR }) : plainDisplay(factory);
