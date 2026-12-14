const { execFileSync } = require('node:child_process');
const { currentProduction, productionChanges } = require('./guarded-release');

const MARKER = '<!-- akyodex:production-activation -->';
const OVERDUE = '<!-- overdue -->';
const MANUAL = '<!-- manual -->';

function activationStatus(base, target, root = process.cwd(), now = Date.now()) {
  const changes = productionChanges(base, target, root);
  if (!changes.length) return null;
  // Measure from the first unactivated main commit, not the tip: catalog edits
  // must not continually reset the clock. Ignore pre-merge branch history.
  const times = execFileSync('git', ['log', '--first-parent', '--reverse', '--format=%ct', `${base}..${target}`], {
    cwd: root, encoding: 'utf8',
  });
  const since = Number(times.split('\n')[0]) * 1000;
  if (!since) throw new Error('Cannot determine activation lag');
  const manual = changes.some(change => !change.allowed);
  const overdue = now - since >= 24 * 60 * 60 * 1000;
  if (!manual && !overdue) return null;
  return { base, target, manual, overdue, since: new Date(since).toISOString() };
}

async function syncReminder(github, repo, status) {
  const issues = github.rest.issues;
  const open = await github.paginate(issues.listForRepo, {
    ...repo, state: 'open', creator: 'github-actions[bot]', per_page: 100,
  });
  const current = open.find(issue => !issue.pull_request && issue.user.login === 'github-actions[bot]' &&
    issue.body?.startsWith(MARKER));
  if (!status) {
    if (current) await issues.update({ ...repo, issue_number: current.number, state: 'closed' });
    return;
  }

  const { base, target, manual, overdue, since } = status;
  const url = `https://github.com/${repo.owner}/${repo.repo}`;
  const title = `[本番反映] ${manual ? '手動 activate が必要です' : '自動反映を確認してください'}${overdue ? '（24時間以上）' : ''}`;
  const body = [
    MARKER, `<!-- revision:${base}:${target} -->`, overdue ? OVERDUE : '', manual ? MANUAL : '',
    `本番 \`${base.slice(0, 8)}\` と main \`${target.slice(0, 8)}\` の[差分](${url}/compare/${base}...${target})があります。最初の未反映コミット: ${since}`,
    manual
      ? '自動反映の許可範囲外の変更があります。差分と CI、切り戻し中でないことを確認し、必要に応じて main で activate してください。'
      : '許可範囲内の差分が24時間以上残っています。同期と自動反映の実行結果を確認してください。',
    `[本番ワークフロー](${url}/actions/workflows/deploy-cloudflare-workers-production.yml) | 警告条件が解消すると自動で閉じます。`,
  ].filter(Boolean).join('\n\n');
  if (!current) {
    await issues.create({ ...repo, title, body, assignees: [repo.owner] });
  } else if (current.body !== body || current.title !== title) {
    const ref = { ...repo, issue_number: current.number };
    const previous = current.body.match(/<!-- revision:([a-f0-9]{40}):([a-f0-9]{40}) -->/);
    const becameManual = manual && (!current.body.includes(MANUAL) || previous?.[1] !== base);
    if (becameManual || (overdue && !current.body.includes(OVERDUE))) {
      // The comment may already have been sent before a failed issue update.
      // The last saved tip stays stable during retries, but changes after a revert.
      const marker = becameManual
        ? `<!-- akyodex:manual:${base}:${since}:${previous?.[2] ?? 'initial'} -->`
        : `<!-- akyodex:overdue:${base}:${since} -->`;
      const comments = await github.paginate(issues.listComments, { ...ref, per_page: 100 });
      if (!comments.some(c => c.user?.login === 'github-actions[bot]' && c.body?.startsWith(marker))) {
        const message = becameManual
          ? '自動反映の許可範囲外の変更が残っています。手動 activate が必要です。'
          : '本番との差分が24時間以上残っています。反映状況を再確認してください。';
        await issues.createComment({ ...ref, body: `${marker}\n${message}` });
      }
    }
    await issues.update({ ...ref, title, body });
  }
}

async function monitor(github, repo) {
  const { tag } = await currentProduction();
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const status = activationStatus(tag, head);
  console.log({ production: tag, main: head, status });
  await syncReminder(github, repo, status);
}

module.exports = { activationStatus, syncReminder, monitor };
