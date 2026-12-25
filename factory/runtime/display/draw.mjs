// Draws the factory as lines of text. Takes the state and the time and returns a picture, so it can be tested.
const CODES = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33, cyan: 36 };
const SPIN = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
const SMOKE = [['  ░ ', ' ▒  '], [' ░  ', ' ▒░ '], ['░   ', ' ░▒ '], ['  ░ ', ' ▒░ ']];
const LOOK = {
  waiting: { colour: 'dim', sign: '·' },
  active: { colour: 'cyan' },
  good: { colour: 'green', sign: '✓' },
  back: { colour: 'yellow', sign: '↩' },
  bad: { colour: 'red', sign: '✗' },
};
const STATION = 11;

// Text from GitHub and the agents must not be able to control the terminal.
export const clean = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
const cut = (text, width) => { const c = [...text]; return c.length > width ? `${c.slice(0, Math.max(0, width - 1)).join('')}…` : text; };
const middle = (text, width) => { const t = cut(text, width); const left = Math.floor((width - [...t].length) / 2); return ' '.repeat(left) + t + ' '.repeat(width - left - [...t].length); };
export const clock = (ms) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;

export function draw(state, { width, height = 40, now, frame, colour = true }) {
  const paint = (names, text) => (colour ? `\u001b[${names.split(' ').map((n) => CODES[n]).join(';')}m${text}\u001b[0m` : text);
  const { stages, job } = state;
  const active = stages.findIndex((s) => s.state === 'active');
  const line = stages.length * STATION + (stages.length - 1);
  const room = Math.min(width - 2, 96);
  const spin = SPIN[frame % SPIN.length];
  const look = (s) => LOOK[s.state];
  const sign = (s) => (s.state === 'active' ? spin : look(s).sign);
  const sides = (left, right, style = 'dim') => {
    const r = cut(right, Math.floor(room / 2));
    const l = cut(left, room - [...r].length - 2);
    return paint('bold', l) + ' '.repeat(room - [...l].length - [...r].length) + paint(style, r);
  };

  const out = ['', sides('▚▚ DESIGN SYSTEM FACTORY', state.repository), ''];

  if (room >= line) {
    const each = (f) => stages.map(f).join(' ');
    // The chimney of the working station smokes.
    for (const row of [0, 1]) out.push(each((s, i) => (i === active ? paint('dim', middle(SMOKE[Math.floor(frame / 3) % SMOKE.length][row], STATION)) : ' '.repeat(STATION))));
    out.push(each((s) => paint(look(s).colour, middle('▐█▌', STATION))));
    out.push(each((s) => paint(look(s).colour, `╭${'─'.repeat(3)}┴─┴${'─'.repeat(3)}╮`)));
    out.push(each((s) => paint(look(s).colour, '│') + paint(s.state === 'waiting' ? 'dim' : `bold ${look(s).colour}`, middle(s.name.toUpperCase(), STATION - 2)) + paint(look(s).colour, '│')));
    out.push(each((s) => paint(look(s).colour, `│${middle(sign(s), STATION - 2)}│`)));
    out.push(each((s) => paint(look(s).colour, '│') + paint('dim', middle(s.agent ? 'agent' : 'script', STATION - 2)) + paint(look(s).colour, '│')));
    out.push(each((s) => paint(look(s).colour, `╰${'─'.repeat(STATION - 2)}╯`)));
    // The belt moves while something is being made, and carries the component to the station that works on it.
    const belt = [...'━'.repeat(line)].map((c, i) => (active >= 0 && (i - frame + 4000) % 4 === 0 ? '╸' : c));
    const at = active >= 0 ? active : state.done ? stages.length - 1 : -1;
    if (at < 0) out.push(paint('dim', belt.join('')));
    else {
      const x = at * (STATION + 1) + Math.floor(STATION / 2) - 1;
      out.push(paint('dim', belt.slice(0, x).join('')) + paint(`bold ${active >= 0 ? 'cyan' : 'green'}`, '[■]') + paint('dim', belt.slice(x + 3).join('')));
    }
    out.push(paint('dim', [...' '.repeat(line)].map((_, i) => (i % 6 === 2 ? (active >= 0 && Math.floor(frame / 2) % 2 ? '◌' : '○') : ' ')).join('')));
  } else {
    for (const s of stages) out.push(`${paint(look(s).colour, sign(s))} ${paint(s.state === 'active' ? 'bold cyan' : look(s).colour, s.name)}`);
  }
  out.push('');

  if (job) {
    const round = job.round ? `Round ${job.round} of ${state.maxRounds}  ·  ` : '';
    out.push(sides(clean(`Issue ${job.issue}${job.title ? `  ${job.title}` : ''}`), `${round}${clock((job.ended ?? now) - job.started)}`, 'cyan'), '');
    const rows = Math.max(1, Math.min(10, height - out.length - 4));
    const log = active >= 0 ? [...job.log, { stage: stages[active].name, state: 'active', text: 'working', started: job.stageStarted }] : job.log;
    for (const l of log.slice(-rows)) {
      const time = clock((l.ended ?? now) - l.started);
      const text = cut(clean(l.text), room - 12 - time.length - 2);
      out.push(`${paint(LOOK[l.state].colour, l.state === 'active' ? spin : LOOK[l.state].sign)} ${cut(l.stage, 9).padEnd(9)} ${l.state === 'active' ? paint('cyan', text) : text}${' '.repeat(Math.max(1, room - 12 - [...text].length - time.length))}${paint('dim', time)}`);
    }
  } else {
    const dots = '.'.repeat(Math.floor(frame / 5) % 4);
    out.push(paint('bold', cut(`Waiting for an issue with the "${state.label}" label${dots}`, room)), paint('dim', cut(`Looks every ${state.seconds} seconds`, room)));
    if (state.finished.length) out.push('');
    for (const f of state.finished.slice(-5)) out.push(`${paint(f.url ? 'green' : 'red', f.url ? '✓' : '✗')} ${cut(clean(`Issue ${f.issue}  ${f.url ?? 'stopped, see above'}`), room - 2)}`);
  }
  if (!job?.ended) out.push('', paint('dim', 'Ctrl+C to stop'));
  return out.map((l) => (l ? ` ${l}` : l));
}
