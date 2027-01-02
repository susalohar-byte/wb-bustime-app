/**
 * The page shown inside the home screen's map view: a real street map (MapLibre GL + OpenFreeMap
 * tiles, built from OpenStreetMap; free, no API key) with our bus stands on top.
 * It talks to the app with small JSON messages:
 *   page -> app : {t:'ready'} | {t:'fail'} | {t:'pick', id}
 *   app -> page : {t:'sel', from, to, path:[[lng,lat],…], fromName, toName}
 */
export interface MapStop {
  id: string;
  lat: number;
  lng: number;
}

export function mapHtml(stops: MapStop[], dark: boolean, bottomInset = 38): string {
  const data = JSON.stringify(stops.map((s) => [s.id, Math.round(s.lng * 1e5) / 1e5, Math.round(s.lat * 1e5) / 1e5]));
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css">
<style>
html,body,#m{margin:0;height:100%;width:100%;background:${dark ? '#171332' : '#ECE8FB'};-webkit-tap-highlight-color:transparent}
.maplibregl-ctrl-bottom-right{bottom:${bottomInset}px}.maplibregl-ctrl-bottom-left{bottom:${bottomInset - 4}px}
.maplibregl-ctrl-group{border-radius:12px!important;overflow:hidden}
.tag{font:700 12px system-ui,sans-serif;color:#fff;background:#1D1640;padding:3px 8px;border-radius:9px;white-space:nowrap;transform:translateY(-16px)}
.bus{width:30px;height:30px;border-radius:50%;background:#C6F432;border:2px solid #1D1640;display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 2px 6px rgba(0,0,0,.3)}
</style></head><body><div id="m"></div>
<script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
<script>
var STOPS=${data};
function post(x){var s=JSON.stringify(x);if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(s);else if(window.parent!==window)window.parent.postMessage(s,'*');}
var sel={from:null,to:null},map,tags=[],bus=null,raf=0,ready=false;
function fc(){return{type:'FeatureCollection',features:STOPS.map(function(s){return{type:'Feature',geometry:{type:'Point',coordinates:[s[1],s[2]]},properties:{id:s[0],sel:s[0]===sel.from?'from':s[0]===sel.to?'to':''}}})};}
function line(path){return{type:'Feature',geometry:{type:'LineString',coordinates:path&&path.length>1?path:[]},properties:{}};}
function tag(lnglat,text){var el=document.createElement('div');el.className='tag';el.textContent=text;tags.push(new maplibregl.Marker({element:el,anchor:'bottom'}).setLngLat(lnglat).addTo(map));}
function runBus(path){
  cancelAnimationFrame(raf);if(bus){bus.remove();bus=null;}
  if(!path||path.length<2)return;
  var cum=[0];for(var i=1;i<path.length;i++){var dx=path[i][0]-path[i-1][0],dy=path[i][1]-path[i-1][1];cum.push(cum[i-1]+Math.sqrt(dx*dx+dy*dy));}
  var total=cum[cum.length-1];if(!total)return;
  var el=document.createElement('div');el.className='bus';el.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#1D1640" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16M8 17v3M16 17v3"/><circle cx="8" cy="14" r=".6"/><circle cx="16" cy="14" r=".6"/></svg>';
  bus=new maplibregl.Marker({element:el}).setLngLat(path[0]).addTo(map);
  var dur=Math.min(12000,Math.max(5000,total*9000)),t0=performance.now();
  (function step(now){var p=((now-t0)%dur)/dur*total,i=1;while(i<cum.length-1&&cum[i]<p)i++;
    var f=(p-cum[i-1])/((cum[i]-cum[i-1])||1);
    bus.setLngLat([path[i-1][0]+(path[i][0]-path[i-1][0])*f,path[i-1][1]+(path[i][1]-path[i-1][1])*f]);raf=requestAnimationFrame(step);})(t0);
}
function apply(m){
  if(!ready)return;
  sel={from:m.from||null,to:m.to||null};
  map.getSource('stops').setData(fc());map.getSource('path').setData(line(m.path));
  tags.forEach(function(x){x.remove()});tags=[];
  var pos={};STOPS.forEach(function(s){pos[s[0]]=[s[1],s[2]]});
  if(sel.from&&pos[sel.from])tag(pos[sel.from],m.fromName||'');
  if(sel.to&&pos[sel.to])tag(pos[sel.to],m.toName||'');
  runBus(m.path);
  if(m.path&&m.path.length>1){var b=new maplibregl.LngLatBounds();m.path.forEach(function(c){b.extend(c)});map.fitBounds(b,{padding:{top:90,bottom:${bottomInset + 40},left:50,right:50},maxZoom:12,duration:700});}
  else if(sel.from&&pos[sel.from])map.easeTo({center:pos[sel.from],zoom:Math.max(map.getZoom(),9),duration:600});
}
var pending=null;
function onMsg(e){try{var m=JSON.parse(e.data);if(m&&m.t==='sel'){pending=m;apply(m);}}catch(_){}}
window.addEventListener('message',onMsg);document.addEventListener('message',onMsg);
try{
  map=new maplibregl.Map({container:'m',style:'https://tiles.openfreemap.org/styles/liberty',center:[87.1,23.15],zoom:7.3,minZoom:5.5,maxZoom:16,dragRotate:false,pitchWithRotate:false,attributionControl:false});
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-left');
  map.addControl(new maplibregl.NavigationControl({showCompass:false}),'bottom-right');
  map.once('style.load',function(){
    map.addSource('stops',{type:'geojson',data:fc()});map.addSource('path',{type:'geojson',data:line(null)});
    map.addLayer({id:'path',type:'line',source:'path',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#6C4CF1','line-width':5,'line-opacity':0.9}});
    map.addLayer({id:'stops',type:'circle',source:'stops',paint:{
      'circle-radius':['interpolate',['linear'],['zoom'],6,['case',['!=',['get','sel'],''],9,3],9,['case',['!=',['get','sel'],''],9,5],13,['case',['!=',['get','sel'],''],10,8]],
      'circle-color':['match',['get','sel'],'to','#FF4D8D','#6C4CF1'],
      'circle-stroke-color':'#fff','circle-stroke-width':['case',['!=',['get','sel'],''],4,1.5]}});
    map.on('click',function(e){var p=e.point,f=map.queryRenderedFeatures([[p.x-14,p.y-14],[p.x+14,p.y+14]],{layers:['stops']});if(f.length)post({t:'pick',id:f[0].properties.id});});
    ready=true;post({t:'ready'});if(pending)apply(pending);
  });
}catch(err){post({t:'fail'});}
</script></body></html>`;
}
