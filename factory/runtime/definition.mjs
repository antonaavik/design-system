// Reads the factory files and checks that this runtime can run them.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse } from 'yaml';

const list = (to) => (typeof to === 'string' ? [{ stage: to }] : to);

async function readMarkdown(root, file) {
  const [, front, body] = (await readFile(join(root, file), 'utf8')).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
  if (!front) throw new Error(`${file} must start with settings between --- lines.`);
  return { settings: parse(front) ?? {}, body };
}

async function readWorker(root, name, defaults) {
  const { settings, body } = await readMarkdown(root, `workers/${name}/worker.md`);
  return { name, role: settings.workerRole, model: (settings.harness ?? defaults.harness).model, tools: settings['x-tools'] ?? [], results: settings['x-results'] ?? [], prompt: body.trim() };
}

export async function readFactory(root, modules) {
  const { blueprint, repositories, workerDefaults } = parse(await readFile(join(root, 'factory.yaml'), 'utf8'));
  const stages = {};
  for (const [name, s] of Object.entries(blueprint.stages)) {
    stages[name] = { name, module: s['x-module'], prompt: s.prompt, to: list(s.to), worker: await readWorker(root, s.worker, workerDefaults) };
  }
  const start = blueprint.start.to;
  const { settings: automation } = await readMarkdown(root, 'automations/new-component/automation.md');
  const [trigger] = automation.triggers;
  const watch = { label: trigger.filter.labels.in[0], seconds: automation['x-check-every-seconds'] };
  const problems = [];
  if (trigger.provider !== 'github' || trigger.event !== 'issue_labeled' || !watch.label || !(watch.seconds >= 10)) problems.push('automations/new-component must start on a GitHub label and look at most every 10 seconds');
  if (!stages[start]) problems.push(`start goes to "${start}", which does not exist`);
  for (const s of Object.values(stages)) {
    if (s.module ? !modules.includes(s.module) : s.worker.role === 'foreman') problems.push(`${s.name}: there is no module "${s.module ?? ''}"`);
    if (!s.module && (!s.worker.tools.length || !s.worker.results.length)) problems.push(`${s.name}: worker ${s.worker.name} needs x-tools and x-results`);
    for (const edge of s.to) {
      if (edge.stage !== 'end' && !stages[edge.stage]) problems.push(`${s.name} goes to "${edge.stage}", which does not exist`);
      if (!s.module && edge.when && !s.worker.results.includes(edge.when)) problems.push(`${s.name}: worker ${s.worker.name} never returns "${edge.when}"`);
    }
  }
  if (problems.length) throw new Error(`The factory files have problems:\n- ${problems.join('\n- ')}`);
  return { repository: repositories[0], start, stages, maxBuilds: blueprint['x-max-builds'], watch };
}
