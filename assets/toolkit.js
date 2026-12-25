/* ===== Kitchen toolkit pages (December 2026) =====
   Each toolkit item gets its own page built from the real recipe library,
   instead of a copy of the recipe grid. major-update.js calls
   window.cbToolPages[action].render(container) from openFeaturePage().
   Member-only content stays gated the same way the recipe page gates it. */
(function(){
"use strict";
function $(id){return document.getElementById(id)}
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]})}
function lib(){
  try{
    var list=typeof recipeSortList==="function"?recipeSortList():Object.values(recipes||{});
    return list.filter(function(r){return r&&!r.locked&&r.visible!==false&&String(r.id).indexOf("combo_")!==0});
  }catch(e){return[]}
}
function membersOnly(){try{return !!paywallEnabled&&!(typeof isSubscriber==="function"&&isSubscriber())}catch(e){return false}}
function signedIn(){try{return !!currentCustomer}catch(e){return false}}
function kroger(){try{return !!krogerConnected}catch(e){return false}}
function qty(n){try{return typeof formatQty==="function"?formatQty(n):String(Math.round(n*100)/100)}catch(e){return String(n)}}
function num(v){var n=parseFloat(v);return isFinite(n)?n:null}
function ingName(i){return Array.isArray(i)?String(i[0]||""):String((i&&i.name)||"")}
function openRecipe(id){if(typeof window.openRecipePage==="function")window.openRecipePage(id)}

var ICON={
  guided:'<path d="M5 4h10a4 4 0 0 1 4 4v12H9a4 4 0 0 1-4-4z"/><path d="M9 9h6M9 13h4"/>',
  shopping:'<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.4"/><circle cx="17" cy="20" r="1.4"/>',
  nutrition:'<path d="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z"/><path d="M12 5v8l5.6 3.2"/>',
  substitutions:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  combinations:'<circle cx="8.5" cy="12" r="5.5"/><circle cx="15.5" cy="12" r="5.5"/>',
  techniques:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9.5v5l4.5-2.5z"/>',
  household:'<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
  community:'<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
  timer:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2.5h6"/>',
  steps:'<path d="M4 6h16M4 12h10M4 18h6"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
  store:'<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5h16v1a3 3 0 0 1-5.3 2 3 3 0 0 1-5.4 0A3 3 0 0 1 4 10.5z"/><path d="M5.5 13v7h13v-7"/>'
};
function icon(name,cls){return '<svg class="'+(cls||"cbTkIcon")+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICON[name]||"")+'</svg>'}
window.cbToolIcon=icon;

function photo(r,cls){return '<span class="'+(cls||"cbTkThumb")+'"><img src="'+esc(r.img||"")+'" alt="" loading="lazy" decoding="async"></span>'}
function wirePhotos(root){
  root.querySelectorAll(".cbTkThumb img,.cbTkPhoto img").forEach(function(img){
    function fail(){img.parentNode.classList.add("cbTkNoPhoto");img.remove()}
    if(img.complete&&img.naturalWidth===0&&img.src)fail();else img.addEventListener("error",fail,{once:true});
  });
}
function recipePicker(list,selected,name){
  return '<div class="cbTkPicker" role="radiogroup" aria-label="Choose a recipe">'+list.map(function(r){
    var on=r.id===selected;
    return '<button type="button" role="radio" aria-checked="'+on+'" class="cbTkPick'+(on?" on":"")+'" data-tk-'+name+'="'+esc(r.id)+'">'+photo(r)+'<span><strong>'+esc(r.name)+'</strong><small>'+esc(r.category||"Recipe")+'</small></span></button>';
  }).join("")+'</div>';
}
function lede(points){
  return '<div class="cbTkLede">'+points.map(function(p){return '<div class="cbTkLedeItem">'+icon(p[0])+'<div><strong>'+esc(p[1])+'</strong><span>'+esc(p[2])+'</span></div></div>'}).join("")+'</div>';
}
function memberNote(text){return '<div class="cbTkMember"><span>'+esc(text)+'</span><button type="button" class="btn secondary" data-tk-membership>See membership</button></div>'}

/* ---------- Guided cooking ---------- */
function findTimers(text){
  var out=[],re=/(\d+(?:\s*(?:-|to|–)\s*\d+)?)\s*(minutes?|mins?|hours?|hrs?)\b/gi,m;
  while((m=re.exec(text)))out.push(m[1].replace(/\s+/g,"")+" "+(/^h/i.test(m[2])?"hr":"min"));
  return out;
}
var guidedState={id:null,step:0};
function renderGuided(box){
  var list=lib().filter(function(r){return Array.isArray(r.instructions)&&r.instructions.length});
  if(!list.length){box.innerHTML='<div class="cbEmptyState">Recipes with cooking steps will appear here.</div>';return}
  if(!guidedState.id||!list.some(function(r){return r.id===guidedState.id}))guidedState={id:list[0].id,step:0};
  var r=recipes[guidedState.id],steps=r.instructions,locked=membersOnly(),visible=locked?steps.slice(0,1):steps;
  guidedState.step=Math.min(guidedState.step,visible.length-1);
  var s=guidedState.step,timers=findTimers(visible[s]||""),allTimers=visible.reduce(function(n,x){return n+findTimers(x).length},0);
  box.innerHTML=lede([["steps","One step at a time","Big, readable instructions you can follow with messy hands."],["timer","Timers built in","Start a countdown for the step you're on without leaving the recipe."],["check","Know where you are","A progress bar shows how far along you are, step by step."]])+
  '<div class="cbTkSplit">'+
    '<div class="cbTkSide"><div class="cbTkLabel">Pick a recipe to preview</div>'+recipePicker(list,r.id,"guided")+'</div>'+
    '<div class="cbTkStage">'+
      '<div class="cbTkStageHead">'+photo(r,"cbTkPhoto")+'<div><div class="eyebrow">COOKING MODE PREVIEW</div><h3>'+esc(r.name)+'</h3><div class="cbTkMeta"><span>'+steps.length+' steps</span><span>'+Number(r.baseServings||1)+' servings</span>'+(allTimers?'<span>'+allTimers+' timed step'+(allTimers===1?'':'s')+'</span>':'')+'</div></div></div>'+
      '<div class="cbTkProgress"><span style="width:'+((s+1)/steps.length*100)+'%"></span></div>'+
      '<div class="cbTkStepLabel">STEP '+(s+1)+' OF '+steps.length+'</div>'+
      '<p class="cbTkStepText">'+esc(visible[s])+'</p>'+
      (timers.length?'<div class="cbTkTimers">'+timers.map(function(t){return '<span>'+icon("timer","cbTkMini")+esc(t)+' timer</span>'}).join("")+'</div>':'')+
      (locked&&steps.length>1?memberNote("Members see all "+steps.length+" steps and can cook along with timers."):'')+
      '<div class="cbTkStageActions"><button type="button" class="btn secondary" data-tk-step="-1"'+(s===0?' disabled':'')+'>← Back</button><button type="button" class="btn secondary" data-tk-step="1"'+(s>=visible.length-1?' disabled':'')+'>Next →</button><button type="button" class="btn primary" data-tk-cook="'+esc(r.id)+'">Start cooking mode</button></div>'+
      (signedIn()?'':'<p class="cbTkFine">Cooking mode saves your progress, so it asks you to sign in first. It\'s free.</p>')+
    '</div>'+
  '</div>';
  wirePhotos(box);
}

/* ---------- Nutrition ---------- */
var nutritionState={filter:"all",sort:"cal"};
function renderNutrition(box){
  var rows=lib().map(function(r){var n=r.nutrition||{};return{r:r,cal:num(n.cal),protein:num(n.protein),carbs:num(n.carbs),fat:num(n.fat)}});
  var known=rows.filter(function(x){return x.cal!=null}),unknown=rows.filter(function(x){return x.cal==null});
  var filters={all:["Everything",function(){return true}],protein:["High protein (30g+)",function(x){return (x.protein||0)>=30}],light:["Under 500 calories",function(x){return x.cal<500}],lowcarb:["Lower carb (under 30g)",function(x){return x.carbs!=null&&x.carbs<30}]};
  var f=filters[nutritionState.filter]||filters.all,shown=known.filter(f[1]),key=nutritionState.sort;
  shown.sort(function(a,b){return key==="cal"?(a.cal-b.cal):((b[key]||0)-(a[key]||0))});
  var max={cal:1,protein:1,carbs:1,fat:1};known.forEach(function(x){["cal","protein","carbs","fat"].forEach(function(k){if((x[k]||0)>max[k])max[k]=x[k]})});
  function best(k,low){var s=known.slice().sort(function(a,b){return low?(a[k]-b[k]):((b[k]||0)-(a[k]||0))});return s[0]}
  var hiP=best("protein"),lite=best("cal",true),avg=known.length?Math.round(known.reduce(function(n,x){return n+x.cal},0)/known.length):0;
  function bar(label,val,k,unit){return '<div class="cbTkBar cbTkBar-'+k+'"><span class="cbTkBarLabel">'+label+'</span><span class="cbTkBarTrack"><i style="width:'+(val==null?0:Math.max(4,val/max[k]*100))+'%"></i></span><b>'+(val==null?'—':Math.round(val)+unit)+'</b></div>'}
  box.innerHTML=
  (known.length?'<div class="cbTkStats">'+
    '<button type="button" class="cbTkStat" data-tk-open="'+esc(hiP.r.id)+'"><small>Most protein</small><strong>'+Math.round(hiP.protein||0)+'g</strong><span>'+esc(hiP.r.name)+'</span></button>'+
    '<button type="button" class="cbTkStat" data-tk-open="'+esc(lite.r.id)+'"><small>Lightest meal</small><strong>'+Math.round(lite.cal)+'</strong><span>'+esc(lite.r.name)+' · kcal</span></button>'+
    '<div class="cbTkStat"><small>Average per serving</small><strong>'+avg+'</strong><span>kcal across '+known.length+' recipes</span></div>'+
  '</div>':'')+
  '<div class="cbTkToolbar"><div class="cbChips" role="group" aria-label="Filter recipes">'+Object.keys(filters).map(function(k){return '<button type="button" class="cbCatChip" aria-pressed="'+(k===nutritionState.filter)+'" data-tk-nfilter="'+k+'">'+filters[k][0]+'</button>'}).join("")+'</div>'+
  '<label class="cbTkSort">Sort by <select data-tk-nsort><option value="cal">Fewest calories</option><option value="protein">Most protein</option><option value="carbs">Most carbs</option><option value="fat">Most fat</option></select></label></div>'+
  '<div class="cbTkNutriList">'+(shown.length?shown.map(function(x){
    return '<button type="button" class="cbTkNutri" data-tk-open="'+esc(x.r.id)+'">'+photo(x.r)+'<span class="cbTkNutriName"><strong>'+esc(x.r.name)+'</strong><small>'+esc(x.r.category||"Recipe")+'</small></span><span class="cbTkKcal"><b>'+Math.round(x.cal)+'</b><small>kcal</small></span><span class="cbTkBars">'+bar("Protein",x.protein,"protein","g")+bar("Carbs",x.carbs,"carbs","g")+bar("Fat",x.fat,"fat","g")+'</span></button>';
  }).join(""):'<div class="cbEmptyState">No recipes match that filter yet.</div>')+'</div>'+
  (unknown.length?'<p class="cbTkFine">Not estimated yet: '+unknown.map(function(x){return esc(x.r.name)}).join(", ")+'.</p>':'')+
  '<p class="cbTkFine">Estimates are per serving and change with brands and portion sizes. They are not medical or dietary advice.</p>';
  var sel=box.querySelector("[data-tk-nsort]");if(sel)sel.value=key;
  wirePhotos(box);
}

/* ---------- Store-aware shopping ---------- */
var shopState={id:null,servings:null};
function renderShopping(box){
  var list=lib().filter(function(r){return Array.isArray(r.ingredients)&&r.ingredients.length});
  if(!list.length){box.innerHTML='<div class="cbEmptyState">Recipes with ingredient lists will appear here.</div>';return}
  if(!shopState.id||!list.some(function(r){return r.id===shopState.id}))shopState={id:list[0].id,servings:null};
  var r=recipes[shopState.id],base=Number(r.baseServings)||1,maxS=Math.max(base,Number(r.maxServings)||12);
  var usual=Number((function(){try{return (currentCustomer&&currentCustomer.usual_servings)||localStorage.getItem("cbUsualServings")}catch(e){return 0}})())||base;
  if(!shopState.servings)shopState.servings=Math.min(maxS,usual);
  var sv=shopState.servings,factor=sv/base,locked=membersOnly(),ings=locked?r.ingredients.slice(0,3):r.ingredients;
  var c=(function(){try{return currentCustomer||{}}catch(e){return{}}})(),storeName=c.preferred_store_name,zip=c.home_zip||(function(){try{return localStorage.getItem("cbHomeZip")}catch(e){return""}})();
  var steps=[
    [signedIn(),"Your Cook Better account",signedIn()?"Signed in. Your list and store are saved.":"Free. Keeps your list and store between visits.",signedIn()?"":'<button type="button" class="btn secondary" data-tk-account>Sign in</button>'],
    [kroger(),"Kroger connection",kroger()?"Connected. Items go straight to your Kroger cart.":"Connect once so we can fill your cart for you.",kroger()?"":'<button type="button" class="btn secondary" data-tk-kroger>Connect Kroger</button>'],
    [!!storeName,"Your store",storeName?esc(storeName)+(zip?" · "+esc(zip):""):"You'll pick a store by ZIP code when you build the list. Prices and stock come from that store.",""]
  ];
  box.innerHTML='<div class="cbTkChecklist">'+steps.map(function(s){return '<div class="cbTkCheck'+(s[0]?" done":"")+'"><span class="cbTkCheckDot">'+(s[0]?icon("check","cbTkMini"):"")+'</span><div><strong>'+s[1]+'</strong><small>'+s[2]+'</small></div>'+s[3]+'</div>'}).join("")+'</div>'+
  '<div class="cbTkSplit">'+
    '<div class="cbTkSide"><div class="cbTkLabel">What are you making?</div>'+recipePicker(list,r.id,"shop")+'</div>'+
    '<div class="cbTkStage">'+
      '<div class="cbTkStageHead">'+photo(r,"cbTkPhoto")+'<div><div class="eyebrow">YOUR GROCERY LIST</div><h3>'+esc(r.name)+'</h3>'+
      '<div class="cbTkServings" role="group" aria-label="Servings"><button type="button" class="cbTkStepBtn" data-tk-serv="-1" aria-label="Fewer servings"'+(sv<=1?" disabled":"")+'>−</button><span><b>'+sv+'</b> serving'+(sv===1?"":"s")+'</span><button type="button" class="cbTkStepBtn" data-tk-serv="1" aria-label="More servings"'+(sv>=maxS?" disabled":"")+'>+</button></div></div></div>'+
      '<ul class="cbTkIngList">'+ings.map(function(i){var a=Number(i[1])*factor;return '<li><span>'+esc(ingName(i))+'</span><b>'+(isFinite(a)&&a>0?qty(Math.round(a*100)/100)+" "+esc(i[2]||""):"to taste")+'</b></li>'}).join("")+'</ul>'+
      (locked&&r.ingredients.length>3?memberNote("Members see the full list of "+r.ingredients.length+" ingredients and send it to their cart."):'')+
      '<div class="cbTkStageActions"><button type="button" class="btn primary" data-tk-shop="'+esc(r.id)+'">Find these at my store →</button></div>'+
      '<p class="cbTkFine">Next you choose a store by ZIP code, check the matched products and their prices, swap anything you like, then add it all to your Kroger cart.</p>'+
    '</div>'+
  '</div>';
  wirePhotos(box);
}

/* ---------- Substitutions ---------- */
var SWAPS=[
  [/\bbutter\b/i,"Butter",[["Olive oil","Use ¾ as much for sautéing and roasting."],["Salted butter","Same amount; cut the added salt a little."],["Ghee","Same amount; handles high heat well."]]],
  [/heavy cream/i,"Heavy cream",[["Half-and-half + butter","1 cup = ⅞ cup half-and-half plus 2 tbsp melted butter."],["Whole milk + cornstarch","For sauces: 1 cup milk whisked with 1 tbsp cornstarch."]]],
  [/sour cream/i,"Sour cream",[["Plain Greek yogurt","Same amount. Tangier and higher in protein."],["Crème fraîche","Same amount. Won't split in hot dishes."]]],
  [/buttermilk/i,"Buttermilk",[["Milk + lemon juice","1 cup milk plus 1 tbsp lemon juice. Rest 5 minutes."],["Thinned plain yogurt","¾ cup yogurt plus ¼ cup milk."]]],
  [/whole milk|\bmilk\b/i,"Milk",[["2% milk","Same amount. Slightly less rich."],["Unsweetened oat milk","Same amount for a dairy-free version."]]],
  [/chicken breast/i,"Chicken breast",[["Chicken thighs","Same weight. Juicier and more forgiving; cook to 175°F."],["Chicken tenderloins","Same weight. Cooks a few minutes faster."]]],
  [/chicken thigh/i,"Chicken thighs",[["Chicken breast","Same weight. Leaner; pull at 165°F so it stays juicy."]]],
  [/ground beef/i,"Ground beef",[["Ground turkey","Same weight. Add a little oil; it's leaner."],["Ground pork","Same weight. Richer flavor."]]],
  [/parmesan/i,"Parmesan",[["Pecorino Romano","Use a little less; it's saltier."],["Grana Padano","Same amount. Milder and usually cheaper."]]],
  [/cheddar/i,"Cheddar",[["Colby Jack","Same amount. Melts smoother."],["Monterey Jack","Same amount. Milder flavor."]]],
  [/gouda/i,"Gouda",[["Fontina","Same amount. Melts just as smoothly."],["Havarti","Same amount. Milder and creamy."]]],
  [/mozzarella/i,"Fresh mozzarella",[["Low-moisture mozzarella","Same amount. Browns more and makes a less watery pizza."],["Burrata","Tear over the top after baking."]]],
  [/cotija/i,"Cotija",[["Feta","Same amount. Similar salty crumble."],["Queso fresco","Same amount. Milder and softer."]]],
  [/american cheese/i,"American cheese",[["Cheddar slices","Same amount. Sharper, melts a little less smoothly."]]],
  [/\bgarlic\b/i,"Garlic",[["Jarred minced garlic","½ tsp per clove."],["Garlic powder","⅛ tsp per clove. Add with the other dry spices."]]],
  [/onion/i,"Onion",[["Shallots","2–3 shallots per medium onion. Sweeter and milder."],["Onion powder","1 tbsp per medium onion when you're out."]]],
  [/lemon/i,"Lemon",[["Lime","Same amount of juice and zest."],["Bottled lemon juice","Same amount. Skip the zest."]]],
  [/\blime\b/i,"Lime",[["Lemon","Same amount of juice and zest."]]],
  [/\beggs?\b/i,"Eggs",[["Flax egg (for baking)","1 tbsp ground flax plus 3 tbsp water per egg. Rest 5 minutes."]]],
  [/olive oil/i,"Olive oil",[["Avocado oil","Same amount. Better for very high heat."],["Melted butter","Same amount for richer roasting."]]],
  [/spaghetti|penne|elbow|pasta/i,"Pasta",[["Any similar shape","Same weight. Check the box for cook time."],["Whole-wheat pasta","Same weight. Adds fiber; cook 1–2 minutes longer."]]],
  [/white rice/i,"White rice",[["Jasmine or basmati","Same amount. More fragrant."],["Brown rice","Same amount. Needs about twice the cook time and a bit more water."]]],
  [/tortillas/i,"Tortillas",[["Corn ↔ flour","Swap one for the other at the same count. Warm corn tortillas so they don't crack."]]],
  [/bbq sauce/i,"BBQ sauce",[["Ketchup + brown sugar + vinegar","½ cup ketchup, 2 tbsp brown sugar, 1 tbsp cider vinegar."]]],
  [/teriyaki/i,"Teriyaki sauce",[["Soy sauce + honey + garlic","3 tbsp soy, 2 tbsp honey, 1 grated garlic clove."]]],
  [/fresh basil/i,"Fresh basil",[["Dried basil","1 tsp dried per 1 tbsp fresh. Add earlier in cooking."]]],
  [/fresh rosemary/i,"Fresh rosemary",[["Dried rosemary","1 tsp dried per 1 tbsp fresh, crushed."],["Fresh thyme","Same amount. Softer flavor."]]],
  [/crushed tomatoes|tomato sauce/i,"Canned tomatoes",[["Tomato purée","Same amount. Smoother texture."],["Whole peeled tomatoes","Same amount, crushed by hand."]]],
  [/salmon/i,"Salmon",[["Steelhead trout","Same weight. Very similar and often cheaper."],["Cod","Same weight. Milder; cooks a little faster."]]],
  [/shrimp/i,"Shrimp",[["Bay scallops","Same weight. Sear 1–2 minutes per side."]]],
  [/strip steak/i,"Strip steak",[["Ribeye","Same weight. More marbling, more flavor."],["Sirloin","Same weight. Leaner and cheaper."]]],
  [/all-purpose flour/i,"All-purpose flour",[["1:1 gluten-free flour blend","Same amount for pancakes and quick breads."]]],
  [/peanut butter/i,"Peanut butter",[["Almond butter","Same amount."],["Sunflower seed butter","Same amount. Nut-free."]]]
];
var subsState={q:""};
function renderSubstitutions(box){
  var list=lib(),uses={};
  SWAPS.forEach(function(s,idx){
    list.forEach(function(r){if((r.ingredients||[]).some(function(i){return s[0].test(ingName(i))})){(uses[idx]=uses[idx]||[]).push(r)}});
  });
  var q=subsState.q.trim().toLowerCase();
  var items=SWAPS.map(function(s,idx){return{s:s,idx:idx,used:uses[idx]||[]}}).filter(function(x){return x.used.length})
    .filter(function(x){return !q||x.s[1].toLowerCase().indexOf(q)!==-1||x.s[2].some(function(o){return o[0].toLowerCase().indexOf(q)!==-1})||x.used.some(function(r){return r.name.toLowerCase().indexOf(q)!==-1})})
    .sort(function(a,b){return b.used.length-a.used.length});
  box.innerHTML=lede([["substitutions","Out of something?","A swap guide for the ingredients in our recipes."],["store","Compare at your store","When you build a list, tap Swap on any item to see other brands, sizes and prices."],["check","Keep what works","Your chosen products stay in the list you send to Kroger."]])+
  '<div class="cbTkToolbar"><label class="cbTkSearch">'+icon("substitutions","cbTkMini")+'<input type="search" placeholder="Search an ingredient or recipe" value="'+esc(subsState.q)+'" data-tk-subsq aria-label="Search swaps"></label><span class="cbTkCount">'+items.length+' ingredient'+(items.length===1?'':'s')+'</span></div>'+
  '<div class="cbTkSwapGrid">'+(items.length?items.map(function(x){
    return '<article class="cbTkSwap"><header><h3>'+esc(x.s[1])+'</h3><span>'+x.used.length+' recipe'+(x.used.length===1?'':'s')+'</span></header><ul>'+x.s[2].map(function(o){return '<li>'+icon("substitutions","cbTkMini")+'<div><strong>'+esc(o[0])+'</strong><small>'+esc(o[1])+'</small></div></li>'}).join("")+'</ul><footer>'+x.used.slice(0,4).map(function(r){return '<button type="button" class="cbTkTag" data-tk-open="'+esc(r.id)+'">'+esc(r.name)+'</button>'}).join("")+(x.used.length>4?'<span class="cbTkTag muted">+'+(x.used.length-4)+' more</span>':'')+'</footer></article>';
  }).join(""):'<div class="cbEmptyState">No swaps match that search. Try "cheese", "chicken" or a recipe name.</div>')+'</div>'+
  '<p class="cbTkFine">Swaps can change cooking times, texture and nutrition. Check doneness by look and temperature rather than the clock.</p>';
}

/* ---------- Household (intro above the existing household panel) ---------- */
function renderHousehold(box){
  if(signedIn())box.removeAttribute("data-signed-out");else box.setAttribute("data-signed-out","");
  box.innerHTML=lede([["household","One kitchen, shared","Create a household and invite up to 4 more people."],["community","Everyone keeps their own profile","Tastes, dietary needs and points stay personal."],["check","Join with a code","Share an 8-character invite code. No emails needed."]])+
  (signedIn()?'':'<div class="cbTkMember"><span>Sign in to create a household or join one with an invite code.</span><button type="button" class="btn primary" data-tk-account>Sign in or create an account</button></div>');
}


/* ---------- The toolkit section on the homepage ---------- */
var TOOLS=[
  ["guided","Learn by doing","Guided cooking","Follow any recipe one step at a time, with timers built in.","big"],
  ["shopping","Shop your store","Grocery list to cart","Scale a recipe and send every ingredient to your Kroger cart.","wide"],
  ["nutrition","Know your meal","Nutrition","Compare calories and macros across every recipe.",""],
  ["substitutions","Out of something?","Swaps","Ingredient swaps, and other brands and sizes at your store.",""],
  ["combinations","Plan smarter","Meal pairs","Two dinners that share ingredients. Shop once.",""],
  ["techniques","Build your skills","Technique videos","Short lessons on knife work, searing and more.",""],
  ["household","Cook together","Household","Share one kitchen with up to five people.",""],
  ["community","Share favorites","Community","Ratings and reviews from other home cooks.",""]
];
window.cbToolDirectory=function(){
  var pics=lib().filter(function(r){return r.img&&String(r.img).indexOf("data:")!==0});
  var pic={guided:pics[0],shopping:pics[1]||pics[0]};
  return '<div class="cbSectionIntro cbTkIntro"><div class="eyebrow">COOK BETTER CO. · EXPLORE</div><h2>More than a recipe list. <span class="accent">Your kitchen toolkit.</span></h2><p>Every tool works with the recipes above. Pick one to open it.</p></div>'+
  '<div class="cbTkGrid">'+TOOLS.map(function(t){
    var p=pic[t[0]];
    return '<button type="button" class="cbTkTile'+(t[4]?" cbTk-"+t[4]:"")+(p?" cbTkHasPhoto":"")+'" data-cb-explore="'+t[0]+'">'+
      (p?'<span class="cbTkTileBg" style="background-image:url(\''+esc(p.img)+'\')"></span>':'')+
      '<span class="cbTkTileIcon">'+icon(t[0])+'</span>'+
      '<span class="cbTkTileText"><small>'+esc(t[1])+'</small><strong>'+esc(t[2])+'</strong><span>'+esc(t[3])+'</span></span>'+
      '<span class="cbTkTileGo">'+icon("arrow","cbTkMini")+'</span></button>';
  }).join("")+'</div>';
};

window.cbToolPages={
  guided:{render:renderGuided},
  nutrition:{render:renderNutrition},
  shopping:{render:renderShopping},
  substitutions:{render:renderSubstitutions},
  household:{render:renderHousehold}
};

/* ---------- Interactions inside the tool pages ---------- */
function host(el){return el.closest("[data-tk-page]")}
function rerender(el){var h=host(el);if(!h)return;var p=window.cbToolPages[h.dataset.tkPage];if(p)p.render(h)}
document.addEventListener("click",function(e){
  var t=e.target.closest&&e.target.closest("[data-tk-guided],[data-tk-step],[data-tk-cook],[data-tk-open],[data-tk-nfilter],[data-tk-serv],[data-tk-account],[data-tk-kroger],[data-tk-membership]");
  if(!t)return;
  var d=t.dataset;
  if(d.tkGuided){guidedState={id:d.tkGuided,step:0};rerender(t);return}
  if(d.tkStep){guidedState.step=Math.max(0,guidedState.step+Number(d.tkStep));rerender(t);return}
  if(d.tkCook){if(typeof window.startCookingMode==="function")window.startCookingMode(d.tkCook);return}
  if(d.tkOpen){openRecipe(d.tkOpen);return}
  if(d.tkNfilter){nutritionState.filter=d.tkNfilter;rerender(t);return}
  if(d.tkServ){shopState.servings=Math.max(1,(shopState.servings||1)+Number(d.tkServ));rerender(t);return}
  if(d.tkAccount!==undefined){if(typeof window.openAccount==="function")window.openAccount();return}
  if(d.tkKroger!==undefined){if(typeof window.connectKroger==="function")window.connectKroger();return}
  if(d.tkMembership!==undefined){if(typeof window.openSubscription==="function")window.openSubscription();return}
});
document.addEventListener("click",function(e){
  var pick=e.target.closest&&e.target.closest("[data-tk-shop]");if(!pick)return;
  if(pick.classList.contains("cbTkPick")){shopState={id:pick.dataset.tkShop,servings:null};rerender(pick);return}
  var id=pick.dataset.tkShop,servings=shopState.servings;
  if(typeof window.selectRecipeAndShop!=="function")return;
  window.selectRecipeAndShop(id);
  var sel=$("servings");
  if(sel&&$("shop")&&$("shop").classList.contains("open")){
    var opt=Array.prototype.find.call(sel.options,function(o){return Number(o.value)===servings&&!o.disabled});
    if(opt){sel.value=opt.value;sel.dispatchEvent(new Event("change",{bubbles:true}))}
  }
});
document.addEventListener("change",function(e){
  if(e.target.matches&&e.target.matches("[data-tk-nsort]")){nutritionState.sort=e.target.value;rerender(e.target)}
});
var subsTimer=0;
document.addEventListener("input",function(e){
  if(!(e.target.matches&&e.target.matches("[data-tk-subsq]")))return;
  var input=e.target;subsState.q=input.value;clearTimeout(subsTimer);
  subsTimer=setTimeout(function(){var h=host(input);if(!h)return;renderSubstitutions(h);var again=h.querySelector("[data-tk-subsq]");if(again){again.focus();again.setSelectionRange(again.value.length,again.value.length)}},180);
});
})();
