const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(process.env.DASHBOARD_FILE||__dirname+'/'+(fs.existsSync(__dirname+'/2026信用卡回饋指南.html')?'2026信用卡回饋指南.html':'index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1].split('// 瀏覽統計：')[0];
test('23-card country audit matrix covers Japan Korea US with explicit no-evidence cases',()=>{
  const b=boot(undefined,'2026-10-22T12:00:00+08:00');
  const cash={
    'ctbc-101':[1.2,1.2,1.2],unicard:[4.5,4.5,4.5],dawho:[6,6,6],sport:[2,2,2],richart:[3.3,3.3,3.3],cube:[3.5,3,3],
    'dbs-aov':[5,5,5],'dbs-eco':[5,5,5],linebank:[2.5,2.5,2.5],breeze:[null,null,null],mcard:[3,3,3],jihe:[2.5,null,null],
    green:[2,2,2],costco:[5,5,5],'fubon-j':[6,6,null],ubear:[1,1,1],pi:[3,3,3],kumamon:[2.5,null,null],'ctbc-linepay':[5,5,5]
  };
  const miles={'hsbc-travel':10,'ctbc-ci':9,'cathay-eva':10,'esun-starlux':10};
  assert.deepEqual([...b.run('cards.map(c=>c.id)')].sort(),Object.keys({...cash,...miles}).sort());
  for(const [i,country] of ['日本','韓國','美國'].entries()){
    b.run("activeTab='cash'");
    for(const [id,expected] of Object.entries(cash))assert.equal(b.run(`merchantResults('${country}消費').ranked.find(r=>r.c.id==='${id}')?.value??null`),expected[i],id+'/'+country);
    b.run("activeTab='mile'");
    for(const [id,expected] of Object.entries(miles))assert.equal(b.run(`merchantResults('${country}消費').ranked.find(r=>r.c.id==='${id}')?.value`),expected,id+'/'+country);
  }
  b.run("activeTab='cash';ownedCards=new Set(['kumamon']);ownedOnly=true;showLimited=false");
  assert.ok(b.run("merchantResults('日本消費').conditional.every(r=>r.c.id==='kumamon')"));
  assert.ok(b.run("merchantResults('日本消費').conditional.every(r=>r.t.kind!=='limited')"));
});
test('conditional country references must resolve and respect expiry and new-card filters',()=>{
  const b=boot(undefined,'2026-10-22T12:00:00+08:00');
  assert.equal(b.run("Object.entries(COUNTRY_SPECIALS).every(([id,labels])=>Object.keys(labels).every(label=>cardOffers(cards.find(c=>c.id===id)).some(o=>o.t.label===label)))"),true);
  assert.equal(b.run("merchantResults('日本消費').conditional.some(r=>r.t.audience==='new')"),false);
  b.run("cards.find(c=>c.id==='kumamon').tiers.find(t=>t.rate==='8.5').search.end='2026-10-01'");
  assert.equal(b.run("merchantResults('日本消費').conditional.some(r=>r.c.id==='kumamon'&&r.value===8.5)"),false);
});
test('country queries inherit verified overseas offers without inventing a named merchant match',()=>{
  const b=boot(undefined,'2026-10-22T12:00:00+08:00');
  for(const country of ['日本','韓國','美國']){
    for(const [id,rate] of [['unicard',4.5],['dawho',6],['dbs-aov',5],['dbs-eco',5],['mcard',3],['richart',3.3],['costco',5]])
      assert.equal(b.run(`merchantResults('${country}消費').ranked.find(r=>r.c.id==='${id}')?.value`),rate,country+'/'+id);
  }
  assert.equal(b.run("merchantResults('日本消費').ranked.find(r=>r.c.id==='kumamon')?.value"),2.5);
  assert.equal(b.run("merchantResults('韓國消費').ranked.find(r=>r.c.id==='fubon-j')?.value"),6);
  assert.notEqual(b.run("merchantResults('美國消費').ranked.find(r=>r.c.id==='fubon-j')?.value"),6);
  assert.equal(b.run("merchantResults('未知日本商店').ranked.length"),0);
});
test('country conditional rewards expose Kumamon and Jihe without calling them general rates',()=>{
  const b=boot(undefined,'2026-10-22T12:00:00+08:00');
  assert.equal(b.run("merchantResults('日本消費').conditional.find(r=>r.c.id==='kumamon'&&r.value===8.5)?.value"),8.5);
  assert.equal(b.run("merchantResults('日本消費').conditional.find(r=>r.c.id==='jihe'&&r.value===8)?.value"),8);
  assert.equal(b.run("merchantResults('韓國消費').conditional.some(r=>r.c.id==='kumamon')"),false);
  assert.equal(b.run("merchantResults('日本消費').conditional.some(r=>r.t.rate.startsWith('+'))"),false);
  b.run("setMerchantQuery('日本消費')");
  assert.match(b.get('merchantResults').innerHTML,/玉山 熊本熊卡[^]*?限指定商店[^]*?8\.5%/);
  const kumamon=b.run("merchantDetailHTML(merchantItems.find(r=>r.c.id==='kumamon'&&r.value===8.5))");
  assert.match(kumamon,/日本日文官網（日圓）/);
  assert.match(b.run("merchantDetailHTML(merchantItems.find(r=>r.c.id==='jihe'&&r.value===8))"),/日本Apple／Google Pay感應/);
  b.run("ownedCards=new Set(cards.map(c=>c.id).filter(id=>id!=='kumamon'));ownedOnly=true;renderMerchantSearch()");
  assert.doesNotMatch(b.get('merchantResults').innerHTML,/玉山 熊本熊/);
});
test('Japan search compares all four cards in the same physical payment context',()=>{
  const b=boot(undefined,'2026-10-22T12:00:00+08:00');
  for(const q of ['日本消費','日本實體消費','日本實體一般消費']){
    for(const [id,rate] of [['unicard',4.5],['fubon-j',6],['dbs-aov',5],['dbs-eco',5]])
      assert.equal(b.run(`merchantResults(${JSON.stringify(q)}).ranked.find(r=>r.c.id==='${id}')?.value`),rate,q+'/'+id);
  }
  b.run("setMerchantQuery('日本消費')");
  assert.match(b.get('merchantResults').innerHTML,/4\.5%/);
  assert.match(b.get('merchantResults').innerHTML,/1,000|1000/);
  assert.match(b.get('merchantResults').innerHTML,/UP選/);
  assert.equal(b.run("merchantResults('日本消費','online').ranked.some(r=>['unicard','fubon-j','dbs-aov','dbs-eco'].includes(r.c.id))"),false);
});
test('domestic NTD direct channel retains verified M card Uber reward',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  assert.equal(b.run("merchantResults('Uber','國內臺幣請款').ranked.find(r=>r.c.id==='mcard')?.value"),6);
  assert.equal(b.run("searchChannelMatches(['direct'],'LINE Pay')"),false);
});
test('render reconciles a channel removed by card selection',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  b.run("merchantQuery='Agoda';merchantChannel='平台／旅行社直接付款';ownedCards=new Set(['costco']);ownedOnly=true;renderMerchantSearch()");
  assert.equal(b.run('merchantChannel'),'direct');
  assert.match(b.get('merchantResults').innerHTML,/3%/);
});
test('search result identifies the actual qualification tier without schemes',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  b.run("merchantQuery='國外一般消費';renderMerchantSearch()");
  assert.match(b.get('merchantResults').innerHTML,/永豐 大戶 DAWHO[^]*?需理財資格/);
  assert.match(b.run("merchantDetailHTML(merchantItems.find(r=>r.c.id==='dawho'&&r.value===6))"),/大戶Plus資格/);
});
function searchFixture(b,id,rate,search={},extra={}){
  b.run(`cards.push(${JSON.stringify({id,name:'測試銀行 '+id,tags:/元\/哩/.test(rate)?['哩程']:[],tiers:[{label:id,rate,kind:'regular',audience:'all',start:'2026-01-01',end:'2026-12-31',cap:'無上限',source:'https://bank.example/offer',search:{status:'verified',reason:'官方指定',merchants:['測試商店'],aliases:{},source:'https://bank.example/offer',checkedAt:'2026-10-21',end:'2026-12-31',channels:['direct'],searchType:/元\/哩/.test(rate)?'mile':'cash',...search},...extra}]})});if(ownedCards.size)ownedCards.add(${JSON.stringify(id)})`);
}
test('merchant groups isolate channels, qualifiers and scenario-specific rates',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  searchFixture(b,'grouped','3',{merchants:['測試商店','另一商店'],rules:[
    {merchants:['測試商店'],aliases:{'測試商店':['Group Hotel']},channels:['平台線上即時付款'],qualifier:'不含現場付款',queryScenarios:{'測試商店':'旅日'}},
    {merchants:['另一商店'],channels:['physical'],qualifier:'限街邊門市'}
  ]},{scenarioRates:{'旅日':4}});
  assert.equal(b.run("merchantResults('Group Hotel').ranked.length"),0);
  assert.equal(b.run("merchantResults('Group Hotel','physical').ranked.length"),0);
  assert.equal(b.run("merchantResults('Group Hotel','平台線上即時付款').ranked[0]?.value"),4);
  assert.equal(b.run("merchantResults('另一商店','平台線上即時付款').ranked.length"),0);
  b.run("merchantQuery='Group Hotel';merchantChannel='平台線上即時付款';renderMerchantSearch()");
  assert.match(b.run('merchantDetailHTML(merchantItems[0])'),/不含現場付款/);
});
test('structured search respects channels, exclusions, evidence and exact aliases',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  searchFixture(b,'online','6',{channels:['online'],aliases:{'測試商店':['Test Shop']}});
  assert.equal(b.run("merchantResults('testshop').ranked.length"),0);
  assert.equal(b.run("merchantResults('testshop','online').ranked[0]?.value"),6);
  assert.equal(b.run("merchantResults('測試商店','physical').ranked.length"),0);
  searchFixture(b,'blocked','99',{status:'unresolved'});
  searchFixture(b,'expired-evidence','98',{end:'2026-09-30'});
  assert.equal(b.run("merchantResults('測試商店').ranked.length"),0);
  assert.equal(b.run("merchantResults('測試').ranked.length"),0);
  assert.ok(b.run("merchantResults('測試').suggestions.includes('測試商店')"));
});
test('ambiguous alias gives candidates instead of selecting one merchant',()=>{
  const b=boot();
  searchFixture(b,'alias-a','3',{merchants:['商家甲'],aliases:{'商家甲':['同名']}});
  searchFixture(b,'alias-b','9',{merchants:['商家乙'],aliases:{'商家乙':['同名']}});
  assert.equal(b.run("merchantResults('同名').ranked.length"),0);
  assert.equal(b.run("merchantResults('同名').suggestions.length"),2);
});
test('mile search sorts lower cost first and perks never enter percent ranking',()=>{
  const b=boot();
  searchFixture(b,'mile20','20元/哩');searchFixture(b,'mile10','10元/哩');
  searchFixture(b,'parking','4H',{searchType:'perk'});
  assert.equal(b.run("merchantResults('測試商店').perks[0]?.c.id"),'parking');
  assert.equal(b.run("merchantResults('測試商店').ranked.length"),0);
  b.run("activeTab='mile'");
  assert.equal(b.run("merchantResults('測試商店').ranked[0]?.value"),10);
  b.run("merchantQuery='測試商店';renderMerchantSearch()");
  assert.match(b.get('merchantResults').innerHTML,/10元\/哩/);
  assert.doesNotMatch(b.get('merchantResults').innerHTML,/10%/);
});
test('generic consumption query never applies to an arbitrary named merchant',()=>{
  const b=boot();searchFixture(b,'general','2',{merchants:['國內一般消費']});
  assert.equal(b.run("merchantResults('國內一般消費').ranked.find(r=>r.c.id==='general')?.value"),2);
  assert.equal(b.run("merchantResults('未確認請款商家').ranked.length"),0);
});
test('more specific direct-payment channels retain applicable generic direct offers, never wallets',()=>{
  const b=boot();searchFixture(b,'direct','3');searchFixture(b,'online','4',{channels:['online']});
  assert.equal(b.run("merchantResults('測試商店','平台線上即時付款').ranked.length"),2);
  assert.equal(b.run("merchantResults('測試商店','LINE Pay').ranked.length"),0);
});
for(const card of JSON.parse(html.match(/const cards =\s*(\[[\s\S]*?\n\]);/)[1]))test('search coverage: '+card.id+' positive, excluded channel, expiry and cap',()=>{
  const offers=[...(card.tiers||[]),...(card.schemes||[]).flatMap(s=>s.tiers)];
  let checked=0;
  for(const t of offers.filter(t=>t.search?.status==='verified'&&!t.suspendRanking)){
    const when=t.start&&t.start>'2026-10-21'?t.start:'2026-10-21';
    if(when>t.search.end)continue;
    const b=boot(undefined,when+'T12:00:00+08:00');
    // Isolate one real tier so a higher tier cannot hide an invalid or missing match.
    b.run(`cards.splice(0,cards.length,${JSON.stringify({...card,schemes:undefined,tiers:[t]})});excludeNew=false;activeTab=${JSON.stringify(card.tags.includes('哩程')?'mile':'cash')}`);
    for(const r of t.search.rules||[t.search]){
      const q=r.merchants[0],channel=r.channels[0];
      const found=b.run(`merchantResults(${JSON.stringify(q)},${JSON.stringify(channel)})`);
      const results=[...found.ranked,...found.perks];
      assert.equal(results.length,1,card.id+'/'+t.label+'/'+q);
      assert.equal(results[0].t.cap,t.cap);
      assert.equal(b.run(`merchantResults(${JSON.stringify(q)},'不適用的付款方式').ranked.length+merchantResults(${JSON.stringify(q)},'不適用的付款方式').perks.length`),0);
      checked++;
    }
    b.run("cards[0].tiers[0].search.end='2020-01-01'");
    const r=t.search.rules?.[0]||t.search;
    assert.equal(b.run(`(()=>{const r=merchantResults(${JSON.stringify(r.merchants[0])},${JSON.stringify(r.channels[0])});return r.ranked.length+r.perks.length})()`),0);
  }
  assert.ok(checked,card.id+' has no verified searchable offer');
});
test('Agoda matches Unicard and merchant data is searchable without a separate alias entry',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  for(const q of ['Agoda','agoda',' AGODA ','安可達']){
    assert.equal(b.run(`merchantResults(${JSON.stringify(q)},'平台線上即時付款').ranked.find(r=>r.c.id==='unicard')?.value`),4.5);
  }
  b.run("const st=cards.find(c=>c.id==='unicard').schemes[1].tiers[0].search;st.merchants.push('測試新商家');st.rules[0].merchants.push('測試新商家')");
  assert.equal(b.run("merchantResults('測試新商家').ranked[0]?.value"),3);
});
test('merchant search normalizes Taobao aliases and ranks only matched tiers',()=>{
  const b=boot(undefined,'2026-10-19T12:00:00+08:00');
  for(const q of ['淘寶','淘宝',' TAOBAO ','Ｔａｏｂａｏ']){
    const result=b.run(`merchantResults(${JSON.stringify(q)})`);
    assert.equal(result.ranked[0].c.id,'dbs-aov');
    assert.equal(result.ranked[0].value,10);
    assert.equal(result.ranked.find(r=>r.c.id==='richart').value,3.3);
    assert.equal(result.ranked.find(r=>r.c.id==='linebank').value,4);
    assert.ok(!result.ranked.some(r=>r.c.id==='ubear'));
  }
});
test('merchant dual currency rates rank conservatively and filters exclude ineligible offers',()=>{
  const b=boot(undefined,'2026-10-19T12:00:00+08:00');
  assert.equal(b.run("merchantResults('淘寶').ranked.find(r=>r.c.id==='linebank')?.value"),4);
  b.run("merchantQuery='淘寶';renderMerchantSearch()");
  assert.match(b.get('merchantResults').innerHTML,/外幣 5\.5%[^]*?<strong>4%/);
  b.run("ownedCards=new Set(['linebank']);ownedOnly=true");
  assert.ok(!b.run("merchantResults('淘寶').ranked.some(r=>r.c.id==='dbs-aov')"));
  b.run("showLimited=false");
  assert.ok(b.run("merchantResults('淘寶').ranked.every(r=>r.t.kind!=='limited')"));
  // 傳說對決精選通路官方續至 2027/6/30，隔日起不再推薦
  const jul=boot(undefined,'2027-07-01T12:00:00+08:00');
  assert.ok(!jul.run("merchantResults('淘寶').ranked.some(r=>r.c.id==='dbs-aov')"));
});
test('unknown or unsafe search does not become a generic shopping ranking',()=>{
  const b=boot();
  assert.equal(b.run("merchantResults('不認識商家').ranked.length"),0);
  assert.equal(b.run("merchantResults('淘').ranked.length"),0);
  b.run("merchantQuery='<img src=x onerror=alert(1)>';renderMerchantSearch()");
  assert.doesNotMatch(b.get('merchantResults').innerHTML,/<img/);
});
test('101 Infinite card has correct cash rates, distinct shopping points and pinned mall parking',()=>{
  const b=boot(undefined,'2026-10-19T12:00:00+08:00');
  assert.equal(b.run("cards.filter(c=>c.id==='ctbc-101').length"),1);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ctbc-101'),'無腦日常').value"),1);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ctbc-101'),'旅日').value"),1.2);
  const out=b.run("renderCardBody(cards.find(c=>c.id==='ctbc-101'))");
  assert.match(out,/1%現金＋2%101 POINT/);
  assert.match(out,/每卡每日每車限1次/);
  assert.ok(summaryOf(b,'ctbc-101').some(t=>t.rate==='4H'));
  assert.doesNotMatch(out,/新卡點數10倍/);
  b.run('excludeNew=false');
  assert.match(b.run("renderCardBody(cards.find(c=>c.id==='ctbc-101'))"),/新卡點數10倍/);
});
test('CUBE Q4 birthday delivery offer is eligible in October',()=>{
  const b=boot(undefined,'2026-10-01T12:00:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='cube'),'美食外送').value"),3.5);
});
test('Fubon J Q4 offers remain eligible through December and expire in January',()=>{
  const oct=boot(undefined,'2026-10-01T12:00:00+08:00');
  assert.equal(oct.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'旅日').rate"),'10');
  assert.equal(oct.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'旅韓').rate"),'6');
  const jan=boot(undefined,'2027-01-01T12:00:00+08:00');
  assert.equal(jan.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'旅韓')"),null);
});
test('October insurance uses Q4 promotion and falls back to standard when limited offers excluded',()=>{
  const b=boot(undefined,'2026-10-01T12:00:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'保費').rate"),'2');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='costco'),'保費').rate"),'2');
  b.run('showLimited=false');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'保費').rate"),'0.5');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='costco'),'保費').rate"),'0.5');
});
test('November Kumamon gifts are visible without inflating Japan reward ranking',()=>{
  const b=boot(undefined,'2026-11-13T12:00:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='kumamon'),'旅日').rate"),'8.5');
  const rendered=b.get('grid').children.map(c=>c.innerHTML).join('');
  assert.match(rendered,/三越伊勢丹/);
  assert.match(rendered,/行李箱/);
  assert.doesNotMatch(rendered,/披肩毯|環球影城10月/);
});
test('cards do not display audit records while retaining official links',()=>{const b=boot();const rendered=b.get('grid').children.map(c=>c.innerHTML).join('');assert.doesNotMatch(rendered,/資料來源與查證紀錄|class="audit"/);assert.match(rendered,/信用卡官網/);});
// 目前卡片清單的列：[{id,html}]；html 是點開前看得到的那一行
const wall=(b,scn)=>{if(scn)b.run(`setScenario(${JSON.stringify(scn)})`);return JSON.parse(b.run("JSON.stringify(wallRows(todoOnly?todoCards():scopeCards().filter(c=>activeScenario==='全部'||inScenario(c.tags,activeScenario))).map(r=>({id:r.c.id,value:r.value,html:cardRowHTML(r)})))"));};
function boot(saved, now='2026-09-08T12:00:00+08:00', extraStorage={}){
  let current=now;
  const elements=new Map();
  const element=(tag='div')=>({tagName:tag.toUpperCase(),innerHTML:'',textContent:'',style:{},attrs:{},children:[],classList:{toggle(){},add(){},remove(){}},setAttribute(k,v){this.attrs[k]=String(v)},appendChild(e){this.children.push(e)},scrollIntoView(){},focus(){}});
  const get=k=>{if(!elements.has(k))elements.set(k,element());return elements.get(k);};
  const storage=new Map([...(saved===undefined?[]:[['ccg-visible',JSON.stringify(saved)]]),...Object.entries(extraStorage).map(([k,v])=>[k,JSON.stringify(v)])]);
  const ctx=vm.createContext({Date:class extends Date{static now(){return new Date(current).getTime();}},matchMedia:()=>({matches:false}),localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},document:{getElementById:get,querySelector:get,querySelectorAll:()=>[],createElement:element}});
  vm.runInContext(script,ctx);
  return {run:s=>vm.runInContext(s,ctx),get,storage,setNow:t=>{current=t;}};
}
test('expired offers do not appear in the payment scenario',()=>{
  const b=boot();b.run("cards.push({id:'expired-fixture',name:'過期測試卡',tags:['LINE Pay'],tiers:[{rate:'99',scenarios:['LINE Pay'],end:'2026-08-31'}]})");
  assert.ok(wall(b,'行動支付').length>3);
  assert.ok(!wall(b).some(r=>r.id==='expired-fixture'));
});
test('expiry changes immediately after Taiwan midnight',()=>{
  const b=boot(undefined,'2026-09-01T00:00:00+08:00');
  assert.match(b.run("expBadge({end:'2026-08-31'})"),/已到期/);
});
test('expiry includes last second of final Taiwan day',()=>{
  const b=boot(undefined,'2026-08-31T23:59:59+08:00');
  assert.doesNotMatch(b.run("expBadge({end:'2026-08-31'})"),/已到期/);
});
test('old display selection becomes my cards once, without losing anything',()=>{
  // 曾隱藏過卡片：沿用當時留下的卡
  const b=boot({version:2,known:['pi','ubear'],selected:['pi']});
  assert.deepEqual([...b.run('ownedCards')],['pi']);
  assert.deepEqual(JSON.parse(b.storage.get('ccg-owned')),['pi']);
  assert.equal(b.storage.has('ccg-visible'),false);
  assert.deepEqual([...boot(['pi','kumamon']).run('ownedCards')].sort(),['kumamon','pi']);
  // 已標記持有卡：以持有卡為準
  const kept=boot({version:2,known:['pi','ubear'],selected:['pi']},undefined,{'ccg-owned':['kumamon']});
  assert.deepEqual([...kept.run('ownedCards')],['kumamon']);
  // 沒隱藏過任何卡，或全部取消：維持顯示全部
  for(const saved of [{version:2,known:['pi','ubear'],selected:['pi','ubear']},[]]){
    const all=boot(saved);
    assert.equal(all.run('ownedCards.size'),0);
    assert.equal(all.run('scopeCards().length'),19);
  }
});
test('my cards drive the card wall in both tabs',()=>{
  const b=boot(undefined,undefined,{'ccg-owned':['kumamon','ctbc-ci']});
  assert.deepEqual([...b.run('scopeCards().map(c=>c.id)')],['kumamon']);
  assert.equal(b.get('grid').children.filter(e=>e.id).map(e=>e.id).at(-1),'card-kumamon');
  b.run("switchTab('mile')");
  assert.deepEqual(wall(b).map(r=>r.id),['ctbc-ci']);
});
test('unknown cap is not unlimited',()=>assert.equal(boot().run("capOf({id:'unknown'},'旅日')"),null));
test('different cap periods never compare amounts across periods',()=>{
  // 不同週期只依固定週期順序排（與金額大小無關），不再回傳 0 以免破壞遞移性
  const b=boot();
  const small=b.run("Math.sign(compareCaps({cap:10000,period:'month'},{cap:30000,period:'quarter'}))");
  const large=b.run("Math.sign(compareCaps({cap:90000,period:'month'},{cap:30000,period:'quarter'}))");
  assert.notEqual(small,0);assert.equal(small,large);
});
test('expired tier visibly marked, independent of later card expiry',()=>{
  assert.match(boot().run("renderTier({rate:'16',label:'活動',end:'2026-08-31'},'2026-12-31')"),/已到期/);
});
test('same period finite caps compare larger first',()=>{
  assert.equal(boot().run("compareCaps({cap:10000,period:'month'},{cap:30000,period:'month'})"),20000);
});
test('unknown period is explicit in ranking',()=>{
  const b=boot();b.run("cards.push({id:'unknown-period',name:'未知週期測試卡',tags:['網購'],tiers:[{rate:'99',scenarios:['網購'],capSpend:1000}]})");
  assert.match(wall(b,'網購')[0].html,/未知週期測試卡[^]*週期待確認/);
});
test('tier does not repeat the card homepage but preserves a different activity link',()=>{
  const b=boot();
  assert.doesNotMatch(b.run("renderTier({rate:'3',label:'test',source:'https://bank.test/card'},undefined,'https://bank.test/card')"),/href=/);
  assert.match(b.run("renderTier({rate:'3',label:'test',source:'https://bank.test/activity'},undefined,'https://bank.test/card')"),/href="https:\/\/bank.test\/activity"/);
});
test('audit records are collapsed, deduplicate sources and include cap evidence',()=>{
  const b=boot();const result=b.run("renderAudit({url:'https://bank.test/card',feeSource:'https://bank.test/card',tiers:[{label:'優惠A',source:'https://bank.test/card',capSource:'https://bank.test/cap',checkedAt:'2026-09-08',verifiedFields:'比率'},{label:'優惠B',source:'https://bank.test/cap'}]})");
  assert.match(result,/<details class="audit">/);
  assert.doesNotMatch(result,/<details[^>]*\bopen\b/);
  assert.equal((result.match(/href="https:\/\/bank.test\/cap"/g)||[]).length,1);
  assert.doesNotMatch(result,/href="https:\/\/bank.test\/card"/);
  assert.match(result,/優惠A/);assert.match(result,/2026-09-08/);assert.match(result,/比率/);
});
test('uncertain verification remains visible outside collapsed audit',()=>{
  assert.match(boot().run("renderTier({rate:'3',label:'test',checkedAt:'2026-09-08',verifiedFields:'比率；上限待確認'})"),/上限待確認/);
  assert.match(boot().run("renderTier({rate:'3',label:'test',checkedAt:'2026-09-08',verifiedFields:'舊活動期限；2026續行未確認'})"),/2026續行未確認/);
});
test('audit preserves scheme name and inherited scheme source',()=>{
  const result=boot().run("renderAudit({url:'https://bank.test/card',schemes:[{name:'方案一',source:'https://bank.test/scheme',tiers:[{label:'一般回饋'}]}]})");
  assert.match(result,/方案一／一般回饋/);
  assert.match(result,/href="https:\/\/bank.test\/scheme"/);
});
test('Breeze city parking uses the current notice without changing mall parking',()=>{
  const b=boot();
  assert.equal(b.run("cards.find(c=>c.id==='breeze').tiers.find(t=>t.label.startsWith('市區停車')).end"),'2027-01-31');
  assert.match(b.run("cards.find(c=>c.id==='breeze').tiers.find(t=>t.label.startsWith('市區停車')).sub"),/8,000/);
  assert.equal(b.run("cards.find(c=>c.id==='breeze').tiers.find(t=>t.label.startsWith('微風百貨停車')).rate"),'4H');
});
test('point redemption sources remain reachable in audit records',()=>{
  assert.match(boot().run("renderAudit({url:'https://bank.test/card',tiers:[],pointSources:['https://bank.test/points']})"),/href="https:\/\/bank.test\/points"/);
});
test('Richart insurance cap and starway month use verified periods',()=>{
  const b=boot();
  assert.match(b.run("allOffers(cards.find(c=>c.id==='richart')).find(t=>t.label==='保費消費').cap"),/合併/);
  assert.equal(b.run("allOffers(cards.find(c=>c.id==='dbs-aov')).find(t=>t.label.startsWith('星耀')).capPeriod"),'month');
});
test('verified mile base periods expire rather than remaining indefinitely active',()=>{
  const b=boot(undefined,'2027-01-01T00:00:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='esun-starlux'),'哩程')"),null);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='cathay-eva'),'哩程').end"),'2027-12-31');
  const next=boot(undefined,'2028-01-01T00:00:00+08:00');
  assert.equal(next.run("bestOffer(cards.find(c=>c.id==='cathay-eva'),'哩程')"),null);
});
test('DAWHO Plus auto topup participates in conditional maximum',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.name.includes('DAWHO')),'悠遊卡加值').value"),5);
});
test('LINE Pay card overseas and Klook offers appear in their scenarios',()=>{
  const b=boot(undefined,'2026-11-25T12:00:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ctbc-linepay'),'旅日').value"),5);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ctbc-linepay'),'旅遊機票').value"),12);
  // 聖誕檔11/20才開始：開始前不得提前推薦12%
  const early=boot(undefined,'2026-11-13T12:00:00+08:00');
  assert.notEqual(early.run("bestOffer(cards.find(c=>c.id==='ctbc-linepay'),'旅遊機票')?.value??0"),12);
});
test('known formula cap remains visible without numeric spending capacity',()=>{
  const b=boot();b.run("cards.push({id:'formula-cap',name:'公式上限',tags:['網購'],tiers:[{rate:'99',scenarios:['網購'],cap:'信用額度加50萬元'}]})");
  assert.match(wall(b,'網購')[0].html,/公式上限[^]*上限依信用額度/);
  assert.match(b.run("renderCardBody(cards.find(c=>c.id==='formula-cap'))"),/信用額度加50萬元/);
});
test('all tier scenarios are reachable and every card can render in every scenario',()=>{
  const b=boot();
  assert.equal(b.run("cards.flatMap(c=>allOffers(c)).flatMap(t=>t.scenarios||[]).filter(s=>s!=='哩程'&&!scenarios.includes(s)).join(',')"),'');
  b.run("for(const scenario of [...scenarios,...SCENARIO_CHIPS.map(x=>x[0])]){activeScenario=scenario;renderGrid()}activeTab='mile';renderGrid()");
});
test('card selector and scenarios use native buttons with pressed states',()=>{
  const b=boot();
  assert.equal((b.get('ownGrid').innerHTML.match(/<button type="button" class="own-pill"[^>]*aria-pressed="false"/g)||[]).length,23);
  for(const e of b.get('chips').children){
    assert.equal(e.tagName,'BUTTON');
    assert.ok(['true','false'].includes(e.attrs['aria-pressed']));
  }
});
test('tabs expose native keyboard controls',()=>{
  assert.match(html,/<button[^>]*id="tabCash"[^>]*aria-pressed="true"/);
  assert.match(html,/<button[^>]*id="tabMile"[^>]*aria-pressed="false"/);
});
test('scenario buttons stay few, and every other category is still searchable',()=>{
  const b=boot(undefined,DEC);
  const chips=b.get('chips').children;
  assert.ok(chips.length<=9,'chips: '+chips.length);
  const covered=new Set(JSON.parse(b.run("JSON.stringify(SCENARIO_CHIPS.flatMap(([s])=>scenarioParts(s)))")));
  for(const s of JSON.parse(b.run('JSON.stringify(scenarios)'))){
    if(covered.has(s))continue;
    b.run(`setMerchantQuery(${JSON.stringify(s)})`);
    assert.match(b.get('merchantStatus').textContent,/\d+ 張卡適用/,s);
  }
  // 停車時數不是百分比，仍要列出
  b.run("setMerchantQuery('停車')");
  assert.match(b.get('merchantResults').innerHTML,/微風無限[^]*4H/);
  // 搜 LINE Pay 要列出所有支援的卡，不只有列名商家的那幾張
  b.run("setMerchantQuery('LINE Pay')");
  for(const name of ['中信 LINE Pay 卡','玉山 Unicard','玉山 U Bear'])assert.match(b.get('merchantResults').innerHTML,new RegExp(name));
});
test('merged scenarios say which payment tool or region the rate needs',()=>{
  const b=boot(undefined,DEC);
  const pay=wall(b,'行動支付');
  assert.match(pay.find(r=>r.id==='sport').html,/限 Apple\/Google\/Samsung Pay/);
  assert.match(pay.find(r=>r.id==='ubear').html,/限 LINE Pay、全支付/);
  assert.match(wall(b,'旅韓／歐美').find(r=>r.id==='fubon-j').html,/限 韓國/);
  assert.doesNotMatch(wall(b,'旅日').find(r=>r.id==='fubon-j').html,/限 韓國/);
});
test('one row per card: name, rate, cap; details only after opening',()=>{
  const b=boot(undefined,DEC);
  const all=wall(b,'全部');
  assert.equal(all.length,19);assert.equal(new Set(all.map(r=>r.id)).size,19);
  // 代表數字不用小眾或限定用途的回饋（親子課程、悠遊卡加值）
  assert.equal(all.find(r=>r.id==='cube').value,3);assert.equal(all.find(r=>r.id==='fubon-j').value,3);
  for(const scn of ['網購','旅日','美食外送']){const ids=wall(b,scn).map(r=>r.id);assert.equal(new Set(ids).size,ids.length,scn);}
  b.run("setScenario('全部');renderGrid()");
  const card=b.get('grid').children.at(-1).innerHTML;
  assert.match(card,/class="card-toggle"[^>]*aria-expanded="false"/);assert.match(card,/class="card-body"[^>]* hidden>/);
  b.run("toggleCard('pi');renderGrid()");
  assert.match(b.get('grid').children.filter(e=>e.id==='card-pi').at(-1).innerHTML,/aria-expanded="true"/);
  assert.ok(b.get('grid').children.some(e=>e.id==='card-pi'&&e.tabIndex===-1));
});
test('scenario rows match the search ranking and flag narrow offers',()=>{
  const b=boot(undefined,DEC);
  const jp=wall(b,'旅日'),kumamon=jp.find(r=>r.id==='kumamon');
  assert.match(kumamon.html,/限指定商店 8\.5%/);assert.notEqual(kumamon.value,8.5);
  assert.equal(jp[0].id,'fubon-j');assert.equal(jp[0].value,6);assert.match(jp[0].html,/需登錄/);
  assert.match(jp.at(-1).html,/扣手續費後不划算/);
  // 免手續費的 3.5% 淨值高於要扣 1.5% 的 4.5%，排在前面時要說明原因
  assert.match(kumamon.html,/免海外手續費/);assert.doesNotMatch(jp.find(r=>r.id==='unicard').html,/免海外手續費/);
  assert.match(wall(b,'美食外送').find(r=>r.id==='cube').html,/限生日月 3\.5%/);
  assert.match(wall(b,'網購').find(r=>r.id==='richart').html,/限 Pinkoi 5%/);
  // 沒有適用優惠的卡不列，但要交代張數
  b.run("setScenario('百貨');renderGrid()");
  assert.ok(!wall(b).some(r=>r.id==='breeze'));
  assert.match(b.get('resultStatus').textContent,/另 1 張目前沒有適用優惠/);
});
test('mile cards are ordered from the lowest cost per mile',()=>{
  const b=boot(undefined,DEC);b.run("switchTab('mile')");
  const v=wall(b).map(r=>r.value);
  assert.equal(v.length,4);assert.deepEqual(v,[...v].sort((a,z)=>a-z));assert.match(wall(b)[0].html,/9元\/哩/);
});
test('card face carries usage tips, not maintenance notes',()=>{
  const b=boot(undefined,DEC);
  assert.equal(b.run("cards.some(c=>'note' in c||'alert' in c)"),false);
  b.run("excludeNew=false;grid.innerHTML='';renderGrid()");const cash=b.get('grid').children.slice(-19).map(e=>e.innerHTML).join('');
  b.run("switchTab('mile')");const text=cash+b.get('grid').children.slice(-4).map(e=>e.innerHTML).join('');
  assert.doesNotMatch(text,/HTTP|另建|本層|本案|已撤下|更正舊|已逐格|不列排行|不進推薦|細則已|已核實[；，]/);
  assert.ok(b.run("cards.every(c=>!c.tips||(c.tips.length<=3&&c.tips.every(t=>t.length<=110)))"));
  // 查證紀錄只露出還沒確認的部分
  assert.equal(b.run("openQuestions({checkedAt:'2026-10-19',verifiedFields:'國外1.2%與截止日已核實；國外上限待確認'})"),'國外上限待確認');
});
test('future offers are not active',()=>{
  const b=boot();assert.equal(b.run("offerActive({start:'2026-10-01',end:'2026-12-31'})"),false);
});
test('new user and limited filters affect recommendation selection',()=>{
  const b=boot();
  assert.equal(b.run("offerAllowed({audience:'new',kind:'limited'})"),false);
  assert.equal(b.run("showLimited=false;offerAllowed({audience:'all',kind:'limited'})"),false);
  assert.equal(b.run("offerAllowed({audience:'all',kind:'regular'})"),true);
});
test('relevant tier highlighted without hiding other benefits',()=>{
  assert.match(boot().run("activeScenario='網購';renderTier({rate:'3',label:'網購',scenarios:['網購']})"),/tier relevant/);
});
test('missing offer cap/date/source verification are explicit',()=>{
  const result=boot().run("renderTier({rate:'1',label:'一般'})");
  assert.match(result,/上限待確認/);assert.match(result,/日期待確認/);assert.match(result,/尚未查證/);
});
test('recommendations derive rate and expiry from the same displayed tier',()=>{
  const b=boot();
  assert.equal(b.run("const fixture={tiers:[{rate:'4',scenarios:['網購'],end:'2026-12-31',kind:'regular'}]};bestOffer(fixture,'網購').value"),4);
  assert.equal(b.run("fixture.tiers[0].rate='2';bestOffer(fixture,'網購').value"),2);
  assert.equal(b.run("fixture.tiers[0].end='2026-08-31';bestOffer(fixture,'網購')"),null);
});
test('excluding limited offer falls back to eligible regular offer',()=>{
  const b=boot();
  assert.equal(b.run("showLimited=false;bestOffer({tiers:[{rate:'10',kind:'limited',scenarios:['網購']},{rate:'3',kind:'regular',scenarios:['網購']}]},'網購').value"),3);
});
test('U Bear renewal and subscription cap match latest official period',()=>{
  const b=boot();assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ubear'),'影音訂閱').capSpend"),1000);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='ubear'),'LINE Pay').end"),'2027-02-28');
});
test('SPORT full-rate capacity respects both bonus caps',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.id==='sport'),'Apple/Google/Samsung Pay').capSpend"),5000);
});
test('LINE Bank specified domestic rate is base one plus three',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.id==='linebank'),'網購').value"),4);
});
test('unverified Breeze shopping renewal cannot enter ranking',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.id==='breeze'),'百貨')"),null);
});
test('Richart Taishin Pay does not rank as Apple Google Samsung Pay',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.id==='richart'),'Apple/Google/Samsung Pay')"),null);
});
test('M card 6 percent total cap is not treated as bonus-only cap',()=>{
  assert.equal(boot().run("bestOffer(cards.find(c=>c.id==='mcard'),'旅遊機票').capSpend"),5000);
});
// ---- 摘要＋展開（卡片精簡呈現）----
test('compact summary preserves shared reward cap as well as spend estimate',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  const out=b.run("renderCompactTier({rate:'3',label:'測試',cap:'兩方案共用上限1,000點／月；正附卡合併',capSpend:50000,capPeriod:'month'})").split('<details')[0];
  assert.match(out,/>兩方案共用上限1,000點／月；正附卡合併</);
  assert.match(out,/可刷約50,000／日曆月/);
});
test('unknown reward cap stays explicit even when a spend estimate exists',()=>{
  const out=boot().run("renderCompactTier({rate:'3',label:'測試',capSpend:5000,capPeriod:'month'})").split('<details')[0];
  assert.match(out,/上限待確認/);
  assert.match(out,/可刷約5,000/);
});
test('every eligible offer keeps complete stored rules across all scenarios',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  const gaps=b.run(`(()=>{const gaps=[];for(const scn of scenarios){activeScenario=scn;for(const c of cards){const body=renderCardBody(c);for(const o of cardOffers(c).filter(o=>offerAllowed(o.t)&&!expired(o.t.end))){for(const f of ['sub','condition','cap','start','end'])if(o.t[f]&&!body.includes(o.t[f]))gaps.push(c.id+'/'+scn+'/'+o.t.label+'/'+f);if(o.s&&!body.includes(o.s))gaps.push(c.id+'/'+scn+'/scheme');if(o.t.source!==c.url&&!body.includes(o.t.source))gaps.push(c.id+'/'+scn+'/source');}}}return gaps})()`);
  assert.deepEqual(Array.from(gaps),[]);
});
test('highlighted Pi offer keeps its spending and enrollment requirements accessible',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  const out=b.run("renderCardBody(cards.find(c=>c.id==='pi'))");
  assert.match(out,/單筆滿499元，須登錄、帳單e化及玉山自扣/);
  assert.match(out,/<details class="more offer-details"[^>]*>/);
});
test('overseas headline uses scenario rate and all-scenario retains domestic and overseas rates',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  const out=b.run("activeScenario='旅日';renderCardBody(cards.find(c=>c.name.includes('DAWHO')))");
  assert.match(out,/class="rate hi">6<small>%/);
  const all=b.run("activeScenario='全部';renderCardBody(cards.find(c=>c.name.includes('DAWHO')))");
  assert.match(all,/國內5%／國外6%/);
});
test('Breeze pins active parking before secondary expired offers',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  assert.ok(summaryOf(b,'breeze').some(t=>t.rate==='4H'));
  const out=b.run("renderCardBody(cards.find(c=>c.id==='breeze'))");
  assert.ok(out.indexOf('微風百貨停車')<out.indexOf('舊滿額刷卡金'));
  assert.match(out,/<summary>過期待確認/);
});
test('Unicard summary retains plan names and full conditions without hover',()=>{
  const b=boot(undefined,'2026-10-03T12:00:00+08:00');
  const out=b.run("renderCardBody(cards.find(c=>c.id==='unicard'))");
  assert.match(out,/UP選 訂閱制/);assert.match(out,/149點／月，2027\/1\/1起199點／月/);
  assert.match(out,/需訂閱UP選（符合資格或付訂閱點數）/);
});
const OCT='2026-10-01T12:00:00+08:00';
function summaryOf(b,id,scn='全部'){
  return b.run(`(()=>{const c=cards.find(x=>x.id==='${id}');activeScenario='${scn}';const live=cardOffers(c).filter(o=>offerAllowed(o.t)&&!expired(o.t.end));return pickHighlights(c,activeScenario,live).map(o=>o.t)})()`);
}
test('summary shows at most 4 active regular offers including pinned benefits',()=>{
  const b=boot(undefined,OCT);
  for(const id of b.run("cards.map(c=>c.id)")){
    const picks=summaryOf(b,id);
    assert.ok(picks.length<=4,id+' summary too long');
    for(const t of picks){assert.ok(t.highlight||/^[0-9.]+(元\/哩)?$/.test(t.rate),id+' non-numeric '+t.rate);assert.notEqual(t.kind,'limited',id+' limited in 全部 summary');}
  }
});
test('Kumamon Japan summary leads with 8.5 percent and CUBE cards stay short',()=>{
  const b=boot(undefined,OCT);
  assert.equal(summaryOf(b,'kumamon','旅日')[0].rate,'8.5');
  b.run("activeScenario='全部'");
  const html=b.run("renderCardBody(cards.find(c=>c.id==='cube'))");
  assert.ok((html.match(/class="ctier"/g)||[]).length<=4);
  assert.match(html,/<details class="more"[^>]*>/);
});
test('selected scenario never backfills with unrelated high-rate tiers',()=>{
  const b=boot(undefined,OCT);
  for(const id of ['richart','mcard','pi']){
    const picks=summaryOf(b,id,'保費');
    assert.ok(picks.length>0);
    for(const t of picks)assert.ok(t.scenarios.includes('保費'),id+' backfilled '+t.label);
  }
});
test('expired tiers are not rendered on the card but every live tier is shown exactly once',()=>{
  const b=boot(undefined,'2026-10-01T12:00:00+08:00');
  b.run("cards.push({id:'fx',name:'測試卡',tags:['網購'],tiers:[{rate:'5',label:'有效層',scenarios:['網購'],kind:'regular',audience:'all',end:'2026-12-31'},{rate:'9',label:'過期層',scenarios:['網購'],kind:'limited',audience:'all',end:'2026-08-31'},{rate:'權益',label:'權益層',kind:'regular',audience:'all'}]});activeScenario='全部'");
  const html=b.run("renderCardBody(cards.find(c=>c.id==='fx'))");
  assert.doesNotMatch(html,/過期層/);
  assert.equal((html.match(/class="ctier-label">有效層</g)||[]).length,1);
  assert.match(html,/權益層/);
});
test('limited and plus-rate offers are collapsed, still present in card HTML',()=>{
  const b=boot(undefined,OCT);
  const html=b.run("renderCardBody(cards.find(c=>c.id==='kumamon'))");
  assert.match(html,/限時／活動優惠/);
  const summary=html.split('<details')[0];
  assert.doesNotMatch(summary,/名古屋|九州|披肩毯/);
  assert.match(html,/九州JR博多/);
});
test('long condition and cap text is shortened in chips with full text kept in title',()=>{
  const b=boot();
  const out=b.run("renderCompactTier({rate:'3',label:'x',condition:'切換對應方案並具LEVEL2（台新帳戶自扣依生效規則；新申辦60天試用）',cap:'無上限',checkedAt:'2026-10-01',verifiedFields:'日期'})");
  assert.match(out,/title="切換對應方案並具LEVEL2（台新帳戶自扣依生效規則；新申辦60天試用）"/);
  assert.doesNotMatch(out.split('<details')[0],/>切換對應方案並具LEVEL2（/);
  assert.match(out,/<div class="tier-sub">切換對應方案並具LEVEL2（/);
});
test('thousands separator in cap chip is not treated as a clause break',()=>{
  const out=boot().run("renderCompactTier({rate:'8.5',label:'x',capSpend:8333,capPeriod:'statement',cap:'加碼上限500/期 · 可刷8,333',checkedAt:'2026-10-01',verifiedFields:'日期'})");
  assert.match(out,/可刷約8,333／每期帳單/);
});
test('expired offer with unconfirmed continuation stays visible on the card face',()=>{
  const b=boot(undefined,'2026-10-01T12:00:00+08:00');
  const html=b.run("renderCardBody(cards.find(c=>c.id==='breeze'))");
  assert.match(html,/class="ctier stale"/);
  assert.match(html,/續行待確認/);
});
test('plain expired offers are hidden but uncertain ones are not',()=>{
  const b=boot(undefined,'2026-10-01T12:00:00+08:00');
  b.run("cards.push({id:'fx2',name:'測試卡2',tags:['網購'],tiers:[{rate:'5',label:'有效層',scenarios:['網購'],kind:'regular',audience:'all',end:'2026-12-31'},{rate:'9',label:'確定過期層',scenarios:['網購'],kind:'regular',audience:'all',end:'2026-08-31'},{rate:'7',label:'疑似續行（續行待確認）',scenarios:['網購'],kind:'regular',audience:'all',end:'2026-08-31'}]});activeScenario='全部'");
  const html=b.run("renderCardBody(cards.find(c=>c.id==='fx2'))");
  assert.doesNotMatch(html,/確定過期層/);
  assert.match(html,/疑似續行/);
});
test('validator treats official-silence wording as unknown, not as verified',()=>{
  const {validateData}=require('./validate-data.cjs');
  const base={id:'x',name:'x',url:'https://a.test/',tags:['網購'],tiers:[{rate:'3',label:'a',scenarios:['網購'],kind:'regular',audience:'all',source:'https://a.test/',verifiedFields:'v',checkedAt:'2026-10-01',end:'2026-12-31',cap:'官網未載基本哩上限'}]};
  const r=validateData({cards:[base],scenarios:['全部','網購']});
  assert.equal(r.errors.length,0);
  assert.ok(r.warnings.some(w=>/上限待確認/.test(w)));
});

// ================= 第二波（Wave 2） =================
const DEC='2026-12-21T12:00:00+08:00';
test('compareCaps is transitive: all 6 permutations of mixed period/unknown caps sort identically',()=>{
  const b=boot(undefined,DEC);
  const items=[{id:'A',cap:10000,period:'month'},{id:'B',cap:null,period:'month'},{id:'C',cap:30000,period:'month'}];
  const perms=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const orders=perms.map(p=>b.run(`${JSON.stringify(p.map(i=>items[i]))}.sort(compareCaps).map(x=>x.id).join('')`));
  assert.equal(new Set(orders).size,1,orders.join(','));
  assert.equal(orders[0],'CAB');
  // 更大的混合集合：任意三項都不得形成循環，且 sign 反對稱
  const pool=[...items,{id:'D',cap:30000,period:'quarter'},{id:'E',cap:5000,period:null},{id:'F',cap:1000,period:'statement'},{id:'G',cap:50000,period:'month'}];
  const sign=(x,y)=>b.run(`Math.sign(compareCaps(${JSON.stringify(x)},${JSON.stringify(y)}))`);
  for(const x of pool)for(const y of pool){
    assert.equal(sign(x,y),-sign(y,x)||0,x.id+y.id);
    for(const z of pool)if(sign(x,y)<=0&&sign(y,z)<=0)assert.ok(sign(x,z)<=0,`${x.id}≤${y.id}≤${z.id} but ${x.id}>${z.id}`);
  }
});
test('merchantBetter never produces a cycle for equal rates with mixed caps',()=>{
  const b=boot(undefined,DEC);
  const r=(id,cap,period)=>({c:{name:id},t:{capSpend:cap,capPeriod:period},value:3});
  const list=[r('甲',10000,'month'),r('乙',null,null),r('丙',30000,'month'),r('丁',30000,'quarter')];
  const perms=[[0,1,2,3],[3,2,1,0],[1,3,0,2],[2,0,3,1],[1,0,2,3],[0,2,1,3]];
  const orders=perms.map(p=>b.run(`${JSON.stringify(p.map(i=>list[i]))}.sort(merchantBetter(false)).map(x=>x.c.name).join('')`));
  assert.equal(new Set(orders).size,1,orders.join(','));
});
test('checkout amount: known cap, unknown cap and overflow split-card recommendation',()=>{
  const b=boot(undefined,'2026-10-21T12:00:00+08:00');
  assert.equal(b.run("rewardCalc({value:10,t:{capSpend:3000}},10000).earned"),300);
  assert.equal(b.run("rewardCalc({value:10,t:{capSpend:3000}},10000).overflow"),7000);
  assert.equal(b.run("rewardCalc({value:10,t:{capSpend:3000}},2000).earned"),200);
  const unknown=b.run("rewardCalc({value:5,t:{capSpend:null}},10000)");
  assert.equal(unknown.capKnown,false);assert.equal(unknown.earned,500);assert.equal(unknown.overflow,0);
  assert.equal(b.run("rewardCalc({value:3,t:{}},250).earned"),7.5); // 不足 10 元保留 1 位小數
  assert.equal(b.run("parseAmount(' 12,345 ')"),12345);
  assert.equal(b.run("parseAmount('NT$1,000')"),1000);
  for(const bad of ['-5','abc','0',''])assert.equal(b.run(`parseAmount(${JSON.stringify(bad)})`),0,bad);
  b.run("ownedCards=new Set(['-']);ownedOnly=true");
  searchFixture(b,'capA','10',{},{capSpend:3000,capPeriod:'month',cap:'上限300/月'});
  searchFixture(b,'capC','3',{},{capSpend:20000,capPeriod:'month',cap:'上限600/月'});
  searchFixture(b,'nocap','2',{},{cap:'上限待確認'});
  b.run("setMerchantQuery('測試商店');setMerchantAmount('10,000')");
  const out=b.get('merchantResults').innerHTML;
  assert.match(out,/實得約 NT\$300/);
  assert.match(out,/估約 NT\$200（上限未知）/);
  assert.match(out,/超出 NT\$7,000，剩餘建議改刷 測試銀行 capC（\+NT\$210，合計 NT\$510）/);
  assert.ok(out.indexOf('capA')<out.indexOf('capC')&&out.indexOf('capC')<out.indexOf('nocap'));
  assert.match(b.get('merchantStatus').textContent,/依結帳金額 NT\$10,000/);
  // 金額大到未知上限的卡估算勝出時，排序依實得元數（不是名目回饋率）
  b.run("setMerchantAmount('100000')");
  const big=b.get('merchantResults').innerHTML;
  assert.ok(big.indexOf('nocap')<big.indexOf('capA'),'unknown-cap estimate 2000 > capped 300');
});
test('overseas results rank by the 1.5 percent net, and respect FX-fee-free offers',()=>{
  const b=boot(undefined,DEC);
  assert.equal(b.run('FX_FEE'),1.5);
  assert.equal(b.run("rewardCalc({value:8.5,t:{label:'日本指定商店'}},0,true).net"),7);
  assert.equal(b.run("rewardCalc({value:8.5,t:{label:'日本指定商店'}},10000,true).netEarned"),700);
  const paypay=b.run("cardOffers(cards.find(c=>c.id==='kumamon')).find(o=>/PayPay/.test(o.t.label)).t");
  assert.equal(b.run(`offerFxFee(${JSON.stringify(paypay)})`),0);
  assert.equal(b.run("offerFxFee({label:'指定地區外幣實體',sub:'須收海外手續費'})"),1.5);
  assert.equal(b.run("rewardCalc({value:3,t:{label:'x'}},0,false).net"),3);
  b.run("setMerchantQuery('日本消費')");
  const out=b.get('merchantResults').innerHTML;
  assert.match(out,/8\.5%/);
  assert.equal(b.run("searchRows(merchantResults('日本消費'),0,true).find(r=>r.value===8.5).score"),7);
  assert.match(b.get('merchantStatus').textContent,/1\.5% 海外手續費/);
  b.run("setMerchantAmount('10000')");
  assert.match(b.get('merchantResults').innerHTML,/淨約 NT\$/);
  // 國內查詢不顯示淨值
  b.run("setMerchantQuery('淘寶')");
  assert.doesNotMatch(b.get('merchantResults').innerHTML,/淨約/);
  assert.doesNotMatch(b.get('merchantStatus').textContent,/海外手續費/);
  // 旅日情境同樣依扣除手續費後排序，並說明
  b.run("setScenario('旅日');renderGrid()");
  assert.match(b.get('resultStatus').textContent,/已扣 1\.5% 海外手續費/);
});
test('Japan query: channel buttons pass values, union is stable and LINE Pay / NFC / online stay selected',()=>{
  const b=boot(undefined,DEC);
  const all=b.run("JSON.stringify(merchantResults('日本消費').channels)");
  for(const ch of ['LINE Pay','日本Apple／Google Pay感應','海外線上一般消費'])assert.ok(JSON.parse(all).includes(ch),ch);
  for(const ch of JSON.parse(all))assert.equal(b.run(`JSON.stringify(merchantResults('日本消費',${JSON.stringify(ch)}).channels)`),all,ch);
  b.run("setMerchantQuery('日本消費')");
  for(const [ch,id] of [['LINE Pay','ctbc-linepay'],['日本Apple／Google Pay感應','jihe'],['海外線上一般消費','cube']]){
    b.run(`chooseMerchantChannel(${JSON.stringify(ch)})`);
    assert.equal(b.run('merchantChannel'),ch);
    assert.match(b.get('merchantChannels').innerHTML,new RegExp('data-channel="'+ch+'" aria-pressed="true"'));
    assert.doesNotMatch(b.get('merchantChannels').innerHTML,/chooseMerchantChannel\(\d/);
    assert.match(b.get('merchantResults').innerHTML,new RegExp(b.run(`cards.find(c=>c.id==='${id}').name`)));
  }
  // 韓國、美國同樣與目前交易方式無關
  for(const q of ['韓國消費','美國消費']){
    const base=b.run(`JSON.stringify(merchantResults('${q}').channels)`);
    for(const ch of JSON.parse(base))assert.equal(b.run(`JSON.stringify(merchantResults('${q}',${JSON.stringify(ch)}).channels)`),base,q+'/'+ch);
  }
  // 名稱含引號的交易方式也安全轉義
  assert.equal(b.run(`escapeText('a"b')`),'a&quot;b');
});
test('dataFreshness: handled old tiers never count, so 2027-01-02 shows no banner',()=>{
  const dec=boot(undefined,DEC);
  const f=dec.run('dataFreshness()');
  assert.equal(f.total,268);assert.equal(f.latest,'2026-12-31');assert.equal(f.stale,false);assert.ok(1-f.expired/f.total>0.9); // 尚未開始的 2027 優惠不算過期
  dec.run('renderFreshness()');assert.equal(dec.get('freshnessBanner').hidden,true);
  for(const now of ['2027-01-01T00:00:00+08:00','2027-01-02T12:00:00+08:00']){
    const jan=boot(undefined,now),g=jan.run('dataFreshness()');
    // 只剩真正未處理的到期層；已被取代或標示未公告的不在筆數內
    const open=jan.run("cards.flatMap(c=>cardOffers(c).filter(o=>expired(o.t.end)&&!renewalHandled(c,o.t)).map(o=>c.id+'/'+o.t.label))");
    assert.deepEqual([...open].map(x=>x.split('/')[0]),[...Array(7).fill('cube'),'breeze','ubear','kumamon']);
    assert.equal(g.expired,10);assert.equal(g.active,131);assert.equal(g.total,g.active+g.expired);
    assert.deepEqual([...g.deadCards],[]);assert.equal(g.stale,false);assert.ok(g.ratio>0.9);
    jan.run('renderFreshness()');
    assert.equal(jan.get('freshnessBanner').hidden,true);assert.equal(jan.get('freshnessBanner').textContent,'');
  }
  // 查證天數達 46 天才視為過舊
  assert.equal(dec.run("dataFreshness(Date.parse('2027-02-15T12:00:00+08:00')).ageDays>FRESH_MAX_AGE_DAYS"),true);
  assert.equal(dec.run("dataFreshness(Date.parse('2027-02-14T12:00:00+08:00')).ageDays>FRESH_MAX_AGE_DAYS"),false);
  assert.equal(dec.run("dataFreshness(Date.parse('2026-12-28T12:00:00+08:00')).stale"),false);
});
test('dataFreshness: unhandled expired tiers still trigger the banner',()=>{
  const at='2027-01-02T12:00:00+08:00',each=fn=>`for(const c of cards)for(const t of [...(c.tiers||[]),...(c.schemes||[]).flatMap(s=>s.tiers)]){${fn}}`;
  // 沒有連結，或連結對不到新一期層／noRenewal 項目，都算未處理
  for(const fn of ['delete t.replacedBy;delete t.noRenewalItem',"if(t.replacedBy)t.replacedBy='不存在';if(t.noRenewalItem)t.noRenewalItem='不存在'"]){
    const b=boot(undefined,at);b.run(each(fn));
    const f=b.run('dataFreshness()');
    assert.equal(f.handled,0);assert.equal(f.stale,true);assert.ok(f.ratio<0.7);assert.deepEqual([...f.deadCards],['dbs-eco','fubon-j']);
    b.run('renderFreshness()');
    const html=b.get('freshnessBanner').innerHTML;
    assert.equal(b.get('freshnessBanner').hidden,false);
    assert.match(html,/資料可能過期/);assert.ok(html.includes(`${f.total} 項優惠中 ${f.expired} 項`));assert.match(html,/2 張卡目前沒有有效優惠/);assert.match(html,/2026\/12\/31/);
  }
  // 單一卡片：處理過的不算，未處理的才算
  const one=(extra,noRenewal)=>{const b=boot(undefined,at);b.run(`cards.splice(0,cards.length,${JSON.stringify({id:'x',tiers:[{label:'舊',rate:'1',end:'2026-12-31',checkedAt:'2026-12-31',...extra}],noRenewal})})`);return b.run('dataFreshness()');};
  assert.equal(one({}).stale,true);assert.deepEqual([...one({}).deadCards],['x']);
  const done=one({noRenewalItem:'活動'},{checkedAt:'2026-12-31',items:[{label:'活動'}]});
  assert.equal(done.stale,false);assert.deepEqual([...done.deadCards],[]);assert.equal(done.total,0);
  // 新一期自己到期後若沒人處理，一樣會提醒
  const later=boot(undefined,'2027-07-02T12:00:00+08:00').run('dataFreshness()');
  assert.equal(later.stale,true);assert.ok(later.ratio<0.7);assert.ok(later.expired>10);
});
test('crossing Taipei midnight recalculates expiry, freshness and recommendations',()=>{
  const b=boot(undefined,'2026-12-31T23:59:00+08:00');
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'旅韓')?.rate"),'6');
  assert.equal(b.run('checkDateRollover()'),false);
  b.run("setMerchantQuery('韓國消費')");
  assert.match(b.get('merchantResults').innerHTML,/富邦 J 卡/);
  b.setNow('2027-01-01T00:00:30+08:00');
  assert.equal(b.run('checkDateRollover()'),true);
  assert.equal(b.run('currentTaipeiDate'),'2027-01-01');
  assert.equal(b.get('freshnessBanner').hidden,true); // 舊期層都已處理，跨日後不提示過期
  assert.ok(b.run('dataFreshness().handled')>0);
  assert.equal(b.run("bestOffer(cards.find(c=>c.id==='fubon-j'),'旅韓')"),null);
  assert.equal(b.run('checkDateRollover()'),false);
});
test('owned cards are stored separately and drive search and card scope with a one-click all-cards toggle',()=>{
  const fresh=boot(undefined,DEC);
  assert.equal(fresh.run('ownedOnly'),false);
  assert.ok(fresh.run("merchantResults('日本消費').ranked.length")>5,'first-time users see all cards');
  const b=boot(undefined,DEC,{'ccg-owned':['kumamon','unicard','not-a-card']});
  assert.deepEqual([...b.run('ownedCards')].sort(),['kumamon','unicard']);
  assert.equal(b.run('ownedOnly'),true);
  assert.ok(b.run("merchantResults('日本消費').ranked.every(r=>['kumamon','unicard'].includes(r.c.id))"));
  assert.match(b.get('ownedScope').innerHTML,/只看我的卡（2 張）/);
  assert.deepEqual(wall(b,'旅日').map(r=>r.id).sort(),['kumamon','unicard']);
  b.run('setOwnedOnly(false)');
  assert.ok(b.run("merchantResults('日本消費').ranked.some(r=>r.c.id==='dbs-eco')"));
  assert.ok(wall(b).some(r=>r.id==='dbs-eco'));
  b.run("toggleOwned('pi')");
  assert.deepEqual(JSON.parse(b.storage.get('ccg-owned')).sort(),['kumamon','pi','unicard']);
  // 第一次標記持有卡時自動切成「只看我的卡」
  fresh.run("toggleOwned('kumamon')");
  assert.equal(fresh.run('ownedOnly'),true);
});
test('active plan and registration state persist and produce switch / registration badges',()=>{
  const b=boot(undefined,DEC,{'ccg-schemes':{cube:'玩數位（4大常駐之一）',richart:'不存在的方案',unicard:'限時活動（不限方案，需領券／登錄）'}});
  assert.equal(b.run('JSON.stringify(activeSchemes)'),JSON.stringify({cube:'玩數位（4大常駐之一）'}));
  const cube=b.run("rankRows({options:scenarioOptions('美食外送')}).find(r=>r.c.id==='cube')");
  assert.ok(cube,'cube in 美食外送');
  assert.match(b.run(`offerStateTags(${JSON.stringify(cube)}).map(x=>x.text).join()`),/需切換至/);
  assert.equal(b.run("schemePlan('richart','保費（免切換）')"),null);
  assert.equal(b.run("schemePlan('unicard','限時活動（不限方案，需領券／登錄）')"),null);
  assert.equal(b.run("schemePlan('richart','LINE Pay 每月領券加碼')"),'Pay 著刷 / LINE Pay');
  assert.match(wall(b,'美食外送').find(r=>r.id==='cube').html,/需切換至/);
  b.run("setActiveScheme('cube','樂饗購（4大常駐之一）')");
  assert.equal(JSON.parse(b.storage.get('ccg-schemes')).cube,'樂饗購（4大常駐之一）');
  b.run("setActiveScheme('richart','保費（免切換）')");
  assert.equal(JSON.parse(b.storage.get('ccg-schemes')).richart,undefined);
  assert.match(b.run("schemePickerHTML(cards.find(c=>c.id==='richart'))"),/免切換：保費（免切換）/);
  assert.doesNotMatch(b.run("schemePickerHTML(cards.find(c=>c.id==='richart'))"),/<option value="保費/);
  assert.equal(b.run("schemePickerHTML(cards.find(c=>c.id==='pi'))"),'');
  // 登錄狀態
  const reg=b.run("cardOffers(cards.find(c=>c.id==='kumamon')).find(o=>offerActive(o.t)&&needsRegistration(o.t))");
  assert.ok(reg,'kumamon has a registration tier');
  const r={c:{id:'kumamon'},t:reg.t,s:null,key:reg.key};
  assert.match(b.run(`offerStateTags(${JSON.stringify(r)}).map(x=>x.text).join()`),/需登錄/);
  assert.match(b.run("renderCardBody(cards.find(c=>c.id==='kumamon'))"),/data-reg-key="kumamon:tier:/);
  b.run(`toggleRegistered(${JSON.stringify(reg.key)},true)`);
  assert.deepEqual(JSON.parse(b.storage.get('ccg-registered')),[reg.key]);
  assert.match(b.run(`offerStateTags(${JSON.stringify(r)}).map(x=>x.text).join()`),/已登錄/);
  const again=boot(undefined,DEC,{'ccg-registered':[reg.key]});
  assert.equal(again.run(`registeredOffers.has(${JSON.stringify(reg.key)})`),true);
  assert.match(again.run("renderCardBody(cards.find(c=>c.id==='kumamon'))"),/checked onchange="toggleRegistered/);
});
test('special qualifications never become the headline of a card that has a general rate',()=>{
  const b=boot(undefined,DEC);
  const dawho=wall(b,'無腦日常').find(r=>r.id==='dawho');
  assert.equal(dawho.value,1);assert.match(dawho.html,/需理財資格 5%/);
  // 方案名稱含「大戶」等字樣時，即使 label 很一般也要歸入特殊資格
  b.run("cards.push({id:'qual-scheme',name:'測試 大戶方案卡',tags:['網購'],schemes:[{name:'大戶Plus 專屬',tiers:[{label:'一般網購',rate:'20',scenarios:['網購'],kind:'regular',audience:'all',end:'2026-12-31'}]}]})");
  const rows=wall(b,'網購');
  assert.match(rows.find(r=>r.id==='qual-scheme').html,/需理財資格/);
  assert.equal(rows.at(-1).id,'qual-scheme','只有特殊資格的卡排在一般可用的卡後面');
});
test('allOffers inherits scheme-level end and source like the card face',()=>{
  const b=boot(undefined,DEC);
  assert.equal(b.run("bestOffer({id:'s',schemes:[{name:'A',end:'2026-11-30',source:'https://bank.example/a',tiers:[{rate:'9',scenarios:['網購'],kind:'regular'}]}]},'網購')"),null);
  assert.equal(b.run("allOffers({id:'s',url:'https://bank.example',schemes:[{name:'A',source:'https://bank.example/a',end:'2027-01-31',tiers:[{rate:'9'}]}]})[0].end"),'2027-01-31');
  assert.equal(b.run("allOffers({id:'s',url:'https://bank.example',schemes:[{name:'A',source:'https://bank.example/a',tiers:[{rate:'9'}]}]})[0].source"),'https://bank.example/a');
});
test('reminder lists only my cards with offers still waiting for registration',()=>{
  // 沒選我的卡時不提醒
  const none=boot(undefined,DEC);none.run('renderGrid()');
  assert.equal(none.get('todoFilterBtn').hidden,true);
  const b=boot(undefined,DEC,{'ccg-owned':['jihe','fubon-j','dawho']});
  assert.equal(b.get('todoFilterBtn').hidden,false);assert.equal(b.get('todoCount').textContent,'2');
  b.run('toggleTodoFilter()');
  assert.deepEqual(wall(b).map(r=>r.id).sort(),['fubon-j','jihe']);
  const jihe=JSON.parse(b.run("JSON.stringify(pendingOffers(cards.find(c=>c.id==='jihe')))"));
  // 即將結束與即將開始的都算；純到期（不用登錄）的不算
  assert.ok(jihe.some(o=>o.when==='到 12/31'));assert.ok(jihe.some(o=>o.when==='1/1 開始'));
  assert.ok(!jihe.some(o=>/國內日系名店/.test(o.label)));
  assert.match(b.get('grid').children.at(-1).innerHTML,/class="todo-list"/);
  // 勾選後不再提醒
  for(const id of ['jihe','fubon-j'])for(const o of JSON.parse(b.run(`JSON.stringify(pendingOffers(cards.find(c=>c.id==='${id}')))`)))b.run(`toggleRegistered('${o.key}',true)`);
  assert.equal(b.get('todoCount').textContent,'0');
  assert.match(b.get('grid').innerHTML,/都登錄好了/);
  // 選任何情境就離開提醒清單
  b.run("setScenario('網購');renderGrid()");
  assert.equal(b.run('todoOnly'),false);assert.equal(b.get('todoFilterBtn').hidden,true);
  assert.equal(b.run("daysLeft('2027-01-19')"),30);
  assert.equal(b.run("expBadge({end:'2027-01-01'})"),'','快到期不另外標示');
});
test('scenario chips do not rebuild search results; search index persists until data changes',()=>{
  const b=boot(undefined,DEC);
  b.run("setMerchantQuery('淘寶')");
  b.get('merchantResults').innerHTML+='<!--expanded-->';
  b.run("setScenario('網購');renderGrid()");
  assert.match(b.get('merchantResults').innerHTML,/<!--expanded-->/);
  assert.equal(b.run('searchIndex()===searchIndex()'),true);
  const before=b.run('searchIndex().sig');
  searchFixture(b,'idx','3');
  assert.notEqual(b.run('searchIndex().sig'),before);
  assert.equal(b.run("merchantResults('測試商店').ranked[0]?.value"),3);
  // 狀態列內容相同時不重寫（aria-live 不重複朗讀）
  let writes=0;const el=b.get('merchantStatus');let text=el.textContent;
  Object.defineProperty(el,'textContent',{get:()=>text,set:v=>{writes++;text=v;}});
  b.run('renderMerchantSearch();renderMerchantSearch()');
  assert.equal(writes,0);
});
test('search inputs are debounced and expose mobile keyboard hints',()=>{
  assert.match(html,/id="merchantQuery"[^>]*enterkeyhint="search"/);
  assert.match(html,/id="merchantQuery"[^>]*autocomplete="off"/);
  assert.match(html,/id="merchantQuery"[^>]*oninput="queueMerchantQuery\(this\.value\)"/);
  assert.match(html,/id="merchantAmount"[^>]*type="text"[^>]*inputmode="numeric"/);
  assert.match(html,/id="merchantAmount"[^>]*oninput="queueMerchantAmount\(this\.value\)"/);
  assert.match(script,/INPUT_DEBOUNCE_MS=120/);
  assert.match(html,/<link rel="manifest" href="manifest\.webmanifest">/);
  assert.match(html,/fonts\.googleapis\.com[^>]*media="print" onload="this\.media='all'"/);
  assert.match(html,/<noscript><link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com/);
  assert.match(html,/requestIdleCallback/);
  assert.match(html,/serviceWorker\.register\('sw\.js'\)/);
  assert.match(html,/header\.hero :focus-visible\{outline:2px solid #61dbc9/);
});

test('registration exemptions do not trigger a badge unless another action is required',()=>{
  const b=boot(undefined,DEC);
  assert.equal(b.run("needsRegistration({condition:'免切換免登錄'})"),false);
  assert.equal(b.run("needsRegistration({condition:'免登錄，需領券'})"),true);
});

test('checkout compares tiers within a card before choosing its best return',()=>{
  const b=boot(undefined,DEC);
  b.run("ownedCards=new Set(['-']);ownedOnly=true");
  searchFixture(b,'choice','10',{},{capSpend:100});
  b.run("const tiers=cards.at(-1).tiers;tiers.push({...tiers[0],label:'second',rate:'5',capSpend:5000});setMerchantQuery('測試商店');setMerchantAmount('2000')");
  assert.match(b.get('merchantResults').innerHTML,/實得約 NT\$100/);
  b.run("setMerchantAmount('100')");
  assert.match(b.get('merchantResults').innerHTML,/實得約 NT\$10</);
});

test('FX fees apply to actual charges and split estimates disclose second-card limits',()=>{
  const b=boot(undefined,DEC);
  b.run("const pair=[{c:{id:'a'},value:10,t:{capSpend:3000}},{c:{id:'b',name:'B'},value:3,t:{capSpend:5000}}]");
  assert.equal(b.run('rewardCalc(pair[0],10000,true).netValue'),150);
  assert.equal(b.run('splitSuggestion(pair,10000,true).total'),300);
  assert.match(b.run('splitTipHTML(splitSuggestion(pair,10000,true))'),/NT\$2,000 超出兩卡上限/);
  assert.match(b.run('pair[1].t.capSpend=null;splitTipHTML(splitSuggestion(pair,10000,true))'),/上限未知/);
});

test('每戶共用活動：拆刷不建議同活動的另一張聯邦卡',()=>{
  const b=boot(undefined,'2027-01-12T12:00:00+08:00');
  assert.deepEqual([...b.run("cards.filter(c=>cardOffers(c).some(o=>o.t.sharedCapGroup==='ubot-haoshu-2027h1')).map(c=>c.id)")].sort(),['breeze','green','jihe','linebank','mcard']);
  b.run("setMerchantQuery('ChatGPT');setMerchantAmount('3000')");
  assert.equal(b.run('merchantItems[0].t.sharedCapGroup'),'ubot-haoshu-2027h1');
  const tip=b.get('merchantResults').innerHTML.match(/<p class="split-tip"[^]*?<\/p>/)[0];
  assert.match(tip,/超出 NT\$1,000，剩餘建議改刷 台新 Richart[^（]*（\+NT\$33，合計 NT\$133）（上限未知，僅為估算）/);
  assert.doesNotMatch(tip,/聯邦/);
});

test('共用群組只跳過同群組的優惠層，其他優惠與不相關的卡照常建議',()=>{
  const b=boot(undefined,DEC);
  b.run("const row=(id,value,group)=>({c:{id,name:id},value,t:{capSpend:2000,...(group?{sharedCapGroup:group}:{})}})");
  const pick=rows=>b.run(`(x=>x.second&&[x.second.c.id,x.second.value,x.total].join())(splitSuggestion([${rows}],3000,false))`);
  // 同群組跳過；同一張卡靠自己的其他優惠仍可入選
  assert.equal(pick("row('a',5,'g'),row('b',5,'g'),row('b',2),row('c',1)"),'b,2,120');
  assert.equal(pick("row('a',5,'g'),row('b',5,'g')"),null);
  // 不同群組、只有一方有群組、都沒有群組：維持原本取回饋最高
  assert.equal(pick("row('a',5,'g'),row('b',4,'h'),row('c',1)"),'b,4,140');
  assert.equal(pick("row('a',5),row('b',4,'g'),row('c',1)"),'b,4,140');
  assert.equal(pick("row('a',5),row('b',4),row('c',1)"),'b,4,140');
});

test('published spend limits distinguish regions, ranges and reward amounts',()=>{
  const b=boot();
  const cap=(id,ctx)=>b.run(`spendCapFromCopy(cards.find(c=>c.id==='${id}').tiers.find(t=>t.capSpend==null&&/可刷/.test(t.cap)),'${ctx}')`);
  for(const country of ['日本','韓國','美國'])assert.equal(cap('dbs-aov',country),12500);
  for(const ctx of ['歐洲','海外','日本／歐洲'])assert.equal(cap('dbs-aov',ctx),10000);
  assert.equal(cap('dbs-eco',''),5556);
  assert.equal(cap('pi',''),6000);
  assert.equal(b.run("spendCapFromCopy({cap:'上限500點，單筆滿2,000，門檻300元，上限200元'})"),null);
  assert.equal(b.run("rewardCalc({value:5,t:{capSpend:8000,cap:'可刷約6,000'}},10000).capped"),8000);
});

test('Japan 50000 ranks Unicard first and applies the non-European limit',()=>{
  const b=boot(undefined,'2026-12-21T12:00:00+08:00');
  b.run("const rankedJP=rankRows({options:merchantResults('日本').options},50000,true).filter(r=>!r.narrow)");
  assert.equal(b.run('rankedJP[0].c.id'),'unicard');
  const k=b.run("rewardCalc(rankedJP.find(r=>r.c.id==='dbs-aov'),50000,true)");
  assert.equal(k.earned,625);
  assert.equal(k.overflow,37500);
  assert.equal(k.netEarned,-125);
});

test('unlimited copy is distinct from missing or negated limits',()=>{
  const b=boot();
  for(const cap of ['無上限','無上限（一般消費）','海外回饋無上限']){
    const html=b.run(`earnText(rewardCalc({value:3,t:{cap:'${cap}'}},50000))`);
    assert.match(html,/實得約 NT\$1,500/);
    assert.doesNotMatch(html,/上限未知/);
  }
  const tip=b.run("splitTipHTML(splitSuggestion([{c:{id:'a'},value:5,t:{cap:'可刷約6,000–7,500'}},{c:{id:'b',name:'B'},value:2,t:{cap:'無上限'}}],10000,false))");
  assert.match(tip,/超出 NT\$4,000/);
  assert.doesNotMatch(tip,/上限未知/);
  assert.match(b.run("earnText(rewardCalc({value:3,t:{cap:'信用額度（非無上限）'}},50000))"),/上限未知/);
});

test('registration in subtitles includes all twelve offers and respects exemptions',()=>{
  const b=boot();
  const offers={
    pi:['Pi 拍錢包合作通路一般消費','保費'],
    linebank:['Uber Eats／foodpanda外送活動'],
    mcard:['指定國家實體超額消費加碼'],
    jihe:['指定國家實體超額消費加碼','日本三大交通卡儲值'],
    costco:['世界卡高鐵／臺鐵最高回饋','鈦商／鈦金卡高鐵／臺鐵最高回饋'],
    'fubon-j':['日本三大交通卡 Apple Pay 儲值','網路投保','亞洲精選實體滿6,000元','Q4新戶首刷禮・25吋行李箱']
  };
  for(const [id,labels] of Object.entries(offers))for(const label of labels)
    assert.equal(b.run(`needsRegistration(cards.find(c=>c.id==='${id}').tiers.find(t=>t.label==='${label}'))`),true,id+label);
  for(const prefix of ['日本三越伊勢丹','大丸福岡'])
    assert.equal(b.run(`needsRegistration(cards.find(c=>c.id==='kumamon').tiers.find(t=>t.label.startsWith('${prefix}')))`),false);
  assert.equal(b.run("needsRegistration(cards.find(c=>c.id==='cathay-eva').tiers.find(t=>t.sub?.includes('2026免登錄')))"),false);
  assert.equal(b.run("needsRegistration({condition:'免切換免登錄'})"),false);
  assert.equal(b.run("needsRegistration({sub:'免登錄，需領券'})"),true);
});
test('2027上半年旅日優惠：12/31前用舊制、1/1起切換新制，未公告的卡不延長',()=>{
  const best=(b,id)=>b.run(`(o=>o&&[o.value,o.label])(bestOffer(cards.find(c=>c.id==='${id}'),'旅日'))`);
  const dec=boot(undefined,'2026-12-31T23:59:00+08:00'),jan=boot(undefined,'2027-01-01T00:00:00+08:00');
  assert.equal(best(dec,'jihe')[0],8);assert.equal(best(jan,'jihe')[0],9);
  assert.match(best(dec,'kumamon')[1],/^日本指定商店加碼（\+6%）$/);assert.match(best(jan,'kumamon')[1],/2027/);
  assert.equal(jan.run("cards.find(c=>c.id==='kumamon').tiers.find(t=>t.label.includes('2027/1–3月')).capSpend"),6666);
  for(const [id,rate] of [['dawho',6],['dbs-aov',5],['unicard',4.5],['cube',2.5],['mcard',3],['green',2],['ctbc-linepay',5],['ctbc-101',1.2]])assert.equal(best(jan,id)[0],rate,id);
  for(const id of ['fubon-j','dbs-eco','costco'])assert.equal(jan.run(`bestOffer(cards.find(c=>c.id==='${id}'),'旅日')`),null,id);
  const rate=(id,ch)=>jan.run(`merchantResults('日本消費'${ch?`,'${ch}'`:''}).ranked.find(r=>r.c.id==='${id}')?.value`);
  assert.equal(rate('jihe'),3.5);assert.equal(rate('jihe','日本Apple／Google Pay感應'),6);
  assert.equal(jan.run("merchantResults('Booking.com').ranked.some(r=>r.c.id==='cube')"),false);
});

test('search lists one ranking: top three, tags for conditions, the rest folded',()=>{
  const b=boot(undefined,DEC);
  b.run("setMerchantQuery('日本')");
  const rows=b.run("searchRows(merchantResults('日本'),0,true)"),out=b.get('merchantResults').innerHTML;
  // 同一張卡最多兩項：一般刷法，以及比它更好的指定範圍刷法
  const keys=rows.map(r=>r.c.id+r.narrow);
  assert.equal(new Set(keys).size,keys.length);
  for(const r of rows)for(const o of rows)if(r.narrow&&!o.narrow&&r.c.id===o.c.id)assert.ok(r.score>o.score,r.c.id);
  // 依扣除手續費後排序；扣完沒賺的不列
  assert.deepEqual([...rows.map(r=>r.score)],[...rows.map(r=>r.score)].sort((x,y)=>y-x));
  assert.ok(rows.every(r=>r.calc.net>0));
  // 富邦 J 的登錄優惠直接進排名，用標籤說明
  const j=rows.find(r=>r.c.id==='fubon-j');
  assert.equal(j.value,6);assert.ok(j.tags.includes('單筆滿1,000'));
  assert.match(out,/id="merchantRest" hidden/);
  assert.match(out.split('id="merchantRest"')[0],/m-rank">3</);
  assert.doesNotMatch(out,/儲值|權益/);
  // 前幾名一定有一項是一般就能用的
  assert.ok(b.run('merchantItems.slice(0,4).some(r=>!r.narrow)'));
});
test('threshold tags name the real spending requirement only',()=>{
  const b=boot();
  assert.equal(b.run("spendThreshold({label:'月消費滿3萬以上 +2%'})"),'月刷滿3萬');
  assert.equal(b.run("spendThreshold({condition:'單筆滿1,000元，須登錄'})"),'單筆滿1,000');
  assert.equal(b.run("spendThreshold({condition:'單筆滿臺幣100元'})"),'');
  assert.equal(b.run("spendThreshold({sub:'199點／月；上月刷滿3萬元且平均資產30萬元可免'})"),'');
});
test('short caps never turn unknown limits into unlimited',()=>{
  const b=boot();
  assert.equal(b.run("capShort({cap:'加碼上限400/期 · 可刷6,666',capSpend:6666,capPeriod:'statement'})"),'可刷 6,666／期');
  assert.equal(b.run("capShort({cap:'每月消費額：消費日信用額度＋50萬元（非無上限）'})"),'上限依信用額度');
  assert.equal(b.run("capShort({cap:'活動頁未載明上限'})"),'上限待確認');
  assert.equal(b.run("capShort({})"),'上限待確認');
  assert.equal(b.run("capShort({cap:'無上限'})"),'無上限');
  assert.equal(b.run("cards.flatMap(c=>cardOffers(c)).filter(o=>!/^無上限/.test(o.t.cap||'')&&capShort(o.t)==='無上限').length"),0);
});
test('opened details say each condition once',()=>{
  const b=boot(undefined,DEC);
  b.run("setMerchantQuery('日本')");
  for(const text of b.run('merchantItems.map(conditionText)')){
    const parts=text.split('；');
    assert.equal(new Set(parts).size,parts.length,text);
    assert.doesNotMatch(text,/依原優惠限制|須符合國別／外幣請款/);
  }
});

test('官網尚未公告新期權益：1/1 起仍標示，且不再顯示舊期數字',()=>{
  const jan=boot(undefined,'2027-01-01T08:00:00+08:00'),dec=boot(undefined,'2026-12-31T12:00:00+08:00');
  const pending=['ctbc-101','unicard','cube','dbs-aov','dbs-eco','breeze','mcard','jihe','green','costco','fubon-j','ubear','pi','kumamon','hsbc-travel','cathay-eva','esun-starlux','ctbc-linepay'];
  assert.deepEqual([...jan.run('cards.filter(c=>c.noRenewal).map(c=>c.id)')].sort(),[...pending].sort());
  for(const b of [dec,jan])for(const id of pending)
    assert.match(b.run(`renewalHTML(cards.find(c=>c.id==='${id}'))`),/官網尚未公告新期權益<\/b>：<a href="https:/,id);
  // 到期的層不論查證紀錄怎麼寫，都不以「續行待確認」列出舊數字
  assert.equal(jan.run("cards.map(renderCardBody).join('')").includes('過期待確認'),false);
  // 名稱裡不可夾帶舊的回饋率
  assert.equal(jan.run("cards.some(c=>c.noRenewal?.items.some(x=>/\\d(\\.\\d+)?%/.test(x.label)))"),false);
  for(const id of ['dbs-eco','fubon-j']){
    const row=jan.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='${id}')])[0])`);
    assert.match(row,/官網尚未公告新期權益/);assert.match(row,/<strong>—<\/strong>/);
  }
  for(const id of ['dbs-eco','fubon-j']){
    assert.match(jan.run(`expBadge(cards.find(c=>c.id==='${id}'))`),/已到期 官網尚未公告新期權益/);
    assert.match(jan.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='${id}')])[0])`),/卡片權益已到期/);
    assert.doesNotMatch(dec.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='${id}')])[0])`),/卡片權益已到期/);
  }
  // 微風原卡片權益已到期，但仍有市區停車、旅遊滿額禮與「刷聯邦有好數」等有效優惠，不寫成整張卡已到期
  {
    const badge=jan.run(`expBadge(cards.find(c=>c.id==='breeze'))`);
    assert.match(badge,/原卡片權益已到期/);assert.doesNotMatch(badge,/官網尚未公告新期權益/);
    const row=jan.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='breeze')])[0])`);
    assert.match(row,/原卡片權益已到期/);
    assert.doesNotMatch(dec.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='breeze')])[0])`),/卡片權益已到期/);
    assert.match(jan.run(`renewalHTML(cards.find(c=>c.id==='breeze'))`),/官網尚未公告新期權益/);
    // 2027/7/1 起活動結束，微風沒有有效優惠，恢復原本的「已到期」標示
    const jul=boot(undefined,'2027-07-02T12:00:00+08:00');
    assert.match(jul.run(`expBadge(cards.find(c=>c.id==='breeze'))`),/已到期 官網尚未公告新期權益/);
    assert.match(jul.run(`cardRowHTML(wallRows([cards.find(c=>c.id==='breeze')])[0])`),/(?<!原)卡片權益已到期/);
  }
});
test('2027 新一期權益：1/1 才生效，回饋率與上限依官網',()=>{
  const dec=boot(undefined,'2026-12-31T23:59:00+08:00'),jan=boot(undefined,'2027-01-01T00:00:00+08:00');
  const live=(b,id,label)=>b.run(`(o=>o&&{rate:o.rate,cap:o.cap,end:o.end,capSpend:o.capSpend})(allOffers(cards.find(c=>c.id==='${id}')).find(t=>t.label.startsWith('${label}')&&offerActive(t)&&t.start==='2027-01-01'))`);
  for(const [id,label,rate,end] of [
    ['ctbc-101','台北101館內最高3%','3','2027-12-31'],['richart','歡樂微醺','10','2027-03-31'],['richart','LINE Pay：Pay著刷','3','2027-03-31'],
    ['cube','指定網購／影音／AI工具','權益','2027-06-30'],['cube','百貨／餐飲','權益','2027-06-30'],['cube','海外實體／航空','權益','2027-06-30'],['cube','台塑家','2','2027-06-30'],['cube','壽星指定餐廳','10','2027-03-31'],
    ['mcard','機票','6','2027-12-31'],['jihe','國內嚴選日系名店','6','2027-06-30'],['green','指定綠色消費','6','2027-06-30'],['costco','世界卡高鐵','8','2027-06-30'],
    ['kumamon','韓國實體消費','2.5','2027-03-31'],['hsbc-travel','國外一般消費','10元/哩','2027-03-31'],['ctbc-ci','生日當月','6元/哩','2027-08-31'],['cathay-eva','海外一般消費','15元/哩','2027-12-31'],
    ['esun-starlux','世界卡機場貴賓室','權益','2027-12-31'],['ctbc-linepay','國外實體商店消費','2.8','2027-12-31']]){
    assert.equal(live(dec,id,label),undefined,id+label+' 提前生效');
    const t=live(jan,id,label);assert.ok(t,id+label);assert.equal(t.rate,rate,id+label);assert.equal(t.end,end,id+label);
  }
  assert.equal(live(jan,'green','指定綠色消費').capSpend,6000);
  // 聯邦「刷聯邦有好數」：加在清單最後，取代舊外送活動
  const lb=jan.run("cards.find(c=>c.id==='linebank')"),last=lb.tiers.at(-1);
  assert.equal(lb.tiers[3].replacedBy,last.label);assert.equal(lb.noRenewal,undefined);
  assert.equal(live(dec,'linebank','Uber Eats'),undefined);
  assert.deepEqual({...live(jan,'linebank','Uber Eats')},{rate:'5',cap:'5%每戶每月最高100元；升級10%每戶每月最高300元',end:'2027-06-30',capSpend:2000});
  assert.equal(jan.run("needsRegistration(cards.find(c=>c.id==='linebank').tiers.at(-1))"),true);
  for(const q of ['Uber Eats','foodpanda','Netflix','ChatGPT'])assert.equal(jan.run(`merchantResults('${q}').ranked.find(r=>r.c.id==='linebank')?.value`),5,q);
});
test('聯邦「刷聯邦有好數」：M 卡、吉鶴、綠卡、微風與 LINE Bank 條件相同',()=>{
  const dec=boot(undefined,'2026-12-31T23:59:00+08:00'),jan=boot(undefined,'2027-01-01T00:00:00+08:00');
  const last=(b,id)=>JSON.parse(b.run(`JSON.stringify(cards.find(c=>c.id==='${id}').tiers.at(-1))`));
  const base=last(jan,'linebank');
  assert.equal(base.source,'https://activity.ubot.com.tw/aws_act/2027/202701sub/index.htm');assert.match(base.verifiedFields,/併享待確認/);
  for(const id of ['mcard','jihe','green','breeze']){
    assert.deepEqual(last(jan,id),base,id);
    for(const s of base.scenarios)assert.ok(jan.run(`cards.find(c=>c.id==='${id}').tags.includes('${s}')`),id+s);
    for(const q of ['Uber Eats','foodpanda','Netflix','ChatGPT']){
      assert.equal(jan.run(`merchantResults('${q}').ranked.find(r=>r.c.id==='${id}')?.value`),5,id+q);
      assert.equal(dec.run(`merchantResults('${q}').ranked.some(r=>r.c.id==='${id}')`),false,id+q+' 提前生效');
    }
  }
  assert.equal(jan.run(`cards.find(c=>c.id==='breeze').tiers.at(-1).sharedCapGroup`),'ubot-haoshu-2027h1');
  // 微風在搜尋結果中也以這個活動的 5% 出現，且不會被建議為同一活動的剩餘金額卡
  assert.equal(jan.run(`merchantResults('ChatGPT').ranked.find(r=>r.c.id==='breeze')?.t.sharedCapGroup`),'ubot-haoshu-2027h1');
  {
    const b=boot(undefined,'2027-01-12T12:00:00+08:00');
    b.run("setMerchantQuery('ChatGPT');setMerchantAmount('3000')");
    const tip=b.get('merchantResults').innerHTML.match(/<p class="split-tip"[^]*?<\/p>/)[0];
    assert.doesNotMatch(tip,/微風/);
  }
});
test('CUBE 童樂匯：2027 沒列出的品牌與課程標示未公告，舊層仍算已處理',()=>{
  const jan=boot(undefined,'2027-01-02T12:00:00+08:00'),names=['10mois','Mamas&Papas','古北町','Little Wonders','Seahorse Originals','雲門舞集舞蹈教室','Etalking Kids'];
  const note=jan.run("renewalHTML(cards.find(c=>c.id==='cube'))");
  for(const n of names){
    assert.ok(note.includes(n),n);
    assert.equal(jan.run(`merchantResults('${n}').ranked.some(r=>r.c.id==='cube')`),false,n);
  }
  for(const n of ['Yamaha音樂教室','iSKI滑雪俱樂部','TutorABC Junior'])assert.equal(note.includes(n),false,n);
  assert.equal(jan.run("(c=>{const o=cardOffers(c).find(o=>o.t.label==='指定五感課程／嬰幼童品牌臺灣官網');return renewalHandled(c,o.t);})(cards.find(c=>c.id==='cube'))"),true);
  assert.equal(jan.run("renderCardBody(cards.find(c=>c.id==='cube'))").includes('指定五感課程／嬰幼童品牌臺灣官網'),false);
});
test('Unicard 玉山人壽保費 1.2% 不標需領券',()=>{
  const b=boot(undefined,'2027-01-02T12:00:00+08:00');
  const t=b.run("cardOffers(cards.find(c=>c.id==='unicard')).find(o=>o.t.label==='扣繳玉山人壽傳統型保費').t");
  assert.equal(t.rate,'1.2');assert.match(t.sub,/免領券/);assert.match(t.sub,/請以官網為準/);
  assert.equal(b.run('needsRegistration')(t),false);
});
test('方案改名後沿用先前儲存的選擇',()=>{
  const b=boot(undefined,DEC,{'ccg-schemes':{cube:'慶生月（壽星當月特殊權益，2026/10/1–12/31）',richart:'Chill刷（限時方案，至2026/12/31）'}});
  assert.equal(b.run('activeSchemes.cube'),'慶生月（壽星當月特殊權益）');
  assert.equal(b.run('activeSchemes.richart'),'Chill刷（限時方案）');
});
