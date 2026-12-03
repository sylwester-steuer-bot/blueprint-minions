export function githubPublisher({ token, repository, baseBranch, fetcher = fetch }) {
  return async ({ input, branch, report }) => {
    const response = await fetcher(`https://api.github.com/repos/${repository}/pulls`, {
      method: 'POST', redirect:'manual', signal: AbortSignal.timeout(30000),
      headers: { 'User-Agent': 'Blueprint-Minions', Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2026-03-10' },
      body: JSON.stringify({ title: `${input.taskId}: poprawa literówki`, head: branch, base: baseBranch,
        body: `Zgłoszenie: ${input.taskId}\n\nPoprawa: „${input.incorrectText}” → „${input.correctText}”.\n\nPliki:\n${report.files.map(p => `- ${p}`).join('\n')}\n\nWeryfikacja (próba ${report.attempts}/2):\n${report.checks.map(c => `- ${c.ok ? 'OK' : 'BŁĄD'}: ${c.name}`).join('\n')}\n\nWykonano przez agenta AI Minion. Wymagany Code Review człowieka. Agent nie scala ani nie wdraża zmian.` })
    });
    if (!response.ok) throw new Error(`GitHub PR: HTTP ${response.status}. Gałąź robocza pozostaje do sprawdzenia.`);
    const pr = await response.json();
    if (typeof pr.html_url !== 'string' || !pr.html_url.startsWith(`https://github.com/${repository}/pull/`)) throw new Error('GitHub zwrócił niepoprawny adres PR.');
    return pr.html_url;
  };
}
