/* QORIX customer operations; requires matching backend. */
let proSettings={},proCurrency='USD',proWatchSeen=new Set();
const proJson=(path,body,method='POST')=>requestJSON(path,{method,headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify(body)});
const proCurrencies={USD:'دولار أمريكي • USD',JOD:'دينار أردني • JOD',SAR:'ريال سعودي • SAR',AED:'درهم إماراتي • AED',EGP:'جنيه مصري • EGP'};
const proRateDefaults={JOD:0.709,SAR:3.75,AED:3.6725};
function proRate(code){if(code==='USD')return 1;const value=Number(proSettings['currency'+code]);return Number.isFinite(value)&&value>0?value:proRateDefaults[code]||0}
function proSyncCurrency(){
 const codes=Object.keys(proCurrencies).filter(c=>proRate(c)>0);
 if(!codes.includes(proCurrency))proCurrency='USD';
 for(const id of ['proCurrency','proCurrencyTop','proCurrencyAccount']){
 const el=document.getElementById(id);if(!el)continue;
 el.innerHTML=codes.map(c=>'<option value="'+c+'">'+proCurrencies[c]+'</option>').join('');el.value=proCurrency;
 }
}
async function proLoadSettings(){
 const desired=readStore('qorix_display_currency','USD');proCurrency=desired;proSyncCurrency();
 if(proRate(desired))proCurrencyChange(desired);
 try{
 const r=await requestJSON('/store/settings');proSettings=r.settings||{};
 const banner=document.getElementById('proBanner');banner.textContent=proSettings.maintenance?'المتجر في الصيانة — يمكنك متابعة طلباتك':proSettings.announcement||'';banner.hidden=!banner.textContent;
 proCurrency=desired==='EGP'&&proCurrency==='USD'&&proRate(desired)>0?desired:proCurrency;proSyncCurrency();proCurrencyChange(proCurrency);
 }catch{}
}
function proCurrencyChange(v){
 proCurrency=proRate(v)>0&&Object.hasOwn(proCurrencies,v)?v:'USD';saveStore('qorix_display_currency',proCurrency);proSyncCurrency();
 uxSyncCurrencyFilters();updateCartUI();if(!productsLoading&&!productsFailed){renderHomeProducts();filterProducts();renderRecent()}if(detailProductId&&allProducts.some(p=>p._id===detailProductId&&!p.coverOnly)){const el=document.getElementById("productDetailContent"),top=el.scrollTop;paintProductDetails(detailProductId);el.scrollTop=top;}
}
function proEstimate(n){const rate=proRate(proCurrency);return proCurrency!=='USD'&&rate>0&&Number.isFinite(Number(n))?'≈ '+Number(n*rate).toLocaleString('en-US',{maximumFractionDigits:proCurrency==='JOD'?3:2})+' '+proCurrency:''}
function proDisplayTotal(n){return [formatMoney(n),proEstimate(n)].filter(Boolean).join(' · ')}
let proQuoteState=null;
function proQuoteKey(){return JSON.stringify([document.getElementById('proCoupon')?.value.trim()||'',cart.map(i=>[i.id||i._id||i.productId,i.qty,i.price])])}
function proCheckoutTotal(total){return proDisplayTotal(proQuoteState?.key===proQuoteKey()?proQuoteState.total:total)}
function proInvalidateQuote(){proQuoteState=null;document.getElementById('proQuoteResult').textContent='اضغط تحقق لتحديث السعر';updateCartUI()}
async function proQuote(){
 const code=document.getElementById('proCoupon').value.trim(),out=document.getElementById('proQuoteResult');
 if(!cart.length)return;const key=proQuoteKey();proQuoteState=null;out.textContent='جاري التحقق...';
 try{const quote=await proJson('/store/quote',{items:cart.map(i=>({id:i.id||i._id||i.productId,qty:i.qty})),couponCode:code||null});
 if(key!==proQuoteKey())return;proQuoteState={key,total:quote.total};
 out.textContent='الخصم: '+formatMoney(quote.discount)+' — الإجمالي: '+formatMoney(quote.total)+' '+proEstimate(quote.total);
 document.getElementById('checkoutTotal').textContent=proDisplayTotal(quote.total);
 }catch(e){if(key!==proQuoteKey())return;proQuoteState=null;out.textContent=e.message;document.getElementById('checkoutTotal').textContent=proDisplayTotal(cart.reduce((s,i)=>s+Number(i.price)*Number(i.qty),0))}
}
async function proForgot(){
 const email=document.querySelector('#loginForm input[name=email]').value.trim();
 if(!email){showToast('أدخل بريد حسابك أولاً','error');return}
 try{const r=await proJson('/auth/forgot',{email});showToast(r.message)}catch(e){showToast(e.message,'error')}
}
function proNeedCustomer(){if(getToken())return true;openModal('authModal');showToast('سجل الدخول أولاً');return false}
function proOpenPanel(title){const panel=document.getElementById('proPanel');panel.querySelector('h2').textContent=title;const body=document.getElementById('proPanelBody');body.innerHTML='<p>جاري التحميل...</p>';openModal('proPanel');return body}
function proSupport(){setStoreView('support')}
async function proRenderSupport(){
 const body=document.getElementById('proSupportBody'),token=getToken();
 if(!token){body.innerHTML=proGuest('سجل الدخول لإرسال تذكرة ومتابعة الردود.');return}
 body.textContent='جاري تحميل تذاكرك...';
 try{const {tickets}=await requestJSON('/store/tickets',{headers:authHeaders()});if(token!==getToken())return;
 body.innerHTML='<form class="pro-form" onsubmit="proNewTicket(event)"><label>عنوان المشكلة أو مواصفات الحساب المطلوب<input name="subject" maxlength="160" required></label><label>رقم الطلب (اختياري)<input name="reference" maxlength="80"></label><label>التفاصيل — لا ترسل كلمات المرور<textarea name="message" maxlength="2000" required></textarea></label><button class="store-action primary">إرسال تذكرة</button></form><h3>تذاكري</h3>'+tickets.map(t=>'<article class="pro-card"><strong>'+esc(t.subject)+'</strong> · '+esc(({open:'مفتوحة',answered:'تم الرد',closed:'مغلقة'})[t.status])+'<div>'+t.messages.map(m=>'<p><b>'+esc(m.by==='support'?'الدعم':'أنت')+':</b> '+esc(m.text)+'</p>').join('')+'</div>'+(t.status!=='closed'?'<form class="pro-form" onsubmit="proReply(event,\''+esc(t._id)+'\')"><input name="message" maxlength="2000" required placeholder="رد جديد"><button class="store-action">إرسال</button></form>':'')+'</article>').join('');
 }catch(e){if(token===getToken())body.textContent=e.message}
}
async function proNewTicket(e){e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{await proJson('/store/tickets',Object.fromEntries(new FormData(f)));await proRenderSupport();proPollNotifications()}catch(err){showToast(err.message,'error')}finally{b.disabled=false}}
async function proReply(e,id){e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await proJson('/store/tickets/'+id+'/reply',{message:e.target.message.value});await proRenderSupport();proPollNotifications()}catch(err){showToast(err.message,'error')}finally{b.disabled=false}}
async function proWatches(){
 if(!proNeedCustomer())return;const body=proOpenPanel('متابعة التوفر');
 try{const {watches}=await requestJSON('/store/watches',{headers:authHeaders()});body.innerHTML=watches.map(w=>'<article class="pro-card"><b>'+esc(w.name)+'</b><p>'+esc(w.available?'متوفر الآن':'غير متوفر')+'</p><button class="store-action" onclick="proWatch(\''+esc(w.product)+'\',false,true)">إيقاف المتابعة</button></article>').join('')||'<p>لا توجد حسابات تتابعها.</p>'}catch(e){body.textContent=e.message}
}
async function proWatch(id,enabled=true,reload=false){if(!proNeedCustomer())return;try{await proJson('/store/watches/'+id,{enabled},'PUT');showToast(enabled?'تمت المتابعة. سيظهر تنبيه أثناء فتح الموقع عند التوفر.':'تم إيقاف المتابعة');if(reload)proWatches()}catch(e){showToast(e.message,'error')}}
async function proPollWatches(){if(!getToken()||document.hidden)return;try{const {watches}=await requestJSON('/store/watches',{headers:authHeaders()});const available=new Set(watches.filter(w=>w.available).map(w=>w.product));for(const w of watches)if(w.available&&!proWatchSeen.has(w.product))showToast(w.name+' — متوفر الآن');proWatchSeen=available}catch{}}
async function proProductDetails(id){
 const section=document.createElement('section');section.className='pro-card';const available=Number(allProducts.find(p=>p._id===id)?.stock)>0;section.innerHTML='<h3>تقييمات المشترين</h3><p>جاري التحميل...</p>'+(available?'':'<button type="button" class="store-action" onclick="closeModal(\'productDetailModal\');proWatch(\''+esc(id)+'\')">تابع توفر الحساب</button>');document.getElementById('productDetailContent').append(section);
 try{const {reviews}=await requestJSON('/store/reviews/'+id);if(!section.isConnected)return;section.querySelector('p').outerHTML=reviews.length?reviews.map(r=>'<p><strong>'+r.rating+'/5</strong> · '+esc(r.text||'تقييم موثّق')+'</p>').join(''):'<p>لا توجد تقييمات معتمدة بعد.</p>'}catch{if(section.isConnected)section.querySelector('p').textContent='تعذر تحميل التقييمات'}
}
async function proOrderDetails(ref,review=false){
 if(!proNeedCustomer())return;const body=proOpenPanel(review?'تقييم مشترياتك':'ملخص الطلب');
 try{const r=await requestJSON('/orders/'+encodeURIComponent(ref),{headers:authHeaders()}),o=r.order;if(!o||!o.items?.length)throw Error('تفاصيل هذا الطلب متاحة لصاحب الحساب المسجل فقط.');
 const summary='<div class="pro-card"><h3>QORIX — ملخص طلب وليس إثبات دفع</h3><p>'+esc(o.orderId)+'</p><p>'+esc(statusLabels[o.status]||o.status)+'</p>'+o.items.map(i=>'<p>'+esc(i.name)+' × '+esc(i.qty)+' — '+formatMoney(i.price*i.qty)+'</p>').join('')+'<p>الخصم: '+formatMoney(o.discount||0)+'</p><strong>الإجمالي: '+formatMoney(o.total)+'</strong></div>';
 body.innerHTML=summary+(review&&o.status==='completed'?'<form class="pro-form" onsubmit="proSendReview(event,\''+esc(ref)+'\')"><label>الحساب<select name="product">'+o.items.map(i=>'<option value="'+esc(i.productId)+'">'+esc(i.name)+'</option>').join('')+'</select></label><label>التقييم<select name="rating">'+[5,4,3,2,1].map(n=>'<option>'+n+'</option>').join('')+'</select></label><textarea name="text" maxlength="500" placeholder="تجربتك مع الحساب"></textarea><button class="store-action primary">إرسال للمراجعة</button></form>':'<button class="store-action" onclick="window.print()">طباعة الملخص</button>');
 }catch(e){body.textContent=e.message}
}
async function proSendReview(e,reference){e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{await proJson('/store/reviews',{reference,product:f.product.value,rating:Number(f.rating.value),text:f.text.value});showToast('تم إرسال التقييم للمراجعة');closeModal('proPanel')}catch(e){showToast(e.message,'error')}finally{b.disabled=false}}


function proGuest(message){return '<p>'+esc(message)+'</p><div class="hub-actions"><button class="store-action primary" onclick="openModal(\'authModal\')">دخول / إنشاء حساب</button><button class="store-action" onclick="showContact()">تواصل معنا</button></div>'}
function proAccount(){setStoreView('account')}
function proRenderAccount(){
 const body=document.getElementById('proAccountBody');
 if(!getToken()||!currentUser){body.innerHTML=proGuest('سجل الدخول للوصول إلى حسابك وطلباتك.');return}
 body.innerHTML='<h2>أهلاً، '+esc(currentUser.name||'')+'</h2><p dir="auto">'+esc(currentUser.email||'')+'</p><div class="hub-account-grid">'+[
 ['showStatusPage()','receipt','طلباتي الحالية'],['showStatusPage(true,true)','history','الطلبات المنتهية'],['proSupport()','headset','تذاكر الدعم'],['proNotifications()','bell','الإشعارات'],['proWatches()','eye','متابعة التوفر'],['showFavorites()','heart','المفضلة'],['showSettings()','cog','الإعدادات'],['logoutCustomer()','sign-out-alt','تسجيل الخروج']
 ].map(([fn,icon,label])=>'<button type="button" class="store-action" onclick="'+fn+'"><i class="fas fa-'+icon+'"></i> '+label+'</button>').join('')+'</div>';proSyncCurrency();
}
async function proLoadReviews(){
 const body=document.getElementById('proHomeReviews');
 try{const {reviews}=await requestJSON('/store/reviews/latest');body.innerHTML=reviews.length?reviews.map(r=>'<article class="pro-card"><div class="hub-stars" aria-label="'+esc(r.rating)+' من 5">'+('★'.repeat(Math.round(Math.max(0,Math.min(5,Number(r.rating)||0)))))+'</div><strong>'+esc(r.productName)+'</strong><p>'+esc(r.text||'تقييم بدون تعليق')+'</p><small>شراء موثّق</small></article>').join(''):'<p>لا توجد تقييمات معتمدة بعد. يمكنك تقييم مشترياتك المسلّمة.</p>';}catch{body.textContent='تعذر تحميل التقييمات حالياً.'}
}
let proEvents=[],proNotificationError='',proNotificationToken=null,proNotificationPending=null;
function proReadKey(){return 'qorix_notification_read_'+String(currentUser?._id||currentUser?.id||currentUser?.email||'guest')}
function proReadSet(){const stored=readStore(proReadKey(),[]);return new Set(Array.isArray(stored)?stored:[])}
function proUpdateBadge(){const badge=document.getElementById('proUnread'),read=proReadSet(),count=proEvents.filter(e=>!read.has(e.key)).length;badge.hidden=!count;badge.textContent=String(count)}
function proMarkRead(){if(!getToken()||!currentUser)return;const read=proReadSet();for(const e of proEvents)read.add(e.key);saveStore(proReadKey(),[...read].slice(-300));proUpdateBadge();proPaintNotifications()}
function proNotifications(){setStoreView('notifications')}
function proRenderNotifications(){proPaintNotifications();proPollNotifications()}
function proPaintNotifications(){
 const body=document.getElementById('proNotificationsBody');
 if(!getToken()||!currentUser){body.innerHTML=proGuest('سجل الدخول لعرض آخر تحديثات حسابك.');return}
 const read=proReadSet();
 body.innerHTML=(proNotificationError?'<p role="status">'+esc(proNotificationError)+'</p>':'')+(proEvents.length?proEvents.map(e=>{
 const label=e.type==='ticket'?'تذكرة الدعم':e.type==='watch'?'حساب متوفر':e.type==='sell'?'طلب بيع':'طلب شراء';
 const status=e.type==='ticket'?({open:'مفتوحة',answered:'تم الرد',closed:'مغلقة'})[e.status]:e.type==='watch'?'متوفر الآن':statusLabels[e.status]||e.status;
 const action=e.type==='ticket'?'proSupport()':e.type==='watch'?'proWatches()':['completed','delivered','cancelled','rejected'].includes(e.status)?'showStatusPage(true,true)':'showStatusPage()';
 const date=e.at?new Date(e.at).toLocaleString('ar'):'';
 return '<article class="pro-card hub-notice '+(read.has(e.key)?'':'unread')+'"><strong>'+label+' — '+esc(status||'')+'</strong><p>'+esc(e.subject||e.reference||'')+'</p><small>'+esc(date)+'</small><button class="store-action" onclick="proMarkOne('+proEvents.indexOf(e)+');'+action+'">عرض التفاصيل</button></article>';
 }).join(''):!proNotificationError?'<p>لا توجد تحديثات حالياً.</p>':'');
}
function proMarkOne(index){const e=proEvents[index];if(!e||!getToken())return;const read=proReadSet();read.add(e.key);saveStore(proReadKey(),[...read].slice(-300));proUpdateBadge()}
async function proPollNotifications(){
 const token=getToken();if(!token||!currentUser||document.hidden||proNotificationPending===token)return;
 proNotificationPending=token;
 try{const {events}=await requestJSON('/store/notifications',{headers:authHeaders(),cache:'no-store'});if(token!==getToken())return;proEvents=Array.isArray(events)?events:[];proNotificationError='';}
 catch{if(token!==getToken())return;proNotificationError='تعذر تحديث الإشعارات. حاول مرة أخرى.'}
 finally{if(proNotificationPending===token)proNotificationPending=null;}
 if(token===getToken()){proUpdateBadge();if(!document.getElementById('notificationsView').hidden)proPaintNotifications()}
}
function proAuthChanged(){
 const token=getToken();
 if(token!==proNotificationToken){proNotificationToken=token;proEvents=[];proNotificationError='';document.getElementById('proSupportBody').textContent='';document.getElementById('proNotificationsBody').textContent='';document.getElementById('proAccountBody').textContent='';proUpdateBadge();}
 if(!document.getElementById('accountView').hidden)proRenderAccount();
 if(!document.getElementById('supportView').hidden)proRenderSupport();
 if(!document.getElementById('notificationsView').hidden)proPaintNotifications();
 if(token)proPollNotifications();
}
window.addEventListener('load',()=>{proLoadSettings();proLoadReviews();proPollNotifications();setInterval(proPollNotifications,45000);});
