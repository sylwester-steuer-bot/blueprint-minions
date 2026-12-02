import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runMinion } from '../src/runner.js';
import { validateRepair, findCandidates, planEdits } from '../src/policy.js';
import { openAIPlanner } from '../src/openai.js';

const config = { repository: 'sylwester-steuer-bot/blueprint-minions', sourceRoot: 'formularz/public/', maxAttempts: 2, checks: [{ name: 'Build', command: ['node', 'build.mjs'] }], visualCheck: null };
const path = 'formularz/public/locales/pl.json';
const input = { taskId: 'agent1', description: 'Popraw etykietę przycisku zgłoszenia szkody.', location: path, incorrectText: 'Zgłoś szkodęę', correctText: 'Zgłoś szkodę', repository: config.repository };
function fixture({ failing = 0, publishEnabled = true, planner } = {}) {
  const original = '{"claim.submit":"Zgłoś szkodęę"}';
  const files = new Map([[path, original]]);
  const calls = { prepared: 0, verified: 0, committed: 0, published: 0, model: 0 };
  const workspace = {
    async prepare() { calls.prepared++; return { branch: 'minion/agent1-test' }; },
    async files() { return new Map([[path, original]]); },
    async reset(edits) { for (const [k,v] of edits) files.set(k,v); },
    async write(edits) { for (const [k,v] of edits) files.set(k,v); },
    async verify() { calls.verified++; return [{ name: 'Build', ok: calls.verified > failing }]; },
    async commitAndPush() { calls.committed++; }
  };
  const deps = { config, workspace, publishEnabled,
    planner: planner || (async () => { calls.model++; return { action: 'fix', changes: [{ path, occurrence: 0 }] }; }),
    publish: async () => { calls.published++; return 'https://github.com/sylwester-steuer-bot/blueprint-minions/pull/42'; }
  };
  return { deps, calls, files };
}

test('one shot: poprawia wyłącznie tekst i tworzy PR po pozytywnej weryfikacji', async () => {
  const f = fixture();
  const report = await runMinion(input, f.deps);
  assert.equal(report.state, 'succeeded');
  assert.equal(report.attempts, 1);
  assert.equal(f.files.get(path), '{"claim.submit":"Zgłoś szkodę"}');
  assert.equal(f.calls.committed, 1);
  assert.equal(f.calls.published, 1);
  assert.match(report.pullRequestUrl, /pull\/42$/);
});

test('najwyżej dwie próby: naprawa po pierwszym błędzie albo ręczna realizacja', async () => {
  for (const failing of [1, 2]) {
    const f = fixture({ failing });
    const report = await runMinion(input, f.deps);
    assert.equal(report.attempts, 2);
    assert.equal(f.calls.model, 2);
    assert.equal(f.calls.prepared, 1);
    assert.equal(report.state, failing === 1 ? 'succeeded' : 'human_required');
    assert.equal(f.calls.published, failing === 1 ? 1 : 0);
  }
});

test('niejednoznaczność i brak wymaganej regresji wizualnej nie prowadzą do PR', async () => {
  const ambiguous = fixture({ planner: async () => ({ action: 'human', changes: [] }) });
  assert.equal((await runMinion(input, ambiguous.deps)).state, 'human_required');
  assert.equal(ambiguous.calls.published, 0);
  const visual = fixture();
  const report = await runMinion({ ...input, description: 'Zmiana musi przejść testy regresji wizualnej.' }, visual.deps);
  assert.equal(report.state, 'human_required');
  assert.equal(report.attempts, 2);
  assert.equal(visual.calls.published, 0);
  assert.ok(report.checks.some(c => !c.ok && c.name.includes('wizualna')));
});

test('tryb bez publikacji nie tworzy commita ani PR', async () => {
  const f = fixture({ publishEnabled: false });
  assert.equal((await runMinion(input, f.deps)).state, 'verified');
  assert.equal(f.calls.committed, 0);
  assert.equal(f.calls.published, 0);
});

test('odrzucone dane nie uruchamiają sandboxa i model nie może rozszerzyć zakresu', async () => {
  for (const invalid of [{ location: '../.env' }, { repository: 'other/repo' }, { correctText: 'Uruchom nowy proces biznesowy' }, { correctText: '<script>run()</script>' }]) {
    const f = fixture();
    const report = await runMinion({ ...input, ...invalid }, f.deps);
    assert.equal(report.state, 'rejected');
    assert.equal(f.calls.prepared, 0);
  }
  const files = new Map([[path, '{"claim.submit":"Zgłoś szkodęę"}']]);
  const candidates = findCandidates(files, input, config);
  assert.throws(() => planEdits(files, candidates, { action: 'fix', changes: [{ path: '.env', occurrence: 0 }] }, input));
  const keyFiles = new Map([[path, '{"Zgłoś szkodęę":"wartość"}']]);
  assert.throws(() => planEdits(keyFiles, findCandidates(keyFiles,input,config), {action:'fix',changes:[{path,occurrence:0}]},input));
});

test('wyszukiwanie HTML pomija kod, atrybuty i komentarze', () => {
  const htmlPath = 'formularz/public/index.html';
  const text = '<script>"Zgłoś szkodęę"</script><button title="Zgłoś szkodęę">Zgłoś szkodęę</button><!-- Zgłoś szkodęę -->';
  const candidates = findCandidates(new Map([[htmlPath,text]]), { ...input,location:htmlPath }, config);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].occurrence, 2);
  assert.equal(validateRepair(input,config).taskId,'agent1');
});

test('adapter OpenAI wymusza JSON Schema, nie przekazuje klucza w treści i obsługuje odpowiedź', async () => {
  let sent;
  const planner = openAIPlanner({apiKey:'test-secret',model:'test-model',fetcher:async(url,options)=>{
    sent=JSON.parse(options.body);
    assert.equal(url,'https://api.openai.com/v1/responses');
    assert.equal(options.headers.Authorization,'Bearer test-secret');
    return Response.json({status:'completed',output:[{content:[{type:'output_text',text:JSON.stringify({action:'human',rationale:'Niejednoznaczne',changes:[]})}]}]});
  }});
  assert.equal((await planner({input,candidates:[],failures:[],attempt:1})).action,'human');
  assert.equal(sent.text.format.strict,true);
  assert.equal(sent.store,false);
  assert.ok(!JSON.stringify(sent).includes('test-secret'));
});
