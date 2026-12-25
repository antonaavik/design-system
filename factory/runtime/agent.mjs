// Runs an agent stage with Claude Code. The agent can only use files in its copy of the repository: it has no terminal,
// no web access and no connection to GitHub or Figma.
import { homedir } from 'node:os';
import { join } from 'node:path';
import { existsSync } from 'node:fs';

const installed = join(homedir(), '.local/bin/claude');

const answer = (results) => ({
  type: 'object',
  properties: { result: { type: 'string', enum: results }, summary: { type: 'string' }, notes: { type: 'array', items: { type: 'string' } } },
  required: ['result', 'summary', 'notes'],
  additionalProperties: false,
});

export function stagePrompt(stage, job, problems, notes = []) {
  if (stage.session && problems.length) return `Problems found in your work:\n\n${problems.join('\n\n')}\n\nFix them, then answer again for the whole component.`;
  return [
    stage.prompt,
    `The component's folder is components/${job.folder}/.`,
    ...(problems.length ? [`Problems to fix:\n\n${problems.join('\n\n')}`] : []),
    ...(notes.length ? [`The builder listed these points for a person to check:\n\n${notes.map((n) => `- ${n}`).join('\n')}`] : []),
    `This is GitHub issue ${job.issue}, "${job.title}":\n\n${job.body}`,
  ].join('\n\n');
}

export async function runAgent({ run, stage, job, problems, notes, session }) {
  const { worker } = stage;
  const args = ['-p', '--restricted', '--strict-mcp-config', '--no-chrome', '--disable-slash-commands',
    '--tools', worker.tools.join(','), '--permission-mode', worker.tools.includes('Write') ? 'acceptEdits' : 'dontAsk', '--permission-prompts', 'none',
    '--model', worker.model, '--append-system-prompt', worker.prompt, '--output-format', 'json', '--json-schema', JSON.stringify(answer(worker.results))];
  if (session) args.push('--resume', session);
  const { stdout, stderr } = await run(existsSync(installed) ? installed : 'claude', args, {
    cwd: job.work, input: stagePrompt({ ...stage, session }, job, problems, notes), minutes: 30, allowFailure: true,
  });
  let reply;
  try { reply = JSON.parse(stdout); } catch { throw new Error(`The ${worker.name} agent gave no readable answer:\n${(stderr || stdout).trim().slice(-2000)}`); }
  if (Array.isArray(reply)) reply = reply.at(-1);
  const out = reply.structured_output;
  if (reply.is_error || !worker.results.includes(out?.result)) throw new Error(`The ${worker.name} agent stopped early: ${reply.result || reply.subtype}`);
  return { result: out.result, summary: out.summary, notes: out.notes, session: reply.session_id };
}
