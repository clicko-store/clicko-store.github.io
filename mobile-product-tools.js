/* CLICKO progressive product detail tools. No writes to inventory or orders. */
(function(){
'use strict';
const style=document.createElement('style');
style.textContent=`
.clicko-detail-inquiry{display:grid;justify-items:start;gap:6px;margin-top:12px}
.clicko-detail-inquiry button{min-height:44px;padding:8px 12px;border:1px solid #dce5ef;border-radius:9px;background:#fff;color:#19324c;font:inherit;font-size:13px;cursor:pointer}
.clicko-detail-inquiry .tool-feedback{font-size:12px;color:#315c80}
.clicko-detail-inquiry .tool-feedback:empty{display:none}
.clicko-detail-inquiry textarea{width:100%;min-height:72px;font:inherit}
.clicko-zoom-dialog{border:0;padding:0;max-width:96vw;max-height:94vh;background:#101820;border-radius:14px}
.clicko-zoom-dialog::backdrop{background:#000c}
.clicko-zoom-dialog img{display:block;max-width:94vw;max-height:85vh;object-fit:contain}
.clicko-zoom-dialog button{position:absolute;right:8px;top:8px;background:#fff;color:#111;border:0;border-radius:50%;height:40px;width:40px;font-size:22px;cursor:pointer}
#grid .clicko-new-tag{position:absolute;top:7px;right:7px;background:#087af1;color:white;font-size:10px;font-weight:800;border-radius:6px;padding:4px 7px;z-index:2}
#grid .pic{position:relative}
`;
document.head.append(style);
const zoom=document.createElement('dialog');zoom.className='clicko-zoom-dialog';zoom.setAttribute('aria-label','ขยายรูปสินค้า');
const zoomImg=document.createElement('img');zoomImg.alt='ภาพสินค้าขยาย';
const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','ปิดรูปภาพ');close.onclick=()=>zoom.close();
zoom.append(zoomImg,close);document.body.append(zoom);
zoom.addEventListener('click',e=>{if(e.target===zoom)zoom.close()});
function tools(){
 const dialog=document.getElementById('product-detail');
 if(!dialog?.open)return;
 const content=document.getElementById('detail-content'),visual=document.getElementById('detail-visual');
 if(!visual.dataset.clickoZoomBound){
  visual.dataset.clickoZoomBound='1';
  visual.addEventListener('click',e=>{const img=e.target.closest('img.clicko-main-photo');if(!img)return;zoomImg.src=img.currentSrc||img.src;zoomImg.alt=img.alt;zoom.showModal()});
  visual.style.cursor='zoom-in';
 }
 if(content.querySelector('.clicko-detail-inquiry'))return;
 const product=products.find(p=>String(p.id)===dialog.dataset.productSku);
 if(!product)return;
 const group=document.createElement('div');group.className='clicko-detail-inquiry';
 const copy=document.createElement('button');copy.type='button';copy.textContent='คัดลอกข้อความสอบถามสินค้านี้';
 const feedback=document.createElement('span');feedback.className='tool-feedback';feedback.setAttribute('role','status');
 const price=Number.isFinite(product.price)?product.price.toLocaleString('th-TH')+' บาท':'สอบถามราคา';
 const message='สวัสดีครับ สนใจสินค้า '+product.name+' (รหัส '+product.id+') ราคา '+price+' รบกวนเช็กสต็อกและรายละเอียดให้หน่อยครับ';
 copy.onclick=async()=>{
  try{
   await navigator.clipboard.writeText(message);
   feedback.textContent='คัดลอกแล้ว วางข้อความใน Messenger ได้เลยครับ';
  }catch(_){
   feedback.textContent='เลือกคัดลอกข้อความด้านล่างเพื่อส่งใน Messenger ครับ';
   let area=group.querySelector('textarea');
   if(!area){
    area=document.createElement('textarea');area.value=message;area.readOnly=true;
    area.setAttribute('aria-label','ข้อความสอบถามสินค้า');group.append(area);
   }
   area.focus();area.select();
  }
 };
 group.append(copy,feedback);content.append(group);
}
function badges(){
 if(typeof products==='undefined')return;
 const now=Date.now();
 document.querySelectorAll('#grid .pic[data-pid]').forEach(pic=>{
  if(pic.querySelector('.clicko-new-tag'))return;
  const p=products.find(x=>String(x.id)===pic.dataset.pid);
  if(!p||!p.created_at)return;
  const created=Date.parse(p.created_at);
  if(!Number.isFinite(created)||created>now||now-created>3*86400000)return;
  const badge=document.createElement('span');badge.className='clicko-new-tag';badge.textContent='NEW';pic.append(badge);
 });
}
let scheduled=false;
function update(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;tools();badges()})}
const begin=()=>{
 const dialog=document.getElementById('product-detail'),grid=document.getElementById('grid');
 if(dialog)new MutationObserver(update).observe(dialog,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
 if(grid)new MutationObserver(update).observe(grid,{childList:true});
 update();
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',begin,{once:true});else begin();
})();
