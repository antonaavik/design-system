// npm run factory -- --demo shows the factory at work for about 25 seconds. It uses no agents and no GitHub.
import { setTimeout as wait } from 'node:timers/promises';

const story = [
  ['prepare', 'ready', 'Build Button', 'build', 2],
  ['build', 'done', 'A native button with four types and two sizes.', 'verify', 5, 1],
  ['verify', 'failed', '✗ lint:css', 'build', 2],
  ['build', 'done', 'A native button with four types and two sizes.', 'verify', 3, 2],
  ['verify', 'passed', 'All checks passed.', 'review', 2],
  ['review', 'approved', 'Every row of the Figma tables is in the CSS.', 'deliver', 4],
  ['deliver', 'delivered', 'https://github.com/example/pull/1', 'end', 2],
];

export async function demo(display) {
  display.idle();
  await wait(2500);
  display.start(1, 'Build Button (demo)');
  for (const [stage, result, summary, next, seconds, round] of story) {
    display.report({ stage, state: 'start', round });
    await wait(seconds * 1000);
    display.report({ stage, state: 'end', result, summary, next });
  }
  display.finish('https://github.com/example/pull/1');
  display.close();
  console.log('\n This was a demo. Nothing was built or sent.');
}
