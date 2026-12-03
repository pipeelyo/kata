(function(){
  function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
  var uid=0;
  /* Dibuja un diagrama SVG a partir de una lista de cajas, flechas y textos */
  function dia(w,h,label,items){
    var id='mk'+(uid++);
    var s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" data-w="'+w+'" role="img" aria-label="'+esc(label)+'"><defs><marker id="'+id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>';
    items.forEach(function(it){
      if(it.k==='box'){
        s+='<g><rect class="bx '+(it.c||'')+'" x="'+it.x+'" y="'+it.y+'" width="'+it.w+'" height="'+it.h+'" rx="8"/>';
        s+='<text class="bt" x="'+(it.x+12)+'" y="'+(it.y+22)+'">'+esc(it.t)+'</text>';
        (it.l||[]).forEach(function(l,i){s+='<text class="bl" x="'+(it.x+12)+'" y="'+(it.y+40+i*16)+'">'+esc(l)+'</text>';});
        s+='</g>';
      } else if(it.k==='a'){
        var d='M'+it.p.map(function(q){return q[0]+' '+q[1];}).join('L');
        s+='<path class="ln'+(it.dash?' dash':'')+'" d="'+d+'" marker-end="url(#'+id+')"'+(it.both?' marker-start="url(#'+id+')"':'')+'/>';
        if(it.lab){s+='<text class="el" x="'+it.lx+'" y="'+it.ly+'" text-anchor="'+(it.an||'middle')+'">'+esc(it.lab)+'</text>';}
      } else if(it.k==='x'){
        s+='<text class="nt" x="'+it.x+'" y="'+it.y+'" text-anchor="middle">'+esc(it.t)+'</text>';
      } else if(it.k==='l'){
        s+='<line class="ll" x1="'+it.x+'" y1="'+it.y1+'" x2="'+it.x+'" y2="'+it.y2+'"/>';
      }
    });
    return s+'</svg>';
  }
  var B=function(x,y,w,h,t,l,c){return {k:'box',x:x,y:y,w:w,h:h,t:t,l:l,c:c};};
  var A=function(p,lab,lx,ly,o){o=o||{};return {k:'a',p:p,lab:lab,lx:lx,ly:ly,dash:o.dash,both:o.both,an:o.an};};

  var D={};
  D.ctx=dia(820,270,'Contexto: el pasajero usa el sistema de reservas, que depende de Supabase',[
    B(20,105,170,76,'Pasajero',['Busca vuelos, elige y','bloquea asientos'],'ext'),
    B(320,70,210,100,'Sistema de reservas',['Mapa de asientos en vivo,','bloqueo y confirmación','de reservas'],'main'),
    B(630,40,170,76,'Supabase',['Identidad (Auth) y','datos (Postgres)'],'ext'),
    B(630,170,170,76,'Pago ficticio',['Simulado, sin cobro','real'],'ext'),
    A([[190,130],[320,130]],'HTTPS y eventos',255,120,{both:true}),
    A([[530,100],[580,100],[580,78],[630,78]],'identidad y datos',580,62),
    A([[530,150],[580,150],[580,208],[630,208]],'datos ficticios',570,230,{dash:true,an:'end'})
  ]);
  D.cont=dia(820,330,'Contenedores: Angular, Cloud Run con NestJS y Supabase',[
    B(20,110,170,92,'Angular (SPA)',['Componentes standalone,','signals y RxJS','servido por Cloud Run']),
    B(260,40,290,270,'Cloud Run · NestJS',[],'zone'),
    B(276,76,258,52,'API REST',['/auth · /flights · /seats · /bookings']),
    B(276,138,258,74,'Stream SSE',['/events/stream (eventos en vivo)','LISTEN/NOTIFY entre instancias']),
    B(276,222,258,76,'Módulos hexagonales',['flights · reservations ·','identity · audit'],'main'),
    B(620,40,190,270,'Supabase · us-east',[],'zone'),
    B(636,76,158,58,'Auth y Storage',['login, refresh, JWKS']),
    B(636,152,158,52,'Supavisor',['pooler (transaction)']),
    B(636,228,158,76,'Postgres',['un schema por módulo','pg_cron · LISTEN/NOTIFY']),
    A([[190,122],[276,122]],'HTTPS',233,112),
    A([[276,185],[190,185]],'eventos SSE',233,175,{dash:true}),
    A([[534,105],[636,105]],'JWKS, login',585,95),
    A([[534,254],[560,254],[560,178],[636,178]],'Prisma',598,170),
    A([[715,204],[715,228]]),
    A([[534,196],[590,196],[590,290],[636,290]],'LISTEN directo',590,324)
  ]);
  /* Diagrama de secuencia estilo UML: participantes con estereotipo, barras de activación, marcos alt */
  function seq(parts,steps,label){
    var W=900,n=parts.length,cw=W/n,hw=cw-20,hh=54,top=12,GAP=42,y=top+hh+34;
    var px=parts.map(function(q,i){return cw*i+cw/2;}),ix={};
    parts.forEach(function(q,i){ix[q.id]=i;});
    var mk='sq'+(uid++),fr='',ms='',txt=[],num=0,st=parts.map(function(){return [];}),bl=[];
    function span(list){var lo=99,hi=-1;(function walk(l){l.forEach(function(it){
      if(it.t==='m'){lo=Math.min(lo,ix[it.f],ix[it.to]);hi=Math.max(hi,ix[it.f],ix[it.to]);}
      else if(it.t==='self'){lo=Math.min(lo,ix[it.p]);hi=Math.max(hi,ix[it.p]);}
      else if(it.t==='alt'){walk(it.body);if(it.els){walk(it.els.body);}}
    });})(list);return [lo,hi];}
    function run(list){list.forEach(function(it){
      if(it.t==='note'){txt.push(it.l);}
      else if(it.t==='self'){txt.push(parts[ix[it.p]].n+': '+it.l);}
      else if(it.t==='m'){txt.push(parts[ix[it.f]].n+' a '+parts[ix[it.to]].n+': '+it.l);}
      else if(it.t==='alt'){txt.push('Alternativa '+it.c);}
      if(it.t==='note'){
        ms+='<text class="nt" x="'+(W/2)+'" y="'+(y+2)+'" text-anchor="middle">'+esc(it.l)+'</text>';y+=GAP-8;
      } else if(it.t==='self'){
        var a=ix[it.p],x=px[a]+5;num++;
        ms+='<path class="ln" d="M'+x+' '+y+'H'+(x+36)+'V'+(y+16)+'H'+(x+5)+'" marker-end="url(#'+mk+')"/>';
        ms+='<text class="sl" x="'+(x+44)+'" y="'+(y+11)+'">'+esc(num+'. '+it.l)+'</text>';
        y+=GAP;
      } else if(it.t==='m'){
        var f=ix[it.f],t=ix[it.to],dir=px[t]>px[f]?1:-1,sx=px[f]+dir*5,ex=px[t]-dir*5;
        if(!it.r){num++;}
        var lab=(it.r?'':num+'. ')+it.l;
        ms+='<path class="ln'+(it.r?' dash':'')+(it.p?' push':'')+'" d="M'+sx+' '+y+'H'+ex+'" marker-end="url(#'+mk+')"/>';
        ms+='<text class="'+(it.r?'rt':'sl')+'" x="'+((sx+ex)/2)+'" y="'+(y-7)+'" text-anchor="middle">'+esc(lab)+'</text>';
        if(it.r){var s0=st[f].pop();if(s0!==undefined){bl.push([f,s0-6,y+6]);}}
        else if(it.p){bl.push([t,y-8,y+8]);}
        else{st[t].push(y);}
        y+=GAP;
      } else if(it.t==='alt'){
        var sp=span(it.body.concat(it.els?it.els.body:[])),x1=Math.max(6,px[sp[0]]-cw/2+8),x2=Math.min(W-6,px[sp[1]]+cw/2-8);
        var y0=y-24;y+=18;
        fr+='<rect class="at" x="'+x1+'" y="'+y0+'" width="36" height="18"/><text class="ct" x="'+(x1+7)+'" y="'+(y0+13)+'">alt</text><text class="ct" x="'+(x1+46)+'" y="'+(y0+13)+'">'+esc(it.c)+'</text>';
        run(it.body);
        if(it.els){
          txt.push('Alternativa '+it.els.c);
          var yd=y-GAP+24;
          fr+='<line class="af" stroke-dasharray="5 4" x1="'+x1+'" y1="'+yd+'" x2="'+x2+'" y2="'+yd+'"/><text class="ct" x="'+(x1+10)+'" y="'+(yd+14)+'">'+esc(it.els.c)+'</text>';
          y=yd+44;run(it.els.body);
        }
        var yb=y-GAP+16;
        fr+='<rect class="af" x="'+x1+'" y="'+y0+'" width="'+(x2-x1)+'" height="'+(yb-y0)+'"/>';
        y=yb+30;
      }
    });}
    run(steps);
    st.forEach(function(stk,i){stk.forEach(function(s0){bl.push([i,s0-6,s0+10]);});});
    var H=y+6,o='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W+' '+H+'" data-w="'+W+'" role="img" aria-label="'+esc(label)+'"><defs><marker id="'+mk+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>';
    o+='<desc>'+esc(txt.join('. '))+'</desc>'+fr;
    parts.forEach(function(q,i){o+='<line class="ll" x1="'+px[i]+'" y1="'+(top+hh)+'" x2="'+px[i]+'" y2="'+(H-8)+'"/>';});
    bl.forEach(function(q){o+='<rect class="ab" x="'+(px[q[0]]-5)+'" y="'+q[1]+'" width="10" height="'+(q[2]-q[1])+'"/>';});
    o+=ms;
    parts.forEach(function(q,i){
      o+='<rect class="pk pk-'+q.k+'" x="'+(px[i]-hw/2)+'" y="'+top+'" width="'+hw+'" height="'+hh+'" rx="8"/>';
      o+='<text class="st" x="'+px[i]+'" y="'+(top+19)+'" text-anchor="middle">'+esc(q.s)+'</text>';
      o+='<text class="bt" x="'+px[i]+'" y="'+(top+38)+'" text-anchor="middle">'+esc(q.n)+'</text>';
    });
    return o+'</svg>';
  }
  var Pt=function(id,n,k,s){return {id:id,n:n,k:k,s:s};};
  var M=function(f,to,l,o){o=o||{};return {t:'m',f:f,to:to,l:l,r:o.r,p:o.p};};
  var NOTE=function(l){return {t:'note',l:l};};
  D.q1=seq([Pt('ang','Angular','comp','«cliente web»'),Pt('op','Operación','actor','«actor»'),Pt('api','API Nest','comp','«componente»'),Pt('pg','Postgres','db','«datastore»'),Pt('sse','Stream SSE','q','«canal»')],[
    M('ang','api','GET /flights?origen&destino&fecha'),
    M('api','pg','SELECT vuelos con índice'),
    M('pg','api','vuelos y tarifas',{r:1}),
    M('api','ang','200 · lista con estado',{r:1}),
    M('ang','sse','abre /events/stream'),
    NOTE('Después, un vuelo cambia de estado'),
    M('op','api','PATCH /flights/:id/status'),
    M('api','pg','UPDATE estado + outbox'),
    M('pg','api','ok',{r:1}),
    M('api','sse','FlightStatusChanged',{p:1}),
    M('sse','ang','actualiza la lista',{p:1}),
    M('api','op','200',{r:1})
  ],'Secuencia de HU1: búsqueda de vuelos y cambio de estado en vivo');
  D.q2=seq([Pt('a','Usuario A','comp','«cliente web»'),Pt('b','Usuario B','comp','«cliente web»'),Pt('api','API Nest','comp','«componente»'),Pt('pg','Postgres','db','«datastore»'),Pt('sse','Stream SSE','q','«canal»')],[
    M('a','api','POST /seats/12C/hold'),
    M('api','pg','UPDATE … libre o vencido'),
    M('pg','api','1 fila afectada',{r:1}),
    M('api','a','200 · bloqueado 5 min',{r:1}),
    M('api','sse','SeatHeld (outbox)',{p:1}),
    M('sse','b','asiento 12C bloqueado',{p:1}),
    NOTE('B hace clic en el mismo asiento'),
    {t:'alt',c:'[el asiento ya está bloqueado]',body:[
      M('b','api','POST /seats/12C/hold'),
      M('api','pg','UPDATE (misma condición)'),
      M('pg','api','0 filas',{r:1}),
      M('api','b','409 · recarga el mapa',{r:1})
    ]}
  ],'Secuencia de HU2: dos usuarios disputan el asiento 12C');
  D.q5=seq([Pt('a','Usuario A','comp','«cliente web»'),Pt('b','Usuario B','comp','«cliente web»'),Pt('api','API Nest','comp','«caso de uso»'),Pt('pg','Postgres','db','«datastore»'),Pt('hub','Outbox y SSE','q','«en la API»')],[
    NOTE('Al abrir el mapa, cada navegador deja abierto un canal SSE (EventSource)'),
    M('a','hub','GET /events/stream',{p:1}),
    M('b','hub','GET /events/stream',{p:1}),
    NOTE('A y B piden la misma silla casi a la vez; cada petición abre su transacción'),
    M('a','api','POST /seats/:id/hold'),
    M('b','api','POST /seats/:id/hold'),
    NOTE("UPDATE seats SET status = 'HELD', held_by = usuario, held_until = ahora + 5 min"),
    NOTE("WHERE id = silla AND (status = 'AVAILABLE' OR (status = 'HELD' AND held_until <= ahora))"),
    M('api','pg','UPDATE de A'),
    M('pg','api','1 fila: gana A',{r:1}),
    M('api','pg','UPDATE de B (espera la fila)'),
    M('api','pg','A: INSERT outbox + COMMIT'),
    NOTE('Con el COMMIT de A, Postgres vuelve a evaluar la condición para B: ya no se cumple'),
    M('pg','api','0 filas: pierde B',{r:1}),
    M('api','a','200 · bloqueada 5 min',{r:1}),
    M('api','b','409 · recarga el mapa',{r:1}),
    NOTE('Aparte de la petición, la API revisa el outbox'),
    M('hub','pg','lee eventos pendientes'),
    M('pg','hub','SeatHeld',{r:1}),
    M('hub','pg','pg_notify'),
    M('pg','hub','LISTEN en cada instancia',{p:1}),
    M('hub','a','SeatHeld por SSE',{p:1}),
    M('hub','b','SeatHeld por SSE',{p:1}),
    NOTE('Si el canal cae: reintento de 1 a 15 s y refresco cada 4 s; al volver pide el estado completo')
  ],'Detalle: dos usuarios piden la misma silla, solo un UPDATE la guarda y SSE avisa');
  D.q3=seq([Pt('ang','Angular','comp','«cliente web»'),Pt('api','API Nest','comp','«componente»'),Pt('pg','Postgres','db','«datastore»'),Pt('sse','Stream SSE','q','«canal»'),Pt('oth','Otros clientes','comp','«cliente web»')],[
    M('ang','api','POST /bookings + clave'),
    M('api','pg','UPDATE asiento + reserva'),
    {t:'alt',c:'[bloqueo vigente y propio]',body:[
      M('pg','api','ok · código único',{r:1}),
      M('api','sse','SeatBooked (outbox)',{p:1}),
      M('sse','oth','asiento deshabilitado',{p:1}),
      M('api','ang','201 · boleto con código',{r:1})
    ],els:{c:'[bloqueo vencido o ajeno]',body:[
      M('pg','api','0 filas',{r:1}),
      M('api','ang','409 · elige otro asiento',{r:1})
    ]}}
  ],'Secuencia de HU3: confirmación de la reserva y conflicto por bloqueo vencido');
  D.q4=seq([Pt('dash','Dashboard','comp','«cliente web»'),Pt('api','API Nest','comp','«componente»'),Pt('pg','Postgres','db','«datastore»'),Pt('sse','Stream SSE','q','«canal»'),Pt('oth','Otro usuario','actor','«actor»')],[
    M('dash','api','GET …/occupancy'),
    M('api','pg','COUNT por estado'),
    M('pg','api','disponibles, bloq., ocup.',{r:1}),
    M('api','dash','200 · conteos',{r:1}),
    M('dash','sse','abre /events/stream'),
    NOTE('Después, otro usuario actúa'),
    M('oth','api','bloquea o confirma'),
    M('api','sse','SeatHeld / SeatBooked',{p:1}),
    M('sse','dash','evento al instante',{p:1}),
    M('dash','api','GET …/occupancy'),
    M('api','dash','conteos al día',{r:1}),
    NOTE('Cuando un bloqueo vence'),
    M('pg','api','pg_cron libera; outbox',{p:1}),
    M('api','sse','SeatReleased',{p:1}),
    M('sse','dash','evento; pide conteos',{p:1})
  ],'Secuencia de HU4: dashboard que reacciona a bloqueos, reservas y expiraciones');

  /* ===== Biblioteca UML: componentes, paquetes, despliegue y clases ===== */
  var U={id:'',
    open:function(w,h,label){U.id='mk'+(uid++);return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" data-w="'+w+'" role="img" aria-label="'+esc(label)+'"><defs><marker id="'+U.id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="ah"/></marker></defs>';},
    zone:function(x,y,w,h,t){return '<rect class="zn" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="10"/><text class="zt" x="'+(x+12)+'" y="'+(y+20)+'">'+esc(t)+'</text>';},
    cmp:function(x,y,w,h,name,ster,lines,cls){
      var s='<rect class="pk pk-'+(cls||'comp')+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="6"/>';
      s+='<rect class="pk pk-'+(cls||'comp')+'" x="'+(x-6)+'" y="'+(y+9)+'" width="12" height="6"/><rect class="pk pk-'+(cls||'comp')+'" x="'+(x-6)+'" y="'+(y+19)+'" width="12" height="6"/>';
      s+='<text class="st" x="'+(x+w/2)+'" y="'+(y+15)+'" text-anchor="middle">'+esc(ster)+'</text>';
      s+='<text class="nm" x="'+(x+w/2)+'" y="'+(y+30)+'" text-anchor="middle">'+esc(name)+'</text>';
      (lines||[]).forEach(function(l,i){s+='<text class="ds" x="'+(x+w/2)+'" y="'+(y+45+i*13)+'" text-anchor="middle">'+esc(l)+'</text>';});
      return s;},
    ifc:function(x,y,label){return '<circle class="ifc" cx="'+x+'" cy="'+y+'" r="6"/><text class="pt" x="'+(x+10)+'" y="'+(y-8)+'">'+esc(label)+'</text>';},
    ar:function(p,lab,lx,ly,o){o=o||{};
      var d='M'+p.map(function(q){return q[0]+' '+q[1];}).join('L');
      var s='<path class="ln'+(o.push?' push':(o.dash?' dash':''))+'" d="'+d+'"'+(o.nohead?'':' marker-end="url(#'+U.id+')"')+'/>';
      if(lab){s+='<text class="sl" x="'+lx+'" y="'+ly+'" text-anchor="'+(o.an||'middle')+'">'+esc(lab)+'</text>';}
      return s;},
    actor:function(x,y,t){return '<circle class="ac" cx="'+x+'" cy="'+(y+8)+'" r="7"/><path class="ac" d="M'+x+' '+(y+15)+'V'+(y+36)+'M'+(x-12)+' '+(y+23)+'H'+(x+12)+'M'+x+' '+(y+36)+'L'+(x-10)+' '+(y+52)+'M'+x+' '+(y+36)+'L'+(x+10)+' '+(y+52)+'"/><text class="nm" x="'+x+'" y="'+(y+68)+'" text-anchor="middle">'+esc(t)+'</text>';},
    pkg:function(x,y,w,h,name,sub,cls,dash){
      var c='pg pg-'+cls+(dash?' dsh':'');
      var s='<rect class="'+c+'" x="'+x+'" y="'+(y-9)+'" width="'+Math.min(80,w/3)+'" height="10"/><rect class="'+c+'" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>';
      var cy=y+h/2-(sub?8:2);
      s+='<text class="st" x="'+(x+w/2)+'" y="'+(cy-1)+'" text-anchor="middle">«package»</text><text class="nm" x="'+(x+w/2)+'" y="'+(cy+14)+'" text-anchor="middle">'+esc(name)+'</text>';
      if(sub){s+='<text class="ds" x="'+(x+w/2)+'" y="'+(cy+28)+'" text-anchor="middle">'+esc(sub)+'</text>';}
      return s;},
    node3:function(x,y,w,h,ster,name){var d=10;
      return '<polygon class="n3" points="'+x+','+(y+d)+' '+(x+d)+','+y+' '+(x+w)+','+y+' '+(x+w-d)+','+(y+d)+'"/><polygon class="n3" points="'+(x+w-d)+','+(y+d)+' '+(x+w)+','+y+' '+(x+w)+','+(y+h-d)+' '+(x+w-d)+','+(y+h)+'"/><rect class="n3f" x="'+x+'" y="'+(y+d)+'" width="'+(w-d)+'" height="'+(h-d)+'"/><text class="st" x="'+(x+12)+'" y="'+(y+d+16)+'">'+esc(ster)+'</text><text class="zt" x="'+(x+12)+'" y="'+(y+d+33)+'">'+esc(name)+'</text>';},
    gl:function(k,x,y){var p={
      web:'<rect class="gl" x="'+(x+2)+'" y="'+(y+3)+'" width="14" height="12" rx="2"/><path class="gl" d="M'+(x+2)+' '+(y+7)+'H'+(x+16)+'"/>',
      cloud:'<path class="gl" d="M'+(x+5)+' '+(y+14)+'H'+(x+13)+'a3.5 3.5 0 0 0 .5-7a4.5 4.5 0 0 0-8.6 1.2a3 3 0 0 0 .1 5.8z"/>',
      db:'<ellipse class="gl" cx="'+(x+9)+'" cy="'+(y+5)+'" rx="6" ry="2.5"/><path class="gl" d="M'+(x+3)+' '+(y+5)+'V'+(y+13)+'a6 2.5 0 0 0 12 0V'+(y+5)+'"/>',
      box:'<path class="gl" d="M'+(x+9)+' '+(y+2)+'L'+(x+16)+' '+(y+5.5)+'V'+(y+12.5)+'L'+(x+9)+' '+(y+16)+'L'+(x+2)+' '+(y+12.5)+'V'+(y+5.5)+'zM'+(x+2)+' '+(y+5.5)+'L'+(x+9)+' '+(y+9)+'L'+(x+16)+' '+(y+5.5)+'M'+(x+9)+' '+(y+9)+'V'+(y+16)+'"/>',
      key:'<circle class="gl" cx="'+(x+6)+'" cy="'+(y+9)+'" r="3.5"/><path class="gl" d="M'+(x+9.5)+' '+(y+9)+'H'+(x+16)+'M'+(x+14)+' '+(y+9)+'V'+(y+12)+'"/>',
      lock:'<rect class="gl" x="'+(x+3)+'" y="'+(y+8)+'" width="12" height="8" rx="1.5"/><path class="gl" d="M'+(x+6)+' '+(y+8)+'V'+(y+6)+'a3 3 0 0 1 6 0V'+(y+8)+'"/>',
      git:'<circle class="gl" cx="'+(x+5)+'" cy="'+(y+4)+'" r="2"/><circle class="gl" cx="'+(x+5)+'" cy="'+(y+14)+'" r="2"/><circle class="gl" cx="'+(x+13)+'" cy="'+(y+7)+'" r="2"/><path class="gl" d="M'+(x+5)+' '+(y+6)+'V'+(y+12)+'M'+(x+5)+' '+(y+10)+'C'+(x+5)+' '+(y+8)+' '+(x+13)+' '+(y+12)+' '+(x+13)+' '+(y+9)+'"/>',
      play:'<path class="gl" d="M'+(x+5)+' '+(y+3)+'L'+(x+15)+' '+(y+9)+'L'+(x+5)+' '+(y+15)+'z"/>',
      hex:'<path class="gl" d="M'+(x+9)+' '+(y+2)+'L'+(x+15.5)+' '+(y+5.5)+'V'+(y+12.5)+'L'+(x+9)+' '+(y+16)+'L'+(x+2.5)+' '+(y+12.5)+'V'+(y+5.5)+'z"/>',
      bolt:'<path class="gl" d="M'+(x+10)+' '+(y+2)+'L'+(x+4)+' '+(y+10)+'H'+(x+9)+'L'+(x+8)+' '+(y+16)+'L'+(x+14)+' '+(y+8)+'H'+(x+9)+'z"/>',
      clock:'<circle class="gl" cx="'+(x+9)+'" cy="'+(y+9)+'" r="6.5"/><path class="gl" d="M'+(x+9)+' '+(y+5)+'V'+(y+9)+'L'+(x+12)+' '+(y+11)+'"/>',
      gear:'<circle class="gl" cx="'+(x+9)+'" cy="'+(y+9)+'" r="2.5"/><circle class="gl" cx="'+(x+9)+'" cy="'+(y+9)+'" r="6.5" stroke-dasharray="3 2"/>'};
      return p[k]||'';},
    chips:function(x,y,list,maxw){var s='',cx=x,cy=y;
      list.forEach(function(c){var w=36+c[1].length*6.2;
        if(maxw&&cx+w>x+maxw){cx=x;cy+=30;}
        s+='<rect class="chip" x="'+cx+'" y="'+cy+'" width="'+w+'" height="24" rx="12"/>'+U.gl(c[0],cx+7,cy+3)+'<text class="chipt" x="'+(cx+28)+'" y="'+(cy+16)+'">'+esc(c[1])+'</text>';
        cx+=w+6;});
      return s;},
    tbl:function(x,y,w,cls,name,rows){var h=32+rows.length*18+6;
      var s='<rect class="tb" x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="6"/><path class="th th-'+cls+'" d="M'+x+' '+(y+32)+'V'+(y+6)+'a6 6 0 0 1 6-6H'+(x+w-6)+'a6 6 0 0 1 6 6V'+(y+32)+'z"/>';
      s+='<text class="st" x="'+(x+w/2)+'" y="'+(y+13)+'" text-anchor="middle">«table»</text><text class="nm" x="'+(x+w/2)+'" y="'+(y+27)+'" text-anchor="middle">'+esc(name)+'</text>';
      rows.forEach(function(r,i){var ry=y+32+14+i*18;
        s+='<text class="kk kk-'+(r[0]||'n')+'" x="'+(x+8)+'" y="'+ry+'">'+esc(r[0])+'</text><text class="mono" x="'+(x+34)+'" y="'+ry+'">'+esc(r[1])+'</text><text class="mono mt" x="'+(x+w-8)+'" y="'+ry+'" text-anchor="end">'+esc(r[2]||'')+'</text>';});
      return s;},
    legend:function(x,y,items){var s='',cx=x;items.forEach(function(it){
      if(it[0]==='ln'){s+='<path class="ln'+(it[2]?' '+it[2]:'')+'" d="M'+cx+' '+y+'H'+(cx+34)+'" marker-end="url(#'+U.id+')"/><text class="ds" x="'+(cx+42)+'" y="'+(y+4)+'">'+esc(it[1])+'</text>';cx+=60+it[1].length*5.6;}
      else{s+='<rect class="pk pk-'+it[0]+'" x="'+cx+'" y="'+(y-7)+'" width="14" height="14" rx="3"/><text class="ds" x="'+(cx+20)+'" y="'+(y+4)+'">'+esc(it[1])+'</text>';cx+=40+it[1].length*5.6;}});return s;}
  };

  /* ---- Componentes del backend ---- */
  function dBack(){
    var s=U.open(1060,680,'Componentes del backend NestJS en arquitectura hexagonal'),u=U;
    s+=u.actor(68,64,'Pasajero')+u.ar([[68,136],[68,250]],'usa',80,196,{an:'start'});
    s+=u.cmp(8,250,120,100,'Angular SPA','«cliente web»',['mismo origen','signals · RxJS'],'comp');
    s+=u.zone(156,20,720,606,'«node» API NestJS · Cloud Run (monolito modular)');
    s+=u.zone(168,56,156,472,'Adaptadores de entrada');
    var A=[['Auth','«controller»',['login · refresh · logout']],['Reservations','«controller»',['mapa · hold · confirm']],['Flights','«controller»',['búsqueda · estado']],['JwtAuthGuard','«guard»',['cookie · rol']],['CsrfGuard','«guard»',['X-CSRF-Token']],['EventsStream','«controller»',['SSE por vuelo']]];
    A.forEach(function(a,i){s+=u.cmp(176,92+i*72,140,60,a[0],a[1],a[2],'comp');});
    s+=u.ar([[128,288],[168,288]],'HTTPS',148,280)+u.ar([[168,330],[128,330]],'SSE',148,322,{push:1});
    s+=u.zone(372,56,184,280,'Aplicación');
    s+=u.cmp(380,92,168,152,'Comandos','«casos de uso»',['HoldSeat','ReleaseSeat','ConfirmBooking','(idempotencia)','ChangeFlightStatus'],'main');
    s+=u.cmp(380,256,168,64,'Consultas','«queries»',['SearchFlights · GetSeatMap','GetOccupancy'],'comp');
    s+=u.zone(372,346,184,124,'Dominio (sin dependencias)');
    s+=u.cmp(380,368,168,90,'Entidades y reglas','«dominio»',['Seat (State) · Booking','Flight · BookingCode','Result de éxito o error'],'main');
    [[120,'PaymentGateway'],[148,'SeatRepository'],[176,'BookingRepository'],[204,'EventPublisher']].forEach(function(p){
      s+=u.ar([[548,p[0]],[580,p[0]]],'',0,0,{nohead:1})+u.ifc(586,p[0],p[1]);});
    s+=u.zone(724,56,140,472,'Adaptadores de salida');
    var D=[[93,'FakePayment','pago ficticio'],[165,'PrismaSeats','UPDATE condicional'],[237,'PrismaBookings','transacción · único'],[309,'OutboxPublisher','evento en la misma tx'],[381,'RealtimeHub','LISTEN / NOTIFY'],[455,'SSE stream','difunde a clientes']];
    D.forEach(function(d){s+=u.cmp(732,d[0],124,54,d[1],'«adapter»',[d[2]],'comp');});
    s+=u.ar([[732,120],[592,120]],'',0,0,{dash:1});
    s+=u.ar([[732,192],[712,192],[712,148],[592,148]],'',0,0,{dash:1});
    s+=u.ar([[732,264],[704,264],[704,176],[592,176]],'',0,0,{dash:1});
    s+=u.ar([[732,336],[696,336],[696,204],[592,204]],'',0,0,{dash:1});
    s+=u.ar([[316,194],[380,194]],'comando',348,186)+u.ar([[316,240],[380,240]],'estado',348,232)+u.ar([[316,270],[380,270]],'consulta',348,262);
    s+=u.ar([[794,363],[794,381]],'NOTIFY',800,376,{an:'start'})+u.ar([[794,435],[794,455]],'evento',800,448,{an:'start'});
    s+=u.ar([[732,482],[316,482]],'SSE hacia el stream del vuelo',520,500,{push:1});
    s+=u.zone(896,56,154,472,'Supabase · us-east');
    s+=u.cmp(904,92,138,64,'Auth','«servicio»',['login · refresh · JWKS'],'comp');
    s+=u.cmp(904,176,138,56,'Supavisor','«pooler»',['transaction · :6543'],'comp');
    s+=u.cmp(904,252,138,168,'Postgres','«datastore»',['flights · reservations','platform · audit','identity','outbox · idempotency','LISTEN / NOTIFY'],'db');
    s+=u.cmp(904,440,138,56,'pg_cron','«job»',['libera y emite'],'comp');
    s+=u.ar([[856,192],[880,192],[880,204],[904,204]],'Prisma',880,184)+u.ar([[856,264],[880,264],[880,204]],'',0,0,{nohead:1})+u.ar([[856,336],[880,336],[880,264]],'',0,0,{nohead:1});
    s+=u.ar([[973,232],[973,252]])+u.ar([[856,408],[904,408]],'directa :5432',880,400)+u.ar([[973,440],[973,420]]);
    s+=u.ar([[316,122],[348,122],[348,46],[973,46],[973,92]],'login · refresh · JWKS',660,40);
    s+=u.legend(20,652,[['ln','llamada'],['ln','evento en vivo','push'],['ln','implementa un puerto','dash'],['main','núcleo'],['comp','adaptador o servicio'],['db','almacenamiento']]);
    return s+'</svg>';}

  /* ---- Componentes del frontend ---- */
  function dFront(){
    var s=U.open(1060,520,'Componentes del frontend Angular'),u=U;
    s+=u.zone(10,20,1040,440,'«node» Angular SPA · servido por la API en Cloud Run');
    s+=u.zone(24,56,230,340,'Páginas')+u.zone(300,56,210,340,'Estado')+u.zone(556,56,260,340,'Núcleo (core)')+u.zone(862,56,176,340,'Backend NestJS');
    [['FlightsPage','lista y filtros'],['SeatMapPage','mapa y temporizador'],['OccupancyPage','dashboard'],['LoginPage','sesión']].forEach(function(p,i){s+=u.cmp(36,92+i*72,206,60,p[0],'«page»',[p[1]],'comp');});
    s+=u.cmp(312,164,186,60,'SeatMapStore','«facade · signals»',['asientos · bloqueo · pago'],'main');
    s+=u.cmp(312,250,186,60,'apply-event','«reducer»',['mapa por evento'],'main');
    s+=u.ar([[242,194],[312,194]],'inyecta',277,186)+u.ar([[405,224],[405,250]]);
    s+=u.cmp(568,92,236,76,'api · interceptor','«http»',['credenciales y CSRF','URL base'],'comp');
    s+=u.cmp(568,190,236,120,'RealtimeService','«adapter»',['EventSource','retry con espera creciente','respaldo: refresco cada 4 s','al reconectar pide todo'],'main');
    s+=u.cmp(568,334,236,48,'SessionStore','«servicio»',['sesión y guard de rutas'],'comp');
    s+=u.cmp(874,92,152,80,'REST API','«servicio»',['/flights · /seats','/bookings · /auth'],'comp');
    s+=u.cmp(874,200,152,70,'Stream SSE','«canal»',['/events/stream'],'q');
    s+=u.ar([[498,180],[536,180],[536,130],[568,130]],'HTTP',534,122)+u.ar([[568,240],[498,200]],'',0,0,{push:1});
    s+=u.ar([[804,130],[874,130]],'HTTPS',839,122)+u.ar([[874,240],[804,240]],'eventos SSE',839,232,{push:1});
    s+=u.zone(24,404,792,56,'Piezas de interfaz');
    ['CheckoutPanel','ConnectionBadge'].forEach(function(n,i){s+='<rect class="pk pk-comp" x="'+(330+i*150)+'" y="414" width="138" height="36" rx="6"/><text class="nm" x="'+(399+i*150)+'" y="437" text-anchor="middle">'+n+'</text>';});
    s+=u.legend(20,490,[['ln','llamada'],['ln','evento en vivo','push'],['main','facade o adapter'],['comp','servicio o pieza']]);
    return s+'</svg>';}

  /* ---- Despliegue ---- */
  function dDep(stg){
    var s=U.open(1060,560,stg?'Despliegue de staging (no activado)':'Despliegue de producción'),u=U;
    s+=u.node3(10,230,140,110,'«device»','Navegador');
    s+=u.chips(20,284,[['web','Navegador']],130);
    s+=u.node3(500,40,200,150,'«node»','Secret Manager');
    s+='<text class="ds" x="512" y="96">DATABASE_URL</text><text class="ds" x="512" y="110">LISTEN_DATABASE_URL</text><text class="ds" x="512" y="124">CSRF_SECRET</text>';
    s+=u.chips(512,140,[['lock','Secretos']],176);
    s+=u.node3(210,230,380,290,'«execution environment»',stg?'Cloud Run · servicio api (staging)':'Cloud Run · servicio api');
    s+='<rect class="pk pk-comp" x="226" y="284" width="338" height="150" rx="6"/><text class="st" x="395" y="300" text-anchor="middle">«artifact»</text><text class="nm" x="395" y="316" text-anchor="middle">Contenedor Docker · Node.js</text>';
    ['build de Angular, en el mismo origen','NestJS: módulos hexagonales','API REST (/api) y stream SSE','guards e idempotencia','Prisma Client',stg?'instancias: min 0 · max 2 (prueba entre instancias)':'instancias: min 1 · max 3 (tope propuesto)'].forEach(function(t,i){s+='<text class="ds" x="240" y="'+(340+i*17)+'">• '+esc(t)+'</text>';});
    s+=u.chips(226,452,[['cloud','Cloud Run'],['box','Docker'],['hex','Node.js'],['hex','NestJS'],['db','Prisma']],350);
    s+=u.node3(700,230,340,290,'«node»',stg?'Supabase · proyecto staging (gratuito)':'Supabase · us-east');
    s+=u.cmp(722,282,296,52,'Auth','«servicio»',['login · refresh · JWKS'],'comp')+u.cmp(722,346,296,52,'Supavisor','«pooler» · transaction · :6543',['conexiones de Prisma'],'comp');
    s+=u.cmp(722,410,296,76,'Postgres','«datastore»',['schemas: flights · reservations · platform · audit · identity',stg?'pg_cron · LISTEN / NOTIFY · se pausa por inactividad':'pg_cron libera bloqueos · LISTEN / NOTIFY'],'db');
    s+=u.chips(722,492,[['db','Supabase'],['db','PostgreSQL'],['clock','pg_cron']],310);
    s+=u.ar([[150,310],[210,310]],'HTTPS',180,302);
    s+=u.ar([[560,230],[560,190]],'lee secretos',568,214,{an:'start'});
    s+=u.ar([[590,308],[722,308]],'JWKS · login',656,300);
    s+=u.ar([[590,372],[722,372]],'pooler :6543 (Prisma)',656,364);
    s+=u.ar([[590,448],[722,448]],'directa :5432 (LISTEN)',656,440);
    return s+'</svg>';}

  /* ---- CI/CD ---- */
  function dCi(){
    var s=U.open(1060,440,'Pipeline de GitHub Actions hacia staging y producción'),u=U;
    s+=u.node3(10,160,130,100,'«device»','Desarrollador')+u.chips(18,214,[['git','Git']],110);
    s+=u.node3(180,160,160,100,'«node»','GitHub · monorepo')+u.chips(190,214,[['git','Repositorio']],140);
    s+=u.ar([[140,210],[180,210]],'push · PR',160,202);
    s+=u.node3(380,40,340,360,'«execution environment»','GitHub Actions');
    ['1 · Lint y tipos','2 · Fronteras entre módulos','3 · Pruebas unitarias e integración','4 · Build del front y de la imagen Docker','5 · prisma migrate deploy','6 · Despliegue con rollback'].forEach(function(t,i){
      s+='<rect class="pk pk-comp" x="396" y="'+(96+i*46)+'" width="308" height="36" rx="6"/><text class="nm" x="410" y="'+(119+i*46)+'">'+esc(t)+'</text>';});
    s+=u.chips(396,364,[['play','Actions'],['git','Git']],300);
    s+=u.ar([[340,210],[380,210]],'dispara',360,202);
    s+=u.node3(790,30,250,80,'«node»','Artifact Registry')+u.chips(800,78,[['box','imagen Docker']],230);
    s+=u.node3(790,130,250,80,'«node»','Cloud Run')+'<text class="ds" x="802" y="196">producción (staging sin activar)</text>';
    s+=u.node3(790,330,250,80,'«node»','Supabase')+'<text class="ds" x="802" y="396">aplica las migraciones de Prisma</text>';
    s+=u.ar([[704,236],[750,236],[750,70],[790,70]],'imagen',748,60,{an:'end'});
    s+=u.ar([[704,282],[740,282],[740,170],[790,170]],'deploy',738,162,{an:'end'});
    s+=u.ar([[704,236],[722,236],[722,370],[790,370]],'migra',770,362);
    s+=u.legend(20,425,[['ln','flujo'],['comp','paso del pipeline']]);
    return s+'</svg>';}

  /* ---- Datos: diagrama de clases (tablas) ---- */
  function dDat(){
    var s=U.open(1000,790,'Modelo de datos en UML: tablas por esquema'),u=U;
    function pk(x,y,w,h,n){return '<rect class="zn" x="'+x+'" y="'+(y+14)+'" width="'+w+'" height="'+(h-14)+'" rx="8"/><rect class="pg pg-y" x="'+x+'" y="'+y+'" width="'+(n.length*7.5+26)+'" height="20"/><text class="zt" x="'+(x+10)+'" y="'+(y+15)+'">'+esc(n)+'</text>';}
    s+=pk(8,8,300,372,'esquema flights')+pk(328,8,320,484,'esquema reservations')+pk(668,8,324,450,'esquema platform')+pk(8,396,300,196,'esquema identity')+pk(328,508,320,252,'esquema audit');
    s+=u.tbl(24,50,268,'b','flights',[['PK','id','uuid'],['','code','text'],['','origin','text'],['','destination','text'],['','departs_at','timestamptz'],['','arrives_at','timestamptz'],['','status','flight_status']]);
    s+=u.tbl(24,236,268,'b','fares',[['PK','id','uuid'],['FK','flight_id','uuid'],['','cabin','text'],['','amount','numeric'],['','currency','text']]);
    s+=u.tbl(344,50,288,'r','seats',[['PK','id','uuid'],['','flight_id','uuid'],['UQ','flight_id + label',''],['','row','int'],['','status','seat_status'],['UQ','held_by (si HELD)','uuid'],['','held_until','timestamptz']]);
    s+=u.tbl(344,236,288,'r','bookings',[['PK','id','uuid'],['UQ','code','text'],['','flight_id','uuid'],['FK','seat_id (única)','uuid'],['','user_id','uuid'],['UQ','user_id + idempotency_key',''],['','passenger_name','text'],['','payment_ref','text'],['','amount','numeric'],['','currency','text'],['','created_at','timestamptz']]);
    s+=u.tbl(684,50,292,'o','outbox_events',[['PK','id','uuid'],['','aggregate_type','text'],['','aggregate_id','text'],['','type','text'],['','payload','jsonb'],['','actor_id','uuid'],['','request_id','text'],['','occurred_at','timestamptz'],['','published_at','timestamptz'],['','attempts','int']]);
    s+=u.tbl(684,296,292,'o','idempotency_keys',[['PK','scope + key','text'],['','request_hash','text'],['','status','int'],['','response','jsonb'],['','created_at','timestamptz']]);
    s+=u.tbl(24,436,268,'b','profiles',[['PK','id','uuid'],['UQ','email','text'],['','display_name','text'],['','role','role'],['','created_at','timestamptz'],['','updated_at','timestamptz']]);
    s+=u.tbl(344,548,288,'g','events',[['PK','id','uuid'],['','actor_id','uuid'],['','action','text'],['','entity_type','text'],['','entity_id','text'],['','occurred_at','timestamptz'],['','before','jsonb'],['','after','jsonb'],['','request_id','text']]);
    s+=u.ar([[158,236],[158,214]],'*',166,232,{an:'start'});s+='<text class="sl" x="166" y="224">1</text>';
    s+=u.ar([[344,100],[292,100]],'por valor',318,92,{dash:1});
    s+=u.ar([[488,236],[488,214]],'0..1',496,232,{an:'start'});
    s+=u.ar([[344,400],[318,400],[318,460],[292,460]],'por valor',318,392,{dash:1,an:'middle'});
    s+=u.ar([[632,370],[684,370]],'',0,0,{dash:1,nohead:1});
    s+='<text class="sl" x="658" y="362" text-anchor="middle">clave</text>';
    s+=u.ar([[344,612],[158,612],[158,582]],'por valor',250,604,{dash:1});
    s+=u.legend(668,490,[['ln','llave foránea'],['ln','por valor','dash']]);
    s+='<text class="ds" x="668" y="518">PK llave primaria · FK foránea · UQ única</text><text class="ds" x="668" y="536">Una reserva por asiento</text><text class="ds" x="668" y="554">Un asiento bloqueado por pasajero (índice parcial)</text><text class="ds" x="668" y="572">Sin llaves foráneas entre esquemas</text>';
    return s+'</svg>';}

  /* ---- Desarrollo: diagrama de paquetes ---- */
  function dPkg(){
    var s=U.open(1000,920,'Vista de desarrollo: diagrama de paquetes'),u=U;
    function grp(y,h,t){return u.zone(20,y,760,h,t);}
    s+=grp(20,282,'«package» backend/modules/reservations')+u.pkg(40,66,270,48,'interface','controllers · DTO','b')+u.pkg(40,126,270,48,'infrastructure','repositorios Prisma','b')+u.pkg(40,186,270,48,'infrastructure','FakePaymentGateway','b')+u.pkg(40,246,270,48,'infrastructure (futuro)','pasarela real (futuro)','b',1);
    s+=u.pkg(430,100,250,64,'application','comandos · consultas · puertos','b')+u.pkg(430,200,250,48,'domain','Seat · Booking · reglas','g');
    s+=u.ar([[310,90],[350,90],[350,110],[430,110]])+u.ar([[310,150],[360,150],[360,126],[430,126]])+u.ar([[310,210],[370,210],[370,142],[430,142]])+u.ar([[310,270],[380,270],[380,158],[430,158]],'',0,0,{dash:1})+u.ar([[555,164],[555,200]])+u.ar([[680,132],[810,132]]);
    s+=grp(322,210,'«package» backend/modules/flights')+u.pkg(40,368,270,48,'interface','controllers de búsqueda y estado','b')+u.pkg(40,428,270,48,'infrastructure','Prisma','b')+u.pkg(430,390,250,64,'application','SearchFlights · ChangeFlightStatus','b')+u.pkg(430,474,250,48,'domain','Flight · estado','g');
    s+=u.ar([[310,392],[430,402]])+u.ar([[310,452],[360,452],[360,432],[430,432]])+u.ar([[555,454],[555,474]])+u.ar([[680,422],[810,422]]);
    s+=grp(542,130,'«package» backend/modules/identity · audit · platform')+u.pkg(40,586,210,48,'identity','perfiles y roles','b')+u.pkg(270,586,210,48,'audit','eventos solo inserción','b')+u.pkg(500,586,220,48,'platform','sesión · outbox · SSE · idempotencia','b');
    s+=u.ar([[720,610],[810,610]]);
    s+=grp(692,210,'«package» frontend (Angular)')+u.pkg(40,738,200,48,'features','páginas y panel de pago','b')+u.pkg(290,738,200,48,'state','facade y reducer','b')+u.pkg(540,738,200,48,'core','api · Realtime · sesión','b')+u.pkg(40,820,200,48,'ui','badge y formatos','b');
    s+=u.ar([[240,762],[290,762]])+u.ar([[490,762],[540,762]])+u.ar([[140,786],[140,820]])+u.ar([[740,762],[810,762]]);
    s+='<rect class="pg pg-y" x="810" y="11" width="64" height="10"/><rect class="pg pg-y" x="810" y="20" width="180" height="882"/><text class="st" x="900" y="450" text-anchor="middle">«package»</text><text class="nm" x="900" y="466" text-anchor="middle">shared</text><text class="ds" x="900" y="484" text-anchor="middle">DTOs y tipos de eventos</text><text class="ds" x="900" y="498" text-anchor="middle">contratos REST y SSE</text>';
    s+=u.legend(20,910,[['b','adaptador o aplicación'],['g','dominio'],['ln','depende de'],['ln','opcional','dash']]);
    return s+'</svg>';}

  D.comp=dBack();D.compf=dFront();D.dep=dDep(0);D.deps=dDep(1);D.depc=dCi();D.dat=dDat();D.pkg=dPkg();

  document.querySelectorAll('[data-dia]').forEach(function(el){el.innerHTML=D[el.getAttribute('data-dia')]||'';
    var svg=el.querySelector('svg');if(!svg)return;
    if(!svg.querySelector('desc')){
      var d=document.createElementNS('http://www.w3.org/2000/svg','desc');
      d.textContent='Elementos del diagrama: '+Array.prototype.map.call(svg.querySelectorAll('text'),function(t){return t.textContent;}).filter(Boolean).join('; ');
      svg.insertBefore(d,svg.firstChild);
    }
    svg.style.setProperty('--mw',Math.round(svg.getAttribute('data-w')*0.85)+'px');
    el.setAttribute('role','region');el.setAttribute('aria-label','Diagrama: '+svg.getAttribute('aria-label'));el.tabIndex=0;
  });
  document.querySelectorAll('.tblw,pre').forEach(function(el){el.tabIndex=0;});

  /* ventana para ampliar un diagrama */
  var ov=document.getElementById('zoomov'),zb=document.getElementById('zbody'),zt=document.getElementById('ztitle'),zoom=100,lastBtn=null;
  function setZ(m){
    var svg=zb.querySelector('svg');if(!svg)return;
    if(m==='in'){zoom=Math.min(zoom+25,300);}else if(m==='out'){zoom=Math.max(zoom-25,50);}else if(m==='fit'){zoom=100;}
    if(m==='100'){svg.style.width=svg.getAttribute('data-w')+'px';}else{svg.style.width=zoom+'%';}
  }
  function lock(on){document.querySelectorAll('.skip,.top,.wrap,#slidebar').forEach(function(el){el.inert=on;});}
  function openZ(btn){
    var f=btn.closest('.frame'),svg=f&&f.querySelector('svg');if(!svg)return;
    lastBtn=btn;zoom=100;
    zb.innerHTML=svg.outerHTML.replace(/(sq|mk)(\d+)/g,'zm$1$2');
    zt.textContent=svg.getAttribute('aria-label')||'Diagrama';
    ov.hidden=false;lock(true);document.getElementById('zclose').focus();
  }
  function closeZ(){ov.hidden=true;lock(false);zb.innerHTML='';if(lastBtn){lastBtn.focus();}}
  document.querySelectorAll('[data-open]').forEach(function(b){b.addEventListener('click',function(){openZ(b);});});
  document.querySelectorAll('[data-zz]').forEach(function(b){b.addEventListener('click',function(){setZ(b.getAttribute('data-zz'));});});
  document.getElementById('zclose').addEventListener('click',closeZ);
  ov.addEventListener('click',function(e){if(e.target===ov){closeZ();}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!ov.hidden){closeZ();}});

  /* copiar prompts */
  document.querySelectorAll('[data-copy]').forEach(function(b){
    b.addEventListener('click',function(){
      var el=document.getElementById(b.getAttribute('data-copy')),t=el.innerText,old=b.textContent;
      function ok(){b.textContent='Copiado';setTimeout(function(){b.textContent=old;},1800);}
      function fb(){var r=document.createRange();r.selectNodeContents(el);var sl=window.getSelection();sl.removeAllRanges();sl.addRange(r);try{document.execCommand('copy');}catch(e){}ok();}
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(ok,fb);}else{fb();}
    });
  });

  /* botones para elegir el diagrama (una historia a la vez) */
  document.querySelectorAll('.subnav').forEach(function(nav){
    var bs=Array.prototype.slice.call(nav.querySelectorAll('button'));
    function pick(b){bs.forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on?'true':'false');var pn=document.getElementById(x.getAttribute('data-sub'));if(pn){pn.hidden=!on;}});}
    bs.forEach(function(b){var pn=document.getElementById(b.getAttribute('data-sub'));if(pn){pn.setAttribute('data-title',b.textContent);}});
    bs.forEach(function(b,i){
      b.addEventListener('click',function(){pick(b);});
      b.addEventListener('keydown',function(e){
        var t=null;
        if(e.key==='ArrowRight'){t=bs[(i+1)%bs.length];}else if(e.key==='ArrowLeft'){t=bs[(i-1+bs.length)%bs.length];}
        if(t){e.preventDefault();pick(t);t.focus();}
      });
    });
    pick(bs[0]);
  });

  /* pestañas con teclado */
  var tabs=Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
  function selTab(t){
    tabs.forEach(function(x){
      var on=x===t;
      x.setAttribute('aria-selected',on?'true':'false');x.tabIndex=on?0:-1;
      document.getElementById(x.getAttribute('aria-controls')).hidden=!on;
    });
  }
  tabs.forEach(function(t,i){
    t.addEventListener('click',function(){selTab(t);});
    t.addEventListener('keydown',function(e){
      var n=null;
      if(e.key==='ArrowRight'){n=tabs[(i+1)%tabs.length];}
      else if(e.key==='ArrowLeft'){n=tabs[(i-1+tabs.length)%tabs.length];}
      if(n){e.preventDefault();selTab(n);n.focus();}
    });
  });

  /* índice: resalta la sección visible */
  var secs=Array.prototype.slice.call(document.querySelectorAll('.sec'));
  var links=Array.prototype.slice.call(document.querySelectorAll('#idx a'));
  function mark(id){links.forEach(function(a){a.classList.toggle('on',a.getAttribute('href')==='#'+id);});}
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(en){
      if(document.body.classList.contains('slides'))return;
      en.forEach(function(e){if(e.isIntersecting&&e.target.id!=='portada'){mark(e.target.id);}});
    },{rootMargin:'-15% 0px -75% 0px'});
    secs.forEach(function(s){io.observe(s);});
  }

  /* índice móvil y ocultar índice */
  var body=document.body,openBtn=document.getElementById('openIdx'),togIdx=document.getElementById('toggleIdx');
  openBtn.addEventListener('click',function(){var o=body.classList.toggle('idxopen');openBtn.setAttribute('aria-expanded',o?'true':'false');});
  togIdx.addEventListener('click',function(){var h=body.classList.toggle('noidx');togIdx.setAttribute('aria-pressed',h?'true':'false');togIdx.textContent=h?'Mostrar índice':'Ocultar índice';});

  document.addEventListener('keydown',function(e){
    if(e.key==='Escape'&&body.classList.contains('idxopen')){body.classList.remove('idxopen');openBtn.setAttribute('aria-expanded','false');openBtn.focus();}
  });
  var closed=[];
  window.addEventListener('beforeprint',function(){closed=Array.prototype.slice.call(document.querySelectorAll('details:not([open])'));closed.forEach(function(d){d.open=true;});});
  window.addEventListener('afterprint',function(){closed.forEach(function(d){d.open=false;});});

  /* modo diapositivas: el orden y las notas viven en `deck` */
  function c(a,b){return ':scope>:nth-child(n+'+a+'):nth-child(-n+'+(b||a)+')';}
  function rows(child,a,b){return ':scope>:nth-child('+child+') tbody tr:nth-child(n+'+a+'):nth-child(-n+'+b+')';}
  function blk(n){return ':scope>.blocks>:nth-child('+n+')';}
  /* [sección, selectores visibles (vacío = toda), segundos, notas] */
  var groups=[
  ['Problema e historias de usuario',4,[
    ['portada','',20,'Presentar el reto: reservas de vuelos en tiempo real.\nPrototipo con Angular, NestJS y Supabase.'],
    ['resumen',c(3,4),40,'Un asiento, un solo titular, visible para todos.\nDos decisiones: bloqueo atómico y SSE con refresco de respaldo.'],
    ['resumen',c(5),20,'Seis cualidades que guían el diseño.\nCada etiqueta lleva a su escenario.'],
    ['contexto',c(3),30,'El reto central: sin sobre-reservas y con cambios visibles de inmediato.\nLa sustentación dura 30 minutos.'],
    ['contexto',c(4,5),40,'Pico supuesto de unas 60 solicitudes por segundo.\nDistinguir lo acordado de lo supuesto.'],
    ['contexto',c(6,7),60,'HU1 búsqueda, HU2 bloqueo, HU3 confirmación, HU4 dashboard.\nCada una tiene su regla de tiempo real.'],
    ['contexto',c(8,10),20,'Qué se entrega y qué queda fuera del alcance.\nEl pago es ficticio.'],
    ['contexto',c(11,12),10,'Pasajero, administrador, evaluador y desarrollador.\nCada uno espera algo distinto.']]],
  ['Solución y concurrencia',8,[
    ['solucion',blk(1),60,'Una sola sentencia condicional decide quién gana el asiento.\nCero filas afectadas significa 409.'],
    ['escenarios',c(3,4),60,'C-1: dos usuarios piden el 12C a la vez.\nUno recibe 200 y el otro 409.'],
    ['solucion',c(7,10),90,'Candado del asiento, candado compartido y exclusivo del vuelo.\nEl compartido no serializa las reservas.'],
    ['solucion',c(11,14),80,'La clave de idempotencia hace seguro el reintento.\nTodo se confirma en una sola transacción.'],
    ['solucion',blk(3)+','+c(4,6),80,'Monolito modular: la consistencia manda y la carga es pequeña.\nMencionar las señales para revisar la decisión.'],
    ['solucion',blk(4)+','+blk(5),40,'Sesión en cookies httpOnly.\nMonorepo y despliegue en Cloud Run.'],
    ['escenarios',c(7),30,'R-1: búsqueda con p95 de 150 ms o menos.\nSin caché.'],
    ['escenarios',c(8)+','+rows(9,1,5),20,'Escenarios secundarios: concurrencia, rendimiento y seguridad.\nNo leer la tabla completa.'],
    ['escenarios',c(8)+','+rows(9,6,10),20,'Disponibilidad, evolución, confirmación y tiempo real.\nSeñalar solo C-4 y T-4.']]],
  ['Tiempo real y SSE',5,[
    ['solucion',blk(2),60,'SSE empuja los cambios; el cliente reserva por REST.\nEl refresco de 4 s es el respaldo.'],
    ['escenarios',c(5),60,'T-1: los demás ven el cambio en 1 s o menos (meta propuesta).\nOutbox, stream y LISTEN/NOTIFY.'],
    ['escenarios',c(6),60,'T-2: si el canal cae, reintento con espera creciente.\nDesfase máximo de 5 s y reconciliación al volver.'],
    ['vistas','#p-evt>h3,#e-ev',70,'Cuatro tipos de evento en el canal.\nLos eventos no llevan datos del titular.'],
    ['vistas','#p-evt>h3,#e-api,#p-evt>p',50,'Contrato implementado de la API REST y del stream.\nRecorrer las rutas por historia.']]],
  ['Diagramas',7,[
    ['vistas',c(3)+',#p-ctx',30,'Quién usa el sistema y de qué depende.\nUsar «Ampliar» si hace falta.'],
    ['vistas','#p-cont',45,'Angular solo habla con la API de Nest.\nLISTEN/NOTIFY reparte eventos entre instancias.'],
    ['vistas','#p-comp>h3,#c-back',45,'Hexagonal: las dependencias apuntan al dominio.\nLos puertos se implementan afuera.'],
    ['vistas','#p-comp>h3,#c-front',30,'Páginas, facades con signals y núcleo.\nUn solo canal de eventos.'],
    ['vistas','#p-seq>h3,#p-seq>p,#s-hu1',25,'HU1: lista por REST y cambios de estado por SSE.'],
    ['vistas','#p-seq>h3,#s-hu2',45,'HU2: dos usuarios disputan el 12C.\nEl segundo recibe 409 y recarga el mapa.'],
    ['vistas','#p-seq>h3,#s-hu3',40,'HU3: confirmación en una transacción.\nBloqueo vencido o ajeno: 409.'],
    ['vistas','#p-seq>h3,#s-hu4',25,'HU4: conteos del servidor, pedidos de nuevo ante cada evento.'],
    ['vistas','#p-dep>h3,#d-prod',40,'Cloud Run (web y API) y Supabase.\nSecretos en Secret Manager.'],
    ['vistas','#p-dep>h3,#d-stg',15,'Staging preparado en el pipeline, sin activar.'],
    ['vistas','#p-dep>h3,#d-ci',25,'Lint, fronteras, pruebas, imagen, migraciones y despliegue.\nSi falla, rollback.'],
    ['vistas','#p-dat',30,'Un esquema por módulo, sin llaves foráneas entre esquemas.'],
    ['vistas','#p-des>h3,#v-pkg',15,'Los adaptadores dependen de la aplicación y esta del dominio.'],
    ['vistas','#p-des>h3,#v-tree',10,'Estructura del monorepo que pide el enunciado.']]],
  ['Patrones y decisiones',4,[
    ['patrones',c(3,4)+','+rows(5,1,7),30,'Pocos patrones y bien ubicados.\nCada uno responde a un escenario.'],
    ['patrones',c(4)+','+rows(5,8,14),20,'Pago, código de reserva, errores e inyección de dependencias.'],
    ['patrones',c(6,7),20,'En Angular: adapter, facade y reducer con signals.'],
    ['patrones',c(8,11),25,'Bloqueo atómico: una sola sentencia.'],
    ['patrones',c(12,13),20,'Estado real del asiento: un bloqueo vencido cuenta como libre.'],
    ['patrones',c(14,16),15,'Caso de uso: cambio y evento en la misma transacción.\nY lo que se dejó fuera.'],
    ['tacticas',rows(3,1,10),20,'Tácticas 1 a 10: concurrencia y tiempo real.'],
    ['tacticas',rows(3,11,20),20,'Tácticas 11 a 20: rendimiento, seguridad y evolución.'],
    ['tacticas',c(4,5),30,'Por qué no WebSocket, Redis ni microservicios.'],
    ['decisiones',c(3,4),40,'Resumir las decisiones tomadas.\nCada una se puede defender con un escenario.']]],
  ['Validación y cierre',2,[
    ['validacion',c(3),30,'Tres experimentos con su meta.'],
    ['validacion',c(4),15,'X-1: concurrencia de bloqueo contra Postgres real.'],
    ['validacion',c(5),15,'X-2: propagación entre instancias y respaldo al cortar SSE.'],
    ['validacion',c(6),10,'X-3: prueba de carga con k6.'],
    ['decisiones',c(5,12),30,'Ser claro con los supuestos, límites y pendientes.'],
    ['resultados','',20,'Medido en local: 0 dobles titulares, p95 de 300 ms, desfase máximo de 3,98 s y p95 de 8,7 ms en lecturas.\nCerrar y abrir preguntas.']]],
  ['Apoyo para preguntas',0,[
    ['trazabilidad',c(3,4),0,'Usar si preguntan cómo se cubre cada historia.'],
    ['trazabilidad',c(5,6),0,'Usar si preguntan por un requisito de calidad.'],
    ['como-leer','',0,'Rutas de lectura del documento.'],
    ['prompts',c(3)+','+c(7,9),0,'Registro de uso de la IA.'],
    ['prompts',c(4),0,'Prompt de diseño.'],
    ['prompts',c(5),0,'Prompt de construcción.'],
    ['prompts',c(6),0,'Prompt de la aplicación, guiado por especificaciones.'],
    ['glosario','',0,'Términos, por si preguntan.'],
    ['vistas','#p-seq>h3,#s-sse',0,'Cómo se guarda una sola vez y cómo llega el aviso por SSE.']]]
  ];
  var deck=[],acc=0;
  groups.forEach(function(g){g[2].forEach(function(d){acc+=d[2];deck.push({s:d[0],q:d[1],t:d[2],n:d[3],g:g[0],acc:acc});});});

  var cur=0,togSl=document.getElementById('toggleSlides'),cnt=document.getElementById('slidecount'),
      notes=document.getElementById('notes'),opened=[];
  function inSlides(){return body.classList.contains('slides');}
  function mmss(s){return Math.floor(s/60)+':'+('0'+s%60).slice(-2);}
  function matches(sl){var sec=document.getElementById(sl.s);return sl.q?Array.prototype.slice.call(sec.querySelectorAll(sl.q)):[sec];}
  function reset(){
    document.querySelectorAll('.off').forEach(function(el){el.classList.remove('off');});
    document.querySelectorAll('.blocks').forEach(function(el){el.style.counterReset='';});
    secs.forEach(function(s){s.classList.remove('cur');s.style.zoom='';});
    opened.forEach(function(d){d.open=false;});opened=[];
  }
  function fit(){
    var sec=document.querySelector('.sec.cur');if(!sec)return;
    sec.style.zoom='';
    var extra=notes.hidden?0:notes.offsetHeight;
    document.getElementById('main').style.paddingBottom=(64+extra)+'px';
    /* se reduce hasta que no haya scroll; por debajo de 0.65 no se leería */
    for(var z=0.97;z>0.64&&document.documentElement.scrollHeight>window.innerHeight+2;z-=0.03){sec.style.zoom=z;}
  }
  function show(i){
    reset();
    cur=Math.max(0,Math.min(deck.length-1,i||0));
    var sl=deck[cur],sec=document.getElementById(sl.s);
    sec.classList.add('cur');
    if(sl.q){
      var keep=new Set();
      var add=function(el){keep.add(el);el.querySelectorAll('*').forEach(function(x){keep.add(x);});};
      matches(sl).forEach(function(m){
        add(m);
        for(var p=m.parentElement;p&&p!==sec;p=p.parentElement){keep.add(p);if(p.tagName==='TABLE'&&p.tHead){add(p.tHead);}}
      });
      sec.querySelectorAll(':scope>.eyebrow,:scope>h2').forEach(function(el){
        /* en las vistas el título solo se muestra en la primera, para dar alto al diagrama */
        if(sl.s!=='vistas'||sl.q.indexOf('#p-ctx')>-1||el.tagName!=='H2'){add(el);}
      });
      sec.querySelectorAll('*').forEach(function(el){if(!keep.has(el)){el.classList.add('off');}});
      var panel=null,sub=null;
      matches(sl).forEach(function(m){panel=panel||m.closest('.panel');sub=sub||m.closest('.subpanel');});
      if(panel){selTab(document.getElementById(panel.getAttribute('aria-labelledby')));}
      if(sub){document.querySelector('[data-sub="'+sub.id+'"]').click();}
      sec.querySelectorAll('.blocks').forEach(function(b){
        var first=Array.prototype.findIndex.call(b.children,function(x){return keep.has(x);});
        if(first>0){b.style.counterReset='b '+first;}
      });
    }
    if(sl.s==='validacion'){sec.querySelectorAll('details:not(.off):not([open])').forEach(function(d){d.open=true;opened.push(d);});}
    cnt.textContent=(cur+1)+' / '+deck.length;
    document.getElementById('notes-meta').textContent=sl.g+' · '+(sl.t?'Tiempo sugerido '+mmss(sl.t)+' · acumulado '+mmss(sl.acc)+' de 30:00':'sin tiempo asignado');
    document.getElementById('notes-text').textContent=sl.n;
    mark(sl.s==='portada'?'':sl.s);
    history.replaceState(null,'','?slide='+(cur+1));
    window.scrollTo(0,0);
    fit();
  }
  function setSlides(on,i){
    body.classList.toggle('slides',on);
    togSl.setAttribute('aria-pressed',on?'true':'false');
    togSl.textContent=on?'Salir de diapositivas':'Modo diapositivas';
    if(on){show(i);}
    else{
      reset();notes.hidden=true;document.getElementById('main').style.paddingBottom='';
      history.replaceState(null,'',location.pathname);
    }
  }
  function here(){
    var best='portada';
    secs.forEach(function(s){if(s.getBoundingClientRect().top<window.innerHeight*0.4){best=s.id;}});
    return deck.findIndex(function(d){return d.s===best;});
  }
  togSl.addEventListener('click',function(){setSlides(!inSlides(),inSlides()?0:here());});
  document.getElementById('prev').addEventListener('click',function(){show(cur-1);});
  document.getElementById('next').addEventListener('click',function(){show(cur+1);});
  window.addEventListener('resize',function(){if(inSlides()){fit();}});
  document.addEventListener('keydown',function(e){
    if(e.defaultPrevented||!ov.hidden||e.ctrlKey||e.metaKey||e.altKey)return;
    var k=e.key.toLowerCase();
    if(k==='f'){
      e.preventDefault();
      if(!inSlides()){setSlides(true,here());}
      if(document.fullscreenElement){document.exitFullscreen().catch(function(){});}
      else if(document.documentElement.requestFullscreen){document.documentElement.requestFullscreen().catch(function(){});}
    } else if(k==='n'){
      e.preventDefault();
      if(!inSlides()){setSlides(true,here());}
      notes.hidden=!notes.hidden;fit();
    } else if(!inSlides()){return;}
    else if(e.key==='ArrowRight'||e.key==='PageDown'){e.preventDefault();show(cur+1);}
    else if(e.key==='ArrowLeft'||e.key==='PageUp'){e.preventDefault();show(cur-1);}
  });

  /* enlaces internos: en diapositivas abren la primera que contiene el destino */
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a[href^="#"]');
    if(!a)return;
    var id=a.getAttribute('href').slice(1);
    var el=document.getElementById(id);
    if(!el)return;
    body.classList.remove('idxopen');openBtn.setAttribute('aria-expanded','false');
    var d=el.tagName==='DETAILS'?el:null;
    if(inSlides()){
      e.preventDefault();
      var sid=el.closest('.sec').id;
      var i=deck.findIndex(function(s){return s.s===sid&&(el.id===sid||matches(s).some(function(m){return m===el||m.contains(el)||el.contains(m);}));});
      if(i>-1){show(i);if(d){d.open=true;fit();}}
      return;
    }
    var tp=el.closest('.panel');
    if(tp){selTab(document.getElementById(tp.getAttribute('aria-labelledby')));}
    var sp=el.closest('.subpanel');
    if(sp){var sb=document.querySelector('[data-sub="'+sp.id+'"]');if(sb){sb.click();}}
    if(d){d.open=true;}
  });
  mark('resumen');
  window.deck=deck; /* lo usa la verificación */
  var start=parseInt(new URLSearchParams(location.search).get('slide'),10);
  if(start>0){document.fonts.ready.then(function(){setSlides(true,start-1);}).catch(function(){});}
})();
