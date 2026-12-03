import { safeFailure } from './errors.js';
import { discoverCandidates } from './discovery.js';
import { validateRepair, planEdits } from './policy.js';

export async function runMinion(raw, { config, workspace, planner, publish, publishEnabled = false, onProgress = async () => {} }) {
  const report = { state: 'running', attempts: 0, files: [], checks: [], history: [], branch: null, pullRequestUrl: null, message: '' };
  let input;
  let stage='prepare';
  try { input = validateRepair(raw, config); }
  catch (error) { return { ...report, state: 'rejected', message: error.message }; }
  try {
    await onProgress('Przygotowanie odizolowanego katalogu i gałęzi');
    report.branch = (await workspace.prepare(input.taskId)).branch;
    const originals = await workspace.files();
    stage='discovery';
    await onProgress('Wyszukiwanie tekstu i powiązań ze stronami aplikacji');
    let candidates;
    try { candidates = discoverCandidates(originals, input, config); }
    catch (error) {
      if(error.code !== 'TOO_MANY_CANDIDATES') throw error;
      return { ...report, state:'human_required', message:'Znaleziono zbyt wiele wystąpień. Doprecyzuj formularz lub miejsce na stronie przed ponownym uruchomieniem.' };
    }
    report.discovery = { scope:input.location, pageContext:input.pageContext, candidates:candidates.length, files:[...new Set(candidates.map(candidate=>candidate.path))] };
    if (!candidates.length) return { ...report, state: 'human_required', message: 'Nie znaleziono błędnego tekstu w dozwolonym kodzie aplikacji. Sprawdź treść i doprecyzuj formularz lub miejsce na stronie.' };
    let failures = [];
    for (let attempt = 1; attempt <= Math.min(config.maxAttempts, 2); attempt++) {
      report.attempts = attempt;
      await onProgress(`Analiza i poprawka — próba ${attempt}/2`);
      stage='model';
      const decision = await planner({ input, candidates, failures, attempt });
      if (decision.action === 'human') return { ...report, state: 'human_required', message: 'Nie można jednoznacznie ustalić poprawki. Doprecyzuj formularz lub miejsce na stronie przed ponownym uruchomieniem.' };
      let edits;
      try {
        stage='edit';
        edits = planEdits(originals, candidates, decision, input);
        if (attempt > 1) await workspace.reset(new Map(report.files.map(path => [path, originals.get(path)])));
        await workspace.write(edits);
        report.files = [...edits.keys()];
        stage='verification';
        report.checks = await workspace.verify(edits, config.checks);
        if (/regresj\S*\s+wizual|visual\s+regression/i.test(input.description)) {
          if (!config.visualCheck) report.checks.push({ name: 'Regresja wizualna wymagana przez zgłoszenie — brak skonfigurowanego testu', ok: false });
          else report.checks.push(...await workspace.verify(edits, [config.visualCheck]));
        }
      } catch {
        report.checks = [{ name: 'Zakres dozwolonej poprawki', ok: false }];
      }
      report.history.push({ attempt, checks: report.checks });
      failures = report.checks.filter(c => !c.ok).map(c => c.name);
      if (!failures.length) {
        if (!publishEnabled) return { ...report, state: 'verified', message: 'Poprawka zweryfikowana lokalnie. Publikacja PR jest wyłączona.' };
        await onProgress('Zapis commita i utworzenie Pull Request');
        stage='commit_push';
        await workspace.commitAndPush(report.files, input.taskId);
        stage='pull_request';
        report.pullRequestUrl = await publish({ input, branch: report.branch, report });
        return { ...report, state: 'succeeded', message: 'Pull Request utworzony. Wymagany Code Review człowieka.' };
      }
    }
    return { ...report, state: 'human_required', message: 'Weryfikacja nie powiodła się po dwóch próbach. PR nie został utworzony.' };
  } catch (error) {
    const failure=safeFailure(error,stage);
    return { ...report,state:'human_required',failure,message:failure.message };
  }
}
