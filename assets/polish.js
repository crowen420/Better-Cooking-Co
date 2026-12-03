/* ===== Finishing polish (December 2026) =====
   Loaded in <head> so it can watch the first recipe request. Everything that
   touches the page waits for the DOM. Nothing here changes what a button does:
   it only adds loading feedback, motion and messages people can actually see. */
(function(){
"use strict";
var root=document.documentElement;
var reduceMotion=!!(window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches);

/* ---------- First load: placeholders until recipe data arrives ---------- */
root.classList.add("cbBooting");
var booted=false;
function endBoot(){
  if(booted)return;booted=true;
  requestAnimationFrame(function(){
    root.classList.remove("cbBooting");
    var grid=document.getElementById("recipeGrid");
    if(grid&&!reduceMotion){grid.classList.add("cbJustLoaded");setTimeout(function(){grid.classList.remove("cbJustLoaded")},900)}
  });
}
setTimeout(endBoot,3500); // never hold the page longer than this

/* ---------- Busy buttons: tie /api requests to the button that started them ---------- */
var armedButton=null,armedAt=0;
document.addEventListener("click",function(e){
  var b=e.target&&e.target.closest&&e.target.closest("button,.btn");
  if(b){armedButton=b;armedAt=Date.now()}
},true);
var pending=new Map();
function markBusy(btn,delta){
  var n=(pending.get(btn)||0)+delta;
  if(n<=0){pending.delete(btn);btn.classList.remove("cbBusy");btn.removeAttribute("aria-busy")}
  else{pending.set(btn,n);btn.classList.add("cbBusy");btn.setAttribute("aria-busy","true")}
}
if(window.fetch){
  var nativeFetch=window.fetch;
  window.fetch=function(input,init){
    var url=typeof input==="string"?input:(input&&input.url)||"";
    var isApi=/(^|\/\/[^/]+)\/api\//.test(url)||url.indexOf("/api/")===0;
    var isRecipes=isApi&&url.indexOf("/api/content/recipes")!==-1;
    var btn=null;
    if(isApi&&armedButton&&Date.now()-armedAt<1500&&document.contains(armedButton)&&!armedButton.closest(".cbMobileMenu"))btn=armedButton;
    if(btn)markBusy(btn,1);
    var p;
    try{p=nativeFetch.apply(this,arguments)}catch(err){if(btn)markBusy(btn,-1);throw err}
    return p.then(function(res){if(btn)markBusy(btn,-1);if(isRecipes)setTimeout(endBoot,60);return res},
                  function(err){if(btn)markBusy(btn,-1);if(isRecipes)endBoot();throw err});
  };
}

function ready(fn){if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",fn);else fn()}

ready(function(){
  var nav=document.querySelector("nav.nav");

  /* ---------- Nav turns solid after scrolling ---------- */
  var ticking=false;
  function onScroll(){
    if(ticking)return;ticking=true;
    requestAnimationFrame(function(){ticking=false;document.body.classList.toggle("cbScrolled",window.scrollY>12)});
  }
  window.addEventListener("scroll",onScroll,{passive:true});onScroll();

  /* ---------- Dim the page behind the phone menu ---------- */
  if(nav&&window.MutationObserver){
    new MutationObserver(function(){document.body.classList.toggle("cbMenuShade",nav.classList.contains("cbMenuOpen"))})
      .observe(nav,{attributes:true,attributeFilter:["class"]});
  }

  /* ---------- Photos: shimmer, fade in, or a branded fallback ---------- */
  var loaded=Object.create(null),failed=Object.create(null);
  function bgUrl(el){var m=/url\(["']?(.*?)["']?\)/.exec(el.style.backgroundImage||"");return m?m[1]:""}
  function watchImage(el){
    if(el.dataset.cbImg)return;el.dataset.cbImg="1";
    var url=bgUrl(el);if(!url)return;
    var isTile=el.classList.contains("recipeImg");
    if(loaded[url]){if(isTile)el.classList.add("cbImgReady");return}
    if(failed[url]){el.classList.add("cbImgFailed");return}
    if(isTile)el.classList.add("cbImgWait");
    var img=new Image();
    img.onload=function(){loaded[url]=1;el.classList.remove("cbImgWait");if(isTile)el.classList.add("cbImgReady")};
    img.onerror=function(){failed[url]=1;el.classList.remove("cbImgWait");el.classList.add("cbImgFailed")};
    img.src=url;
  }
  function scanImages(scope){
    (scope.querySelectorAll?scope:document).querySelectorAll(".recipeImg,.recipeHero").forEach(watchImage);
    if(scope.matches&&scope.matches(".recipeImg,.recipeHero"))watchImage(scope);
  }

  /* ---------- "Loading…" text gets a spinner ---------- */
  function markLoadingText(scope){
    var els=(scope.querySelectorAll?scope:document).querySelectorAll("div,td,p,span");
    for(var i=0;i<els.length;i++){
      var el=els[i];
      if(el.children.length)continue;
      var t=(el.textContent||"").trim();
      if(/^Loading\b.*(…|\.\.\.)$/.test(t)&&t.length<60)el.setAttribute("data-cb-loading","");
      else if(el.hasAttribute("data-cb-loading"))el.removeAttribute("data-cb-loading");
    }
  }
  scanImages(document);markLoadingText(document);

  if(window.MutationObserver){
    new MutationObserver(function(muts){
      for(var i=0;i<muts.length;i++){
        var m=muts[i];
        for(var j=0;j<m.addedNodes.length;j++){
          var n=m.addedNodes[j];
          if(n.nodeType===1){scanImages(n);markLoadingText(n)}
          else if(n.nodeType===3&&n.parentElement)markLoadingText(n.parentElement.parentElement||n.parentElement);
        }
      }
    }).observe(document.body,{childList:true,subtree:true});
  }

  /* ---------- Recipe filters re-deal the cards ---------- */
  var grid=document.getElementById("recipeGrid");
  if(grid&&!reduceMotion){
    document.addEventListener("click",function(e){
      if(!e.target.closest||!e.target.closest("[data-cb-goal],[data-cb-cat],[data-cb-clear]"))return;
      grid.classList.remove("cbDeal");void grid.offsetWidth;grid.classList.add("cbDeal");
      clearTimeout(grid._cbDeal);grid._cbDeal=setTimeout(function(){grid.classList.remove("cbDeal")},900);
    });
  }

  /* ---------- Chips: show a fade when more are hidden to the right ---------- */
  function chipEdges(){
    document.querySelectorAll(".cbChips").forEach(function(box){
      if(!box._cbBound){box._cbBound=1;box.addEventListener("scroll",chipEdges,{passive:true})}
      box.classList.toggle("cbMoreRight",box.scrollWidth-box.clientWidth-box.scrollLeft>8);
    });
  }
  chipEdges();window.addEventListener("resize",chipEdges);
  var chipBox=document.getElementById("cbCategoryChips");
  if(chipBox&&window.MutationObserver)new MutationObserver(chipEdges).observe(chipBox,{childList:true});

  /* ---------- Scroll reveal: sections and recipe cards fade up every time they come into view ---------- */
  if(!reduceMotion&&"IntersectionObserver" in window){
    // One observer shows things once they are a little way onto the screen,
    // the other resets them once they are fully off it, so the fade plays again.
    var showIO=new IntersectionObserver(function(entries){
      entries.forEach(function(en){if(en.isIntersecting){en.target.classList.remove("cbOut");en.target.classList.add("cbIn")}});
    },{rootMargin:"0px 0px -8% 0px",threshold:.08});
    var hideIO=new IntersectionObserver(function(entries){
      entries.forEach(function(en){if(!en.isIntersecting&&en.target.classList.contains("cbIn")){en.target.classList.add("cbOut");en.target.classList.remove("cbIn")}});
    },{threshold:0});
    function arm(el,delay){
      if(el._cbArmed)return;el._cbArmed=1;
      var r=el.getBoundingClientRect(),visible=r.height>0&&r.top<window.innerHeight*.92&&r.bottom>0;
      el.classList.add("cbReveal");
      if(delay)el.style.setProperty("--cbDelay",delay+"s");
      if(visible)el.classList.add("cbIn"); // already on screen: never hide it
      showIO.observe(el);hideIO.observe(el);
    }
    var groups=[
      ["#cbPicker .cbPickerHead"],["#cbPicker .cbGoal",.06],
      ["#spotlightSection .sectionHead"],["#spotlightGrid>.recipeTile",.06],
      ["#recipes .sectionHead"],["#recipes .cbChips"],["#recipeGrid>.recipeTile","cols"],["#recipeGrid>.moreRecipesMenu"],
      ["#planningStart .planningIntro"],["#planningStart .planningGate"],
      ["#cbFeatureDirectory .cbSectionIntro"],["#cbFeatureDirectory .cbTkTile",.05],
      ["#learn .sectionHead"],[".cbMemberInner"],["footer.footer"]
    ];
    function armAll(){
      groups.forEach(function(g){
        var k=0;
        document.querySelectorAll(g[0]).forEach(function(el){
          // Cards in the same row fade in one after another, left to right
          var d=g[1]==="cols"?(Math.round(el.offsetLeft/Math.max(1,el.offsetWidth))%4)*.07:g[1]?Math.min(k++,6)*g[1]:0;
          arm(el,d);
        });
      });
    }
    armAll();
    // Recipe cards are re-drawn when filters or data change: arm the new ones too
    var armTimer=0;
    if(window.MutationObserver)new MutationObserver(function(){clearTimeout(armTimer);armTimer=setTimeout(armAll,30)})
      .observe(document.getElementById("homeMain")||document.body,{childList:true,subtree:true});
  }

  /* ---------- Back keeps your place: return to where you were on the home page ---------- */
  var home=document.getElementById("homeMain");
  function homeShowing(){
    if(!home||home.classList.contains("hidden")||!home.offsetParent&&getComputedStyle(home).display==="none")return false;
    var rp=document.getElementById("recipePage"),fp=document.getElementById("cbFeaturePage"),tl=document.getElementById("techniqueLibrary");
    if(rp&&rp.classList.contains("open"))return false;
    if(fp&&fp.classList.contains("open"))return false;
    if(tl&&tl.style.display==="block")return false;
    return true;
  }
  var homeY=0,leftHome=false;
  function rememberHome(){if(homeShowing()){homeY=window.scrollY;leftHome=false}}
  window.addEventListener("scroll",function(){if(homeShowing()&&!leftHome)homeY=window.scrollY},{passive:true});
  // Note the spot at the moment of the click, before any page change scrolls to the top
  document.addEventListener("click",rememberHome,true);
  if(home&&window.MutationObserver){
    new MutationObserver(function(){if(home.classList.contains("hidden"))leftHome=true}).observe(home,{attributes:true,attributeFilter:["class"]});
  }
  function jump(y){
    var h=document.documentElement,prev=h.style.scrollBehavior;h.style.scrollBehavior="auto";
    window.scrollTo(0,y);h.style.scrollBehavior=prev;
  }
  // Called whenever someone comes back to the home page from another page
  window.cbReturnHome=function(){
    leftHome=false;jump(homeY);
  };
  if(typeof window.showHome==="function"){
    var nativeShowHome=window.showHome;
    window.showHome=function(){
      var wasHome=homeShowing()&&!leftHome;
      var out=nativeShowHome.apply(this,arguments);
      if(!wasHome)window.cbReturnHome(); // a link that then scrolls somewhere else (like "Recipes") still wins
      return out;
    };
  }

  /* ---------- Toast: show messages that would otherwise appear off-screen ---------- */
  var toast=document.createElement("div");
  toast.className="cbToast";toast.setAttribute("role","status");toast.setAttribute("aria-live","polite");
  var toastText=document.createElement("span"),toastClose=document.createElement("button");
  toastClose.type="button";toastClose.setAttribute("aria-label","Dismiss message");toastClose.textContent="×";
  toast.appendChild(toastText);toast.appendChild(toastClose);document.body.appendChild(toast);
  var toastTimer=0;
  function hideToast(){toast.classList.remove("cbShow")}
  toastClose.addEventListener("click",hideToast);
  function showToast(msg,type){
    toastText.textContent=msg;toast.className="cbToast "+(type||"");
    void toast.offsetWidth;toast.classList.add("cbShow");
    clearTimeout(toastTimer);toastTimer=setTimeout(hideToast,type==="err"?7000:4500);
  }
  function onScreen(el){
    if(!el||!el.offsetParent)return false;
    var r=el.getBoundingClientRect();return r.bottom>70&&r.top<window.innerHeight-40;
  }
  if(typeof window.status==="function"){
    var nativeStatus=window.status;
    window.status=function(msg,type){
      var out=nativeStatus.apply(this,arguments);
      try{if(msg&&String(msg).trim()&&!onScreen(document.getElementById("status")))showToast(String(msg),type)}catch(e){}
      return out;
    };
  }
  window.cbToast=showToast;
});
})();
