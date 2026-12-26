(function(){
  // Phone menu
  var mb=document.querySelector('.menu-btn'),menu=document.querySelector('.menu');
  function setMenu(o){menu.classList.toggle('open',o);mb.setAttribute('aria-expanded',String(o))}
  if(mb&&menu){
    mb.addEventListener('click',function(){setMenu(!menu.classList.contains('open'))});
    menu.addEventListener('click',function(e){if(e.target.closest('a'))setMenu(false)});
    addEventListener('keydown',function(e){if(e.key==='Escape'&&menu.classList.contains('open')){setMenu(false);mb.focus()}});
  }
  // Light the menu link for the section on screen
  var links=[].slice.call(document.querySelectorAll('.menu a[href^="#"]'));
  var secs=links.map(function(a){return document.getElementById(a.getAttribute('href').slice(1))});
  function spy(){
    var cur=0;secs.forEach(function(s,i){if(s&&s.getBoundingClientRect().top<=innerHeight*.35)cur=i});
    if(innerHeight+scrollY>=document.documentElement.scrollHeight-4)cur=links.length-1;
    links.forEach(function(a,i){a.classList.toggle('on',i===cur);if(i===cur)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
  }
  if(links.length){addEventListener('scroll',spy,{passive:true});addEventListener('resize',spy);spy()}
  // Quotes
  var reel=document.getElementById('reel'),dots=document.getElementById('dots');
  if(reel&&dots){
    var q=[].slice.call(reel.children),now=-1;
    q.forEach(function(f,i){
      var b=document.createElement('button');b.type='button';b.setAttribute('aria-label','Quote '+(i+1)+' of '+q.length);
      b.addEventListener('click',function(){go(i)});dots.appendChild(b)});
    function left(i){return q[i].offsetLeft-reel.offsetLeft-(reel.clientWidth-q[i].offsetWidth)/2}
    function go(i){reel.scrollTo({left:left(i),behavior:'smooth'})}
    function mark(){
      var c=reel.scrollLeft+reel.clientWidth/2+reel.offsetLeft,best=0,d=1e9;
      q.forEach(function(f,i){var x=Math.abs(f.offsetLeft+f.offsetWidth/2-c);if(x<d){d=x;best=i}});
      if(best===now)return;now=best;
      q.forEach(function(f,i){f.classList.toggle('on',i===best)});
      [].forEach.call(dots.children,function(b,i){b.setAttribute('aria-current',String(i===best))});
    }
    reel.addEventListener('scroll',mark,{passive:true});
    reel.addEventListener('keydown',function(e){if(e.key==='ArrowRight'&&now<q.length-1){e.preventDefault();go(now+1)}if(e.key==='ArrowLeft'&&now>0){e.preventDefault();go(now-1)}});
    addEventListener('resize',mark);reel.scrollLeft=left(1);mark();
  }
  // Slide viewer on the CutFlow page
  var tr=document.getElementById('cs-track'),cnt=document.getElementById('cs-count');
  if(tr&&cnt){
    var sl=tr.querySelectorAll('.cs-slide');
    var w=function(){return sl[1].offsetLeft-sl[0].offsetLeft};
    var step=function(d){tr.scrollBy({left:d*w(),behavior:'smooth'})};
    var upd=function(){var end=tr.scrollLeft+tr.clientWidth>=tr.scrollWidth-4;var i=end?sl.length-1:Math.round(tr.scrollLeft/w());cnt.textContent=(i+1)+' / '+sl.length};
    document.getElementById('cs-prev').addEventListener('click',function(){step(-1)});
    document.getElementById('cs-next').addEventListener('click',function(){step(1)});
    tr.addEventListener('keydown',function(e){if(e.key==='ArrowRight'){e.preventDefault();step(1)}if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}});
    tr.addEventListener('scroll',upd,{passive:true});upd();
  }
  // Copy email
  var cp=document.getElementById('copy-mail'),msg=document.getElementById('copy-msg');
  if(cp)cp.addEventListener('click',function(){
    var no=function(){msg.textContent='Copy failed. Press and hold the address to copy it.'};
    try{navigator.clipboard.writeText('hemanthhkdd2608@gmail.com').then(function(){msg.textContent='Email copied'},no)}catch(e){no()}
  });
})();
