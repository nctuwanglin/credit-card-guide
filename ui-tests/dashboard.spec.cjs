const {test,expect}=require('@playwright/test');
test('country overview separates specified Japan rewards and updates Korea US without leaking countries',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('.merchant-conditional').filter({hasText:'熊本熊'})).toContainText('8.5%');
  await expect(page.locator('#merchantResults ol > li').filter({hasText:'熊本熊'})).toContainText('2.5%');
  for(const country of ['韓國','美國']){
    await page.locator('#merchantQuery').fill(country+'消費');
    await expect(page.locator('#merchantStatus')).toContainText(country+'實體一般消費');
    await expect(page.locator('#merchantResults ol > li').filter({hasText:'Unicard'})).toContainText('4.5%');
    await expect(page.locator('#merchantResults ol > li').filter({hasText:'eco'})).toContainText('5%');
    await expect(page.locator('#merchantResults')).not.toContainText('熊本熊');
  }
  await page.locator('#tabMile').click();
  await expect(page.locator('#merchantResults ol')).toContainText('10元/哩');
  await expect(page.locator('#merchantResults ol')).not.toContainText('%');
});
test('Japan query immediately compares four cards with conditions',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('日本消費');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  for(const [name,rate] of [['玉山 Unicard','4.5%'],['星展 傳說對決','5%'],['星展 eco 永續','5%']]){
    await expect(page.locator('#merchantResults ol > li').filter({hasText:name})).toContainText(rate);
  }
  // 限時登錄加碼不混入一般消費主排名：富邦 J 主排名列一般3%，6%另列於特殊／限時區塊
  await expect(page.locator('#merchantResults ol > li').filter({hasText:'富邦 J 卡'})).toContainText('3%');
  await expect(page.locator('.merchant-special li').filter({hasText:'富邦 J 卡'}).filter({hasText:'日韓泰'})).toContainText('6%');
  await expect(page.locator('.merchant-special li').filter({hasText:'富邦 J 卡'}).filter({hasText:'日韓泰'})).toContainText('限時活動');
  await expect(page.locator('#merchantResults')).toContainText('UP選');
  await expect(page.locator('#merchantResults')).toContainText('1,000');
});
test('search stays available in mile tab and suggestions do not guess a merchant',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('Agod');
  await expect(page.locator('#merchantResults ol > li')).toHaveCount(0);
  await page.locator('#merchantResults').getByRole('button',{name:'Agoda',exact:true}).click();
  await expect(page.locator('#merchantQuery')).toHaveValue('Agoda');
  await page.locator('#tabMile').click();
  await expect(page.locator('#merchantQuery')).toBeVisible();
  await expect(page.getByLabel('排除新戶／新卡專屬')).toBeVisible();
  await page.getByRole('button',{name:'清除搜尋',exact:true}).click();
  await expect(page.locator('#merchantResults')).toBeEmpty();
});
test('search separates channels, mile units and venue perks in the rendered page',async({page})=>{
  await page.goto('/');
  await page.evaluate(()=>{
    const rule={status:'verified',reason:'fixture',merchants:['測試通路'],aliases:{},source:'https://bank.example',checkedAt:'2026-10-01',end:'2026-12-31',channels:['online']};
    for(const [id,rate,type] of [['cash','6','cash'],['mile','10元/哩','mile'],['perk','4H','perk']]){
      cards.push({id:'qa-'+id,name:'測試銀行 '+id,tags:type==='mile'?['哩程']:[],tiers:[{label:'測試通路權益',rate,cap:'每月300',kind:'regular',audience:'all',end:'2026-12-31',search:{...rule,searchType:type}}]});visibleCards.add('qa-'+id);
    }
  });
  await page.locator('#merchantQuery').fill('測試通路');
  // 預設交易方式沒有結果時不先回0張，而是依交易方式分組列出
  await expect(page.locator('#merchantStatus')).not.toContainText('0張回饋符合');
  await expect(page.locator('.merchant-group')).toHaveCount(1);
  await expect(page.locator('.merchant-group')).toContainText('線上直接刷卡');
  await expect(page.locator('.merchant-group ol')).toContainText('6%');
  await page.locator('#merchantChannels').getByRole('button',{name:'線上直接刷卡',exact:true}).click();
  await expect(page.locator('.merchant-group')).toHaveCount(0);
  await expect(page.locator('#merchantResults ol')).toContainText('6%');
  await expect(page.locator('#merchantResults ul')).toContainText('4H');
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
  await expect(results.locator('ol > li').first()).toContainText('500點');
  await expect(results.locator('ol > li').filter({hasText:'聯邦 LINE Bank'})).toContainText('新臺幣 4%／外幣 5.5%');
  await page.locator('#merchantQuery').fill('agoda');
  await page.locator('#merchantChannels').getByRole('button',{name:'平台線上即時付款',exact:true}).click();
  await expect(results.locator('ol > li').filter({hasText:'玉山 Unicard'})).toContainText('4.5%');
  await expect(results).toContainText('5,000點');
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
  const offer=card.locator('.offer-details').first();
  await offer.locator('summary').click();
  await page.getByRole('button',{name:'網購',exact:true}).click();
  await expect(card.locator('.offer-details').first()).toHaveAttribute('open','');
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
      await button.click();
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
test.beforeEach(async({page})=>{
  await page.route('https://**/*',route=>route.abort());
  await page.clock.setFixedTime(new Date('2026-10-01T12:00:00+08:00'));
});
for(const width of [320,390,768,1280]){
  test(`responsive ${width}: both tabs, all cards, hidden audit and overflow`,async({page})=>{
    await page.setViewportSize({width,height:844});await page.goto('/');
    for(const tab of ['cash','mile']){
      await page.locator(tab==='cash'?'#tabCash':'#tabMile').click();
      await expect(page.locator('.card').first()).toBeVisible();
      await expect(page.locator('.audit')).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
      const clipped=await page.locator('.card').evaluateAll(cards=>cards.filter(c=>c.scrollWidth>c.clientWidth+2).map(c=>c.id));
      expect(clipped).toEqual([]);
      await page.screenshot({path:`test-results/${test.info().project.name}-${width}-${tab}.png`,fullPage:false});
    }
  });
}
test('axe: cash and mile without audit records',async({page})=>{
  await page.goto('/');await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const id of ['#tabCash','#tabMile']){
    await page.locator(id).click();await expect(page.locator('.audit')).toHaveCount(0);
    await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
    const violations=await page.evaluate(async()=> (await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})));
    expect(violations).toEqual([]);
  }
});
test('keyboard: skip, tab buttons, selection, recommendation target',async({page})=>{
  await page.goto('/');await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Tab':'Tab');await expect(page.locator('.skip-link')).toBeFocused();
  await page.keyboard.press('Enter');await expect(page.locator('#mainContent')).toBeFocused();
  await page.locator('#tabMile').focus();await page.keyboard.press('Space');await expect(page.locator('#tabMile')).toHaveAttribute('aria-pressed','true');
  await page.locator('#tabCash').focus();await page.keyboard.press('Enter');
  const pill=page.locator('.sel-pill').first();await pill.focus();await page.keyboard.press('Space');await expect(pill).toBeFocused();await expect(pill).toHaveAttribute('aria-pressed','false');await page.keyboard.press('Space');
  await expect(page.locator('.audit')).toHaveCount(0);
  await page.getByRole('button',{name:'網購',exact:true}).focus();await page.keyboard.press('Enter');
  const link=page.locator('#reco a').first();const href=await link.getAttribute('href');await link.focus();await page.keyboard.press('Enter');await expect(page.locator(href)).toBeFocused();
  const y=await page.locator(href).evaluate(e=>e.getBoundingClientRect().top);const bottom=await page.locator('.filter').evaluate(e=>e.getBoundingClientRect().bottom);expect(y).toBeGreaterThanOrEqual(bottom-2);
});
test('CSS zoom 200 percent: both tabs, hidden audit records and no clipping',async({page})=>{
  await page.setViewportSize({width:640,height:800});await page.goto('/');
  await page.addStyleTag({content:'body{zoom:2}'});
  for(const id of ['#tabCash','#tabMile']){
    await page.locator(id).click();await expect(page.locator(id)).toBeVisible();
    await expect(page.locator('.audit')).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    expect(await page.locator('.card').evaluateAll(cs=>cs.filter(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2).map(c=>c.id))).toEqual([]);
    await page.locator('.official').last().scrollIntoViewIfNeeded();await expect(page.locator('.official').last()).toBeInViewport();
  }
});
test('sequential Tab and Shift Tab reach selectors, scenarios and settings',async({page})=>{
  await page.goto('/');const key=test.info().project.name==='webkit'?'Alt+Tab':'Tab';
  // 搜尋優先：頁首到期篩選 → 分頁 → 搜尋 → 篩選／我的卡片 → 情境
  const targets=[page.locator('.skip-link'),page.locator('#expiringFilterBtn'),page.locator('#tabCash'),page.locator('#tabMile'),page.locator('#merchantQuery'),page.getByRole('button',{name:'清除搜尋',exact:true}),page.locator('#selToggle'),page.getByRole('button',{name:'全選',exact:true}),page.getByRole('button',{name:'全部取消',exact:true})];
  for(const target of targets){await page.keyboard.press(key);await expect(target).toBeFocused();}
  await page.keyboard.press(test.info().project.name==='webkit'?'Alt+Shift+Tab':'Shift+Tab');await expect(targets[7]).toBeFocused();await page.keyboard.press(key);
  for(const selector of ['.sel-pill','.offer-controls input','#chips button']){
    for(const target of await page.locator(selector).all()){await page.keyboard.press(key);await expect(target).toBeFocused();}
  }
});
test('mobile: every scenario, headings, hidden audit records and filter states',async({page})=>{
  await page.setViewportSize({width:320,height:844});await page.goto('/');
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await expect(page.locator('#selToggle')).toHaveAttribute('aria-expanded','false');
  await page.locator('#selToggle').click();await expect(page.locator('#selGrid')).toBeVisible();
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
test('compact cards: collapsed height stays under two screens and details open by keyboard',async({page})=>{
  await page.setViewportSize({width:1280,height:900});await page.goto('/');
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
  const pi=page.locator('.card').filter({has:page.getByRole('heading',{name:/Pi/})});
  const details=pi.locator('.offer-details').first();
  await details.locator('summary').focus();await page.keyboard.press('Enter');
  await expect(details.getByText(/單筆滿499元/)).toBeVisible();
  await page.keyboard.press('Space');await expect(details).not.toHaveAttribute('open','');
  await details.locator('summary').click();await expect(details.getByText(/單筆滿499元/)).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const unicard=page.locator('.card').filter({has:page.getByRole('heading',{name:/Unicard/})});
  await expect(unicard.getByText('UP選 訂閱制 149點/月',{exact:true})).toBeVisible();
});

// ---------- 第一波 mobile-first 改版 ----------
test('mobile 390: compact header, search-first layout and collapsed filter panel',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  const header=await page.locator('header.hero').evaluate(e=>e.getBoundingClientRect().height);
  expect(header).toBeGreaterThanOrEqual(52);expect(header).toBeLessThanOrEqual(68);
  await expect(page.locator('header.hero')).toContainText('信用卡回饋指南');
  await expect(page.locator('#expiringFilterBtn')).toBeVisible();
  expect(await page.locator('#merchantQuery').evaluate(e=>e.getBoundingClientRect().top)).toBeLessThanOrEqual(200);
  expect(await page.locator('#merchantQuery').evaluate(e=>getComputedStyle(e).fontSize)).toBe('16px');
  await expect(page.locator('#selToggle')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('#selToggle')).toContainText(/篩選／我的卡片（\d+\/\d+ 張）/);
  await expect(page.getByLabel('包含限時優惠')).toBeHidden();
  await page.locator('#selToggle').click();
  await expect(page.getByLabel('包含限時優惠')).toBeVisible();await expect(page.locator('#selGrid')).toBeVisible();
});
test('search never answers 0 cards for channel-only merchants and category words',async({page})=>{
  await page.goto('/');
  for(const q of ['7-11','LINE Pay','全聯','網購','超商','便利商店','餐飲','餐廳','日本','韓國','日本消費','韓國消費','美國消費']){
    await page.locator('#merchantQuery').fill(q);
    await expect(page.locator('#merchantResults li').first(),q).toBeVisible();
    await expect(page.locator('#merchantStatus'),q).not.toContainText('0張回饋符合');
  }
  await page.locator('#merchantQuery').fill('日本');
  await expect(page.locator('#merchantStatus')).toContainText('日本實體一般消費');
  await page.locator('#merchantQuery').fill('網購');
  await expect(page.locator('#merchantResults')).toContainText('類別查詢');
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
  await expect(item.locator('.merchant-detail')).toContainText('跳至完整卡片');
  await expect(page.locator('#merchantQuery')).toHaveValue('淘寶');
  expect(await page.evaluate(()=>scrollY)).toBe(y);
  await button.click();await expect(item.locator('.merchant-detail')).toBeHidden();
  await expect(page.locator('#merchantResults details')).toHaveCount(0);
});
test('special qualification and limited offers are listed outside the main ranking',async({page})=>{
  await page.goto('/');
  await page.locator('#merchantQuery').fill('國外一般消費');
  await expect(page.locator('#merchantResults ol')).not.toContainText('大戶Plus資格');
  await expect(page.locator('.merchant-special')).toContainText('大戶Plus資格');
  await expect(page.locator('.merchant-special')).toContainText('需理財資格');
});
test('header 30-day expiring filter toggles and matches its count',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+08:00'));
  await page.goto('/');
  const btn=page.locator('#expiringFilterBtn');
  const n=Number(await page.locator('#expiringCount').textContent());
  expect(n).toBeGreaterThan(0);
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.card')).toHaveCount(n);
  await expect(page.locator('#resultStatus')).toContainText('30 天內到期');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-pressed','false');
  expect(await page.locator('.card').count()).toBeGreaterThan(n-1);
});
test('expiry badge is white on dark red, at least 12px',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00+08:00'));
  await page.goto('/');
  const style=await page.locator('.valid .expire').first().evaluate(e=>{const s=getComputedStyle(e);return {color:s.color,bg:s.backgroundColor,size:parseFloat(s.fontSize)};});
  expect(style.color).toBe('rgb(255, 255, 255)');expect(style.bg).toBe('rgb(185, 28, 28)');expect(style.size).toBeGreaterThanOrEqual(12);
});
test('no text below 12px and favicon is served',async({page,request})=>{
  await page.goto('/');
  const small=await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(e=>e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&e.checkVisibility()&&parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className||e.tagName));
  expect(small).toEqual([]);
  expect((await request.get('/favicon.ico')).status()).toBe(200);
});
test('desktop scenario chip keeps recommendation row fully below the sticky bar',async({page})=>{
  await page.setViewportSize({width:1280,height:800});await page.goto('/');
  await page.evaluate(()=>scrollTo(0,1600));
  await page.getByRole('button',{name:'網購',exact:true}).click();
  const bar=await page.locator('.filter').evaluate(e=>e.getBoundingClientRect().bottom);
  const reco=await page.locator('#reco').evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom};});
  expect(reco.top).toBeGreaterThanOrEqual(bar-1);expect(reco.bottom).toBeLessThanOrEqual(800);
});
test('truncated chip conditions expand on click',async({page})=>{
  await page.goto('/');
  const chip=page.locator('#grid .chip-more').first();
  const full=await chip.getAttribute('data-full');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-expanded','true');
  await expect(chip).toHaveText(full.replace(/&amp;/g,'&'));
});
