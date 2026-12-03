import { test } from 'node:test';
import assert from 'node:assert/strict';
import { githubPublisher } from '../src/github.js';
import { DockerWorkspace } from '../src/sandbox.js';

test('PR zawiera identyfikator, opis, pliki, weryfikację i oznaczenie AI; bez operacji merge', async()=>{
  let calls=0;
  const publish=githubPublisher({token:'test-token',repository:'owner/repo',baseBranch:'main',fetcher:async(url,options)=>{
    calls++;
    assert.equal(url,'https://api.github.com/repos/owner/repo/pulls');
    assert.equal(options.headers['User-Agent'],'Blueprint-Minions');
    assert.equal(options.redirect,'manual');
    const body=JSON.parse(options.body);
    assert.equal(body.base,'main');
    assert.equal(body.head,'minion/agent1-test');
    for(const text of ['agent1','błąd','blad','pl.json','Build','AI'])assert.ok(body.body.includes(text));
    assert.ok(!options.body.includes('test-token'));
    return Response.json({html_url:'https://github.com/owner/repo/pull/42'});
  }});
  const url=await publish({input:{taskId:'agent1',incorrectText:'błąd',correctText:'blad'},branch:'minion/agent1-test',report:{files:['pl.json'],attempts:1,checks:[{name:'Build',ok:true}]}});
  assert.equal(url,'https://github.com/owner/repo/pull/42');
  assert.equal(calls,1);
});

test('workspace odrzuca wysłanie gałęzi głównej przed wykonaniem Git',async()=>{
  const workspace=new DockerWorkspace({baseBranch:'main'});
  workspace.branch='main';
  workspace.git=async()=>{throw new Error('Git nie powinien się uruchomić');};
  await assert.rejects(workspace.commitAndPush(['x.json'],'agent1'),/Niedozwolona gałąź/);
});
