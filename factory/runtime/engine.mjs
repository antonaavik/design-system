// Moves one job through the stages. Knows nothing about components, GitHub or Claude.
export async function runJob({ factory, modules, runAgent, run, job, report = () => {} }) {
  const log = [];
  const sessions = {};
  let problems = [];
  let notes = []; // from the last build, for the reviewer
  let builds = 0;
  let name = factory.start;
  while (name !== 'end') {
    const stage = factory.stages[name];
    const isBuild = !stage.module && stage.worker.tools.includes('Write');
    if (isBuild && ++builds > factory.maxBuilds) return { finished: false, reason: `Still not right after ${factory.maxBuilds} rounds.`, problems, log };
    report({ stage: name, state: 'start', round: isBuild ? builds : undefined });
    const out = stage.module
      ? await modules[stage.module]({ run, job, repository: factory.repository, log })
      // The builder continues its own conversation. The reviewer starts fresh each time, so it does not defend an earlier opinion.
      : await runAgent({ run, stage, job, problems: isBuild ? problems : [], notes: isBuild ? [] : notes, session: isBuild ? sessions[name] : undefined });
    if (isBuild) notes = out.notes ?? [];
    if (out.session) sessions[name] = out.session;
    log.push({ stage: name, ...out });
    const edge = stage.to.find((e) => !e.when || e.when === out.result);
    report({ stage: name, state: 'end', ...out, next: edge?.stage });
    if (!edge) return { finished: false, reason: `${name}: ${out.result}. ${out.summary}`, problems: out.problems ?? out.notes ?? [], log };
    // What a check found goes to the next build.
    problems = out.problems ?? (stage.module || isBuild ? [] : (out.notes ?? []));
    name = edge.stage;
  }
  return { finished: true, log };
}
