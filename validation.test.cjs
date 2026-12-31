const {test}=require('node:test');
const assert=require('node:assert/strict');
const {validateData}=require('./validate-data.cjs');
test('grouped search rejects unbound merchants, rate overrides and invalid scenario references',()=>{
  const search={status:'verified',reason:'核實',merchants:['商家'],source:'https://bank.example',checkedAt:'2026-10-21',end:'2026-12-31',channels:['direct'],searchType:'cash'};
  for(const group of [{merchants:['別家'],channels:['direct']},{merchants:['商家'],channels:[]},{merchants:['商家'],channels:['direct'],rate:99},{merchants:['商家'],channels:['direct'],queryScenarios:{'商家':'旅日'}}]){
    const d=fixture();d.cards[0].tiers[0].search={...search,rules:[group]};assert.ok(validateData(d).errors.length,JSON.stringify(group));
  }
});
test('verified search rejects missing evidence, invalid aliases, channels and reward units',()=>{
  const valid={status:'verified',reason:'官方指定',merchants:['商家'],aliases:{'商家':['別名']},channels:['direct'],searchType:'cash',source:'https://bank.example/offer',checkedAt:'2026-10-21',end:'2026-12-31'};
  for(const change of [{source:''},{end:'2026-02-30'},{channels:[]},{merchants:[]},{aliases:{'別家':['別名']}},{searchType:'mile'}]){
    const d=fixture();d.cards[0].tiers[0].search={...valid,...change};assert.ok(validateData(d).errors.length,JSON.stringify(change));
  }
  const d=fixture();d.cards[0].tiers[0].search=valid;assert.equal(validateData(d).errors.length,0);
});
test('merchant mappings require dates, unique names and a finite foreign rate',()=>{
  for(const fields of [{merchants:['淘寶']},{merchants:['淘寶','淘寶'],merchantCheckedAt:'2026-10-19',merchantEnd:'2026-12-31'},{merchantForeignRate:Infinity}]){
    const d=fixture();Object.assign(d.cards[0].tiers[0],fields);
    assert.ok(validateData(d).errors.length);
  }
});
function fixture(){return {scenarios:['全部','網購'],cards:[{id:'test',name:'測試銀行 測試卡',url:'https://bank.example/card',tags:['網購'],tiers:[{label:'網購',rate:'3',scenarios:['網購'],kind:'regular',audience:'all',start:'2026-01-01',end:'2026-12-31',source:'https://bank.example/offer',checkedAt:'2026-09-08',verifiedFields:'比率／日期',cap:'上限待確認'}]}]};}
test('explicit unknown cap is permitted and reported as warning',()=>{const r=validateData(fixture());assert.equal(r.errors.length,0);assert.ok(r.warnings.length);});
test('duplicate card ids and unknown scenarios fail validation',()=>{const d=fixture();d.cards.push(structuredClone(d.cards[0]));d.cards[0].tiers[0].scenarios=['不存在'];assert.match(validateData(d).errors.join('\n'),/重複|情境/);});
test('impossible or reversed dates fail validation',()=>{const d=fixture();d.cards[0].tiers[0].start='2026-02-30';assert.match(validateData(d).errors.join('\n'),/日期/);d.cards[0].tiers[0].start='2027-01-01';assert.match(validateData(d).errors.join('\n'),/起訖/);});
test('unsafe or missing source and missing checked scope fail',()=>{for(const [key,value] of [['source','javascript:alert(1)'],['source',''],['verifiedFields','']]){const d=fixture();d.cards[0].tiers[0][key]=value;assert.ok(validateData(d).errors.length,key);}});
test('numeric cap needs valid nonnegative amount and valid period',()=>{for(const [capSpend,capPeriod] of [[-1,'month'],[Infinity,'month'],[1000,'typo']]){const d=fixture();Object.assign(d.cards[0].tiers[0],{capSpend,capPeriod});assert.ok(validateData(d).errors.length);}});
test('shared cap group must be a non-empty string',()=>{const make=v=>{const d=fixture();d.cards[0].tiers[0].sharedCapGroup=v;return validateData(d).errors.join('\n');};assert.equal(make('group-a'),'');for(const v of ['',' ',1,null])assert.match(make(v),/sharedCapGroup/);});
test('known amount with unknown period is a warning, not an invented period',()=>{const d=fixture();Object.assign(d.cards[0].tiers[0],{capSpend:1000,capPeriod:null});const r=validateData(d);assert.equal(r.errors.length,0);assert.match(r.warnings.join('\n'),/週期待確認/);});
test('tier recommendation must be reachable through card tags',()=>{const d=fixture();d.cards[0].tags=[];assert.match(validateData(d).errors.join('\n'),/tags/);});
test('card cannot define both tiers and schemes',()=>{const d=fixture();d.cards[0].schemes=[{tiers:d.cards[0].tiers}];assert.match(validateData(d).errors.join('\n'),/互斥/);});
test('malformed reward rates are rejected',()=>{for(const rate of ['6％','-3','hello','0元/哩']){const d=fixture();d.cards[0].tiers[0].rate=rate;assert.ok(validateData(d).errors.length,rate);}});
test('fee and point sources and verification dates are checked',()=>{for(const [key,value] of [['feeSource','javascript:alert(1)'],['feeCheckedAt','2026-02-30'],['pointsCheckedAt','tomorrow'],['pointSources',['https://bank.example/points','http://unsafe.example']]]){const d=fixture();d.cards[0][key]=value;assert.ok(validateData(d).errors.length,key);}});
// ---- 第二波：新增的檢查一律為 warning，不得產生 error ----
const NOW=Date.parse('2026-12-21T12:00:00+08:00');
test('clustered expiry within 14 days is a warning, not an error',()=>{
  const d=fixture();
  d.cards[0].tiers.push({...d.cards[0].tiers[0],label:'網購2',end:'2027-06-30'});
  // 2 層中 1 層（50%）在 14 天內到期 → 警告
  let r=validateData(d,{now:NOW});
  assert.equal(r.errors.length,0);
  assert.match(r.warnings.join('\n'),/14 天內.*同時到期/);
  // 只有 1/3 在 14 天內 → 不警告
  d.cards[0].tiers.push({...d.cards[0].tiers[0],label:'網購3',end:'2027-05-31'});
  r=validateData(d,{now:NOW});
  assert.doesNotMatch(r.warnings.join('\n'),/同時到期/);
  // 已過期的層不算進分母
  r=validateData(fixture(),{now:Date.parse('2027-02-01T12:00:00+08:00')});
  assert.doesNotMatch(r.warnings.join('\n'),/同時到期/);
});
test('card end earlier than its latest tier end is a warning',()=>{
  const d=fixture();d.cards[0].end='2026-12-31';d.cards[0].tiers[0].end='2027-08-31';
  const r=validateData(d,{now:NOW});
  assert.equal(r.errors.length,0);
  assert.match(r.warnings.join('\n'),/卡片 end（2026-12-31）早於優惠層最晚 end（2027-08-31）/);
  d.cards[0].end='2027-08-31';
  assert.doesNotMatch(validateData(d,{now:NOW}).warnings.join('\n'),/早於優惠層最晚/);
});
test('scheme-level end is format-checked (warning) and inherited for the card-end comparison',()=>{
  const d=fixture();const tier={...d.cards[0].tiers[0]};delete tier.end;
  d.cards[0].tiers=undefined;d.cards[0].end='2026-12-31';
  d.cards[0].schemes=[{name:'方案A',end:'2027-03-31',tiers:[tier]},{name:'方案B',end:'2027-02-30',tiers:[{...tier,label:'b'}]}];
  const r=validateData(d,{now:NOW});
  assert.equal(r.errors.length,0);
  assert.match(r.warnings.join('\n'),/方案B：方案層 end 日期格式無效/);
  assert.match(r.warnings.join('\n'),/早於優惠層最晚 end（2027-03-31）/);
});
test('real data keeps zero errors and reports the next expiry cluster and card-end mismatches',()=>{
  const {readData}=require('./validate-data.cjs');
  const r=validateData(readData(),{now:NOW});
  assert.equal(r.errors.length,0);
  // 補上 2027 的層之後，年底到期已不到半數；下一次集中到期是 2027/6/30
  assert.match(validateData(readData(),{now:Date.parse('2027-06-25T12:00:00+08:00')}).warnings.join('\n'),/資料集：\d+\/\d+ 個未到期優惠層/);
  for(const id of ['unicard','breeze','kumamon'])assert.match(r.warnings.join('\n'),new RegExp(id+'：卡片 end'));
});
test('renewal links must resolve to one later tier or an existing noRenewal item',()=>{
  const make=(link,change)=>{const d=fixture(),c=d.cards[0];c.tiers.push({...c.tiers[0],label:'網購（2027）',start:'2027-01-01',end:'2027-06-30'});c.noRenewal={checkedAt:'2026-12-31',items:[{label:'活動',source:'https://bank.example/offer'}]};Object.assign(c.tiers[0],link);change?.(c);return validateData(d).errors.join('\n');};
  assert.equal(make({replacedBy:'網購（2027）'}),'');
  assert.equal(make({noRenewalItem:'活動'}),'');
  assert.match(make({replacedBy:'不存在'}),/replacedBy/);
  assert.match(make({replacedBy:'網購'}),/replacedBy/);
  assert.match(make({replacedBy:'網購（2027）'},c=>{c.tiers.push({...c.tiers[1]});}),/replacedBy/);
  assert.match(make({noRenewalItem:'不存在'}),/noRenewalItem/);
  assert.match(make({noRenewalItem:'活動'},c=>{delete c.noRenewal;}),/noRenewalItem/);
  assert.match(make({replacedBy:'網購（2027）',noRenewalItem:'活動'}),/擇一/);
});
