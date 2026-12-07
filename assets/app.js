/* Cook Better Co. app layer.
   One codebase, three ways in:
   - the website on a computer keeps its current layout;
   - on a phone (or when added to the Home Screen) it becomes an app: bottom tabs
     Home · Recipes · Plan · Grocery · You, a weekly meal plan, and an install prompt;
   - the App Store / Google Play apps (mobile/) load this same site, so accounts,
     saved recipes, the meal plan and the Kroger cart are the same everywhere. */
(function(){
"use strict";
var $=function(id){return document.getElementById(id)};
function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(m){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]})}

/* ---------- Which mode are we in? ---------- */
var phoneQuery=window.matchMedia("(max-width: 760px)");
var standalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
var native=!!(window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())||/CookBetterApp/.test(navigator.userAgent);
function appMode(){return native||standalone||phoneQuery.matches}
function syncMode(){
  var on=appMode();
  document.body.classList.toggle("cbApp",on);
  document.body.classList.toggle("cbInstalled",native||standalone);
  document.body.classList.toggle("cbNative",native);
  if(on)buildTabBar();
}

/* ---------- Bottom tab bar ---------- */
var ICONS={
  home:"M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  recipes:"M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h6M8 11h6",
  plan:"M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM4 10h16M8 2v4M16 2v4M8 14h3M8 17h5",
  grocery:"M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.76L21 8H6.2M9 20.5a1 1 0 1 0 0-.01M18 20.5a1 1 0 1 0 0-.01",
  you:"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"
};
var TABS=[["home","Home"],["recipes","Recipes"],["plan","Plan"],["grocery","Grocery"],["you","You"]];
var tabBar=null,activeTab="home";
function svg(d,size){return '<svg width="'+(size||24)+'" height="'+(size||24)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"></path></svg>'}
function buildTabBar(){
  if(tabBar)return;
  tabBar=document.createElement("nav");tabBar.className="cbTabBar";tabBar.setAttribute("aria-label","App");
  tabBar.innerHTML=TABS.map(function(t){return '<button type="button" class="cbTab" data-cb-tab="'+t[0]+'">'+svg(ICONS[t[0]])+'<span>'+t[1]+'</span></button>'}).join("");
  document.body.appendChild(tabBar);
  tabBar.addEventListener("click",function(e){var b=e.target.closest("[data-cb-tab]");if(b)goTab(b.dataset.cbTab)});
  setActive(activeTab);
}
function setActive(name){
  activeTab=name;if(!tabBar)return;
  tabBar.querySelectorAll(".cbTab").forEach(function(b){var on=b.dataset.cbTab===name;b.classList.toggle("active",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")});
}
function closeLayers(){
  closePlan();
  document.querySelectorAll(".modal.open").forEach(function(m){m.classList.remove("open")});
  var menu=$("cbMobileMenu");if(menu&&!menu.hidden){var mb=document.querySelector(".cbMenuBtn");if(mb)mb.click()}
}
function goHomeTop(){
  if(typeof window.showHome==="function")window.showHome();
  var fp=$("cbFeaturePage");if(fp&&fp.classList.contains("open")){var back=fp.querySelector("[data-cb-back]");if(back)back.click()}
}
function openRoute(route){
  // The feature pages listen for clicks on [data-cb-feature-route]; reuse that instead of copying their logic.
  var b=document.createElement("button");b.type="button";b.hidden=true;b.dataset.cbFeatureRoute=route;document.body.appendChild(b);b.click();b.remove();
}
function goTab(name){
  closeLayers();
  if(name==="home"){goHomeTop();setTimeout(function(){window.scrollTo({top:0,behavior:"auto"})},30)}
  else if(name==="recipes"){goHomeTop();setTimeout(function(){var r=$("recipes");if(r)window.scrollTo({top:r.getBoundingClientRect().top+window.scrollY-70,behavior:"auto"})},60)}
  else if(name==="plan"){openPlan()}
  else if(name==="grocery"){openRoute("shopping")}
  else if(name==="you"){if(typeof window.openAccount==="function")window.openAccount()}
  setActive(name);
}
// Keep the highlighted tab honest when pages open some other way (a recipe card, a menu link...).
function inferTab(){
  if(planOpen)return setActive("plan");
  if($("accountPage")&&$("accountPage").classList.contains("open"))return setActive("you");
  if($("shop")&&$("shop").classList.contains("open"))return setActive("grocery");
  if($("recipePage")&&$("recipePage").classList.contains("open"))return setActive("recipes");
  var fp=$("cbFeaturePage");if(fp&&fp.classList.contains("open")){var tk=fp.querySelector("[data-tk-page]");return setActive(tk&&tk.dataset.tkPage==="shopping"?"grocery":"home")}
}
function watchPages(){
  var mo=new MutationObserver(function(){if(document.body.classList.contains("cbApp"))inferTab()});
  ["accountPage","shop","recipePage","cbFeaturePage","homeMain"].forEach(function(id){var el=$(id);if(el)mo.observe(el,{attributes:true,attributeFilter:["class"]})});
  // cbFeaturePage is created on first use
  new MutationObserver(function(_,obs){var fp=$("cbFeaturePage");if(fp){mo.observe(fp,{attributes:true,attributeFilter:["class"]});obs.disconnect()}}).observe(document.body,{childList:true});
}

/* ---------- Weekly meal plan (saved to the account, so it matches on the site and in the app) ---------- */
var PLAN_KEY="cbMealPlan";
function loadLocalPlan(){try{var p=JSON.parse(localStorage.getItem(PLAN_KEY)||"null");if(p&&p.days&&typeof p.days==="object")return p}catch(e){}return{updatedAt:"",days:{}}}
var plan=loadLocalPlan(),weekOffset=0,planOpen=false,saveTimer=null;
function customer(){try{return typeof currentCustomer!=="undefined"?currentCustomer:null}catch(e){return null}}
function allRecipes(){try{return typeof recipes!=="undefined"?recipes:{}}catch(e){return{}}}
function recipeList(){
  try{if(typeof recipeSortList==="function")return recipeSortList().filter(function(r){return !r.locked})}catch(e){}
  var all=allRecipes();return Object.keys(all).map(function(k){return all[k]}).filter(function(r){return r&&r.visible!==false&&!r.locked});
}
function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function weekDays(offset){
  var now=new Date();now.setHours(12,0,0,0);var monday=new Date(now);monday.setDate(now.getDate()-((now.getDay()+6)%7)+offset*7);
  return Array.from({length:7},function(_,i){var d=new Date(monday);d.setDate(monday.getDate()+i);return d});
}
function savePlan(){
  plan.updatedAt=new Date().toISOString();
  try{localStorage.setItem(PLAN_KEY,JSON.stringify(plan))}catch(e){}
  renderWeekStrip();
  if(!customer())return;
  clearTimeout(saveTimer);
  saveTimer=setTimeout(function(){
    fetch("/api/account/profile",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({meal_plan:trimPlan(plan)})})
      .then(function(r){return r.json().then(function(d){if(r.ok&&d.customer){try{currentCustomer=d.customer}catch(e){}}})}).catch(function(){});
  },600);
}
function trimPlan(p){
  // keep two weeks back and everything ahead so the plan stays small
  var cutoff=iso(new Date(Date.now()-14*864e5)),days={};
  Object.keys(p.days).sort().forEach(function(k){if(k>=cutoff&&p.days[k])days[k]=p.days[k]});
  return{updatedAt:p.updatedAt,days:days};
}
function mergeServerPlan(c){
  var server=c&&c.meal_plan;
  var localHas=Object.keys(plan.days||{}).length>0;
  if(server&&server.days&&(!localHas||String(server.updatedAt||"")>=String(plan.updatedAt||""))){
    plan={updatedAt:server.updatedAt||"",days:Object.assign({},server.days)};
    try{localStorage.setItem(PLAN_KEY,JSON.stringify(plan))}catch(e){}
  }else if(localHas&&(!server||String(plan.updatedAt||"")>String(server.updatedAt||""))){
    savePlan(); // the plan made before signing in follows the account
  }
  renderWeekStrip();if(planOpen)renderPlan();
}
function setDay(key,id){if(id)plan.days[key]=id;else delete plan.days[key];savePlan();renderPlan()}

var planPage=null;
function ensurePlanPage(){
  if(planPage)return planPage;
  planPage=document.createElement("section");planPage.id="cbPlanPage";planPage.className="cbAppPage";planPage.setAttribute("aria-label","Meal plan");planPage.hidden=true;
  document.body.appendChild(planPage);
  planPage.addEventListener("click",function(e){
    var t=e.target.closest("[data-plan]");if(!t)return;var a=t.dataset.plan,key=t.dataset.key,id=t.dataset.id;
    if(a==="add"||a==="swap")return openPicker(key);
    if(a==="remove")return setDay(key,"");
    if(a==="open"){closePlan();if(typeof window.openRecipePage==="function")window.openRecipePage(id);return}
    if(a==="cook"){if(typeof window.startCookingMode==="function")window.startCookingMode(id);return}
    if(a==="shop"){closePlan();if(typeof window.selectRecipeAndShop==="function")window.selectRecipeAndShop(id);setActive("grocery");return}
    if(a==="prev"){weekOffset=Math.max(-1,weekOffset-1);return renderPlan()}
    if(a==="next"){weekOffset=Math.min(4,weekOffset+1);return renderPlan()}
    if(a==="fill")return fillWeek();
    if(a==="signin"){closePlan();if(typeof window.openAccount==="function")window.openAccount();return}
  });
  return planPage;
}
function thumb(r,cls){return r&&r.img?'<img class="'+cls+'" src="'+esc(r.img)+'" alt="" loading="lazy">':'<span class="'+cls+' cbNoPhoto" aria-hidden="true"></span>'}
function renderPlan(){
  var page=ensurePlanPage(),days=weekDays(weekOffset),all=allRecipes(),today=iso(new Date());
  var label=weekOffset===0?"This week":weekOffset===1?"Next week":weekOffset===-1?"Last week":"Week of "+days[0].toLocaleDateString(undefined,{month:"short",day:"numeric"});
  var filled=days.filter(function(d){return all[plan.days[iso(d)]]}).length;
  var tonight=all[plan.days[today]];
  var rows=days.map(function(d){
    var key=iso(d),r=all[plan.days[key]],isToday=key===today;
    var dayCell='<div class="cbPlanDay'+(isToday?" today":"")+'"><b>'+esc(d.toLocaleDateString(undefined,{weekday:"short"}))+'</b><small>'+d.getDate()+'</small></div>';
    if(!r)return '<li class="cbPlanRow">'+dayCell+'<button type="button" class="cbPlanAdd" data-plan="add" data-key="'+key+'">+ Add a meal</button></li>';
    var meta=[r.category,r.nutrition&&r.nutrition.cal?r.nutrition.cal+" cal":""].filter(Boolean).join(" · ");
    return '<li class="cbPlanRow">'+dayCell+'<button type="button" class="cbPlanMeal" data-plan="open" data-id="'+esc(r.id)+'">'+thumb(r,"cbPlanThumb")+'<span><strong>'+esc(r.name)+'</strong><small>'+esc(meta)+'</small></span></button>'+
      '<button type="button" class="cbIconBtn" data-plan="swap" data-key="'+key+'" aria-label="Swap '+esc(r.name)+'">'+svg("M4 8h13l-3-3M20 16H7l3 3",18)+'</button>'+
      '<button type="button" class="cbIconBtn" data-plan="remove" data-key="'+key+'" aria-label="Remove '+esc(r.name)+'">'+svg("M6 6l12 12M18 6 6 18",18)+'</button></li>';
  }).join("");
  page.innerHTML='<div class="cbAppPageInner">'+
    '<div class="cbAppHead"><div class="eyebrow">'+esc(label)+'</div><h1>Plan it once.<br><span class="accent">Shop it once.</span></h1>'+
    '<div class="cbWeekNav"><button type="button" class="cbIconBtn" data-plan="prev" aria-label="Previous week"'+(weekOffset<=-1?" disabled":"")+'>'+svg("M15 18l-6-6 6-6",18)+'</button><span>'+filled+' of 7 dinners planned</span><button type="button" class="cbIconBtn" data-plan="next" aria-label="Next week"'+(weekOffset>=4?" disabled":"")+'>'+svg("M9 18l6-6-6-6",18)+'</button></div></div>'+
    (weekOffset===0&&tonight?'<div class="cbTonight">'+thumb(tonight,"cbTonightPhoto")+'<div class="cbTonightBody"><div class="eyebrow">Tonight</div><h2>'+esc(tonight.name)+'</h2><div class="cbTonightActions"><button type="button" class="btn primary" data-plan="cook" data-id="'+esc(tonight.id)+'">Start guided cooking</button><button type="button" class="btn secondary" data-plan="shop" data-id="'+esc(tonight.id)+'">Get the groceries</button></div></div></div>':'')+
    '<ol class="cbPlanList">'+rows+'</ol>'+
    (filled<7?'<button type="button" class="btn secondary cbWide" data-plan="fill">Fill the empty days for me</button>':'')+
    (customer()?'<p class="cbPlanNote">Your plan is saved to your account, so it is the same on the website and in the app.</p>':'<p class="cbPlanNote">Your plan is saved on this device. <button type="button" class="cbLinkBtn" data-plan="signin">Sign in</button> to keep it on the website and in the app.</p>')+
  '</div>';
}
function fillWeek(){
  var list=recipeList();if(!list.length)return;
  var used={},days=weekDays(weekOffset);
  days.forEach(function(d){var id=plan.days[iso(d)];if(id)used[id]=1});
  var pool=list.filter(function(r){return !used[r.id]});if(!pool.length)pool=list.slice();
  var i=0;days.forEach(function(d){var k=iso(d);if(!allRecipes()[plan.days[k]]){plan.days[k]=pool[i%pool.length].id;i++}});
  savePlan();renderPlan();
}
function openPlan(){
  var page=ensurePlanPage();renderPlan();page.hidden=false;planOpen=true;document.body.classList.add("cbPlanOpen");page.scrollTop=0;setActive("plan");
}
function closePlan(){if(!planOpen)return;planOpen=false;if(planPage)planPage.hidden=true;document.body.classList.remove("cbPlanOpen");closePicker()}

/* recipe picker sheet */
var picker=null,pickerKey="";
function openPicker(key){
  pickerKey=key;
  if(!picker){
    picker=document.createElement("div");picker.className="cbSheetShade";picker.hidden=true;
    picker.innerHTML='<div class="cbSheet" role="dialog" aria-modal="true" aria-labelledby="cbSheetTitle"><div class="cbSheetHead"><h2 id="cbSheetTitle">Pick a meal</h2><button type="button" class="cbIconBtn" data-sheet="close" aria-label="Close">'+svg("M6 6l12 12M18 6 6 18",18)+'</button></div><label class="cbSearch">'+svg("M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",18)+'<span class="cbSr">Search recipes</span><input type="search" id="cbSheetSearch" placeholder="Search tacos, pasta, salmon…" autocomplete="off"></label><ul class="cbSheetList" id="cbSheetList"></ul></div>';
    document.body.appendChild(picker);
    picker.addEventListener("click",function(e){
      if(e.target===picker||e.target.closest("[data-sheet=close]"))return closePicker();
      var pick=e.target.closest("[data-pick]");if(pick){setDay(pickerKey,pick.dataset.pick);closePicker()}
    });
    $("cbSheetSearch").addEventListener("input",renderPicker);
    document.addEventListener("keydown",function(e){if(e.key==="Escape"&&picker&&!picker.hidden)closePicker()});
  }
  $("cbSheetSearch").value="";renderPicker();picker.hidden=false;
  var d=new Date(pickerKey+"T12:00:00");$("cbSheetTitle").textContent="Pick a meal for "+d.toLocaleDateString(undefined,{weekday:"long"});
  setTimeout(function(){var first=picker.querySelector("[data-pick]");(first||$("cbSheetSearch")).focus()},50);
}
function renderPicker(){
  var q=String($("cbSheetSearch").value||"").trim().toLowerCase();
  var list=recipeList().filter(function(r){return !q||[r.name,r.category].concat(r.tags||[]).join(" ").toLowerCase().indexOf(q)>-1});
  $("cbSheetList").innerHTML=list.length?list.map(function(r){var cur=plan.days[pickerKey]===r.id;return '<li><button type="button" data-pick="'+esc(r.id)+'"'+(cur?' aria-current="true"':'')+'>'+thumb(r,"cbSheetThumb")+'<span><strong>'+esc(r.name)+'</strong><small>'+esc([r.category].concat((r.tags||[]).slice(0,2)).filter(Boolean).join(" · "))+'</small></span>'+(cur?'<em>Planned</em>':'')+'</button></li>'}).join(""):'<li class="cbSheetEmpty">No recipes match that.</li>';
}
function closePicker(){if(picker)picker.hidden=true}

/* "Your week" strip on the app's home screen */
function renderWeekStrip(){
  var host=$("cbWeekStrip");
  if(!host){
    var anchor=$("cbPicker")||$("recipes");if(!anchor)return;
    host=document.createElement("section");host.id="cbWeekStrip";host.className="section cbWeekStrip";host.setAttribute("aria-label","Your week");
    anchor.parentNode.insertBefore(host,anchor);
    host.addEventListener("click",function(e){if(e.target.closest("[data-week]"))goTab("plan")});
  }
  var all=allRecipes(),days=weekDays(0),today=iso(new Date()),n=0;
  var cells=days.map(function(d){var k=iso(d),r=all[plan.days[k]];if(r)n++;return '<button type="button" data-week class="cbWeekDay'+(r?" has":"")+(k===today?" today":"")+'" aria-label="'+esc(d.toLocaleDateString(undefined,{weekday:"long"})+(r?": "+r.name:": nothing planned"))+'"><b>'+esc(d.toLocaleDateString(undefined,{weekday:"narrow"}))+'</b><i></i></button>'}).join("");
  var tonight=all[plan.days[today]];
  host.innerHTML='<div class="cbWeekHead"><h2>Your week</h2><button type="button" class="cbLinkBtn" data-week>'+(n?"Edit plan":"Plan your week")+'</button></div><div class="cbWeekDays">'+cells+'</div><p>'+(tonight?"Tonight: <strong>"+esc(tonight.name)+"</strong>":n?n+" of 7 dinners planned.":"Pick a few dinners and shop for them in one trip.")+'</p>';
}

/* ---------- Add to Home Screen ---------- */
var deferredPrompt=null;
window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferredPrompt=e;showInstall()});
window.addEventListener("appinstalled",function(){deferredPrompt=null;hideInstall();try{localStorage.setItem("cbInstallDismissed","installed")}catch(e){}});
function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)}
function showInstall(){
  if(native||standalone||!phoneQuery.matches)return;
  try{if(localStorage.getItem("cbInstallDismissed"))return}catch(e){}
  if(!deferredPrompt&&!isIOS())return;
  if($("cbInstall"))return;
  var bar=document.createElement("div");bar.id="cbInstall";bar.className="cbInstall";bar.setAttribute("role","region");bar.setAttribute("aria-label","Install the app");
  var how=deferredPrompt?'<button type="button" class="btn primary" data-install="go">Install</button>':'<small>Tap <b>Share</b> '+svg("M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7",15)+' then <b>Add to Home Screen</b>.</small>';
  bar.innerHTML='<img src="/assets/app/icon-192.png" alt="" width="44" height="44"><div class="cbInstallText"><strong>Get the Cook Better app</strong>'+(deferredPrompt?'<small>Opens full screen, right from your home screen.</small>':how)+'</div>'+(deferredPrompt?how:'')+'<button type="button" class="cbIconBtn" data-install="no" aria-label="Not now">'+svg("M6 6l12 12M18 6 6 18",16)+'</button>';
  document.body.appendChild(bar);document.body.classList.add("cbHasInstall");
  bar.addEventListener("click",function(e){
    var b=e.target.closest("[data-install]");if(!b)return;
    if(b.dataset.install==="go"&&deferredPrompt){deferredPrompt.prompt();deferredPrompt.userChoice.finally(function(){deferredPrompt=null;hideInstall()});return}
    try{localStorage.setItem("cbInstallDismissed",String(Date.now()))}catch(err){}hideInstall();
  });
}
function hideInstall(){var b=$("cbInstall");if(b)b.remove();document.body.classList.remove("cbHasInstall")}

/* A recipe photo that fails to load shows the plain dish placeholder instead of a broken image. */
document.addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="IMG"&&/\b(cbPlanThumb|cbSheetThumb|cbTonightPhoto)\b/.test(t.className)){var s=document.createElement("span");s.className=t.className+" cbNoPhoto";s.setAttribute("aria-hidden","true");t.replaceWith(s)}},true);

/* The desktop site gets a "Plan" link in its top bar; the same plan page opens there. */
(function(){
  var links=document.querySelector(".navlinks");if(!links||document.getElementById("cbPlanNav"))return;
  var a=document.createElement("a");a.id="cbPlanNav";a.href="#plan";a.textContent="Meal Plan";
  a.addEventListener("click",function(e){e.preventDefault();if(planOpen)return;openPlan()});
  var recipesLink=links.querySelector('a[href="#recipes"]');links.insertBefore(a,recipesLink?recipesLink.nextSibling:null);
  links.addEventListener("click",function(e){var l=e.target.closest("a");if(l&&l!==a)closePlan()},true);
  var brand=document.querySelector(".brand");if(brand)brand.addEventListener("click",closePlan,true);
})();

/* ---------- Start up ---------- */
var prevUpdate=window.updateAccount;
if(typeof prevUpdate==="function"){
  window.updateAccount=function(c){var out=prevUpdate.apply(this,arguments);if(c)mergeServerPlan(c);else{renderWeekStrip();if(planOpen)renderPlan()}return out};
}
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){
  window.addEventListener("load",function(){navigator.serviceWorker.register("/sw.js").catch(function(){})});
}
phoneQuery.addEventListener?phoneQuery.addEventListener("change",syncMode):phoneQuery.addListener(syncMode);
syncMode();watchPages();renderWeekStrip();
var c0=customer();if(c0)mergeServerPlan(c0);
setTimeout(showInstall,4000);
// Shortcuts from the installed icon: /?tab=plan, /?tab=recipes, /?tab=grocery
var startTab=new URLSearchParams(location.search).get("tab");
if(startTab&&TABS.some(function(t){return t[0]===startTab})&&appMode())setTimeout(function(){goTab(startTab)},700);
window.cbApp={goTab:goTab,openPlan:openPlan,isApp:appMode};
})();
