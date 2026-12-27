'use strict';
const ENABLE_SPOT_LOOKUP = false; // Enable after configuring spot-name.
const $=id=>document.getElementById(id), demo=!SERVER&&!PUBLIC_KEY, app=$('app');
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
let en=localStorage.tideLang==='en', t=(a,b)=>en?b:a, session=JSON.parse(localStorage.tideSession||'null'), rows=[], urls=[], loaded=false, refreshing;
const say=x=>$('msg').textContent=x;
function remember(s){session=s; if(s)localStorage.tideSession=JSON.stringify(s);else localStorage.removeItem('tideSession')}
async function auth(path,data){
 const r=await fetch(SERVER+'/auth/v1/token?grant_type='+path,{method:'POST',headers:{apikey:PUBLIC_KEY,'Content-Type':'application/json'},body:JSON.stringify(data)});
 if(!r.ok)throw Error(t('登录失败或已过期，请检查账号和密码。','Sign-in failed or expired. Check credentials.'));
 const s=await r.json();remember({access_token:s.access_token,refresh_token:s.refresh_token,until:Date.now()+s.expires_in*1000});
}
async function api(path,method='GET',body){
 if(!session)throw Error(t('请重新登录','Sign in again'));
 if(session.until<Date.now()+60000){
 refreshing??=auth('refresh_token',{refresh_token:session.refresh_token}).finally(()=>refreshing=null);
 await refreshing;
 }
 const r=await fetch(SERVER+path,{method,headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+session.access_token,'Content-Type':body instanceof Blob?'image/jpeg':'application/json'},body,cache:'no-store'});
 if(!r.ok)throw Error(t('请求未完成，请检查权限或网络。','Check permissions or connection. ')+r.status);
 return r;
}
function reset(){urls.forEach(url=>URL.revokeObjectURL(url));urls=[];say('');scrollTo(0,0)}
function url(b){let u=URL.createObjectURL(b);urls.push(u);return u}
$('lang').onclick=()=>{if($('entry')&&!confirm(t('切换语言会放弃本次未保存的记录，继续吗？','Discard this draft and switch languages?')))return;localStorage.tideLang=en?'zh':'en';location.reload()};
$('out').onclick=async()=>{let token=session?.access_token;remember(null);app.replaceChildren();reset();if(token)try{await fetch(SERVER+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(4000)})}catch{}location.reload()};
$('lang').textContent=en?'简体中文':'English';document.documentElement.lang=en?'en':'zh-CN';
$('out').textContent=t('退出','Sign out');
if(demo){$('notice').hidden=false;$('notice').textContent=t('本机演示 · 不上传，刷新即清空。请勿用于正式记录。','Preview only · Nothing uploaded. Reload clears entries.')}
function login(){
 app.innerHTML='<section style="max-width:425px;margin-top:8vh"><small>TIDE　/　PRIVATE</small><h1>'+t('私人钓鱼日志','Fishing journal')+'</h1><form id="signin"><label>'+t('邮箱','Email')+'<input type="email" id="email" autocomplete="username" required></label><label>'+t('密码','Password')+'<input type="password" autocomplete="current-password" id="pass" required></label><button class="primary">'+t('登录','Sign in')+'</button></form><p style="margin-top:18px">'+t('仅限本人使用。请在私人设备上保持登录。','Owner only. Use a private device to stay signed in.')+'</p></section>';
 $('signin').onsubmit=async e=>{e.preventDefault();try{await auth('password',{email:$('email').value.trim(),password:$('pass').value});home()}catch(err){say(err.message)}};
}
let page=0;
async function home(){
 reset();$('out').hidden=demo;app.textContent=t('读取中…','Loading…');
 try{
 if(!demo)rows=await(await api('/rest/v1/catches?select=*&order=caught.desc,id.desc&limit=12&offset='+page*12)).json();
 app.innerHTML='<div class="row" style="justify-content:space-between;margin-bottom:24px"><h1 style="margin:0">'+t('钓鱼日志','Fishing journal')+'</h1><button class="primary" id="add">＋ '+t('记录鱼获','New catch')+'</button></div><div class="cards" id="cards"></div><div class="row" id="pages" style="margin-top:22px"></div>';
 $('add').onclick=entry;
 if(!demo){const refresh=document.createElement('button');refresh.textContent=t('刷新同步','Refresh');refresh.onclick=()=>{page=0;home()};$('add').before(refresh)}
 if(!rows.length)$('cards').innerHTML='<section style="width:100%"><h2>'+t('还没有记录','No catches here')+'</h2><p>'+t('添加一张照片，记下鱼种、时间和钓点。','Start with a photo, species, time and spot.')+'</p></section>';
 for(const r of rows){
 let card=document.createElement('article'),d=r.details;
 card.innerHTML='<img alt="'+esc(r.species)+'"><div><small>'+esc(r.caught.replace('T',' ').slice(0,16))+' · '+esc(r.zone)+'</small><h2>'+esc(r.species)+'</h2><p>'+esc(r.spot)+'\n'+esc(r.lat)+', '+esc(r.lon)+' · '+(r.crs==='gaode'?'GCJ-02':'WGS84')+'</p><button>'+t('在高德查看','View on Amap')+'</button><details><summary>'+t('详情 · 已锁定','Details · Locked')+'</summary>'+fields().map(([k,label])=>d[k]?esc(label)+'　'+esc(d[k])+'\n':'').join('')+'<small>'+t('上传时间 ','Uploaded ')+esc(new Date(r.uploaded).toLocaleString())+'</small></details></div>';
 $('cards').append(card);
 card.querySelector('button').onclick=()=>{if(confirm(t('将此坐标发送给高德地图？','Share these coordinates with Amap?')))window.open('https://uri.amap.com/marker?position='+Number(r.lon)+','+Number(r.lat)+'&name=Tide&coordinate='+(r.crs==='gaode'?'gaode':'wgs84')+'&callnative=0','_blank','noopener,noreferrer')};
 const panel=card.querySelector('details');
 if(d.spotNotes||d.scene||d.accuracy!=null){
 const note=document.createElement('p');note.textContent=t('钓点备注 · ','Spot notes · ')+(d.spotNotes||'')+(d.accuracy!=null?'   GPS ± '+d.accuracy+' m':'');panel.append(note);
 if(d.scene){
 const photo=document.createElement('img');photo.alt=t('钓点环境照','Spot photo');panel.append(photo);
 if(demo)photo.src=url(r.sceneBlob);
 else panel.addEventListener('toggle',async()=>{if(!panel.open||photo.hasAttribute('src'))return;
 try{const b=await(await api('/storage/v1/object/authenticated/catches/'+r.id+'-spot.jpg')).blob();if(card.isConnected)photo.src=url(b)}
 catch{photo.replaceWith(t('环境照加载失败，请刷新','Reload to retry spot photo'))}})
 }}
 let img=card.querySelector('img');
 if(demo)img.src=url(r.blob);
 else api('/storage/v1/object/authenticated/catches/'+r.id+'.jpg').then(x=>x.blob()).then(b=>{if(card.isConnected)img.src=url(b)}).catch(()=>{if(card.isConnected)img.replaceWith(t('照片加载失败，请刷新','Photo unavailable. Reload to retry.'))});
 }
 if(!demo)for(const step of [-1,1])if(step<0?page>0:rows.length===12){let b=document.createElement('button');b.textContent=step<0?t('上一页','Previous'):t('下一页','Next');b.onclick=()=>{page+=step;home()};$('pages').append(b)}
 }catch(e){app.textContent='';say(e.message)}
}
function fields(){return [['weight',t('重量 (kg)','Weight (kg)')],['length',t('长度 (cm)','Length (cm)')],['depth',t('水深 (m)','Depth (m)')],['method',t('钓法','Method')],['lure',t('假饵','Lure')],['reel',t('渔轮','Reel')],['notes',t('备注','Notes')]]}
function localTime(d){return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
function input(k,label,attr=''){return '<label>'+label+'<input id="'+k+'" '+attr+'></label>'}
async function jpeg(file){
 let im=new Image();im.src=url(file);await im.decode();
 let canvas=document.createElement('canvas'),s=Math.min(1,1600/Math.max(im.width,im.height));
 canvas.width=Math.round(im.width*s);canvas.height=Math.round(im.height*s);
 canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
 for(const q of [.82,.65,.45]){const blob=await new Promise(done=>canvas.toBlob(done,'image/jpeg',q));if(blob&&blob.size<=2097152)return blob}
 throw Error('JPEG');
}
// Read only the JPEG EXIF fields used in the form. Missing tags are optional.
function metadata(buf){
 const v=new DataView(buf),out={};
 try{
 if(v.getUint16(0)!==0xffd8)return out;
 for(let p=2;p+10<v.byteLength;){
 const end=p+2+v.getUint16(p+2);if(end<=p+3||v.getUint16(p)===0xffda)break;
 if(v.getUint16(p)===0xffe1&&v.getUint32(p+4)===0x45786966){
 const base=p+10,le=v.getUint16(base)===0x4949,u=i=>v.getUint16(base+i,le),n=i=>v.getUint32(base+i,le);
 function tags(i){let m={};if(i)for(let j=0;j<Math.min(u(i),512);j++){let at=i+2+j*12;m[u(at)]=at+8}return m}
 const root=tags(n(4)),ex=tags(root[34665]&&n(root[34665])),gps=tags(root[34853]&&n(root[34853]));
 if(ex[36867]){let date=new TextDecoder().decode(new Uint8Array(buf,base+n(ex[36867]),16));if(/^\d{4}:\d\d:\d\d \d\d:\d\d$/.test(date))out.time=date.replace(':','-').replace(':','-').replace(' ','T')}
 function coord(k){const pos=n(gps[k]),sign=String.fromCharCode(v.getUint8(base+gps[k-1]));if(!'NSEW'.includes(sign))throw Error();return ('SW'.includes(sign)?-1:1)*[0,8,16].reduce((s,i,j)=>s+n(pos+i)/n(pos+i+4)/60**j,0)}
 if(gps[1]&&gps[2]&&gps[3]&&gps[4]){let a=coord(2),b=coord(4);if(Math.abs(a)<=90&&Math.abs(b)<=180)out.coords=[a,b]}
 break}
 p=end;
 }
 }catch{}return out;
}
function entry(){
 reset();
 const zone=Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Shanghai';
 app.innerHTML='<section><button id="cancel">‹ '+t('返回','Back')+'</button><h1>'+t('记录鱼获','New catch')+'</h1><form id="entry"><img id="preview" alt=""><label>'+t('鱼获照片','Catch photo')+'<input type="file" required accept="image/*" id="file"></label><p id="hint"></p>'+input('species',t('鱼种','Species'),'required maxlength="100" pattern=".*\\S.*"')+input('caught',t('钓获当地时间','Local catch time'),'type="datetime-local" required')+input('zone',t('时区 · 补录时请核对','Time zone · Check for earlier trips'),'required')+'<hr><h2>'+t('钓点','Fishing spot')+'</h2>'+input('spot',t('钓点名称 · 可修改','Spot name · editable'))+'<div class="row"><button type="button" id="gps">'+t((ENABLE_SPOT_LOOKUP?'获取本设备位置及名称':'获取本设备位置'),(ENABLE_SPOT_LOOKUP?'Locate & name this spot':'Locate this device'))+'</button><a target="_blank" rel="noreferrer" href="https://lbs.amap.com/tools/picker">'+t('高德选点 ↗','Amap picker ↗')+'</a></div><p id="privacyHint">'+t(''+(ENABLE_SPOT_LOOKUP?'正式版定位时将坐标发送至高德查询附近地址。':'请手动填写钓点名称。')+'环境照不参与定位。',''+(ENABLE_SPOT_LOOKUP?'Location lookup shares coordinates with Amap.':'Enter the spot name manually.')+' The spot photo does not change GPS.')+'</p><p id="accuracy" aria-live="polite">'+t('高德拾取器显示经度在前，请分别填入。','Amap shows longitude first. Copy both values below.')+'</p><div class="grid">'+input('lon',t('经度','Longitude'),'required type="number" step="any" min="-180" max="180"')+input('lat',t('纬度','Latitude'),'required type="number" step="any" min="-90" max="90"')+'</div><select id="crs" aria-label="Coordinates"><option value="wgs84">GPS · WGS84</option><option value="gaode">'+t('高德','Amap')+' · GCJ-02</option></select><button id="lookup" style="'+(ENABLE_SPOT_LOOKUP?'':'display:none')+'" type="button">'+t('按坐标查名称','Look up address')+'</button><p id="placeStatus" aria-live="polite"></p><img id="scenePreview" alt=""><label>'+t('钓点环境照（可选）','Spot photo (optional)')+'<input type="file" id="scene" accept="image/*"></label><button type="button" id="clearScene">'+t('移除环境照','Remove spot photo')+'</button><p id="sceneStatus"></p><label>'+t('钓点备注','Spot notes')+'<textarea rows="3" id="spotNotes" placeholder="'+t('例如：从防波堤入口往东走，第二个台阶下竿','E.g. second step east of the breakwater entrance')+'"></textarea></label><hr><details><summary>'+t('更多细节（可选）','More details (optional)')+'</summary><div class="grid">'+fields().slice(0,-1).map(([k,l],i)=>input(k,l,i<3?'type="number" step="any" min="0"':'')).join('')+'</div><label>'+t('备注','Notes')+'<textarea id="notes"></textarea></label></details><p>'+t('保存后仅可查看，不能修改或删除。','Read-only after saving. No edits or deletion.')+'</p><button class="primary" id="save" disabled>'+t('核对记录','Review catch')+'</button></form></section>';
 $('cancel').onclick=home;$('caught').value=localTime(new Date());$('zone').value=zone;
 let sceneBlob,sceneRev=0,sceneBusy=false,sceneSent=false,autoName='',precision=null;
 let blob,rev=0,geo=0,record,id,uploaded=false;
 function setpos(a,b){$('lat').value=a.toFixed(6);$('lon').value=b.toFixed(6);$('crs').value='wgs84'}
 const ready=()=>{$('save').disabled=!blob||sceneBusy};
 function resetScene(){
 sceneRev++;sceneBlob=null;sceneBusy=false;$('scenePreview').removeAttribute('src');$('sceneStatus').textContent='';ready()
 }
 $('clearScene').onclick=()=>{resetScene();$('scene').value=''};
 $('scene').onchange=async e=>{
 resetScene();const file=e.target.files[0],v=sceneRev;if(!file)return;
 sceneBusy=true;ready();$('sceneStatus').textContent=t('处理环境照中…','Preparing spot photo…');
 try{const b=await jpeg(file);if(v!==sceneRev||!e.target.isConnected)return;
 sceneBlob=b;$('scenePreview').src=url(b);$('sceneStatus').textContent=''}
 catch{if(v===sceneRev&&e.target.isConnected){$('sceneStatus').textContent=t('无法读取，请换一张照片或移除。','Choose another image or remove it.');return}}
 if(v===sceneRev&&e.target.isConnected){sceneBusy=false;ready()}
 };
 function clearAuto(){if(autoName&&$('spot').value===autoName)$('spot').value='';autoName='';$('placeStatus').textContent=''}
 async function lookup(i){
 const status=$('placeStatus'),spot=$('spot'),prior=spot.value;
 if(!$('lon').value||!$('lat').value||!$('lat').checkValidity()||!$('lon').checkValidity()){status.textContent=t('请先填写有效坐标','Enter valid coordinates first');return}
 if(demo){status.textContent=t('预览版未连接高德，请手填名称。','Preview: enter a name manually.');return}
 status.textContent=t('查询附近地址…','Looking up address…');
 try{
 const {name}=await(await api('/functions/v1/spot-name','POST',JSON.stringify({lon:+$('lon').value,lat:+$('lat').value,crs:$('crs').value}))).json();
 if(i!==geo||!status.isConnected)return;
 if(!name)throw Error();
 if(spot.value===prior&&(!prior.trim()||prior===autoName)){spot.value=autoName=name;status.textContent=t('附近地址仅供参考，可改为自己的钓点名。','Approximate address. Rename as needed.')}
 else status.textContent=t('附近地址：','Nearby: ')+name;
 }catch{if(i===geo&&status.isConnected)status.textContent=t('没有查到地址，请手填钓点名称。','Address unavailable. Enter a spot name.')}
 }
 $('lookup').onclick=()=>lookup(++geo);
 $('gps').onclick=()=>{
 let i=++geo,box=$('accuracy');box.textContent=t('定位中…','Locating…');
 const fail=()=>{if(i===geo)box.textContent=t('无法定位，请允许定位或手填坐标。','Allow location access or enter coordinates manually.')};
 if(!navigator.geolocation)return fail();
 navigator.geolocation.getCurrentPosition(({coords:c})=>{if(i===geo&&box.isConnected){clearAuto();setpos(c.latitude,c.longitude);precision=Math.round(c.accuracy);if(ENABLE_SPOT_LOOKUP)lookup(i);box.textContent='GPS ± '+Math.round(c.accuracy)+' m'}},fail,{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 };
 for(const k of ['lon','lat','crs'])$(k).oninput=()=>{geo++;clearAuto();precision=null;$('accuracy').textContent=''};
 $('file').onchange=async e=>{
 let f=e.target.files[0],i=++rev;blob=null;$('save').disabled=true;$('preview').removeAttribute('src');if(!f)return;
 $('hint').textContent=t('处理照片中…','Preparing photo…');
 try{
 let meta=metadata(await f.slice(0,1048576).arrayBuffer()),b=await jpeg(f);
 if(i!==rev||!e.target.isConnected)return;blob=b;$('preview').src=url(b);
 if((meta.time||meta.coords)&&confirm(t('使用照片中的拍摄时间或 GPS 信息？请核对时区和位置。','Use available photo time or GPS? Verify time zone and location.'))){
 if(meta.time)$('caught').value=meta.time;if(meta.coords){geo++;clearAuto();precision=null;setpos(...meta.coords);$('accuracy').textContent='EXIF · GPS'}}
 $('hint').textContent=t('请核对下方时间与位置，未读取到拍摄时间时默认使用填表时间。','Check time and location. Time defaults to form opening if unavailable.');ready();
 }catch{if(i===rev&&e.target.isConnected)$('hint').textContent=t('无法处理，请选择 JPG 或 PNG。','Choose a supported JPEG or PNG.')}
 };
 $('back').textContent=t('返回检查','Go back');$('back').onclick=()=>$('review').close();
 $('entry').onsubmit=e=>{
 e.preventDefault();if(!blob||sceneBusy)return;geo++;$('placeStatus').textContent='';
 const val=k=>$(k).value.trim();id??=crypto.randomUUID();
 record={id,species:val('species'),spot:val('spot'),lat:+val('lat'),lon:+val('lon'),crs:val('crs'),caught:val('caught'),zone:val('zone'),details:Object.fromEntries(fields().map(([k])=>[k,val(k)]))};
 record.details.spotNotes=val('spotNotes');record.details.scene=!!sceneBlob;record.details.accuracy=precision;
 $('summary').style.whiteSpace='pre-line';$('summary').textContent=[record.species,record.caught.replace('T',' ')+' · '+record.zone,record.spot,record.details.spotNotes,sceneBlob?t('含钓点环境照','Includes spot photo'):'',record.lon+', '+record.lat+' · '+record.crs,...fields().filter(([k])=>val(k)).map(([k,l])=>l+' '+val(k)),t('确认锁定？操作不可撤销。','Lock permanently in the journal?')].join('\n');
 $('review').showModal();
 };
 $('lock').textContent=t('确认保存','Save & lock');
 $('lock').onclick=async()=>{
 $('review').close();$('entry').inert=true;$('cancel').disabled=true;$('lang').disabled=true;$('out').disabled=true;say(t('保存中…','Saving…'));scrollTo(0,0);
 try{
 if(demo){rows.unshift({...record,blob,sceneBlob,uploaded:new Date().toISOString()});rows.sort((a,b)=>b.caught.localeCompare(a.caught))}
 else{
 if(!uploaded){await api('/storage/v1/object/catches/'+id+'.jpg','POST',blob);uploaded=true}
 if(sceneBlob&&!sceneSent){await api('/storage/v1/object/catches/'+id+'-spot.jpg','POST',sceneBlob);sceneSent=true}
 await api('/rest/v1/catches','POST',JSON.stringify(record));
 }
 page=0;await home();
 }catch(err){
 $('entry').inert=false;$('cancel').disabled=false;if(uploaded)$('file').disabled=true;if(sceneSent)$('scene').disabled=$('clearScene').disabled=true;
 say(err.message+t(' · 保存结果未确认，请先刷新检查历史，避免重复提交。',' · Check history before resubmitting.'))
 }finally{$('lang').disabled=false;$('out').disabled=false}
 };
}
if(demo||session)home();else login();
