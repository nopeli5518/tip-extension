import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../src/components/settings-store.js', import.meta.url), 'utf8');
const key = 'tipBotSettingsV2';
const reverseKeys = value => Array.isArray(value) ? value.map(reverseKeys)
  : value && typeof value === 'object'
    ? Object.fromEntries(Object.keys(value).reverse().map(k => [k, reverseKeys(value[k])])) : value;

function boot(db = {}, legacy = null) {
  const posts = [];
  const controls = {fault:null};
  const context = vm.createContext({
    chrome:{storage:{local:{
      async get(k) { return {[k]:reverseKeys(structuredClone(db[k]))}; },
      async set(record) {
        Object.assign(db, structuredClone(record));
        if (controls.fault === 'changed') db[key].maxTip = 999;
        if (controls.fault === 'missing') delete db[key];
        if (controls.fault === 'order') db[key].regexTip.rules.reverse();
      },
    },onChanged:{addListener(){}}}},
    localStorage:{getItem(){return legacy ? JSON.stringify(legacy) : null}},
    window:{postMessage(event){posts.push(event)}, addEventListener(){}}
  });
  vm.runInContext(code, context);
  return {store:context.tipBotSettingsStore, db, posts, controls};
}

const tick = () => new Promise(resolve => setImmediate(resolve));

test('safe defaults, persistence, key ordering and confirmation re-arming', async () => {
  const first = boot();
  await tick();
  assert.equal(first.db[key].maxTip, 0);
  const saved = first.store.normalize({});
  Object.assign(saved,{maxTip:25,limit:200,rateLimit:50,confirmTips:false});
  saved.regexTip.rules = [{pattern:'one',enabled:true,perMatch:2,ignoreCase:true}];
  await first.store.save(saved);
  const reloaded = boot(first.db);
  await tick();
  assert.equal(reloaded.posts.at(-1).payload.maxTip,25);
  assert.equal(reloaded.posts.at(-1).payload.rateLimit,50);
  assert.equal(reloaded.posts.at(-1).payload.confirmTips,true);
  assert.equal(reloaded.posts.at(-1).payload.regexTip.rules[0].pattern,'one');
});

test('legacy migration and invalid settings', async () => {
  const app = boot({}, {maxTip:20,limit:-1,rateLimit:40,regexTip:{enabled:true,pattern:'hello',perMatch:3}});
  await tick();
  assert.equal(app.db[key].limit,0);
  assert.equal(app.db[key].regexTip.rules[0].pattern,'hello');
  const edited = app.store.normalize(app.db[key]);
  edited.maxTip = '';
  assert.throws(() => app.store.save(edited));
  edited.maxTip = 20;
  edited.regexTip.rules[0].pattern = '[';
  assert.throws(() => app.store.save(edited));
});

test('real verification failures are rejected, including changed rule order', async () => {
  const app = boot();
  await tick();
  const saved = app.store.normalize({});
  saved.maxTip = 25;
  saved.regexTip.rules = [
    {pattern:'one',enabled:true,perMatch:2,ignoreCase:true},
    {pattern:'two',enabled:true,perMatch:3,ignoreCase:false}
  ];
  await app.store.save(saved);
  for (const fault of ['changed','missing','order']) {
    app.controls.fault = fault;
    await assert.rejects(app.store.save(saved), /Settings could not be verified/);
  }
  assert.equal(app.posts.filter(x=>x.type==='settings:update').length,1);
  app.controls.fault = null;
  await app.store.save(saved);
  assert.equal(app.posts.filter(x=>x.type==='settings:update').length,2);
});
