import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Maximize, Pause, Play, X } from "lucide-react";
import { api, resolveImageUrl } from "@/lib/api";

const two = n => String(n).padStart(2, "0");

function Decoration() {
  return (
    <>
      <div className="orbit o1" aria-hidden="true"></div><div className="orbit o2" aria-hidden="true"></div>
            <div className="floor"></div>
            <div className="float star" aria-hidden="true">
              <svg viewBox="0 0 140 140" fill="none" stroke="none">
                <defs>
                  <linearGradient id="gold" x2="0.5" y2="1"><stop stopColor="#ffffc2"/><stop offset=".23" stopColor="#ffe864"/><stop offset=".6" stopColor="#ffc212"/><stop offset=".91" stopColor="#ffac00"/><stop offset="1" stopColor="#e57200"/></linearGradient>
                  <linearGradient id="depth" x2=".85" y2="1"><stop stopColor="#ffb80b"/><stop offset=".46" stopColor="#ff9600"/><stop offset=".61" stopColor="#ffcb29"/><stop offset=".8" stopColor="#f57f00"/><stop offset="1" stopColor="#de5500"/></linearGradient>
                  <path id="ll3d-star" d="M59 15Q65 1 73 15L87 41Q89 45 95 46L122 50Q138 52 126 65L106 84Q102 87 103 92L107 118Q109 134 95 127L70 114Q66 112 62 114L37 127Q22 133 25 117L29 91Q30 87 26 83L7 64Q-4 52 12 50L39 46Q44 46 47 40Z"/>
                </defs>
                <use href="#ll3d-star" x="6" y="6" fill="url(#depth)" stroke="url(#depth)" strokeWidth="4"/>
                <use href="#ll3d-star" x="2" y="3" fill="url(#depth)" stroke="url(#depth)" strokeWidth="4"/>
                <use href="#ll3d-star" fill="url(#gold)" stroke="url(#gold)" strokeWidth="2"/>
                <path d="M48 50Q54 47 61 26Q67 13 70 20M11 61Q9 56 38 54M32 115 36 95" stroke="#fffecd" opacity=".84" strokeWidth="4"/>
              </svg>
            </div>
            <div className="float ring" aria-hidden="true"><div></div></div>
            <div className="sphere s1"></div><div className="sphere s2"></div>
            <div className="glint g1"></div><div className="glint g2"></div>
    </>
  );
}

function side(i,focus,count) {
  if (i === focus) return 0;
  if (count === 2) return i > focus ? 1 : -1;
  return (i - focus + count) % count === 1 ? 1 : -1;
}
// Lintasan kartu ditulis relatif terhadap lebar panggung agar responsif saat diputar.
function pose(x,y,z,pitch,yaw,roll,scale) {
  return 'translate(-50%,-50%) translate3d(' + x + 'cqw,' + y + 'cqw,' + z +
    'cqw) rotateX(' + pitch + 'deg) rotateY(' + yaw + 'deg) rotateZ(' + roll +
    'deg) scale(' + scale + ')';
}
function resting(side,width) {
  if (!side) return pose(0,1,0,2,-5,-3,1);
  return pose(side * (48 - width * 35),-1.9,-17,2,-side * 19,side * 12,.88);
}

function preload(src, signal, index) {
  return new Promise(resolve => {
    const img = new Image();
    const abort = () => finish(null);
    const timer = setTimeout(abort, 25000);
    function finish(value) {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      img.onerror = img.onload = null;
      resolve(value);
    }
    signal.addEventListener("abort", abort, { once: true });
    img.onerror = abort;
    img.onload = () => {
      const ratio = img.naturalWidth / img.naturalHeight;
      const width = Math.min(.756, .547 * ratio);
      finish({src, width, height: width / ratio});
    };
    if (index === 0) img.fetchPriority = "high";
    img.src = src;
  });
}

function useSlides(onEmpty) {
  const [slides, setSlides] = useState([]);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      setStatus("loading");
      try {
        const {data} = await api.get("/slides", { signal, timeout: 20000 });
        if (signal.aborted) return;
        if (!Array.isArray(data?.images)) throw new Error("Data tidak tersedia");
        const urls = [...new Set(data.images.filter(s => typeof s === "string" && s.trim())
          .map(s => resolveImageUrl(s.trim())).filter(s => /^(https?:\/\/|\/[^/])/i.test(s)))].slice(0, 3);
        onEmpty(!urls.length);
        if (!urls.length) {
          setStatus("empty");
          return;
        }
        const jobs = urls.map((url,i) => preload(url,signal,i));
        const first = await jobs[0];
        if (first && !signal.aborted) {
          setSlides([first]);
          setStatus("ready");
        }
        const usable = (await Promise.all(jobs)).filter(Boolean);
        if (signal.aborted) return;
        setSlides(usable);
        setStatus(usable.length ? "ready" : "error");
      } catch {
        if (!signal.aborted) setStatus("error");
      }
    }
    load();
    return () => controller.abort();
  }, [attempt, onEmpty]);
  return { slides, status, retry: () => setAttempt(n => n + 1) };
}

function useMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [paused, setPaused] = useState(reduced);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => {
      setReduced(query.matches);
      setPaused(query.matches);
    };
    query.addEventListener("change", change);
    return () => query.removeEventListener("change",change);
  }, []);
  return {paused, reduced, setPaused};
}

function Arrow({previous, onClick}) {
  const title = previous ? "Promo sebelumnya" : "Promo berikutnya";
  return (
    <button type="button" className={previous ? "round prev" : "round next"}
      aria-label={title} onClick={onClick}>
      <ArrowRight aria-hidden="true" />
    </button>
  );
}

export default function HeroCarousel({onEmpty}) {
  const {slides, status, retry} = useSlides(onEmpty);
  const {paused, reduced, setPaused} = useMotion();
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  const [visible, setVisible] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const promo = useRef(null);
  const deck = useRef(null);
  const dialog = useRef(null);
  const previous = useRef(0);
  const direction = useRef(1);
  const gesture = useRef(null);
  const blockClick = useRef(false);
  const count = slides.length;
  const stopped = paused || !visible || expanded;
  const animated = !stopped && !reduced;

  const go = useCallback(dir => {
    if (count < 2) return;
    direction.current = dir;
    setActive(i => (i + dir + count) % count);
  }, [count]);

  useEffect(() => {
    if (!promo.current || status === "empty") return;
    let nearby = true;
    const check = () => setVisible(nearby && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      nearby = entry.isIntersecting;
      check();
    }, { threshold: .15 });
    observer.observe(promo.current);
    document.addEventListener("visibilitychange", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      observer.disconnect();
    };
  }, [status]);
  useEffect(() => {
    if (stopped || focus || hover || dragging || count < 2) return;
    const timer = setTimeout(() => go(1), 8000);
    return () => clearTimeout(timer);
  }, [stopped, focus, hover, dragging, count, active, go]);
  useEffect(() => {
    if (!expanded && !visible) return;
    function arrow(event) {
      if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented) return;
      if (event.key === "ArrowLeft") go(-1);
      if (event.key === "ArrowRight") go(1);
    }
    document.addEventListener("keydown", arrow);
    return () => document.removeEventListener("keydown", arrow);
  }, [go, visible, expanded]);

  useLayoutEffect(() => {
    if (!count || !deck.current) return;
    const old = previous.current;
    const dir = direction.current;
    const cards = Array.from(deck.current.children);
    cards.forEach((card, index) => {
      const slot = side(index, active, count);
      const target = resting(slot,slides[index].width);
      const start = card.style.transform;
      if (old === active && start === target) return;
      card.getAnimations?.().forEach(animation => animation.cancel());
      card.style.transform = target;
      if (!animated || !card.animate) return;
      if (!start) {
        card.animate([{transform:pose(0,5,-24,12,0,slot * 6,.75),opacity:0},
          {transform:target,opacity:1}],{duration:780,easing:"cubic-bezier(.13,.75,.21,1.06)"});
        return;
      }
      let mid;
      if (index === active) mid = pose(dir * 35, -6,-3,-3,-dir * 32,dir * 9,.84);
      else if (index === old) mid = pose(-dir * 33,4,0,6,dir * 34,-dir * 11,.85);
      else mid = pose(0,-6,-45,6,0,0,.69);
      card.animate([{transform:start,easing:"cubic-bezier(.32,0,.7,.45)"},
        {transform:mid,offset:.39,easing:"cubic-bezier(.2,.64,.19,1.03)"},
        {transform:target}],{duration:820});
    });
    if (old !== active && deck.current.contains(document.activeElement)) {
      cards[active].focus({preventScroll:true});
    }
    previous.current = active;
  }, [active, animated, count, slides]);

  const tilt = useCallback((x,y,drag=0) => {
    if (!deck.current) return;
    const style = deck.current.style;
    style.transition = drag ? "none" : "transform .48s ease-out";
    style.transform = "translateX(" + drag + "px) rotateY(" + 6*x + "deg) rotateX(" + -5*y + "deg)";
    promo.current.style.setProperty("--px", x * 5 + "px");
    promo.current.style.setProperty("--py", y * 8 + "px");
  }, []);
  useEffect(() => { if (!animated) tilt(0,0); }, [animated,tilt]);

  function openImage() {
    if (!count || dialog.current.open) return;
    setExpanded(true);
    dialog.current.showModal();
  }
  function endSwipe(e) {
    const start = gesture.current;
    if (!start || start.id !== e.pointerId) return;
    gesture.current = null;
    setDragging(false);
    tilt(0,0);
    const dx = e.clientX - start.x;
    if (e.type === "pointerup" && Math.abs(dx)>34 && Math.abs(dx)>Math.abs(e.clientY - start.y)) {
      blockClick.current = true;
      go(-Math.sign(dx));
    }
  }
  const swipe = {
    onPointerDown(e) {
      if (!e.isPrimary || e.button !== 0) return;
      blockClick.current = false;
      e.target.setPointerCapture?.(e.pointerId);
      gesture.current = {id:e.pointerId, x:e.clientX,y:e.clientY};
      setDragging(true);
    },
    onPointerMove(e) {
      const start = gesture.current;
      if (start && start.id === e.pointerId) {
        const dx = e.clientX - start.x;
        if (Math.abs(dx)>8 && Math.abs(dx)>Math.abs(e.clientY-start.y)) {
          blockClick.current = true;
          if (animated && count>1) tilt(Math.sign(dx)*.6,0,Math.max(-50,Math.min(dx*.28,50)));
        }
      } else if (animated && e.pointerType === "mouse") {
        const box = deck.current.parentElement.getBoundingClientRect();
        tilt(2*(e.clientX-box.left)/box.width-1,2*(e.clientY-box.top)/box.height-1);
      }
    },
    onPointerUp:endSwipe,
    onPointerCancel:endSwipe,
    onLostPointerCapture:endSwipe,
    onClickCapture(e) {
      if (blockClick.current && e.detail) {
        e.preventDefault();
        e.stopPropagation();
      }
      blockClick.current = false;
    },
  };
  if (status === "empty") return null;
  const playTitle = paused ? "Putar otomatis" : "Jeda animasi";
  return (
    <section ref={promo} id="promo" className={stopped ? "paused" : ""}
      data-testid="hero-carousel" aria-label="Promo Lawanglimo" aria-roledescription="karusel">
      <div className="stage">
        <Decoration />
        <div ref={deck} id="deck" className={dragging ? "dragging" : ""} {...swipe}
          onPointerEnter={e => { if (e.pointerType === "mouse") setHover(true); }}
          onPointerLeave={() => { setHover(false); if (!gesture.current) tilt(0,0); }}
          onFocus={e => setFocus(e.target.matches(":focus-visible"))}
          onBlur={() => setFocus(false)}>
          {slides.map(({src,width,height},index) => (
            <button type="button" className="photo" key={src}
              style={{"--w":"calc(" + width * 100 + "cqw + 2 * var(--rim))",
                "--h":"calc(" + height * 100 + "cqw + 2 * var(--rim))"}}
              aria-label={(index === active ? "Perbesar " : "Lihat ") + "promo " + (index+1) + " dari " + count}
              aria-current={index === active ? "true" : undefined}
              onClick={() => index === active ? openImage() : go(side(index, active, count))}>
              <img src={src} draggable={false} alt="" />
            </button>
          ))}
        </div>
        {status !== "ready" && (
          <div id="loading" role="status">
            {status === "loading"
              ? <><div className="loader" /><span>Memuat promo…</span></>
              : <><span>Promo belum bisa dimuat.</span><button type="button" className="retry" onClick={retry}>Coba lagi</button></>}
          </div>
        )}
      </div>
      {count > 0 && (
        <div className={count > 1 ? "controls" : "controls single"}>
          <button type="button" className="round" id="enlarge" onClick={openImage}
            aria-label="Lihat layar penuh" title="Lihat layar penuh"><Maximize /></button>
          <Arrow previous onClick={() => go(-1)} />
          <div className="meter" aria-hidden="true">
            <b>{two(active + 1)}</b>
            <span className="track"><i style={{width:100 / count + "%",transform:"translateX(" + active * 100 + "%)"}} /></span>
            <span>{two(count)}</span>
          </div>
          <Arrow onClick={() => go(1)} />
          <button type="button" className="round" id="playback" onClick={() => setPaused(value => !value)}
            aria-label={playTitle} title={playTitle}>{paused ? <Play /> : <Pause />}</button>
          <span className="sr" aria-live={paused || focus ? "polite" : "off"}>Promo {active+1} dari {count}</span>
        </div>
      )}
      <dialog ref={dialog} aria-label="Gambar promo ukuran penuh" onClose={() => setExpanded(false)}>
        <div className="viewer" onClick={e => { if (e.target === e.currentTarget) dialog.current.close(); }}>
          <div className="poster" {...swipe}>
            {expanded && <img src={slides[active].src} alt={"Promo Lawanglimo " + (active+1)} draggable={false} />}
          </div>
          <button type="button" className="round exit" aria-label="Tutup gambar" onClick={() => dialog.current.close()}>
            <X />
          </button>
          {count > 1 && (
            <div className="paging">
              <Arrow previous onClick={() => go(-1)} />
              <span aria-live="polite">{two(active+1)} / {two(count)}</span>
              <Arrow onClick={() => go(1)} />
            </div>
          )}
        </div>
      </dialog>
    </section>
  );
}
