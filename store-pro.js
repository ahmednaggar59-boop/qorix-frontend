/* QORIX customer operations; requires matching backend. */
let proSettings={},proCurrency='USD',proWatchSeen=new Set();
const proJson=(path,body,method='POST')=>requestJSON(path,{method,headers:{'Content-Type':'application/json',...authHeaders()},body:JSON.stringify(body)});
async function proLoadSettings(){
 try{
 const r=await requestJSON('/store/settings');proSettings=r.settings;
 const banner=document.getElementById('proBanner');banner.textContent=proSettings.maintenance?'المتجر في الصيانة — يمكنك متابعة طلباتك':proSettings.announcement||'';banner.hidden=!banner.textContent;
 const currency=document.getElementById('proCurrency');currency.innerHTML='<option value="USD">USD ($)</option>'+[['AED','currencyAED'],['EGP','currencyEGP']].filter(([,key])=>proSettings[key]>0).map(([name])=>'<option value="'+name+'">'+name+'</option>').join('');
 proCurrency=[...currency.options].some(o=>o.value===readStore('qorix_display_currency','USD'))?readStore('qorix_display_currency','USD'):'USD';currency.value=proCurrency;
 }catch{}
}
function proCurrencyChange(v){proCurrency=v;saveStore('qorix_display_currency',v);updateCartUI();if(!productsLoading&&!productsFailed){renderHomeProducts();filterProducts();renderRecent()}if(detailProductId)paintProductDetails(detailProductId)}
function proEstimate(n){const rate=proCurrency==='AED'?proSettings.currencyAED:proCurrency==='EGP'?proSettings.currencyEGP:0;return rate>0?'≈ '+Number(n*rate).toLocaleString('en-US',{maximumFractionDigits:2})+' '+proCurrency:''}
async function proQuote(){
 const code=document.getElementById('proCoupon').value.trim(),out=document.getElementById('proQuoteResult');
 if(!cart.length)return;out.textContent='جاري التحقق...';
 try{const quote=await proJson('/store/quote',{items:cart.map(i=>({id:i.id||i._id||i.productId,qty:i.qty})),couponCode:code||null});
 out.textContent='الخصم: '+formatMoney(quote.discount)+' — الإجمالي: '+formatMoney(quote.total)+' '+proEstimate(quote.total);
 document.getElementById('checkoutTotal').textContent=formatMoney(quote.total);
 }catch(e){out.textContent=e.message;document.getElementById('checkoutTotal').textContent=formatMoney(cart.reduce((s,i)=>s+Number(i.price)*Number(i.qty),0))}
}
async function proForgot(){
 const email=document.querySelector('#loginForm input[name=email]').value.trim();
 if(!email){showToast('أدخل بريد حسابك أولاً','error');return}
 try{const r=await proJson('/auth/forgot',{email});showToast(r.message)}catch(e){showToast(e.message,'error')}
}
function proNeedCustomer(){if(getToken())return true;openModal('authModal');showToast('سجل الدخول أولاً');return false}
function proOpenPanel(title){const panel=document.getElementById('proPanel');panel.querySelector('h2').textContent=title;const body=document.getElementById('proPanelBody');body.innerHTML='<p>جاري التحميل...</p>';openModal('proPanel');return body}
async function proSupport(){
 if(!proNeedCustomer())return;const body=proOpenPanel('مركز الدعم');
 try{const {tickets}=await requestJSON('/store/tickets',{headers:authHeaders()});
 body.innerHTML='<form class="pro-form" onsubmit="proNewTicket(event)"><label>عنوان المشكلة أو مواصفات الحساب المطلوب<input name="subject" maxlength="160" required></label><label>رقم الطلب (اختياري)<input name="reference" maxlength="80"></label><label>التفاصيل — لا ترسل كلمات المرور<textarea name="message" maxlength="2000" required></textarea></label><button class="store-action primary">إرسال تذكرة</button></form><h3>تذاكري</h3>'+tickets.map(t=>'<article class="pro-card"><strong>'+esc(t.subject)+'</strong> · '+esc(({open:'مفتوحة',answered:'تم الرد',closed:'مغلقة'})[t.status])+'<div>'+t.messages.map(m=>'<p><b>'+esc(m.by==='support'?'الدعم':'أنت')+':</b> '+esc(m.text)+'</p>').join('')+'</div>'+(t.status!=='closed'?'<form class="pro-form" onsubmit="proReply(event,\''+esc(t._id)+'\')"><input name="message" maxlength="2000" required placeholder="رد جديد"><button class="store-action">إرسال</button></form>':'')+'</article>').join('');
 }catch(e){body.textContent=e.message}
}
async function proNewTicket(e){e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true;try{await proJson('/store/tickets',Object.fromEntries(new FormData(f)));await proSupport()}catch(err){showToast(err.message,'error')}finally{b.disabled=false}}
async function proReply(e,id){e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await proJson('/store/tickets/'+id+'/reply',{message:e.target.message.value});await proSupport()}catch(err){showToast(err.message,'error')}finally{b.disabled=false}}
async function proWatches(){
 if(!proNeedCustomer())return;const body=proOpenPanel('متابعة التوفر');
 try{const {watches}=await requestJSON('/store/watches',{headers:authHeaders()});body.innerHTML=watches.map(w=>'<article class="pro-card"><b>'+esc(w.name)+'</b><p>'+esc(w.available?'متوفر الآن':'غير متوفر')+'</p><button class="store-action" onclick="proWatch(\''+esc(w.product)+'\',false,true)">إيقاف المتابعة</button></article>').join('')||'<p>لا توجد حسابات تتابعها.</p>'}catch(e){body.textContent=e.message}
}
async function proWatch(id,enabled=true,reload=false){if(!proNeedCustomer())return;try{await proJson('/store/watches/'+id,{enabled},'PUT');showToast(enabled?'تمت المتابعة. سيظهر تنبيه أثناء فتح الموقع عند التوفر.':'تم إيقاف المتابعة');if(reload)proWatches()}catch(e){showToast(e.message,'error')}}
async function proPollWatches(){if(!getToken()||document.hidden)return;try{const {watches}=await requestJSON('/store/watches',{headers:authHeaders()});const available=new Set(watches.filter(w=>w.available).map(w=>w.product));for(const w of watches)if(w.available&&!proWatchSeen.has(w.product))showToast(w.name+' — متوفر الآن');proWatchSeen=available}catch{}}
async function proProductDetails(id){
 const section=document.createElement('section');section.className='pro-card';section.innerHTML='<h3>تقييمات المشترين</h3><p>جاري التحميل...</p><button type="button" class="store-action" onclick="proWatch(\''+esc(id)+'\')">تابع توفر الحساب</button>';document.getElementById('productDetailContent').append(section);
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
window.addEventListener('load',()=>{proLoadSettings();setInterval(proPollWatches,45000);});
