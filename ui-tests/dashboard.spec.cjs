const {test,expect}=require('@playwright/test');
// 固定時鐘：資料多數在 2026-12-31 到期，若用真實時間，2027-01-01 起 CI 會因日期而大量紅燈。
// 需要其他日期的測試可在測試內再呼叫 page.clock.setFixedTime 覆寫。
const FIXED_NOW='2026-12-21T12:00:00+08:00';
test.beforeEach(async({page})=>{
  await page.route('https://**/*',route=>route.abort());
  await page.clock.setFixedTime(new Date(FIXED_NOW));
});
// 卡片預設只有一行；細節要先點開
const openCard=async(page,id)=>{const b=page.locator('#toggle-'+id);if(await b.getAttribute('aria-expanded')!=='true')await b.click();await expect(page.locator('#body-'+id)).toBeVisible();};
const openAll=page=>page.evaluate(()=>cards.forEach(c=>toggleCard(c.id,true)));
// 有需登錄優惠的卡設為我的卡，頁首才會出現「待登錄」
const ownCards=(page,ids)=>page.addInitScript(ids=>{if(!localStorage.getItem('ccg-owned'))localStorage.setItem('ccg-owned',JSON.stringify(ids));},ids);
test('country overview separates specified Japan rewards and updates Korea US without leaking countries',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本消費');
  const kumamon=page.locator('#merchantResults ol > li').filter({hasText:'熊本熊'});
  await expect(kumamon.first()).toContainText('8.5%');
  await expect(kumamon.first()).toContainText('限指定商店');
  await expect(kumamon.nth(1)).toBeAttached();
  for(const country of ['韓國','美國']){
    await page.locator('#merchantQuery').fill(country+'消費');
    await expect(page.locator('#merchantStatus')).toContainText(country+'實體一般消費');
    await expect(page.locator('#merchantResults ol > li').filter({hasText:'Unicard'})).toContainText('4.5%');
    await expect(page.locator('#merchantResults ol > li').filter({hasText:'eco'})).toContainText('5%');
    await expect(page.locator('#merchantResults')).not.toContainText('熊本熊');
  }
  await page.locator('#tabMile').click();
  await expect(page.locator('#merchantResults ol').first()).toContainText('10元/哩');
  await expect(page.locator('#merchantResults')).not.toContainText('%');
});
test('Japan query immediately compares four cards with conditions',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  for(const [name,rate] of [['玉山 Unicard','4.5%'],['星展 傳說對決','5%'],['星展 eco 永續','5%']]){
    await expect(page.locator('#merchantResults ol > li').filter({hasText:name})).toContainText(rate);
  }
  // 同一份排名：富邦 J 的登錄優惠直接列 6%，條件用標籤說明
  const j=page.locator('#merchantResults ol > li').filter({hasText:'富邦 J 卡'});
  await expect(j).toHaveCount(1);
  await expect(j).toContainText('6%');await expect(j).toContainText('需登錄');await expect(j).toContainText('單筆滿1,000');
  await expect(page.locator('#merchantResults')).toContainText('UP選');
});
test('search stays available in mile tab and suggestions do not guess a merchant',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('Agod');
  await expect(page.locator('#merchantResults ol > li')).toHaveCount(0);
  await page.locator('#merchantResults').getByRole('button',{name:'Agoda',exact:true}).click();
  await expect(page.locator('#merchantQuery')).toHaveValue('Agoda');
  await page.locator('#tabMile').click();
  await expect(page.locator('#merchantQuery')).toBeVisible();
  await page.getByRole('button',{name:'清除搜尋',exact:true}).click();
  await expect(page.locator('#merchantResults')).toBeEmpty();
});
test('search separates channels, mile units and venue perks in the rendered page',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>{
    const rule={status:'verified',reason:'fixture',merchants:['測試通路'],aliases:{},source:'https://bank.example',checkedAt:'2026-10-01',end:'2026-12-31',channels:['online']};
    for(const [id,rate,type] of [['cash','6','cash'],['mile','10元/哩','mile'],['perk','4H','perk']]){
      cards.push({id:'qa-'+id,name:'測試銀行 '+id,tags:type==='mile'?['哩程']:[],tiers:[{label:'測試通路權益',rate,cap:'每月300',kind:'regular',audience:'all',end:'2026-12-31',search:{...rule,searchType:type}}]});
    }
  });
  await page.locator('#merchantQuery').fill('測試通路');
  // 預設交易方式沒有結果時不先回0張，而是依交易方式分組列出
  await expect(page.locator('#merchantStatus')).not.toContainText('0張回饋符合');
  // 只有一種付款方式有結果：不必再選，直接列出並標示
  await expect(page.locator('#merchantChannels button')).toHaveCount(0);
  await expect(page.locator('#merchantResults li').first()).toContainText('6%');
  await expect(page.locator('#merchantResults li').first()).toContainText('線上直接刷卡');
  await expect(page.locator('#merchantResults li').nth(1)).toContainText('4H');
  await page.locator('#tabMile').click();
  await expect(page.locator('#merchantResults ol')).toContainText('10元/哩');
  await expect(page.locator('#merchantResults')).not.toContainText('10%');
});
test('merchant composing input updates results without relying on compositionend',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').evaluate(el=>{el.value='淘寶';el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'寶'}));});
  await expect(page.locator('#merchantStatus')).toContainText('淘寶：');
});
test('merchant search has no redundant button and Enter reads the current input',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('button',{name:'搜尋推薦',exact:true})).toHaveCount(0);
  await page.locator('#merchantQuery').fill('淘寶');
  await expect(page.locator('#merchantStatus')).toContainText('淘寶：');
  await page.getByRole('button',{name:'清除搜尋',exact:true}).click();
  await page.locator('#merchantQuery').evaluate(el=>{el.value='淘寶';});
  await page.locator('#merchantQuery').press('Enter');
  await expect(page.locator('#merchantStatus')).toContainText('淘寶：');
});
test('merchant search ranks verified offers, handles currency, clears and fits mobile',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-10-19T12:00:00+08:00'));
  await page.setViewportSize({width:320,height:844});await page.goto('/');
  await page.locator('#merchantQuery').fill('淘寶');
  const results=page.locator('#merchantResults');
  await expect(results.locator('ol > li').first()).toContainText('10%');
  await expect(page.locator('#merchantCurrency')).toHaveCount(0);
  await expect(results).toContainText('國泰世華 CUBE');
  await expect(results.locator('details')).toHaveCount(0);
  await expect(results.locator('ol > li').first()).toContainText('可刷 5,556／月');
  await expect(results.locator('ol > li').filter({hasText:'聯邦 LINE Bank'})).toContainText('外幣 5.5%');
  await page.locator('#merchantQuery').fill('agoda');
  await expect(results.locator('ol > li').filter({hasText:'玉山 Unicard'})).toContainText('4.5%');
  await expect(results.locator('ol > li').filter({hasText:'玉山 Unicard'})).toContainText('可刷 142,857／月');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.locator('#merchantQuery').fill('TAOBAO');
  await expect(results.locator('ol > li').first()).toContainText('10%');
  await page.locator('#merchantQuery').fill('沒有這家商店');
  await expect(results.locator('ol > li')).toHaveCount(0);
  await page.locator('#merchantQuery').fill('<img src=x onerror=alert(1)>');
  await expect(results.locator('img')).toHaveCount(0);
});
test('open and closed detail states survive scenario, offer-filter and tab changes',async({page})=>{
  await page.goto('/');
  const card=page.locator('#card-unicard');
  await openCard(page,'unicard');
  const offer=card.locator('.offer-details').first();
  await offer.locator('summary').click();
  await page.getByRole('button',{name:'網購',exact:true}).click();
  await expect(card.locator('.offer-details').first()).toHaveAttribute('open','');
  await expect(page.locator('#body-unicard')).toBeVisible();
  await page.locator('#selToggle').click();
  await page.getByLabel('排除新戶／新卡專屬').uncheck();
  await expect(card.locator('.offer-details').first()).toHaveAttribute('open','');
  await page.locator('#tabMile').click();await page.locator('#tabCash').click();
  await expect(card.locator('.offer-details').first()).toHaveAttribute('open','');
  await card.locator('.offer-details').first().locator('summary').click();
  await page.getByRole('button',{name:'全部',exact:true}).click();
  await expect(card.locator('.offer-details').first()).not.toHaveAttribute('open','');
  await page.reload();await expect(card.locator('.offer-details').first()).not.toHaveAttribute('open','');
});
test('all expanded cards expose complete rules, plan names and caps in the visible page',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  for(const tab of ['#tabCash','#tabMile']){
    await page.locator(tab).click();
    for(const scenario of ['全部','旅日','網購']){
      const button=page.getByRole('button',{name:scenario,exact:true});
      if(!await button.isVisible())continue;
      await button.click();await openAll(page);
      const missing=await page.evaluate(()=>{
        document.querySelectorAll('#grid details').forEach(d=>d.open=true);
        // scheme-name uses CSS uppercase; compare content independently of casing/whitespace.
        const norm=s=>String(s).replace(/\s+/g,'').toUpperCase();
        const plain=s=>{const e=document.createElement('div');e.innerHTML=s;return norm(e.textContent);};
        const missing=[];
        for(const c of cards){
          const el=document.getElementById('card-'+c.id);if(!el)continue;
          const visible=norm(el.innerText);
          for(const o of cardOffers(c).filter(o=>offerAllowed(o.t)&&!expired(o.t.end))){
            for(const field of ['sub','condition','cap','start','end'])
              if(o.t[field]&&!visible.includes(plain(o.t[field])))missing.push(c.id+'/'+o.t.label+'/'+field);
            if(o.s&&!visible.includes(plain(o.s)))missing.push(c.id+'/scheme');
          }
        }
        return missing;
      });
      expect(missing).toEqual([]);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    }
  }
});
for(const width of [320,390,768,1280]){
  test(`responsive ${width}: both tabs, all cards, hidden audit and overflow`,async({page})=>{
    await page.setViewportSize({width,height:844});await page.goto('/');
    for(const tab of ['cash','mile']){
      await page.locator(tab==='cash'?'#tabCash':'#tabMile').click();
      await expect(page.locator('.card').first()).toBeVisible();
      await expect(page.locator('.audit')).toHaveCount(0);
      await page.screenshot({path:`test-results/${test.info().project.name}-${width}-${tab}.png`,fullPage:false});
      for(const expanded of [false,true]){
        if(expanded)await openAll(page);
        expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
        const clipped=await page.locator('.card').evaluateAll(cards=>cards.filter(c=>c.scrollWidth>c.clientWidth+2).map(c=>c.id));
        expect(clipped).toEqual([]);
      }
    }
  });
}
test('axe: cash and mile without audit records',async({page})=>{
  await page.goto('/');await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const id of ['#tabCash','#tabMile']){
    await page.locator(id).click();await expect(page.locator('.audit')).toHaveCount(0);await openAll(page);
    await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
    const violations=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})));
    expect(violations).toEqual([]);
  }
});
test('keyboard: skip, tab buttons, selection, card rows',async({page})=>{
  await page.goto('/');await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Tab':'Tab');await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');await expect(page.locator('#mainContent')).toBeFocused();
  await page.locator('#tabMile').focus();await page.keyboard.press('Space');await expect(page.locator('#tabMile')).toHaveAttribute('aria-pressed','true');
  await page.locator('#tabCash').focus();await page.keyboard.press('Enter');
  await page.locator('#selToggle').click();const pill=page.locator('.own-pill').first();await pill.focus();await page.keyboard.press('Space');await expect(pill).toBeFocused();await expect(pill).toHaveAttribute('aria-pressed','true');await page.keyboard.press('Space');
  await expect(page.locator('.audit')).toHaveCount(0);
  await page.getByRole('button',{name:'網購',exact:true}).focus();await page.keyboard.press('Enter');
  const row=page.locator('.card-toggle').first();await row.focus();await page.keyboard.press('Enter');
  await expect(row).toBeFocused();await expect(row).toHaveAttribute('aria-expanded','true');await expect(page.locator('.card-body').first()).toBeVisible();
  await page.keyboard.press('Space');await expect(row).toHaveAttribute('aria-expanded','false');await expect(page.locator('.card-body').first()).toBeHidden();
  // 從搜尋結果「看整張卡」會展開該卡並移到它，且不被情境列遮住
  await page.locator('#merchantQuery').fill('淘寶');await page.locator('#merchantResults .merchant-more').first().click();
  await page.locator('#merchantResults .merchant-detail').first().getByText('看整張卡').click();
  const card=page.locator('.card:focus');await expect(card).toHaveCount(1);await expect(card.locator('.card-body')).toBeVisible();
  const y=await card.evaluate(e=>e.getBoundingClientRect().top),bottom=await page.locator('.filter').evaluate(e=>e.getBoundingClientRect().bottom);expect(y).toBeGreaterThanOrEqual(bottom-2);
});
test('CSS zoom 200 percent: both tabs, hidden audit records and no clipping',async({page})=>{
  await page.setViewportSize({width:640,height:800});await page.goto('/');
  await page.addStyleTag({content:'body{zoom:2}'});
  for(const id of ['#tabCash','#tabMile']){
    await page.locator(id).click();await expect(page.locator(id)).toBeVisible();await openAll(page);
    await expect(page.locator('.audit')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(await page.locator('.card').evaluateAll(cs=>cs.filter(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2).map(c=>c.id))).toEqual([]);
    await page.locator('.official').last().scrollIntoViewIfNeeded();await expect(page.locator('.official').last()).toBeInViewport();
  }
});
test('sequential Tab and Shift Tab reach selectors, scenarios and settings',async({page})=>{
  await ownCards(page,['jihe']);await page.goto('/');const key=test.info().project.name==='webkit'?'Alt+Tab':'Tab';
  // 頁首待登錄 → 分頁 → 搜尋框 → 我的卡（展開的選項）→ 卡片範圍 → 情境；結帳金額要有查詢才出現
  await page.evaluate(()=>toggleSelector());
  const targets=[page.locator('.skip-link'),page.locator('#todoFilterBtn'),page.locator('#tabCash'),page.locator('#tabMile'),page.locator('#merchantQuery'),page.locator('#selToggle')];
  for(const target of targets){await page.keyboard.press(key);await expect(target).toBeFocused();}
  await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Shift+Tab':'Shift+Tab');await expect(targets.at(-2)).toBeFocused();await page.keyboard.press(key);
  for(const selector of ['.own-pill','.offer-controls input','#scopeOwned','#scopeAll','#chips button','.card-toggle']){
    for(const target of await page.locator(selector).all()){await page.keyboard.press(key);await expect(target).toBeFocused();}
  }
});
test('mobile: every scenario, headings, hidden audit records and filter states',async({page})=>{
  await page.setViewportSize({width:320,height:844});await page.goto('/');
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await expect(page.locator('#selToggle')).toHaveAttribute('aria-expanded','false');
  await page.locator('#selToggle').click();await expect(page.locator('#ownGrid')).toBeVisible();
  const labels=await page.locator('#chips button').allTextContents();
  for(const label of labels){
    await page.getByRole('button',{name:label,exact:true}).click();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(await page.locator('.card').count()).toBe(await page.locator('#grid').getByRole('heading',{level:2}).count());
  }
  await page.getByRole('button',{name:'全部',exact:true}).click();
  await page.getByLabel('排除新戶／新卡專屬').uncheck();
  await expect(page.locator('.audit')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
  const violations=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})));
  expect(violations).toEqual([]);expect(errors).toEqual([]);
});
test('card wall is one short row per card; an opened card still folds long details',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  // 每列最多三行（卡名、說明、標籤），用行高推算，不寫死 px（CI 字型不同）
  for(const scenario of ['全部','旅日']){
    await page.getByRole('button',{name:scenario,exact:true}).click();
    const tall=await page.locator('.card-toggle').evaluateAll(bs=>bs.filter(b=>b.getBoundingClientRect().height>parseFloat(getComputedStyle(b).lineHeight)*8).map(b=>b.id));
    expect(tall).toEqual([]);
    await expect(page.locator('.card-body:visible')).toHaveCount(0);
  }
  await page.getByRole('button',{name:'全部',exact:true}).click();
  await page.setViewportSize({width:1280,height:900});await openAll(page);
  // 結構檢查（不受字型影響）：摘要最多4列、完整優惠層只在收合的 details 內。
  // 高度門檻用視窗高度的1.5倍：CI 封鎖外部字型、改用 Linux 替代字型，版面比線上 Noto Sans TC 寬，
  // 固定 px 門檻（原1,100）會因字型差異誤判；1.5倍仍能抓到「全部攤開」的退步（改版前約3,861px）。
  const shape=await page.locator('.card').evaluateAll(cs=>cs.map(c=>({id:c.id,h:c.getBoundingClientRect().height,rows:c.querySelectorAll(':scope .ctiers > .ctier:not(.stale)').length,
    openTiers:[...c.querySelectorAll('.tier')].filter(t=>t.checkVisibility()).length})));
  for(const s of shape){expect(s.rows,s.id).toBeLessThanOrEqual(4);expect(s.openTiers,s.id).toBe(0);expect(s.h,s.id).toBeLessThan(900*1.5);}
  const summary=page.locator('details.more > summary').first();
  await summary.focus();await page.keyboard.press('Enter');
  await expect(page.locator('details.more').first()).toHaveAttribute('open','');
  await expect(page.locator('.tier.inactive:visible')).toHaveCount(0);
});
test('summary conditions are accessible by keyboard and mobile click',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await openCard(page,'pi');await openCard(page,'unicard');
  const pi=page.locator('#card-pi');
  const details=pi.locator('.offer-details').first();
  await details.locator('summary').focus();await page.keyboard.press('Enter');
  await expect(details.getByText(/單筆滿499元/)).toBeVisible();
  await page.keyboard.press('Space');await expect(details).not.toHaveAttribute('open','');
  await details.locator('summary').click();await expect(details.getByText(/單筆滿499元/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const unicard=page.locator('#card-unicard');
  await expect(unicard.locator('.scheme-name').getByText('UP選 訂閱制',{exact:true})).toBeVisible();
});

// ---------- 第一波 mobile-first 改版 ----------
test('mobile 390: compact header, search-first layout and collapsed filter panel',async({page})=>{
  await ownCards(page,['jihe']);await page.setViewportSize({width:390,height:844});await page.goto('/');
  const header=await page.locator('header.hero').evaluate(e=>e.getBoundingClientRect().height);
  expect(header).toBeGreaterThanOrEqual(52);expect(header).toBeLessThanOrEqual(68);
  await expect(page.locator('header.hero')).toContainText('信用卡回饋指南');
  await expect(page.locator('#todoFilterBtn')).toBeVisible();
  expect(await page.locator('#merchantQuery').evaluate(e=>e.getBoundingClientRect().top)).toBeLessThanOrEqual(200);
  expect(await page.locator('#merchantQuery').evaluate(e=>getComputedStyle(e).fontSize)).toBe('16px');
  await expect(page.locator('#selToggle')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#selToggle')).toHaveAccessibleName('我的卡（1 張）');
  await expect(page.getByLabel('包含限時優惠')).toBeHidden();
  await page.locator('#selToggle').click();
  await expect(page.getByLabel('包含限時優惠')).toBeVisible();await expect(page.locator('#ownGrid')).toBeVisible();
});
test('search never answers 0 cards for channel-only merchants and category words',async({page})=>{
  await page.goto('/');
  for(const q of ['7-11','LINE Pay','全支付','行動支付','保費','停車','訂閱','電玩','好市多','悠遊卡','綠色消費','歐美','全聯','網購','超商','便利商店','餐飲','餐廳','日本','韓國','日本消費','韓國消費','美國消費']){
    await page.locator('#merchantQuery').fill(q);
    await expect(page.locator('#merchantResults li').first(),q).toBeVisible();
    await expect(page.locator('#merchantStatus'),q).not.toContainText('0張回饋符合');
  }
  await page.locator('#merchantQuery').fill('日本');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  await page.locator('#merchantQuery').fill('網購');
  await expect(page.locator('.merchant-drill button').first()).toBeVisible();
});
test('search result expands conditions in place without leaving or resetting search',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('淘寶');
  const y=await page.evaluate(()=>scrollY);
  const item=page.locator('#merchantResults ol > li').first();
  const button=item.locator('.merchant-more');
  await button.click();
  await expect(button).toHaveAttribute('aria-expanded','true');
  await expect(item.locator('.merchant-detail')).toBeVisible();
  await expect(item.locator('.merchant-detail')).toContainText('有效期限');
  await expect(item.locator('.merchant-detail')).toContainText('看整張卡');
  await expect(page.locator('#merchantQuery')).toHaveValue('淘寶');
  expect(await page.evaluate(()=>scrollY)).toBe(y);
  await button.click();await expect(item.locator('.merchant-detail')).toBeHidden();
  await expect(page.locator('#merchantResults details')).toHaveCount(0);
});
test('one ranking: conditions are tags, only the top rows show, the rest unfold',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await page.locator('#merchantQuery').fill('國外一般消費');
  await expect(page.locator('#merchantResults li:visible')).toHaveCount(3);
  await expect(page.locator('#merchantResults li').filter({hasText:'DAWHO'}).first()).toContainText('需理財資格');
  const more=page.locator('.merchant-rest-toggle');
  await expect(more).toHaveText(/看其他 \d+ 項/);await more.click();
  await expect(more).toHaveAttribute('aria-expanded','true');await expect(more).toHaveText('收合');
  expect(await page.locator('#merchantResults li:visible').count()).toBeGreaterThan(3);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await more.click();await expect(page.locator('#merchantResults li:visible')).toHaveCount(3);
});
test('reminder: hidden without my cards, lists unregistered offers and clears as they are ticked',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  const btn=page.locator('#todoFilterBtn');
  await expect(btn).toBeHidden();
  await page.evaluate(()=>localStorage.setItem('ccg-owned',JSON.stringify(['jihe','dawho'])));await page.reload();
  await expect(btn).toHaveText(/待登錄\s*1\s*張/);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.card')).toHaveCount(1);
  const items=page.locator('.todo-list input'),n=await items.count();
  expect(n).toBeGreaterThan(1);
  await expect(page.locator('.todo-list')).toContainText('到 12/31');await expect(page.locator('.todo-list')).toContainText('1/1 開始');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await items.first().focus();await page.keyboard.press('Space');
  await expect(items).toHaveCount(n-1);await expect(items.first()).toBeFocused();
  for(let i=n-1;i>0;i--){await items.first().click();await expect(items).toHaveCount(i-1);}
  await expect(page.locator('#grid')).toContainText('都登錄好了');
  await btn.click();
  await expect(btn).toBeHidden();await expect(page.locator('.card')).toHaveCount(2);
});
test('only ended cards carry a badge; nearly every offer ends on the same day so soon-to-end is not flagged',async({page})=>{
  await page.goto('/');await openAll(page);
  await expect(page.locator('.expire')).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00+08:00'));await page.reload();await openAll(page);
  const style=await page.locator('.expire').first().evaluate(e=>{const s=getComputedStyle(e);return {color:s.color,size:parseFloat(s.fontSize)};});
  expect(style.color).toBe('rgb(255, 255, 255)');expect(style.size).toBeGreaterThanOrEqual(12);
});
test('no text below 12px and favicon is served',async({page,request})=>{
  await page.goto('/');await openAll(page);
  const small=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.checkVisibility()&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className||e.tagName));
  expect(small).toEqual([]);
  expect((await request.get('/favicon.ico')).status()).toBe(200);
});
test('desktop scenario chip brings the list start below the sticky bar',async({page})=>{
  await page.setViewportSize({width:1280,height:800});await page.goto('/');
  await page.evaluate(()=>scrollTo(0,1600));
  await page.getByRole('button',{name:'網購',exact:true}).click();
  const bar=await page.locator('.filter').evaluate(e=>e.getBoundingClientRect().bottom);
  const first=await page.locator('.card').first().evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom};});
  expect(first.top).toBeGreaterThanOrEqual(bar-1);expect(first.bottom).toBeLessThanOrEqual(800);
});
test('truncated chip conditions expand on click',async({page})=>{
  await page.goto('/');await openAll(page);
  const chip=page.locator('#grid .chip-more').first();
  const full=await chip.getAttribute('data-full');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-expanded','true');
  await expect(chip).toHaveText(full.replace(/&amp;/g,'&'));
});

// ---------- 第二波（Wave 2） ----------
// 收集同網域 404／頁面錯誤（外部字型與統計請求在測試中刻意被中止，不計）
function watchErrors(page){
  const errors=[];
  page.on('pageerror',e=>errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/^https:/.test(m.location().url||''))errors.push('console: '+m.text());});
  page.on('response',r=>{if(r.url().startsWith('http://127.0.0.1')&&r.status()>=400)errors.push(r.status()+' '+r.url());});
  return errors;
}
const noOverflow=page=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth);

test('Japan query: LINE Pay / NFC channel buttons stay pressed and keep keyboard focus',async({page})=>{
  const errors=watchErrors(page);
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  const channels=page.locator('#merchantChannels');
  await expect(channels.locator('[data-channel="LINE Pay"]')).toBeVisible();
  await channels.locator('[data-channel="LINE Pay"]').click();
  await expect(channels.locator('[data-channel="LINE Pay"]')).toHaveAttribute('aria-pressed','true');
  await expect(channels.locator('[data-channel="LINE Pay"]')).toBeFocused();
  await expect(page.locator('#merchantResults li').first()).toBeVisible();
  // 鍵盤：按 Enter 切換到感應支付，焦點留在新選取的按鈕
  const nfc=channels.locator('[data-channel="日本Apple／Google Pay感應"]');
  await nfc.focus();await page.keyboard.press('Enter');
  await expect(channels.locator('[data-channel="日本Apple／Google Pay感應"]')).toHaveAttribute('aria-pressed','true');
  await expect(channels.locator('[data-channel="日本Apple／Google Pay感應"]')).toBeFocused();
  await expect(channels.locator('[data-channel="LINE Pay"]')).toHaveAttribute('aria-pressed','false');
  await channels.locator('[data-channel="海外線上一般消費"]').click();
  await expect(channels.locator('[data-channel="海外線上一般消費"]')).toHaveAttribute('aria-pressed','true');
  await expect(channels.locator('[data-channel="海外線上一般消費"]')).toBeFocused();
  // 按鈕組不因切換交易方式而變動；沒有結果或結果相同的方式不列
  await expect(channels.locator('button[data-channel]')).toHaveCount(4);
  expect(errors).toEqual([]);
});
test('fresh data hides the banner and the header date is derived from checkedAt',async({page})=>{
  await page.goto('/');
  await expect(page.locator('#freshnessBanner')).toBeHidden();
  await expect(page.locator('header .asof')).toContainText('12月優惠更新 2026/12/31');
});
test('2027-01-02 shows no stale-data banner because old tiers are already handled',async({page})=>{
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00+08:00'));
  const errors=watchErrors(page);
  for(const [width,height] of [[390,844],[360,640],[1280,800]]){
    await page.setViewportSize({width,height});await page.goto('/');
    await expect(page.locator('#freshnessBanner')).toBeHidden();
    await openAll(page);
    await expect(page.locator('body')).not.toContainText(/資料可能過期|\d+ 項優惠中 \d+ 項|過期待確認/);
    const linebank=page.locator('#card-linebank'),unicard=page.locator('#card-unicard');
    await expect(linebank).toContainText('Uber Eats／foodpanda等指定外送');
    await expect(linebank).not.toContainText('官網尚未公告新期權益');
    await expect(unicard).toContainText('扣繳玉山人壽傳統型保費');
    for(const id of ['mcard','jihe','green'])await expect(page.locator('#card-'+id)).toContainText('Uber Eats／foodpanda等指定外送');
    await expect(page.locator('#card-breeze')).toContainText('Uber Eats／foodpanda等指定外送');
    await expect(page.locator('#card-breeze .card-toggle')).toContainText('原卡片權益已到期');
    await expect(page.locator('#card-breeze .expire')).toHaveText('原卡片權益已到期');
    await expect(page.locator('#card-breeze .no-renewal')).toContainText('官網尚未公告新期權益');
    await expect(page.locator('#card-breeze')).not.toContainText('過期待確認');
    const cube=page.locator('#card-cube');
    await expect(cube.locator('.no-renewal')).toBeVisible();
    await expect(cube.locator('.no-renewal')).toContainText(/官網尚未公告新期權益.*10mois.*雲門舞集舞蹈教室、Etalking Kids/);
    await expect(cube).not.toContainText('指定五感課程／嬰幼童品牌臺灣官網');
    await expect(unicard).not.toContainText('扣繳玉山人壽傳統型保費（領券）');
    expect(await noOverflow(page)).toBe(true);
  }
  expect(errors).toEqual([]);
});
test('unhandled expired tiers show an accessible freshness warning banner',async({page})=>{
  // 2027 上半年的層到期後還沒有人處理
  await page.clock.setFixedTime(new Date('2027-07-02T12:00:00+08:00'));
  const errors=watchErrors(page);
  await page.goto('/');
  const banner=page.locator('#freshnessBanner');
  await expect(banner).toBeVisible();
  await expect(banner).toHaveAttribute('role','status');
  await expect(banner).toContainText('資料可能過期');
  await expect(banner).toContainText(/\d+ 項優惠中 \d+ 項已到期/);
  await expect(banner).toContainText('2026/12/31');
  expect(await noOverflow(page)).toBe(true);
  expect(errors).toEqual([]);
});
test('returning after Taipei midnight re-renders expiry and freshness automatically',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-31T23:59:30+08:00'));
  await page.goto('/');
  // 舊期層都已處理，跨日後也不提示資料過期，但到期的卡要離開情境清單
  await expect(page.locator('#freshnessBanner')).toBeHidden();
  await page.getByRole('button',{name:'旅韓／歐美',exact:true}).click();
  await expect(page.locator('#grid')).toContainText('富邦 J 卡');
  await page.clock.setFixedTime(new Date('2027-01-01T00:00:30+08:00'));
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#grid')).not.toContainText('富邦 J 卡');
  await expect(page.locator('#freshnessBanner')).toBeHidden();
});
test('checkout amount: earned TWD, overflow split tip, and 1.5% net FX on overseas queries',async({page})=>{
  const errors=watchErrors(page);
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  expect(await page.locator('#merchantAmount').evaluate(e=>getComputedStyle(e).fontSize)).toBe('16px');
  await expect(page.locator('#merchantAmount')).toHaveAttribute('inputmode','numeric');
  await page.evaluate(()=>{
    ownedCards=new Set();ownedOnly=true;
    const rule={status:'verified',reason:'fixture',merchants:['測試商店'],aliases:{},source:'https://bank.example',checkedAt:'2026-12-01',end:'2026-12-31',channels:['direct'],searchType:'cash'};
    for(const [id,rate,capSpend] of [['A','10',3000],['C','3',20000],['N','2',null]]){
      cards.push({id:'amt-'+id,name:'測試銀行 '+id+'卡',tags:[],tiers:[{label:'測試加碼'+id,rate,cap:capSpend?'上限':'上限待確認',capSpend,capPeriod:capSpend?'month':null,kind:'regular',audience:'all',end:'2026-12-31',checkedAt:'2026-12-01',search:rule}]});
      ownedCards.add('amt-'+id);
    }
  });
  await page.locator('#merchantQuery').fill('測試商店');
  await page.locator('#merchantAmount').fill('10,000');
  await expect(page.locator('#merchantStatus')).toContainText('依結帳金額 NT$10,000');
  const items=page.locator('#merchantResults ol > li');
  await expect(items.nth(0)).toContainText('測試銀行 A卡');
  await expect(items.nth(0)).toContainText('實得約 NT$300');
  await expect(items.nth(2)).toContainText('估約 NT$200（上限未知）');
  await expect(page.locator('.split-tip')).toContainText('超出 NT$7,000，剩餘建議改刷 測試銀行 C卡（+NT$210，合計 NT$510）');
  expect(await noOverflow(page)).toBe(true);
  // 海外：依扣除手續費後排序
  await page.evaluate(()=>{ownedCards=new Set();ownedOnly=false;});
  await page.locator('#merchantAmount').fill('');
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('#merchantStatus')).toContainText('1.5% 海外手續費');
  await page.locator('#merchantAmount').fill('20000');
  await expect(page.locator('#merchantResults ol > li').first()).toContainText('淨約 NT$');
  expect(await noOverflow(page)).toBe(true);
  expect(errors).toEqual([]);
});
for(const width of [320,390,1280])test('search row stays one compact line; amount appears only with a cash query at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});await page.goto('/');
  const query=page.locator('#merchantQuery'),mine=page.locator('#selToggle'),out=page.locator('#searchOut'),amount=page.locator('#merchantAmount'),clear=page.getByRole('button',{name:'清除搜尋',exact:true});
  await expect(out).toBeHidden();await expect(amount).toBeHidden();await expect(clear).toBeHidden();
  const q=await query.boundingBox(),m=await mine.boundingBox();
  expect(Math.abs(q.y+q.height/2-m.y-m.height/2)).toBeLessThan(4);expect(m.x).toBeGreaterThan(q.x+q.width-1);
  expect(q.height).toBeGreaterThanOrEqual(44);expect(m.height).toBeGreaterThanOrEqual(44);
  // 輸入後最上面一列不跳動
  await query.fill('全聯');await expect(out).toBeVisible();await expect(amount).toBeVisible();
  const q2=await query.boundingBox();expect(Math.abs(q2.width-q.width)+Math.abs(q2.y-q.y)).toBeLessThan(2);
  const c=await clear.boundingBox();expect(Math.min(c.width,c.height)).toBeGreaterThanOrEqual(44);
  await page.locator('#tabMile').click();await expect(amount).toBeHidden();await page.locator('#tabCash').click();
  await amount.fill('1000');await clear.click();
  await expect(out).toBeHidden();await expect(query).toBeFocused();await expect(query).toHaveValue('');await expect(amount).toHaveValue('');
  expect(await noOverflow(page)).toBe(true);
});
test('owned cards, active plan and registration persist in localStorage and drive badges',async({page})=>{
  await page.setViewportSize({width:1280,height:900});await page.goto('/');
  await expect(page.locator('#ownedScope')).toBeHidden();
  // 首次使用（沒有持有卡）時日本查詢列出全部卡片
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  const allCount=await page.locator('#merchantResults ol > li').count();
  expect(allCount).toBeGreaterThan(5);
  await page.locator('#selToggle').click();await page.locator('#own-kumamon').click();
  await expect(page.locator('#own-kumamon')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#scopeOwned')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#scopeOwned')).toContainText('只看我的卡（1 張）');
  await expect(page.locator('.card')).toHaveCount(1);
  for(const text of await page.locator('#merchantResults ol > li .m-name').allTextContents())expect(text).toContain('熊本熊');
  await expect(page.locator('#selToggle')).toHaveAccessibleName('我的卡（1 張）');
  await page.locator('#scopeAll').click();
  await expect(page.locator('#scopeAll')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#scopeAll')).toBeFocused();
  await expect(page.locator('#merchantResults ol > li')).toHaveCount(allCount);
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ccg-owned')))).toEqual(['kumamon']);
  expect(await page.evaluate(()=>localStorage.getItem('ccg-visible'))).toBeNull();
  // 目前方案
  for(const id of ['cube','richart','kumamon'])await openCard(page,id);
  await page.locator('#schemePick-cube').selectOption('樂饗購（4大常駐之一）');
  await expect(page.locator('#schemePick-cube')).toBeFocused();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ccg-schemes')))).toEqual({cube:'樂饗購（4大常駐之一）'});
  // 同一方案有當期與下一期兩層時，兩處都標示
  await expect(page.locator('#card-cube .plan-on')).toHaveText(['目前方案','目前方案']);
  await expect(page.locator('#card-richart .scheme-always')).toContainText('保費（免切換）');
  await page.locator('#merchantQuery').fill('momo');
  await expect(page.locator('#merchantResults li').filter({hasText:'國泰世華 CUBE'}).first()).toContainText('需切換至 玩數位');
  // 需登錄
  const reg=page.locator('#card-kumamon .reg-check input').first();
  await reg.check();
  const key=await reg.getAttribute('data-reg-key');
  await expect(reg).toBeFocused();
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ccg-registered')))).toEqual([key]);
  // 重新整理後全部保留
  await page.reload();
  await expect(page.locator('#own-kumamon')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#scopeOwned')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('#scopeAll').click();
  for(const id of ['cube','kumamon'])await openCard(page,id);
  await expect(page.locator('#schemePick-cube')).toHaveValue('樂饗購（4大常駐之一）');
  await expect(page.locator(`#card-kumamon .reg-check input[data-reg-key="${key}"]`)).toBeChecked();
  await page.locator('#scopeOwned').click();
  await page.getByRole('button',{name:'旅日',exact:true}).click();
  await expect(page.locator('.card')).toHaveCount(1);
  await expect(page.locator('#toggle-kumamon')).toContainText('限指定商店 8.5%');
});
test('scenario chip keeps expanded search details',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('淘寶');
  const item=page.locator('#merchantResults ol > li').first();
  await item.locator('.merchant-more').click();
  await expect(item.locator('.merchant-detail')).toBeVisible();
  await page.getByRole('button',{name:'行動支付',exact:true}).click();
  await expect(item.locator('.merchant-more')).toHaveAttribute('aria-expanded','true');
  await expect(item.locator('.merchant-detail')).toBeVisible();
  // 只有特殊資格才拿得到的回饋排在最後，並標明
  await expect(page.locator('.card').last()).toContainText('需理財資格');
});
test('choosing a scenario leaves the reminder list',async({page})=>{
  await ownCards(page,['jihe','cube']);await page.goto('/');
  await page.locator('#todoFilterBtn').click();
  await page.getByRole('button',{name:'網購',exact:true}).click();
  await expect(page.locator('#todoFilterBtn')).toHaveAttribute('aria-pressed','false');
  await expect(page.locator('.todo-list')).toHaveCount(0);await expect(page.locator('#card-cube')).toBeVisible();
});
test('mobile FAB appears after scrolling past search and focuses the query',async({page})=>{
  const errors=watchErrors(page);
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  const fab=page.locator('#searchFab');
  await expect(fab).toBeHidden();
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  await expect(fab).toBeVisible();
  const box=await fab.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.y+box.height).toBeLessThanOrEqual(844-8);expect(box.x+box.width).toBeLessThanOrEqual(390);
  await fab.click();
  await expect(page.locator('#merchantQuery')).toBeFocused();
  await expect(page.locator('#merchantQuery')).toBeInViewport();
  await expect(fab).toBeHidden();
  expect(await noOverflow(page)).toBe(true);
  expect(errors).toEqual([]);
});
test('desktop never shows the FAB; dark header focus ring has strong contrast',async({page})=>{
  await ownCards(page,['jihe']);await page.setViewportSize({width:1280,height:800});await page.goto('/');
  await page.evaluate(()=>scrollTo(0,2400));
  await expect(page.locator('#searchFab')).toBeHidden();
  await page.evaluate(()=>scrollTo(0,0));
  await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Tab':'Tab');
  await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Tab':'Tab');
  await expect(page.locator('#todoFilterBtn')).toBeFocused();
  expect(await page.locator('#todoFilterBtn').evaluate(e=>getComputedStyle(e).outlineColor)).toBe('rgb(97, 219, 201)');
});
test('PWA assets are served: manifest JSON, icons and service worker without 404s',async({page,request})=>{
  const errors=watchErrors(page);
  await page.goto('/');
  const href=await page.locator('link[rel="manifest"]').getAttribute('href');
  const res=await request.get('/'+href);expect(res.status()).toBe(200);
  const manifest=await res.json();
  expect(manifest).toMatchObject({name:'信用卡回饋指南',start_url:'./',display:'standalone',theme_color:'#16324f'});
  expect(manifest.short_name).toBeTruthy();expect(manifest.background_color).toBeTruthy();
  for(const icon of manifest.icons)expect((await request.get('/'+icon.src)).status(),icon.src).toBe(200);
  expect((await request.get('/sw.js')).status()).toBe(200);
  expect((await request.get('/nope.png')).status()).toBe(404);
  // 字型不阻塞首屏
  expect(await page.locator('link[rel="stylesheet"][href*="fonts.googleapis.com"]').getAttribute('media')).toBe('print');
  expect(errors).toEqual([]);
});
test.describe('service worker',()=>{
  test.use({serviceWorkers:'allow'});
  for(const path of ['/','/credit-card-guide/'])test('offline shell at '+path,async({page,context,browserName})=>{
    test.skip(browserName==='webkit','Playwright WebKit does not support context.setOffline with service workers reliably');
    const errors=watchErrors(page);
    await page.goto('/icon.svg');
    await page.evaluate(async()=>{await caches.open('other-app');});
    await page.goto(path);
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
    expect(await page.evaluate(()=>caches.has('other-app'))).toBe(true);
    expect(await page.evaluate(async()=>new URL((await navigator.serviceWorker.ready).scope).pathname)).toBe(path);
    await expect.poll(()=>page.evaluate(async()=>{const keys=await caches.keys();const c=await caches.open(keys.find(k=>k.endsWith('-shell')));return (await c.keys()).length;})).toBeGreaterThanOrEqual(7);
    await page.evaluate(async()=>{
      const cache=await caches.open((await caches.keys()).find(k=>k.endsWith('-shell')));
      for(const path of ['./','./index.html'])await cache.put(path,new Response('stale dashboard'));
    });
    await page.reload();
    await expect(page.locator('#merchantQuery')).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
    const missing=await context.newPage();
    expect((await missing.goto(path+'missing.html')).status()).toBe(404);
    await missing.close();
    await expect(page.locator('#offlineBanner')).toBeHidden();
    await context.setOffline(true);
    await expect(page.locator('#offlineBanner')).toBeVisible();
    await expect(page.locator('#offlineBanner')).toContainText('目前離線');
    await page.reload();
    await expect(page.locator('#merchantQuery')).toBeVisible();
    await expect(page.locator('.card').first()).toBeVisible();
    await page.locator('#merchantQuery').fill('淘寶');
    await expect(page.locator('#merchantResults ol > li').first()).toBeVisible();
    await context.setOffline(false);
    await expect(page.locator('#offlineBanner')).toBeHidden();
    expect(errors).toEqual([]);
  });
});

for(const width of [390,1280])test('Japan 50000 uses published limits at '+width,async({page})=>{
  await page.setViewportSize({width,height:844});
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本');
  await page.locator('#merchantAmount').fill('50000');
  const rows=page.locator('#merchantResults ol > li');
  await expect(rows.first()).toContainText('玉山 Unicard');
  await expect(rows.first()).toContainText('淨約 NT$1,500');
  const dbs=rows.filter({hasText:'星展 傳說對決'});
  await expect(dbs.first()).toContainText('可刷 12,500');
  await expect(dbs.first()).not.toContainText(/NT\$2,500|上限未知/);
});

test('card registration controls follow subtitle requirements and exemptions',async({page})=>{
  await page.goto('/');
  for(const [id,label] of [['pi','Pi 拍錢包合作通路'],['linebank','Uber Eats／foodpanda外送活動'],['costco','世界卡高鐵']]){
    await openCard(page,id);
    const row=page.locator('#card-'+id+' :is(.ctier,.tiers > .tier)').filter({hasText:label}).first();
    const section=row.locator('xpath=ancestor::details[1]');
    if(await section.count())await section.locator('summary').first().click();
    await expect(row.locator('.reg')).toBeVisible();
    await expect(row.locator('.reg')).toHaveText('需登錄');
    await expect(row.getByRole('checkbox',{name:/已登錄／領券/})).toBeVisible();
  }
  await openCard(page,'kumamon');
  const exempt=page.locator('#card-kumamon :is(.ctier,.tiers > .tier)').filter({hasText:/三越伊勢丹|大丸福岡/});
  expect(await exempt.count()).toBeGreaterThan(0);
  await expect(exempt.locator('.reg,.reg-check')).toHaveCount(0);
});

test('2027 年起未公告新期權益的卡在手機與桌機都看得到標示',async({page})=>{
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00+08:00'));
  const errors=watchErrors(page);
  for(const [width,height] of [[390,844],[360,640],[1280,800]]){
    await page.setViewportSize({width,height});await page.goto('/');await openAll(page);
    for(const id of ['dbs-eco','fubon-j']){
      await expect(page.locator('#card-'+id+' .expire')).toContainText('官網尚未公告新期權益');
      await expect(page.locator('#card-'+id+' .card-toggle')).toContainText('卡片權益已到期');
      await expect(page.locator('#card-'+id+' .no-renewal a').first()).toBeVisible();
    }
    for(const id of ['breeze']){
      await expect(page.locator('#card-'+id+' .expire')).toHaveText('原卡片權益已到期');
      await expect(page.locator('#card-'+id+' .card-toggle')).toContainText('原卡片權益已到期');
      await expect(page.locator('#card-'+id+' .no-renewal a').first()).toBeVisible();
    }
    expect(await noOverflow(page)).toBe(true);
  }
  expect(errors).toEqual([]);
});
