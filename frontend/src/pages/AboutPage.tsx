import { ArrowDown, ArrowRight, Check, Hammer, KeyRound, MoveUpRight, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { SectionCurve } from '../components/SectionCurve';
import { useState } from 'react';
import { aboutMoveonPhoto, homepageSlides } from '../data/homepageImages';
import './about.css';

const rentalLinks = [
  { label: 'Browse Food Trucks', to: '/browse?type=Food%20Truck' },
  { label: 'Browse Food Carts', to: '/browse?type=Food%20Cart' },
  { label: 'Browse Food Trailers', to: '/browse?type=Food%20Trailer' },
  { label: 'List Your Vehicle', to: '/list-vehicle' },
  { label: 'Daily, Weekly and Monthly Rentals', to: '/browse' },
  { label: 'Event Rentals', to: '/events' },
];
const journeys = [
  { number: '01', title: 'Start with your idea.', copy: 'A coffee cart, a street-food kitchen, or a food truck for your next event. Tell us what you want to serve.' },
  { number: '02', title: 'Find your way forward.', copy: 'Explore a rental that fits your plans, or work with Moveon on a vehicle built around your menu and workflow.' },
  { number: '03', title: 'Make it happen.', copy: 'Bring the kitchen, the equipment, and your brand together. Take the next step towards serving your first customer.' },
];

const fleetStories = [
  { image: aboutMoveonPhoto, label: 'Food trucks', caption: 'A full kitchen. A new direction.', alt: 'Mannan food truck with an illuminated serving window', position: '75%' },
  { image: homepageSlides[2].src, label: 'Food carts', caption: 'Small footprint. Big possibilities.', alt: 'Bora Barista coffee cart with black and gold branding', position: '85%' },
  { image: homepageSlides[0].src, label: 'Food trailers', caption: 'Your next stop starts here.', alt: 'Kenza food trailer with a bright orange kitchen', position: '90%' },
];

export function AboutPage() {
  const [activeFleet, setActiveFleet] = useState(0);
  const fleet = fleetStories[activeFleet];
  return <div className="moveon-about min-h-screen bg-surface-low font-body text-on-surface antialiased">
    <Navbar activeSection="about" />
    <main>
      <section className="about-wrap about-hero" aria-labelledby="about-title">
        <div>
          <p className="about-eyebrow"><span /> A little about Moveon Motors</p>
          <h1 id="about-title">Good food starts<br />with an idea.<br /><span>We get it moving.</span></h1>
          <p className="about-intro">The menu is yours. The ambition is yours. We help bring the kitchen to life.</p>
          <p className="about-body">From custom food trucks to flexible rentals, Moveon bridges the gap between imagining a food business and getting it on the road.</p>
          <div className="about-actions">
            <Link className="about-button about-button-green" to="/browse">Find your vehicle <ArrowRight size={17} /></Link>
            <a className="about-text-link" href="#our-story">Get to know us <ArrowDown size={16} /></a>
          </div>
        </div>
        <figure className="about-hero-photo">
          <img src={aboutMoveonPhoto} alt="A Mannan food truck with its serving window open and lights on, ready for service" width={970} height={550} fetchPriority="high" />
          <figcaption><span>Ideas belong out in the world.</span><span className="about-photo-note">Built to serve. Made to move.</span></figcaption>
          <span aria-hidden="true" className="about-photo-label">FROM AN IDEA<br />TO OPEN FOR BUSINESS <MoveUpRight size={19} /></span>
        </figure>
      </section>
      <div className="about-service-strip"><div className="about-wrap">
        <a href="#rentals"><KeyRound size={19} /><span>Rent a kitchen on wheels</span><ArrowDown size={15} /></a>
        <a href="#builds"><Hammer size={19} /><span>Build it your way</span><ArrowDown size={15} /></a>
        <a href="#owners"><Truck size={19} /><span>Put your vehicle to work</span><ArrowDown size={15} /></a>
      </div></div>
      <section id="our-story" className="about-wrap about-story" aria-labelledby="story-title">
        <div><p className="about-eyebrow">The idea behind Moveon</p><h2 id="story-title" className="about-heading">A great menu deserves<br />a place to begin.</h2></div>
        <div className="about-story-copy">
          <p className="about-lead">Starting a food business takes more than a recipe. It takes a space that works as hard as you do.</p>
          <p className="about-body">That is where Moveon comes in. We bring vehicle rentals, fleet listing, and custom mobile-kitchen builds together, so you can choose a starting point that makes sense for your business.</p>
          <p className="about-body">Rent for a new venture or an event. Build something of your own. Or give an existing vehicle its next chapter by listing it with us. Different journeys, with one thing in common: moving a food business forward.</p>
        </div>
      </section>
      <section id="rentals" className="about-rentals" aria-labelledby="rentals-title">
        <div className="about-wrap about-rentals-layout">
          <div className="about-fleet-gallery">
            <div className="about-gallery-topline"><span>THE MOVEON COLLECTION</span><span>0{activeFleet + 1} / 03</span></div>
            <figure className="about-fleet-frame" aria-live="polite">
              <img key={fleet.image} src={fleet.image} alt={fleet.alt} width={970} height={550} loading="lazy" style={{ objectPosition: fleet.position + ' center' }} />
              <figcaption><span>{fleet.label}</span><MoveUpRight size={20} aria-hidden="true" /></figcaption>
            </figure>
            <div className="about-fleet-picker" role="group" aria-label="Explore the Moveon vehicle collection">
              {fleetStories.map((story, index) => <button type="button" key={story.label} aria-pressed={index === activeFleet}
                onClick={() => setActiveFleet(index)} className={index === activeFleet ? 'is-active' : ''}>
                <img src={story.image} alt="" width={120} height={80} loading="lazy" style={{ objectPosition: story.position + ' center' }} />
                <span>{story.label}</span>
              </button>)}
            </div>
            <div className="about-fleet-footnote"><span className="about-fleet-dot" /><p>{fleet.caption}</p><span>Made to move.</span></div>
          </div>
          <div className="about-rentals-copy">
            <p className="about-eyebrow">Rentals &amp; Fleet Listing</p>
            <h2 id="rentals-title" className="about-heading">Moveon Rentals</h2>
            <p className="about-body">Rent food trucks, food carts, and trailers for your business or events. Vehicle owners can also list their vehicles on Moveon and earn steady rental income.</p>
            <ul className="about-rental-links">{rentalLinks.map(({ label, to }) => <li key={label}><Link to={to}><Check size={16} aria-hidden="true" /><span>{label}</span><ArrowRight size={16} className="about-list-arrow" aria-hidden="true" /></Link></li>)}</ul>
            <Link to="/browse" className="about-button about-button-green">Explore Moveon Rentals <ArrowRight size={17} /></Link>
          </div>
        </div>
      </section>
      <section id="builds" className="about-wrap about-builds" aria-labelledby="builds-title">
        <div className="about-builds-copy">
          <p className="about-eyebrow">Custom manufacturing &amp; fabrication</p>
          <h2 id="builds-title" className="about-heading">Your menu.<br />Your brand.<br /><span className="text-primary">Your kind of kitchen.</span></h2>
          <p className="about-body">Some ideas need to be built from the ground up. Moveon helps turn your vision into a food truck, cart, or trailer designed around how you cook and serve.</p>
          <p className="about-body">From the kitchen layout and equipment to utilities and exterior branding, we bring the pieces together to create a space that feels like your business.</p>
          <div className="about-build-tags"><span>Kitchen layouts</span><span>Equipment installation</span><span>Vehicle branding</span></div>
          <Link to="/contact" className="about-text-link">Let's talk about your build <ArrowRight size={17} /></Link>
        </div>
        <div className="about-build-collage">
          <figure className="about-build-main"><img src={homepageSlides[0].src} alt="Kenza food trailer with a custom orange kitchen and illuminated serving counter" width={970} height={550} loading="lazy" /><figcaption><span>01 / THE BIG PICTURE</span><p>A space with your<br />name on it.</p></figcaption></figure>
          <figure className="about-build-detail"><img src={homepageSlides[13].src} alt="Kubi Kornet ice cream cart with a canopy and custom branding" width={966} height={540} loading="lazy" /><figcaption>02 / THE FINISHING TOUCHES</figcaption></figure>
          <span className="about-build-seal" aria-hidden="true"><Hammer size={23} strokeWidth={1.4} /><span>BUILT AROUND<br />YOUR IDEA</span></span>
        </div>
      </section>
      <section className="about-journey" aria-labelledby="journey-title"><SectionCurve /><div className="about-wrap about-journey-content">
        <div className="about-journey-heading"><div><p className="about-eyebrow">The way forward</p><h2 id="journey-title" className="about-heading">Big plans. Practical next steps.</h2></div><p className="about-body">Wherever you are in your journey,<br />there is a place to start.</p></div>
        <ol className="about-steps">{journeys.map(({ number, title, copy }) => <li key={number}><span className="about-step-number" aria-hidden="true">{number}</span><h3>{title}</h3><p className="about-body">{copy}</p></li>)}</ol>
      </div><SectionCurve inverted /></section>
      <section id="owners" className="about-wrap about-owners" aria-labelledby="owners-title">
        <div className="about-owner-photo"><img src={homepageSlides[2].src} alt="Branded coffee cart ready for its next business opportunity" width={976} height={538} loading="lazy" /><span><Truck size={16} aria-hidden="true" /> A new chapter awaits</span></div>
        <div><p className="about-eyebrow">For vehicle owners</p><h2 id="owners-title" className="about-heading">Your vehicle could be<br />someone's beginning.</h2><p className="about-body">Have a food truck, cart, or trailer? List it with Moveon, reach people looking for a kitchen on wheels, and give your vehicle more opportunities to earn.</p></div>
        <Link to="/list-vehicle" className="about-button about-button-green">List your vehicle <ArrowRight size={17} /></Link>
      </section>
      <section className="about-closing" aria-labelledby="closing-title"><div className="about-wrap about-closing-layout"><div><p className="about-eyebrow">Moveon Motors</p><h2 id="closing-title">Find. Rent. Launch.<br /><span>Your food business starts here.</span></h2><div className="about-actions"><Link to="/browse" className="about-button about-button-lime">Explore rentals <ArrowRight size={17} /></Link><Link to="/contact" className="about-button about-button-outline">Let's talk <ArrowRight size={17} /></Link></div></div><div className="about-closing-mark" aria-hidden="true"><img src="/images/moveon_mark.png" alt="" width={160} height={160} /><span>YOUR FOOD BUSINESS.<br />OUR MOBILITY.</span></div></div></section>
    </main>
    <Footer variant="full" />
  </div>;
}
