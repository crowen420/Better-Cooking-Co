/* ===== Grocery builder redesign (December 2026) =====
   Gives the "Groceries for…" page clear steps, an empty state, and a loading
   screen with the animated Cook Better Co. logo while Kroger products are
   matched and while items are sent to the Kroger cart. It only wraps the
   existing functions: what they do and the data they send are unchanged. */
(function(){
"use strict";
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
var reduceMotion=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);
var LOGO="/assets/main-logo.png";

/* The animated logo: the logo on a cream plate, a spinning gold rim, rising steam */
function loaderMarkup(size){
  return '<div class="cbLogoLoader'+(size?" "+size:"")+'" aria-hidden="true">'+
    '<span class="cbLLSteam"><i></i><i></i><i></i></span>'+
    '<span class="cbLLRim"></span>'+
    '<span class="cbLLPlate"><img src="'+LOGO+'" alt=""></span>'+
  '</div>';
}
window.cbLogoLoader=loaderMarkup;

function ready(fn){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",fn);else fn()}

ready(function(){
  var shop=$("shop");if(!shop)return;
  shop.classList.add("cbShop");
  var grid=shop.querySelector(".builderGrid");
  var formPanel=grid&&grid.children[0],resultsPanel=grid&&grid.children[1];
  if(!formPanel||!resultsPanel)return;

  /* ---------- Steps across the top ---------- */
  var steps=document.createElement("ol");
  steps.className="cbShopSteps";steps.setAttribute("aria-label","Grocery steps");
  steps.innerHTML=[["store","Pick your store"],["match","Match products"],["cart","Send to Kroger cart"]].map(function(s,i){
    return '<li data-step="'+s[0]+'"><span class="cbShopStepNum">'+(i+1)+'</span><span>'+s[1]+'</span></li>';
  }).join("");
  var meal=shop.querySelector(".selectedMealCard");
  if(meal&&meal.parentNode)meal.parentNode.insertBefore(steps,meal.nextSibling);
  if(meal){var mealText=meal.querySelector(".muted");if(mealText)mealText.textContent="We’ll find each ingredient at your Kroger store. The +10 recipe reward is added after a verified purchase."}

  /* ---------- Form: group the fields into three short cards ---------- */
  function fieldOf(id){var el=$(id);return el&&el.closest(".field")}
  function group(title,num,nodes){
    var box=document.createElement("div");box.className="cbShopGroup";
    box.innerHTML='<div class="cbShopGroupHead"><span>'+num+'</span>'+title+'</div>';
    nodes.forEach(function(n){if(n)box.appendChild(n)});
    return box;
  }
  var findStoresBtn=formPanel.querySelector('button[onclick^="findStores"]');
  var styleField=formPanel.querySelector(".styles");styleField=styleField&&styleField.closest(".field");
  var buildBtn=formPanel.querySelector('button[onclick^="buildGroceries"]');
  var statusBox=$("status");
  if(findStoresBtn&&styleField&&buildBtn){
    var g1=group("Your store","1",[fieldOf("zip"),fieldOf("store"),findStoresBtn]);
    var g2=group("Your meal","2",[fieldOf("servings"),fieldOf("mealBudget")]);
    var g3=group("How you like to shop","3",[styleField]);
    var styleLabel=styleField.querySelector("label");if(styleLabel)styleLabel.remove();
    findStoresBtn.classList.add("cbShopFindStores");
    buildBtn.classList.add("cbShopGo");buildBtn.innerHTML='<span>Find my groceries</span>';
    formPanel.insertBefore(g1,buildBtn);formPanel.insertBefore(g2,buildBtn);formPanel.insertBefore(g3,buildBtn);
    if(statusBox)formPanel.appendChild(statusBox);
  }
  formPanel.classList.add("cbShopForm");resultsPanel.classList.add("cbShopResults");

  /* ---------- Results side: empty state and loading screen ---------- */
  var results=$("results");
  var empty=document.createElement("div");empty.className="cbShopEmpty";
  empty.innerHTML=loaderMarkup("cbStill")+'<h3>Your grocery list shows up here</h3><p>Pick your store and servings, then choose <b>Find my groceries</b>. We’ll match every ingredient to a real Kroger product.</p>';
  var loading=document.createElement("div");loading.className="cbShopLoading";loading.setAttribute("role","status");loading.setAttribute("aria-live","polite");
  loading.innerHTML=loaderMarkup()+'<h3 class="cbShopLoadTitle">Shopping Kroger for you</h3><p class="cbShopLoadSub"></p>'+
    '<div class="cbShopBar"><span></span></div><ul class="cbShopTicks"></ul>';
  results.parentNode.insertBefore(empty,results);results.parentNode.insertBefore(loading,results);
  var title=loading.querySelector(".cbShopLoadTitle"),sub=loading.querySelector(".cbShopLoadSub"),bar=loading.querySelector(".cbShopBar span"),ticks=loading.querySelector(".cbShopTicks");

  function syncEmpty(){
    var hasResults=!!results.children.length;
    empty.hidden=hasResults||loading.classList.contains("cbOn");
    shop.classList.toggle("cbHasResults",hasResults);
    var store=$("store");
    setStep("store",store&&store.value?"done":"now");
    setStep("match",hasResults?"done":store&&store.value?"now":"");
    setStep("cart",hasResults?"now":"");
  }
  function setStep(name,state){var li=steps.querySelector('[data-step="'+name+'"]');if(li)li.setAttribute("data-state",state||"")}
  if(window.MutationObserver)new MutationObserver(syncEmpty).observe(results,{childList:true});
  var storeSel=$("store");if(storeSel){storeSel.addEventListener("change",syncEmpty);new MutationObserver(syncEmpty).observe(storeSel,{childList:true})}
  syncEmpty();

  function onScreen(el){var r=el.getBoundingClientRect();return r.top>60&&r.top<window.innerHeight-120}
  function showLoading(mode,items){
    loading.classList.toggle("cbCart",mode==="cart");
    title.textContent=mode==="cart"?"Sending your groceries to Kroger":"Shopping Kroger for you";
    ticks.innerHTML=(items||[]).map(function(name){return '<li><span class="cbTick"></span>'+esc(name)+'</li>'}).join("");
    bar.style.width=mode==="cart"?"":"4%";
    loading.classList.add("cbOn");shop.classList.add("cbIsLoading");results.setAttribute("aria-busy","true");
    empty.hidden=true;
    // Bring the whole loading card into view (the nav is about 80px tall)
    var r=resultsPanel.getBoundingClientRect(),lr=loading.getBoundingClientRect();
    if(r.top<80||lr.bottom>window.innerHeight-10)window.scrollTo({top:window.scrollY+r.top-92,behavior:reduceMotion?"auto":"smooth"});
  }
  function hideLoading(){
    loading.classList.remove("cbOn");shop.classList.remove("cbIsLoading");results.removeAttribute("aria-busy");syncEmpty();
  }

  /* ---------- Finding groceries: show each ingredient being matched ---------- */
  var run=null;
  if(typeof window.searchProductsWithFallback==="function"&&typeof window.buildGroceries==="function"){
    var baseSearch=window.searchProductsWithFallback;
    window.searchProductsWithFallback=function(){
      var r=run,p=baseSearch.apply(this,arguments);
      if(!r)return p;
      var i=r.next++;
      if(!r.shown){r.shown=true;showLoading("match",r.names)}
      var li=ticks.children[i];if(li)li.className="cbNow";
      sub.textContent="Matching "+(r.names[i]||"ingredient").toLowerCase()+" · "+Math.min(i+1,r.names.length)+" of "+r.names.length;
      return Promise.resolve(p).then(function(found){
        if(li)li.className=found&&found.products&&found.products.length?"cbFound":"cbMissing";
        r.done++;bar.style.width=Math.max(4,Math.round(r.done/r.names.length*100))+"%";
        return found;
      },function(err){if(li)li.className="cbMissing";r.done++;throw err});
    };
    var baseBuild=window.buildGroceries;
    window.buildGroceries=async function(){
      var recipe=typeof recipes!=="undefined"&&typeof selectedRecipe!=="undefined"?recipes[selectedRecipe]:null;
      var names=recipe&&Array.isArray(recipe.ingredients)?recipe.ingredients.map(function(x){return Array.isArray(x)?x[0]:String(x)}):[];
      run={names:names,next:0,done:0,shown:false};
      var mine=run;
      try{return await baseBuild.apply(this,arguments)}
      finally{
        if(run===mine){
          run=null;
          if(mine.shown){
            bar.style.width="100%";sub.textContent="All "+mine.names.length+" ingredients checked";
            setTimeout(function(){
              hideLoading();
              if(results.children.length){
                results.classList.remove("cbDealt");void results.offsetWidth;results.classList.add("cbDealt");
                if(!onScreen(results))results.scrollIntoView({behavior:reduceMotion?"auto":"smooth",block:"start"});
              }
            },reduceMotion?0:450);
          }
        }
      }
    };
  }

  /* ---------- Sending to the Kroger cart: loading in the page and in the new tab ---------- */
  var TAB_PAGE='<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Adding to your Kroger cart…</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800&display=swap"><style>'+
    'html,body{margin:0;height:100%;background:#0b0908;color:#f3ead9;font:500 16px/1.5 Inter,system-ui,-apple-system,Segoe UI,sans-serif}'+
    'body{display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box;background:radial-gradient(60% 50% at 50% 30%,#3a1f0c 0,#0b0908 70%)}'+
    'h1{font:800 clamp(34px,7vw,56px)/1 "Big Shoulders Display","Arial Narrow",Impact,sans-serif;text-transform:uppercase;letter-spacing:.01em;margin:30px 0 10px}p{color:#bfb3a2;margin:0}'+
    '@@LOADERCSS@@</style></head><body><div>'+loaderMarkup("cbBig")+'<h1>Filling your Kroger cart</h1><p>Hang tight, this takes a few seconds. Kroger will open here when it’s ready.</p></div></body></html>';
  function tabHtml(){
    var css="";
    try{for(var i=0;i<document.styleSheets.length;i++){var s=document.styleSheets[i];if(!s.href||s.href.indexOf("/assets/shop.css")===-1)continue;
      for(var j=0;j<s.cssRules.length;j++){var t=s.cssRules[j].cssText;if(/cbLL|cbLogoLoader|@keyframes cbLL/.test(t))css+=t}}}catch(e){}
    return TAB_PAGE.replace("@@LOADERCSS@@",css).replace('src="'+LOGO+'"','src="'+location.origin+LOGO+'"');
  }
  if(typeof window.addToKroger==="function"){
    var baseAdd=window.addToKroger;
    window.addToKroger=async function(){
      var nativeOpen=window.open,opened=false;
      window.open=function(){
        window.open=nativeOpen;
        var tab=nativeOpen.apply(window,arguments);
        if(tab){opened=true;try{tab.document.open();tab.document.write(tabHtml());tab.document.close()}catch(e){}}
        var names=(typeof selectedProducts!=="undefined"?selectedProducts:[]).map(function(x,i){return x&&x.product&&typeof groceryResults!=="undefined"&&groceryResults[i]?groceryResults[i].ingredient:null}).filter(Boolean);
        if(tab){showLoading("cart",names);sub.textContent=names.length+" item"+(names.length===1?"":"s")+" on the way to your cart";ticks.querySelectorAll("li").forEach(function(li,k){setTimeout(function(){li.className="cbFound"},180*k)})}
        return tab;
      };
      try{return await baseAdd.apply(this,arguments)}
      finally{
        window.open=nativeOpen;
        if(opened){
          var st=$("status"),ok=st&&/\bok\b/.test(st.className);
          if(ok){setStep("cart","done");bar.style.width="100%";sub.textContent="Done. Your Kroger cart opened in a new tab."}
          setTimeout(hideLoading,ok?900:0);
        }
      }
    };
  }

  /* Coming back to the page with a different recipe starts clean */
  if(typeof window.clearResults==="function"){
    var baseClear=window.clearResults;
    window.clearResults=function(){var out=baseClear.apply(this,arguments);run=null;hideLoading();return out};
  }
});
})();
