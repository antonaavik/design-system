// Runs a program and returns its output. Never goes through a shell, so text from an issue cannot become a command.
import { spawn } from 'node:child_process';

// Programs get only these settings, so no tokens or keys from the terminal reach the agents or the tests.
const KEEP = ['PATH', 'HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'SSH_AUTH_SOCK'];
const env = () => Object.fromEntries(KEEP.filter((k) => process.env[k]).map((k) => [k, process.env[k]]));

export function run(command, args, { cwd, input, minutes = 10, allowFailure = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: { ...env(), CI: 'true' } });
    let stdout = '';
    let stderr = '';
    let late = false;
    const timer = setTimeout(() => { late = true; child.kill(); }, minutes * 60_000);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.stdin.on('error', () => {}); // the program may stop before it has read everything
    child.stdin.end(input ?? '');
    child.on('error', (e) => { clearTimeout(timer); reject(new Error(`Could not start ${command}: ${e.message}`)); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (late) return reject(new Error(`${command} took longer than ${minutes} minutes and was stopped.`));
      if (code !== 0 && !allowFailure) return reject(new Error(`${command} ${args.slice(0, 2).join(' ')} failed:\n${(stderr || stdout).trim().slice(-3000)}`));
      resolve({ code, stdout, stderr });
    });
  });
}
