import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { homepageSlides as slides } from '../data/homepageImages';

const motionQuery = '(prefers-reduced-motion: reduce)';

const interval = 6500;
const fadeDuration = 1350;

export function HeroSlideshow({ image }: { image?: string }) {
  const [active, setActive] = useState(0);
  const [offset, setOffset] = useState(1);
  const [paused, setPaused] = useState(() => window.matchMedia(motionQuery).matches);
  const [failedOverride, setFailedOverride] = useState<string>();
  const incoming = useRef<HTMLDivElement>(null);
  const hold = useRef(interval);
  const next = (active + offset) % slides.length;
  const canAdvance = !paused && offset < slides.length;

  useEffect(() => {
    const preference = window.matchMedia(motionQuery);
    const update = () => setPaused(preference.matches);
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const frame = incoming.current;
    if (!canAdvance || !frame) return;

    let cancelled = false;
    let fade: Animation | undefined;
    let timer: number | undefined;
    const delay = new Promise<void>(resolve => {
      timer = window.setTimeout(resolve, hold.current);
    });

    // Decode both layers before fading the entire frame over the opaque current slide.
    const ready = Array.from(frame.querySelectorAll('img'), image => image.decode());
    void Promise.all([...ready, delay]).then(() => {
      if (cancelled) return;
      fade = frame.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: fadeDuration, easing: 'ease-in-out', fill: 'forwards',
      });
      fade.onfinish = () => {
        if (cancelled) return;
        hold.current = interval - fadeDuration;
        setActive(next);
        setOffset(1);
      };
    }, () => {
      if (!cancelled) setOffset(offset + 1);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      fade?.cancel();
    };
  }, [canAdvance, next, offset]);

  return (
    <div aria-hidden="true" className="hero-photos absolute inset-0 pointer-events-none overflow-hidden">
      {(canAdvance ? [active, next] : [active]).map(index => {
        const { src, focus } = slides[index];
        const override = index === 0 && image && image !== failedOverride ? image : undefined;
        const frameSource = override || src;
        return (
          <div className="hero-frame" key={src} ref={index === active ? null : incoming}
            style={{ '--hero-focus': focus } as CSSProperties}>
            <img className="hero-extension" src={frameSource} alt="" />
            <img className="hero-photo" src={frameSource} alt=""
              fetchPriority={index === active ? 'high' : 'low'}
              onError={() => {
                if (override) setFailedOverride(override);
                else if (index === active && active < slides.length - 1) setActive(active + 1);
              }}
            />
          </div>
        );
      })}
      <div className="hero-overlay" />
      <div className="hero-indicators hidden">
        {slides.map(({ src }, index) => (
          <span key={src} data-active={index === active} />
        ))}
      </div>
    </div>
  );
}
